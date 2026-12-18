"""Offline browser regression for hosted source review and image-only PDFs."""
import os, threading, tempfile
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
class Static(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw): super().__init__(*args,directory='dist/public',**kw)
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Static)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME_PATH'))
    p=b.new_page(viewport={'width':390,'height':810})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda e:print(e.text[:220]) if e.type=='error' else None)
    p.goto('http://127.0.0.1:%s/'%server.server_port)
    p.select_option('#demoLang','thousand');p.click('#example')
    assert p.inner_text('#score')=='25.0%',p.inner_text('#score')
    p.click('#printInfo summary')
    p.wait_for_selector('#printRows li')
    print(p.inner_text('#printRows')[:300])
    p.click('[data-view="downloads"]')
    with p.expect_download() as d:p.click('#htmlReport')
    assert '<mark>' in d.value.path().read_text()
    p.click('[data-view="workspace"]')
    p.click('#removeRefs')
    sample='Artificial intelligence is transforming the future of education.'
    p.fill('#s',sample)
    p.fill('#keywords','test search')
    def intercept(route):
        assert route.request.url.endswith('?q=test%20search')
        route.fulfill(json={'providers':[{'provider':'Example','status':'ok','count':1}],
            'rows':[{'provider':'Example','name':'A <b>demo</b>','text':sample,'url':'https://example.org','rights':'Test only'}]})
    p.route('**/api/research?*',intercept)
    p.click('#autoResearch')
    p.wait_for_function("document.getElementById('score').textContent==='100.0%'")
    p.wait_for_selector('#printRows li')
    assert len(p.query_selector_all('#printRows li'))==5
    assert 'LSH candidate' in p.inner_text('#printRows')
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.click('[data-view="workspace"]')
    p.on('dialog',lambda d:d.accept())
    p.click('#savedPanel summary');p.click('#saveTitles')
    p.wait_for_selector('#shelfRows a')
    p.reload();p.click('#savedPanel summary');p.wait_for_selector('#shelfRows a')
    p.click('#shelfRows button')
    assert 'Saved title only' in p.inner_text('#fileList')
    p.click('#clearTitles')
    p.wait_for_selector('#shelfRows a',state='detached')
    im=Image.new('RGB',(1500,550),'white')
    ImageDraw.Draw(im).text((65,120),'Original research in education',font=ImageFont.truetype('DejaVuSans.ttf',76),fill='black')
    path=Path(tmp)/'image.pdf'
    im.save(path,'PDF',resolution=160.0)
    p.check('#ocr')
    p.set_input_files('#sf',path)
    p.wait_for_function("!document.getElementById('sf').disabled")
    print(p.inner_text('#draftStatus'),p.input_value('#s'),errors)
    assert 'research in education' in p.input_value('#s').lower() and not errors
    b.close()
server.shutdown()
