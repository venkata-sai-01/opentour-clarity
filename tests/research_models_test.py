import sys, json, tempfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"local"))
import research_models as rm
from research_data import convert,transform
from train_research import validate

expected={str(i) for a,b in [(18,35),(45,55),(66,75),(92,95),(206,220),(228,235)] for i in range(a,b+1)}
assert set(rm.MODELS)==expected and len(expected)==66
assert {k for k,m in rm.MODELS.items() if m.get("browser")}==set("18 19 22 27 28 29 33 45 48 52 53 54 55 67 68 69 70 71 72 73 75 92 93 94 95 210 218 219 230 232".split())
for k,m in rm.MODELS.items():
    assert k=="66" or len(m["revision"])==40
    if "browser" in m:
        assert len(m["browser"][1])==40
with patch.dict("os.environ",{"CLARITY_REVIEWED_CODE":""}):
    for bad in [lambda:rm.spec("27"),lambda:rm.spec("other"),lambda:rm.revise("92","hello"),
                lambda:rm.revise("230","x"*901),lambda:rm.run("92","a",None)]:
        try:
            bad()
            raise AssertionError("Invalid request accepted")
        except ValueError:
            pass
with patch.object(rm,"generate",return_value="Edited.") as generate:
    for k,m in rm.MODELS.items():
        if m["task"]=="edit":
            assert rm.revise(k,"Draft.")=="Edited."
            generate.assert_called_with(k,"Draft.")
examples=[dict(text="text "*90+str(i),group=str(i),lang="en",label=i%2,split="train" if i<40 else "test") for i in range(80)]
assert len(validate(examples,"en")[0])==40
examples[-1]["group"]="0"
try:
    validate(examples,"en")
    raise AssertionError("Group leakage accepted")
except ValueError:
    pass
assert convert("jfleg",dict(sentence="a",corrections=["A"]))["references"]==["A"]
assert convert("scifact",dict(claim="?",evidence={"12":[]}))["evidence"]=={"12":[]}
assert convert("scifact",dict(title="t",abstract=["First.","Second."]))["body"]=="First. Second."
assert convert("fever",dict(claim="x",label="REFUTES"))["label"]=="REFUTES"
assert "body" not in convert("fever",dict(claim="x"))
assert convert("fever",dict(id="doc",text="evidence"))["body"]=="evidence"
assert convert("s2orc",dict(corpusid=1,content=dict(text="study")))["body"]=="study"
with tempfile.TemporaryDirectory() as d:
    src=Path(d)/"in.jsonl"
    out=Path(d)/"out.json"
    src.write_text((json.dumps(dict(id="1",title="A",abstract="paper"))+"\n")*2)
    transform("arxiv",src,out,1)
    assert [r["url"] for r in json.loads(out.read_text())]==["https://arxiv.org/abs/1"]
print("66 registry entries, dataset formats, training boundaries and routing passed")

from weights import files_for
from types import SimpleNamespace
files=[SimpleNamespace(rfilename=f,size=100) for f in
       ("model.safetensors","pytorch_model.bin","onnx/model.onnx","config.json","tf_model.h5")]
assert files_for(files)==[("model.safetensors",100),("config.json",100)]
assert sum(bool(m.get("weightMB")) for m in rm.MODELS.values())==43

import os
import compute
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
import notebook as nb
catalog=[k for k,m in rm.MODELS.items() if m.get('weightMB') or k=='66']
assert len(catalog)==44
assert sum(not rm.MODELS[k].get('browser') for k in catalog)==36
for k in catalog:
    if k!='66':
        assert compute.estimate(k,'cpu')>1
    with patch.object(compute,'check'), patch.object(rm,'run',return_value={'test':True}) as runner:
        result=compute.execute(k,compute.sample(k),compute.SOURCES.get(k))
        assert result['test'] and runner.call_count==1
for args in [('25','one'),('25','a\n---\n'),('231','a'*901),('73','a'),('no','a')]:
    try:
        compute.execute(*args)
        raise AssertionError('invalid input accepted')
    except ValueError:
        pass
with patch.dict(os.environ,{'CLARITY_DEVICE':'cpu','CLARITY_4BIT':'0'}),patch.object(compute,'check'),patch.object(rm,'run',side_effect=RuntimeError):
    try:
        compute.execute('228','Test',mode='4bit')
    except RuntimeError:
        pass
    assert os.environ['CLARITY_DEVICE']=='cpu' and os.environ['CLARITY_4BIT']=='0'
assert compute.estimate('228','4bit')<compute.estimate('228','cuda')
portable=json.loads((rm.ROOT/'Clarity.ipynb').read_text('utf8'))
assert portable==nb.build()
for cell in portable['cells']:
    if cell['cell_type']=='code':
        compile(''.join(cell['source']),'Clarity.ipynb','exec')
print('44 Python model routes, input guards, cleanup and portable notebook passed')

# No torch install, internet or GPU is required to test the guardrails.
fake_cpu=SimpleNamespace(cuda=SimpleNamespace(is_available=lambda:False))
fake_stats=SimpleNamespace(virtual_memory=lambda:SimpleNamespace(available=2000000000))
with patch.dict(sys.modules,{'torch':fake_cpu,'psutil':fake_stats}),patch.dict(os.environ,{'CLARITY_MODELS':''}):
    for key,mode,reason in [('228','cpu','memory'),('25','cuda','CUDA'),('25','4bit','4bit')]:
        try:
            compute.check(key,mode)
            raise AssertionError('incompatible device accepted')
        except ValueError as e:
            assert reason in str(e)

assert rm.MODELS['30']['runtime']=='onnx' and not rm.MODELS['30'].get('customCode')
assert set(compute.LARGE).issubset(catalog)
