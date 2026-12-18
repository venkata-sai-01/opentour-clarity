"""Generate the portable notebook from the same Python files as the local service."""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]


def build():
    cells=[]
    def add(kind, source):
        cell=dict(cell_type=kind,metadata={},source=source.splitlines(keepends=True))
        if kind=='code':
            cell.update(outputs=[],execution_count=None)
        cells.append(cell)

    models=json.loads((ROOT/'research-models.json').read_text('utf8'))
    rows=[m for m in models if m.get('weightMB') or m['id']==66]
    choices=[str(m['id'])+' '+m['name'] for m in rows]
    add('markdown',"""# OpenTour Clarity · One model at a time
Run in a fresh Jupyter or Colab session. **Start with CPU and ID 25** for a two-sentence example. Review the publisher terms before running. Use the setup cell, check your device, then run the example. A cloud runtime will receive text you enter. Avoid confidential material and never paste passwords or tokens into cells.

Large downloads and slow inference are possible. GPU availability depends on your runtime. Gated models, special libraries and reviewed custom code require [additional setup](https://github.com/venkata-sai-01/opentour-clarity/blob/main/docs/COMPUTE.md). The examples test inference only. They cannot establish plagiarism or authorship.""")
    add('code','''#@title 1. Install dependencies in the current runtime
import subprocess, sys
packages = ["torch>=2.6,<3", "transformers==4.57.6", "sentence-transformers>=5.1,<6",
            "sentencepiece>=0.2,<1", "sacremoses>=0.1,<1", "protobuf>=5,<8",
            "safetensors>=0.5,<1", "psutil>=5.9,<8", "onnxruntime>=1.22,<2"]
subprocess.run([sys.executable,"-m","pip","install","-q",*packages], check=True)
''')
    add('markdown','## Runner source\nThe next cell writes the bundled source into a temporary directory. There are no weights or papers in the notebook.')
    files=['local/compute.py','local/research_models.py','local/model_paths.py']
    setup='''#@title 2. Prepare the isolated runner
import json, tempfile, subprocess, sys
from pathlib import Path
session = tempfile.TemporaryDirectory()
root = Path(session.name)
(root / "local").mkdir()
'''
    for name in files:
        source=(ROOT/name).read_text('utf8')
        assert "'''" not in source
        setup+=f"""(root / "{name}").write_text(r'''{source}''', encoding="utf8")\n"""
    setup+="models = json.loads(r'''"+json.dumps(rows,ensure_ascii=False,indent=2)+"''')\n"
    setup+='''(root / "research-models.json").write_text(json.dumps(models), encoding="utf8")
print(len(models), "model entries available for selection")
'''
    add('code',setup)
    add('code','''#@title 3. Choose a model and check this runtime
selection = "25 Contriever" #@param '''+json.dumps(choices,ensure_ascii=False)+'''
mode = "cpu" #@param ["cpu", "cuda", "4bit"]
ready = False
key = selection.split()[0]
model = next(m for m in models if str(m["id"]) == key)
print(model["repo"], model["license"], model.get("weightMB","variable"), "MB of weights")
print("https://huggingface.co/"+model["repo"] if key!="66" else "https://github.com/facebookresearch/LASER")
if mode=="4bit":
    subprocess.run([sys.executable,"-m","pip","install","-q","accelerate>=1.6,<2","bitsandbytes>=0.46,<1"],check=True)
command = [sys.executable, str(root/"local"/"compute.py"), key, "--mode", mode]
def launch(args, text=None):
    result = subprocess.run(args,input=text,capture_output=True,text=True)
    if result.returncode:
        raise RuntimeError(result.stderr.strip().splitlines()[-1] if result.stderr.strip() else "Runner stopped. Check memory.")
    return result.stdout.strip()
print(launch(command+["--check"]))
ready = True
''')
    add('markdown',"""## Run inference
Running the next cell downloads the selected checkpoint if needed. Start with the built-in example. To use another passage set **use_example** to false. For comparisons fill both passages. Translation defaults to Spanish except IndicTrans2, which defaults to Hindi. Use the language code your model expects. Generated edits require human review.""")
    add('code','''#@title 4. Run the selected checkpoint
use_example = True #@param {type:"boolean"}
passage = "" #@param {type:"string"}
comparison = "" #@param {type:"string"}
source_code = "" #@param {type:"string"}
if not ready:
    raise RuntimeError("Run the resource check first.")
args = command.copy()
text = None
if not use_example:
    args.append("--stdin")
    text = passage.strip()
    if model["task"] in ("embed","laser"):
        text += "\\n---\\n" + comparison.strip()
    if model["task"]=="translate" and source_code:
        args.extend(["--source",source_code.strip()])
print(launch(args,text))
''')
    return dict(nbformat=4,nbformat_minor=0,cells=cells,
                metadata=dict(kernelspec=dict(display_name='Python 3',name='python3',language='python'),
                              colab=dict(name='Clarity.ipynb')))


if __name__=='__main__':
    (ROOT/'Clarity.ipynb').write_text(json.dumps(build(),ensure_ascii=False,indent=1)+'\n','utf8')
