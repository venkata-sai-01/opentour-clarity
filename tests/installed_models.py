"""Optional real inference checks. Set CLARITY_MODELS for preinstalled files."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'local'))
import retrieval, server
import numpy as np

name=sys.argv[1]
if name=='writing':
    result=server.baseline('We recorded the temperature in the street at noon. The trees cast shade over the pavement. '*6,'en',False)
    assert result['assessed'] and all(0<=s['score']<=1 for s in result['sentences'])
    print('Historical writing classifier checked',result['assessed'],'characters')
elif name=='rank':
    values=retrieval.cross([('Shade trees','Trees shade the street.'),('Shade trees','Railway station')])
    assert len(values)==2 and all(0<=x<=1 for x in values)
    print('Reranker computed two pair scores',values)
else:
    result=retrieval.retrieve(None,dict(model=name,text='Trees provide shade for pedestrians.',
        refs=[dict(text='Trees provide shade for pedestrians.'),dict(text='Two clocks tick in the hall.')]))
    assert len(result['rows'])==2 and all(np.isfinite(r['cosine']) for r in result['rows'])
    assert result['rows'][0]['source'].startswith('Trees')
    print(name,'retrieved the identical passage first')
