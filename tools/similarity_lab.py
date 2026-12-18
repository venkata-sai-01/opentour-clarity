"""Similarity Lab | Independent, local demonstration for Python 3.10+

Windows quick start
    py similarity_lab.py
    py -m pip install pypdf python-docx
    py similarity_lab.py draft.docx lecture.pdf notes.txt -o review.html

With no files the script creates a sample report. Otherwise the first file
is the submission and each remaining file is a reference. Open the resulting
HTML in a browser. No server, internet search, file upload or API key is used.
Keep reports private because they contain the submission and reference names.
Use trusted files only. This is a small local exercise, not an upload service.

Public behavior and implementation choices
  1. Turnitin documents separate submission processing and report generation.
     Here read_text and analyze run sequentially on your computer.
  2. Turnitin compares against configured collections. Here you choose the
     references. A sliding index of four consecutive normalized words finds
     exact runs. This is our algorithm, not a claim about Turnitin's code.
  3. The browser retains individual source spans. On every filter change it
     marks each covered submission word only once, including overlaps.
     The denominator stays fixed at the entire submission's word count.
  4. Straight and curly double quotes, and a final section starting with
     References, Bibliography or Works Cited, are recognized heuristically.
     Filtered words break a run before the minimum length is applied.
     Source counts can overlap. Human review is needed to assess attribution.

Limits: no OCR, citation classification, AI detection or semantic matching.
PDF reading order can vary. DOCX uses main paragraphs, excluding tables,
headers and footnotes. Repeated phrases may increase processing time.
No access to Turnitin's private repositories or proprietary scoring engine.

Official documentation
https://developers.turnitin.com/turnitin-core-api/migrating-from-ephorus-api
https://guides.turnitin.com/hc/en-us/articles/24194876779661
https://guides.turnitin.com/hc/en-us/articles/27396134275597
https://guides.turnitin.com/hc/en-us/articles/30873604490381
"""
import argparse
from collections import defaultdict
import html
import json
from pathlib import Path
import re
import unicodedata

SEED = 4
WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)*")
EXCLUSIONS = re.compile(r'“[^”]*”|"[^"]*"')
END = re.compile(r"(?im)^[ \t]*(?:references|bibliography|works cited)[ :\t]*\r?$")


def read_text(path):
    ext = path.suffix.lower()
    if ext == ".txt":
        data = path.read_text(encoding="utf-8-sig")
    elif ext == ".docx":
        from docx import Document
        data = "\n".join(p.text for p in Document(path).paragraphs)
    elif ext == ".pdf":
        from pypdf import PdfReader
        pdf = PdfReader(path)
        if pdf.is_encrypted:
            raise ValueError(f"Unlock {path.name} before reading.")
        data = "\n".join(p.extract_text() or "" for p in pdf.pages)
    else:
        raise ValueError(f"Use .pdf, .docx or UTF-8 .txt for {path.name}.")
    if not WORD.search(data):
        raise ValueError(f"No readable words in {path.name}. Scans need OCR first.")
    return data


def normalize(word):
    return unicodedata.normalize("NFKC", word).casefold().replace("’", "'")


def runs(draft, source):
    """Find maximal exact matches as half-open intervals in the draft."""
    index = defaultdict(list)
    for j in range(len(source) - SEED + 1):
        index[tuple(source[j:j+SEED])].append(j)
    for i in range(len(draft) - SEED + 1):
        best = 0
        for j in index.get(tuple(draft[i:i+SEED]), ()):
            # A match extending to the left is already covered by an earlier run.
            if i and j and draft[i-1] == source[j-1]:
                continue
            n = SEED
            while i+n < len(draft) and j+n < len(source) and draft[i+n] == source[j+n]:
                n += 1
            best = max(n, best)
            if best == len(draft)-i:
                break
        if best:
            yield [i, i+best]


def analyze(body, references):
    words = list(WORD.finditer(body))
    draft = [normalize(w.group()) for w in words]
    if len(draft) < SEED:
        raise ValueError("The draft needs at least four readable words.")
    quotes = iter(EXCLUSIONS.finditer(body))
    quote = next(quotes, None)
    bibliography = END.search(body)
    pieces = []
    previous = 0
    for word in words:
        while quote and quote.end() <= word.start():
            quote = next(quotes, None)
        flags = int(bool(quote and word.start() >= quote.start()))
        if bibliography and word.start() >= bibliography.start():
            flags |= 2
        pieces.append([body[previous:word.start()], word.group(), flags])
        previous = word.end()
    sources = []
    for name, raw in references:
        tokens = [normalize(w.group()) for w in WORD.finditer(raw)]
        sources.append([name, list(runs(draft, tokens))])
    return dict(words=pieces, tail=body[previous:], sources=sources)


DEMO = """A cooler walk across campus

I mapped the route from the library to the bus stop at noon. The shaded stretch felt cooler, even near the busy gate.

Trees reduce surface temperatures by blocking direct sunlight from reaching the pavement. I found the biggest difference beside the library. Our field notes add that “a shaded bench can make the wait more comfortable for commuters.”

Next week I will repeat the walk after sunset to compare the two routes.

References
Campus field notes on shade and pedestrian comfort in summer."""
REFS = [
    ("Campus field notes", "Trees reduce surface temperatures by blocking direct sunlight from reaching the pavement. Measure at noon. Campus field notes on shade and pedestrian comfort in summer."),
    ("Commute diary", "I noticed that a shaded bench can make the wait more comfortable for commuters."),
    ("Lecture notes", "By blocking direct sunlight from reaching the pavement, trees help keep streets cool.")
]

PAGE = """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Similarity Lab · Local review</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f4f1;color:#193337;font:16px/1.5 system-ui,sans-serif}
header,main,footer{max-width:1080px;margin:auto;padding:24px}header{display:flex;justify-content:space-between;align-items:center}
header b{font-size:20px;letter-spacing:-.7px}button{background:#154f49;color:white;padding:10px 16px;border:0;border-radius:8px;cursor:pointer}
main{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:22px;padding-top:0}
article,aside{background:white;border:1px solid #d7e1db;border-radius:16px;padding:26px;overflow-wrap:anywhere}
aside{align-self:start}h1{font-size:24px;line-height:1.2;margin:8px 0 24px}h2,small{font:700 12px system-ui;letter-spacing:1.2px;text-transform:uppercase;color:#456660}
#body{white-space:pre-wrap;font:18px/1.85 Georgia,serif}mark{background:#ffe7a0;color:inherit}mark.shared{background:#b1e7de}
#score{font:bold 52px system-ui;color:#10584e;letter-spacing:-2px}#counts,footer,p{font-size:14px;color:#48605e}
hr{border:0;border-top:1px solid #dde6e2;margin:20px 0}label{display:flex;align-items:center;gap:8px;margin:12px 0;font-size:14px;cursor:pointer}
input{accent-color:#10584e;width:17px;height:17px;flex:none}select{margin-left:auto;font:inherit;padding:4px}
label b{margin-left:auto;white-space:nowrap}footer{padding-top:0}#legend{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:18px;font-size:13px}
#legend mark{padding:2px 8px;border-radius:5px}
@media(max-width:760px){main{grid-template-columns:1fr}aside{grid-row:1}main,header,footer{padding:14px}article,aside{padding:18px}}
@media print{button{display:none}main{display:block}aside{margin-top:16px}mark{print-color-adjust:exact}body{background:white}}
</style>
<header><b>Similarity Lab</b><button onclick="window.print()">Print / Save PDF</button></header>
<main><article><small>Submission</small><h1>__TITLE__</h1>
<div id="legend"><mark>One source</mark><mark class="shared">Multiple sources</mark></div>
<div id="body"></div></article>
<aside><small>Text overlap</small><div id="score" aria-live="polite"></div><div id="counts"></div>
<hr><h2>Filters</h2>
<label>Minimum words<select id="minimum"><option>4</option><option>6</option><option selected>8</option><option>10</option><option>12</option><option>16</option></select></label>
<label><input type="checkbox" id="quotes">Exclude quotations</label>
<label><input type="checkbox" id="refs">Exclude reference list</label>
<hr><h2>Sources · matched words</h2><div id="sources"></div>
<p>Toggle a source to see its effect. A word shared by several sources counts once toward the overall score.</p></aside></main>
<footer>Only the listed references were compared. Highlights show exact word sequences after ignoring case and punctuation. Quote and reference filters are approximate. Review attribution before drawing conclusions.</footer>
<script>
const data=__DATA__, el=id=>document.getElementById(id);
const choices=data.sources.map(([name])=>{
 const label=document.createElement('label'), box=document.createElement('input'), count=document.createElement('b');
 box.type='checkbox';box.checked=true;label.append(box,document.createTextNode(name),count);
 el('sources').append(label);return {box,count};
});
function render(){
 const mask=(el('quotes').checked?1:0)|(el('refs').checked?2:0), min=Number(el('minimum').value);
 const hits=data.words.map(()=>[]);
 data.sources.forEach(([,spans],id)=>{
   const seen=new Set();
   for(const [a,b] of spans){
     let start=a;
     for(let i=a;i<=b;i++){
       if(i===b || (data.words[i][2]&mask)){
         if(i-start>=min)for(let k=start;k<i;k++)seen.add(k);
         start=i+1;
       }
     }
   }
   const {box,count}=choices[id];count.textContent=box.checked?seen.size:'Off';
   if(box.checked)for(const k of seen)hits[k].push(id);
 });
 const total=hits.filter(x=>x.length).length;
 el('score').textContent=choices.some(c=>c.box.checked)?(100*total/hits.length).toFixed(1)+'%':'—';
 el('counts').textContent=choices.some(c=>c.box.checked)?total+' of '+hits.length+' words matched':'Select a source to compare.';
 const result=document.createDocumentFragment();
 let last=null,prev='';
 data.words.forEach(([gap,text],i)=>{
   const key=hits[i].join(',');
   if(!last || key!==prev){
     result.append(gap); last=document.createElement(key?'mark':'span');
     if(key){last.title=hits[i].map(id=>data.sources[id][0]).join(' · ');if(hits[i].length>1)last.className='shared';}
     result.append(last);prev=key;gap='';
   }
   last.append(gap+text);
 });
 result.append(data.tail);el('body').replaceChildren(result);
}
document.addEventListener('change',render);render();
</script></html>"""


def main():
    parser = argparse.ArgumentParser(description="Compare a local draft with one or more references. Omit files for a demo.")
    parser.add_argument("files", nargs="*", type=Path)
    parser.add_argument("-o", "--output", type=Path, default=Path("similarity_report.html"))
    args = parser.parse_args()
    if len(args.files) == 1:
        parser.error("Add at least one reference file after the draft.")
    if args.output.suffix.lower() != ".html":
        parser.error("Choose an .html output filename.")
    if len({p.resolve() for p in args.files}) != len(args.files):
        parser.error("Use different files for the draft and references.")
    try:
        if args.files:
            draft, *refs = args.files
            title = draft.name
            data = analyze(read_text(draft), ((f.name, read_text(f)) for f in refs))
        else:
            title, data = "Campus walk · Sample report", analyze(DEMO, REFS)
        payload = json.dumps(data, ensure_ascii=True).replace("<", r"\u003c")
        page = PAGE.replace("__DATA__", payload).replace("__TITLE__", html.escape(title), 1)
        with args.output.open("x", encoding="utf-8") as target:
            target.write(page)
        print("Open", args.output.resolve())
    except FileExistsError:
        parser.error("Report already exists. Use -o another_name.html.")
    except ImportError:
        parser.error("Install readers with: py -m pip install pypdf python-docx")
    except Exception as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
