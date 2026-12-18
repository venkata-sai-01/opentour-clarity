"""Exercise real ONNX inference, live edits and reset. Run after npm run build.
Build with BUNDLE_TMR=1 to serve verified weights without an external request.
"""
import os,threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit

sample="""During the first week of our project, I sat near the library door and counted the students who arrived by bicycle. I missed a few whenever the bus pulled in, so on Thursday I moved across the road. This gave me a better view of the cycle racks but made the far gate harder to see. We compared our notes at lunch and agreed to count that gate separately the following morning. I used the last page of my notebook to draw the route and mark each entrance."""
class Files(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory="dist/public",**kw)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Files)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH'))
    p=b.new_page(viewport={'width':390,'height':840})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda msg:print(msg.type,msg.text[:180]) if msg.type=='error' else None)
    model_requests=[]
    p.context.on('request',lambda r:model_requests.append(urlsplit(r.url).netloc) if '.onnx' in r.url else None)
    p.goto(os.getenv('CLARITY_URL','http://127.0.0.1:%s/'%server.server_port))
    p.click('#liveBox summary');p.check('#quickAI')
    p.fill('#s','short sample')
    assert 'more characters' in p.inner_text('#aiNow')
    def result():
        p.wait_for_function("""/mean signal|unavailable|could not|error|failed|unexpected/i.test(document.getElementById("aiNow").textContent)""",timeout=165000)
        value=p.inner_text('#aiNow')
        print(value,flush=True)
        assert 'TMR RoBERTa' in value,value
        score=float(p.inner_text('#writingValue').split()[0])
        assert 0<=score<=1
    p.fill('#s',sample);result()
    p.fill('#s',sample+' '+sample)
    assert p.is_hidden('#writingMeter')
    result()
    p.click('#seeSignal');p.wait_for_selector('#writingMeter')
    assert p.locator('#segments li').count()==2
    assert model_requests and all(host==urlsplit(p.url).netloc for host in model_requests),model_requests
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.click('[data-view="workspace"]')
    p.fill('#s','Only a few words')
    assert p.is_hidden('#writingMeter') and not p.locator('#segments li').count()
    p.click('#stopLive')
    assert not p.is_checked('#quickAI') and not errors,errors
    b.close()
server.shutdown()
