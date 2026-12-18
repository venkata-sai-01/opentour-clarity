"""Stream batches of bibliographic titles, without abstracts or student data."""
import argparse
import json
import os
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def request(url, payload=None):
    headers={'User-Agent':'OpenTourClarity/1.0 (https://github.com/venkata-sai-01/opentour-clarity)'}
    if payload is not None:
        headers.update(Authorization='Bearer '+os.environ['CORPUS_TOKEN'])
        headers['Content-Type']='application/json'
    req=Request(url,headers=headers,data=json.dumps(payload).encode() if payload is not None else None)
    with urlopen(req,timeout=45) as res:
        return json.load(res)


def pages(query, count):
    cursor='*'
    for _ in range(count):
        params={'search':query,'filter':'is_oa:true','select':'id,title,doi','per-page':50,'cursor':cursor}
        if os.getenv('OPENALEX_API_KEY'):
            params['api_key']=os.environ['OPENALEX_API_KEY']
        data=request('https://api.openalex.org/works?'+urlencode(params))
        yield [(x['title'],x.get('doi') or x['id']) for x in data['results'] if x.get('title')]
        cursor=data['meta'].get('next_cursor')
        if not cursor:
            break
        time.sleep(1)


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('topic')
    ap.add_argument('--pages',type=int,default=1)
    ap.add_argument('--all-providers',action='store_true',help='Use one hosted search instead of OpenAlex cursor pages')
    ap.add_argument('--confirm-rights',action='store_true',required=True)
    args=ap.parse_args()
    if args.all_providers:
        result=request('https://opentour-clarity.vercel.app/api/research?'+urlencode({'q':args.topic}))
        print(result['providers'])
        batches=[[(r['name'],r['url']) for r in result['rows'] if r['provider']!='Web']]
    else:
        batches=pages(args.topic,args.pages)
    for records in batches:
        docs=[dict(title=t[:500],body=t[:500],url=u,rights='metadata',permission_confirmed=True)
              for t,u in records if t.strip() and u.startswith('https://') and len(u)<=1500]
        if docs:
            result=request('http://127.0.0.1:8090/documents',{'documents':docs})
            print(len(result['ids']),'records submitted')


if __name__=='__main__':
    main()
