from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED
root=Path(__file__).resolve().parents[1]
out=root/'dist'/'coach'
out.mkdir(parents=True,exist_ok=True)
files=['paper-review.js','evidence.js','evidence-ui.js','models-ui.js','research-models.json','index.html','checker.js','writing.js','metric.js','style.css','languages.js','app.js','coach.js','review.js','workspace.js','discovery.js','interface.js','desk.js','research.js','fingerprints.js','imports.js','compare-worker.js','studio.css']
for f in files:
    copyfile(root/f,out/f)
for f in ['manifest.json','background.js','panel.js']:
    copyfile(root/'extension'/f,out/f)
    files.append(f)
page=out/'index.html'
page.write_text(page.read_text(encoding='utf8').replace('</body>','<script src="panel.js"></script></body>'),encoding='utf8')
for name in ['pdf.min.mjs','pdf.worker.min.mjs','LICENSE']:
    path=Path('vendor')/name
    if (root/path).exists():
        (out/'vendor').mkdir(exist_ok=True)
        copyfile(root/path,out/path)
        files.append(str(path))
with ZipFile(out.parent/'coach.zip','w',ZIP_DEFLATED) as bundle:
    for f in files:
        bundle.write(out/f,f)
