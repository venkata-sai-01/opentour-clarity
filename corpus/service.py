"""Single institution private API. Never exposed through the public search proxy."""
import os
import secrets
from functools import lru_cache
from typing import Literal
from uuid import UUID, uuid5, NAMESPACE_URL
import psycopg
from celery import Celery
from fastapi import FastAPI, Depends, Header, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, model_validator
from opensearchpy import OpenSearch
from qdrant_client import QdrantClient, models
from .documents import extract, compare, render

TOKEN=os.environ['CORPUS_TOKEN']
if len(TOKEN)<32:
    raise RuntimeError('Set a random token with at least 32 characters')
MODEL=os.getenv('EMBEDDER') or 'mini'
MODELS={'mini':'sentence-transformers/all-MiniLM-L6-v2','bge':'BAAI/bge-m3','e5':'intfloat/multilingual-e5-large'}
COLLECTION='opentour_'+MODEL
INDEX='opentour_documents'
tasks=Celery('corpus',broker=os.environ['REDIS_URL'])
tasks.conf.update(worker_prefetch_multiplier=1,task_ignore_result=True,accept_content=['json'])


def auth(authorization: str=Header(default='')):
    if not secrets.compare_digest(authorization.encode(),('Bearer '+TOKEN).encode()):
        raise HTTPException(401,'Private corpus')


app=FastAPI(dependencies=[Depends(auth)],docs_url=None,redoc_url=None,openapi_url=None)


def db():
    return psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=5)


def init():
    with db() as conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS docs (
            id uuid PRIMARY KEY, title text NOT NULL, body text NOT NULL, url text NOT NULL,
            rights text NOT NULL, state text NOT NULL, created timestamptz DEFAULT now())""")


@lru_cache(maxsize=1)
def engines():
    from sentence_transformers import SentenceTransformer
    search=OpenSearch(hosts=[os.environ['OPENSEARCH_URL']],timeout=30)
    vectors=QdrantClient(url=os.environ['QDRANT_URL'],timeout=30)
    encoder=SentenceTransformer(MODELS[MODEL],trust_remote_code=False,model_kwargs={'use_safetensors':True})
    if not search.indices.exists(index=INDEX):
        search.indices.create(index=INDEX,body={'settings':{'number_of_shards':3,'number_of_replicas':0},
            'mappings':{'properties':{'title':{'type':'text'},'body':{'type':'text'}}}},ignore=400)
    if not vectors.collection_exists(COLLECTION):
        try:
            vectors.create_collection(COLLECTION,vectors_config=models.VectorParams(
                size=encoder.get_sentence_embedding_dimension(),distance=models.Distance.COSINE))
        except Exception:
            if not vectors.collection_exists(COLLECTION):
                raise
    return search,vectors,encoder


def embed(encoder,parts,query=False):
    prefix=('query: ' if query else 'passage: ') if MODEL=='e5' else ''
    return encoder.encode([prefix+t for t in parts],normalize_embeddings=True,batch_size=12).tolist()


def chunks(text):
    for start in range(0,len(text),740):
        yield text[start:start+840]


def remove_points(vectors,key):
    vectors.delete(collection_name=COLLECTION,wait=True,points_selector=models.FilterSelector(
        filter=models.Filter(must=[models.FieldCondition(key='doc',match=models.MatchValue(value=key))])))


@tasks.task(bind=True,max_retries=5,acks_late=True)
def process(self,key):
    try:
        search,vectors,encoder=engines()
        with db() as conn:
            row=conn.execute('SELECT title,body,state FROM docs WHERE id=%s FOR UPDATE',(key,)).fetchone()
            if not row or row[2]=='ready':
                return
            title,body,state=row
            if state=='deleting':
                search.delete(index=INDEX,id=key,ignore=[404],refresh=True)
                remove_points(vectors,key)
                conn.execute('DELETE FROM docs WHERE id=%s',(key,))
                return
            search.index(index=INDEX,id=key,body={'title':title,'body':body})
            parts=list(chunks(body))
            for offset in range(0,len(parts),48):
                values=embed(encoder,parts[offset:offset+48])
                points=[models.PointStruct(id=str(uuid5(UUID(key),str(offset+i))),vector=v,
                        payload={'doc':key}) for i,v in enumerate(values)]
                vectors.upsert(collection_name=COLLECTION,points=points,wait=True)
            conn.execute("UPDATE docs SET state='ready' WHERE id=%s",(key,))
    except Exception as exc:
        if self.request.retries>=self.max_retries:
            with db() as conn:
                conn.execute("UPDATE docs SET state='failed' WHERE id=%s AND state='queued'",(key,))
            raise
        raise self.retry(exc=exc,countdown=min(10*2**self.request.retries,120))


class Document(BaseModel):
    title: str=Field(min_length=1,max_length=500)
    body: str=Field(min_length=1,max_length=200000)
    url: str=Field(default='',max_length=1500)
    rights: Literal['metadata','CC0','CC BY','CC BY-SA','student-consent']
    permission_confirmed: bool=False

    @model_validator(mode='after')
    def gate(self):
        if not self.permission_confirmed or not self.body.strip():
            raise ValueError('Confirm permission to store and compare this text')
        if self.rights=='metadata' and self.body!=self.title:
            raise ValueError('Only titles can be indexed as metadata')
        if self.rights!='student-consent' and not self.url.startswith('https://'):
            raise ValueError('Provide an HTTPS provenance link')
        return self


class Batch(BaseModel):
    documents:list[Document]=Field(min_length=1,max_length=50)


@app.post('/documents',status_code=202)
def ingest(batch:Batch):
    if sum(len(d.body) for d in batch.documents)>2000000:
        raise HTTPException(413,'Split batch')
    keys=[]
    with db() as conn:
        for d in batch.documents:
            key=str(uuid5(NAMESPACE_URL,d.rights+'\n'+d.url+'\n'+d.title+'\n'+d.body))
            conn.execute("""INSERT INTO docs(id,title,body,url,rights,state) VALUES(%s,%s,%s,%s,%s,'queued')
               ON CONFLICT(id) DO UPDATE SET state='queued' WHERE docs.state='failed'""",
               (key,d.title,d.body,d.url,d.rights))
            keys.append(key)
    for key in set(keys):
        process.delay(key)
    return {'ids':keys}


@app.get('/status')
def status():
    with db() as conn:
        return dict(conn.execute('SELECT state,count(*) FROM docs GROUP BY state').fetchall())


@app.delete('/documents/{key}',status_code=202)
def delete(key:UUID):
    with db() as conn:
        conn.execute("UPDATE docs SET state='deleting' WHERE id=%s",(key,))
    process.delay(str(key))
    return {'id':key}


class Query(BaseModel):
    q:str=Field(min_length=3,max_length=1000)
    limit:int=Field(default=10,ge=1,le=30)


def retrieve(query):
    search,vectors,encoder=engines()
    lexical=search.search(index=INDEX,body={'size':60,'_source':False,'query':{
        'multi_match':{'query':query.q,'fields':['title^2','body']}}})
    semantic=vectors.query_points(collection_name=COLLECTION,query=embed(encoder,[query.q],True)[0],
        limit=120,with_payload=True).points
    ranks={}
    for ids in ([x['_id'] for x in lexical['hits']['hits']],[x.payload['doc'] for x in semantic]):
        for rank,key in enumerate(dict.fromkeys(ids),1):
            ranks[key]=ranks.get(key,0)+1/(60+rank)
    if not ranks:
        return []
    with db() as conn:
        hits=conn.execute("""SELECT id,title,body,url,rights FROM docs
              WHERE id=ANY(%s::uuid[]) AND state='ready'""",(list(ranks),)).fetchall()
    return [dict(id=str(k),name=t,text=b,url=u,rights=r) for k,t,b,u,r in
            sorted(hits,key=lambda row:-ranks[str(row[0])])[:query.limit]]


@app.post('/search')
def search_corpus(query:Query):
    return {'rows':retrieve(query)}


@app.post('/extract')
def read_document(file:UploadFile,ocr:bool=False):
    try:
        return extract(file.filename or '',file.file.read(25_000_001),ocr)
    except Exception:
        raise HTTPException(422,'Cannot read document. Check type, size, encryption and OCR limits.')


class Check(Query):
    text:str=Field(min_length=4,max_length=200000)
    minimum:int=Field(default=4,ge=3,le=20)


@app.post('/report')
def report(data:Check,fmt:Literal['json','html','pdf']='json'):
    rows=retrieve(data)
    try:
        result=compare(data.text,[(r['name']+' '+r['url'],r['text']) for r in rows],data.minimum)
    except ValueError as exc:
        raise HTTPException(422,str(exc))
    if fmt=='json':
        return result
    return Response(render(result,fmt),media_type='text/html' if fmt=='html' else 'application/pdf',
        headers={'Content-Disposition':'attachment; filename=similarity.'+fmt,'Cache-Control':'no-store'})


if __name__=='__main__':
    init()
