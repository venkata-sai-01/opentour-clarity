"""No model downloads or infrastructure needed. Tests use only synthetic data."""
from io import BytesIO
from unittest.mock import patch
from pathlib import Path
import os,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
os.environ.update(CORPUS_TOKEN='x'*40,REDIS_URL='redis://localhost:6379/0')
from corpus import service as s
from corpus.documents import compare,extract,render
from fastapi.testclient import TestClient
from docx import Document
from PIL import Image,ImageFont,ImageDraw
import yaml

w=['token'+str(i) for i in range(1000)]
seq=lambda a,b:' '.join(w[a:b])
refs=[('A',seq(0,120)),('B',seq(200,280)),('C',seq(400,450)),('<overlap>',seq(230,260))]
result=compare(seq(0,1000),refs)
assert result['score']==25 and result['matched']==250
assert '&lt;overlap&gt;' in render(result,'html')
pdf=render(result,'pdf')
assert '250 of 1000' in extract('proof.pdf',pdf)['text']
doc=Document()
doc.add_paragraph('Publications')
doc.add_table(1,1).cell(0,0).text='Reference'
raw=BytesIO();doc.save(raw)
assert 'Reference' in extract('paper.docx',raw.getvalue())['text']
scan=Image.new('RGB',(1500,500),'white')
ImageDraw.Draw(scan).text((60,180),'Original research in education',fill='black',font=ImageFont.truetype('DejaVuSans.ttf',68))
raw=BytesIO();scan.save(raw,'PDF',resolution=180.0)
assert 'education' in extract('paper.pdf',raw.getvalue(),True)['text']
client=TestClient(s.app)
assert client.get('/status').status_code==401
client.headers['Authorization']='Bearer '+s.TOKEN
assert client.post('/documents',json={'documents':[dict(title='A',body='private',rights='student-consent')]}).status_code==422
assert client.post('/extract',files={'file':('proof.pdf',pdf)}).status_code==200
with patch.object(s,'retrieve',return_value=[dict(name=t,text=v,url='') for t,v in refs]):
    for fmt in ['html','pdf','json']:
        r=client.post('/report?fmt='+fmt,json={'q':'education','text':seq(0,1000)})
        assert r.status_code==200
        if fmt=='json':assert r.json()['score']==25
with open('corpus/compose.yaml') as f:assert len(yaml.safe_load(f)['services'])==6
print('Private API authentication, consent, extraction, OCR, score, HTML and PDF passed with retrieval stubbed')
