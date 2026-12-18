import sys, json, tempfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"local"))
import research_models as rm
from research_data import convert,transform
from train_research import validate

expected={str(i) for a,b in [(18,35),(45,55),(66,75),(92,95),(206,220),(228,235)] for i in range(a,b+1)}
assert set(rm.MODELS)==expected and len(expected)==66
assert {k for k,m in rm.MODELS.items() if m.get("browser")}==set("18 19 22 27 28 29 33 45 52 53 54 70 71 75 92 93 94 95 210 219 230 232".split())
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
