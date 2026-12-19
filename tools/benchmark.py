"""Reproduce the lexical baseline on human-scored English STS-B development pairs."""
import csv,hashlib,io,json,subprocess,sys,urllib.request
from pathlib import Path
url='https://raw.githubusercontent.com/PhilipMay/stsb-multi-mt/master/data/stsb-en-dev.csv'
data=Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urllib.request.urlopen(url,timeout=30).read()
if hashlib.sha256(data).hexdigest()!='d29586e96558c4eb52cf5ea5d14e9c24d3bf0e44f111b017caba43a5adc33226':
    raise ValueError('Dataset changed. Review the version before comparing results.')
rows=list(csv.reader(io.StringIO(data.decode())))
js="""const {compare}=require('./checker');
const pairs=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(pairs.map(([a,b])=>compare(a,[b],3).sources[0].vocabulary)))"""
scores=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(rows).encode()))
def rank(values):
    order=sorted(range(len(values)),key=values.__getitem__)
    ranks=[0]*len(values)
    i=0
    while i<len(order):
        j=i+1
        while j<len(order) and values[order[i]]==values[order[j]]:j+=1
        for k in order[i:j]:ranks[k]=(i+j-1)/2
        i=j
    return ranks
from statistics import correlation
print('English STS-B development pairs',len(rows),'Spearman',round(correlation(rank(scores),rank([float(r[2]) for r in rows])),4))
