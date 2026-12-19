"""Private single-host deployment. Never place the state volume under the static site."""
import json, os, sqlite3, threading, time
from contextlib import contextmanager
from pathlib import Path
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.responses import FileResponse
from google.oauth2 import id_token
from google.auth.transport.requests import Request
from cryptography.fernet import Fernet
from pydantic import BaseModel,Field

app=FastAPI(title="Clarity private service")
home=Path(__file__).resolve().parent
db_path=os.environ.get("CLARITY_DB","/data/history.sqlite")
client=os.getenv("GOOGLE_CLIENT_ID")
roles=json.loads(os.getenv("CLARITY_ROLES","{}"))
key=os.getenv("HISTORY_KEY")
model_path=os.getenv("CLARITY_ENCODER")
lock=threading.Lock()
model=None

@app.middleware("http")
async def private(request,call_next):
    response=await call_next(request)
    response.headers["Cache-Control"]="no-store"
    response.headers["X-Frame-Options"]="DENY"
    return response

@app.get("/")
def portal():
    return FileResponse(home/"portal.html")

@app.get("/config")
def config():
    return {"client":client,"inference":bool(model_path)}

def identity(authorization:str=Header(default="")):
    if not client or not key:
        raise HTTPException(503,"Service not configured")
    if not authorization.startswith("Bearer "):
        raise HTTPException(401,"Sign in")
    try:
        claims=id_token.verify_oauth2_token(authorization[7:],Request(),client)
        sub=claims["sub"]
    except (ValueError,KeyError):
        raise HTTPException(401,"Invalid token")
    role=roles.get(sub)
    if role not in ("student","teacher","administrator"):
        raise HTTPException(403,"Ask your administrator for enrolment")
    return sub,role

@contextmanager
def db():
    con=sqlite3.connect(db_path)
    try:
        with con:
            con.execute("CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT, created INTEGER, record BLOB)")
            yield con
    finally:
        con.close()

class Snapshot(BaseModel):
    content:str=Field(min_length=1,max_length=500000)

@app.get("/history")
def history(user=Depends(identity)):
    with db() as c:
        rows=c.execute("SELECT id,created FROM history WHERE owner=? ORDER BY id DESC",(user[0],)).fetchall()
    return {"role":user[1],"items":rows}

@app.post("/history")
def save(item:Snapshot,user=Depends(identity)):
    payload=Fernet(key).encrypt(json.dumps([user[0],item.content]).encode())
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        if c.execute("SELECT count(*) FROM history WHERE owner=?",(user[0],)).fetchone()[0]>=100:
            raise HTTPException(409,"Delete a snapshot first")
        return {"id":c.execute("INSERT INTO history(owner,created,record) VALUES(?,?,?)",(user[0],int(time.time()),payload)).lastrowid}

@app.get("/history/{item}")
def read(item:int,user=Depends(identity)):
    with db() as c:
        row=c.execute("SELECT record FROM history WHERE owner=? AND id=?",(user[0],item)).fetchone()
    if not row: raise HTTPException(404)
    owner,content=json.loads(Fernet(key).decrypt(row[0]))
    if owner!=user[0]: raise HTTPException(404)
    return {"content":content}

@app.delete("/history/{item}")
def remove(item:int,user=Depends(identity)):
    with db() as c:
        if not c.execute("DELETE FROM history WHERE owner=? AND id=?",(user[0],item)).rowcount:
            raise HTTPException(404)
    return {"removed":True}

@app.get("/usage")
def usage(user=Depends(identity)):
    if user[1]!="administrator": raise HTTPException(403)
    with db() as c:
        return {"snapshots":c.execute("SELECT count(*) FROM history").fetchone()[0]}

class Pair(BaseModel):
    draft:str=Field(min_length=1,max_length=4000)
    source:str=Field(min_length=1,max_length=4000)

@app.post("/compare")
def infer(pair:Pair,user=Depends(identity)):
    global model
    if not model_path: raise HTTPException(503,"No encoder configured")
    if not lock.acquire(False): raise HTTPException(429,"Busy")
    try:
        if model is None:
            from sentence_transformers import SentenceTransformer
            model=SentenceTransformer(model_path,local_files_only=True,trust_remote_code=False)
        a,b=model.encode([pair.draft,pair.source],normalize_embeddings=True)
        return {"cosine":float(a@b),"tokenLimit":model.max_seq_length}
    finally:
        lock.release()
