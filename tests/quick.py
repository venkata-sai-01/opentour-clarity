import os,threading,json,functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
class Files(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Files,directory='dist/public'))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=os.getenv('SITE','http://127.0.0.1:%s'%server.server_port)+'/quick.html'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu'],proxy={'server':os.environ['HTTPS_PROXY']} if os.getenv('SITE') and os.getenv('HTTPS_PROXY') else None)
    for width in [360,1280]:
        p=b.new_page(viewport={'width':width,'height':860},ignore_https_errors=bool(os.getenv('SITE')))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url)
        p.click('#demo')
        p.click('#check')
        assert p.is_hidden('#network') and 'Urban trees' in p.inner_text('#evidence mark')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        with p.expect_download() as dl:p.click('#save')
        assert json.loads(dl.value.path().read_text())['comparison']['matched']==8
        assert p.pdf().startswith(b'%PDF')
        p.uncheck('#private')
        p.click('#suggest')
        assert p.input_value('#query')
        p.route('**/api/research?*',lambda route:route.fulfill(json={'providers':[],'rows':[dict(name='Urban trees',text='Urban trees cool nearby streets by providing shade.',provider='Crossref',rights='Title only',url='https://doi.org/10.1234/test')]}))
        p.click('#search')
        p.get_by_text('Index on device').click()
        p.click('#library')
        p.get_by_text('Use for review').click()
        assert not p.is_visible('#report')
        p.click('#check')
        assert 'S1, S2' in p.inner_text('#evidence')
        p.click('#erase')
        p.check('#private')
        for code,s in [('te','ఇది ఒక చిన్న పరిశోధన పత్రం కోసం ఉదాహరణ'),('hi','यह एक शोध पत्र का उदाहरण है')]:
            p.select_option('#language',code)
            p.fill('#draft',s)
            p.fill('#ref',s)
            p.click('#check')
            assert '100.0%' in p.inner_text('#summary')
        assert not errors,errors
        if not os.getenv('SITE'):
            p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
            p.reload()
            p.context.set_offline(True)
            p.reload()
            p.click('#demo')
            p.click('#check')
            assert p.is_visible('#report')
        print(width,'quick review, PDF, downloads, index, Indic checks passed',flush=True)
        p.close()
    b.close()
