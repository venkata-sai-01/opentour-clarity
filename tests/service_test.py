import tempfile,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from service import server as s
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory() as folder:
    s.db_path=Path(folder)/"test.db"
    s.client="test"
    s.key=s.Fernet.generate_key()
    c=TestClient(s.app)
    assert c.get("/history").status_code==401
    user=['a','student']
    s.app.dependency_overrides[s.identity]=lambda:user
    assert c.post('/history',json={"content":"Private phrase"}).json()['id']==1
    assert b"Private phrase" not in s.db_path.read_bytes()
    assert c.get('/history/1').json()['content']=="Private phrase"
    assert c.get('/usage').status_code==403
    user[:]=['b','administrator']
    assert c.get('/usage').json()['snapshots']==1
    assert c.get('/history/1').status_code==404
    assert c.delete('/history/1').status_code==404
    assert not c.get('/history').json()['items']
    user[:]=['a','student']
    assert c.delete('/history/1').status_code==200
    assert c.post('/compare',json=dict(draft="short",source="example")).status_code==503
    print("Snapshot isolation, deletion, access rules and unavailable model passed")
