"""Phone and desktop PDF-to-PDF revision tests using invented content."""
from pathlib import Path
from tempfile import TemporaryDirectory
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from reportlab.pdfgen import canvas
from pypdf import PdfReader
from docx import Document
import os,json

class Static(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Static,directory='dist/public'))
Thread(target=srv.serve_forever,daemon=True).start()
site=os.getenv('SITE','http://127.0.0.1:%d'%srv.server_port)
with TemporaryDirectory() as tmp,sync_playwright() as pw:
    root=Path(tmp)
    original='We make use of sensors in order to collect measurements.'
    revised='We use sensors to collect measurements.'
    content=['Monitoring urban trees','Abstract',original,'We make use of sensors [1].','The result was 42.5% (Lee, 2020).','E = mc2','"We make use of sensors."','Table 1. We make use of readings.','References','[1] We make use of sensors in order to test.']
    pdf=root/'paper.pdf'
    c=canvas.Canvas(str(pdf))
    for i,line in enumerate(content):c.drawString(60,760-24*i,line)
    c.circle(75,300,20,fill=1)
    c.showPage();c.drawString(60,720,'Appendix A');c.save()
    doc=Document()
    for i,line in enumerate(content):
        if i==2:doc.add_table(1,1).cell(0,0).text='We make use of table readings.'
        doc.add_paragraph(line)
    doc.save(root/'paper.docx')
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu'],proxy={'server':os.environ['HTTPS_PROXY']} if os.getenv('SITE') and os.getenv('HTTPS_PROXY') else None)
    for width,ext in [(360,'pdf'),(1280,'docx')]:
        p=b.new_page(viewport={'width':width,'height':880},ignore_https_errors=bool(os.getenv('SITE')))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(45000)
        p.goto(site+'/quick.html',wait_until='domcontentloaded')
        p.set_input_files('#paperFile',root/('paper.'+ext))
        expect(p.locator('#readNote')).to_contain_text('Verify extraction')
        p.fill('#ref',original)
        p.click('#check')
        p.click('#goEdit')
        assert p.locator('#changes article').count()==1,(p.inner_text('#changes'),errors)
        p.click('#approve');p.click('#reject');p.click('#recheck')

        assert original in p.text_content('#finalText')
        p.click('#approve');p.click('#recheck')
        assert revised in p.text_content('#finalText')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def save(button):
            try:
                with p.expect_download(timeout=18000) as dl:p.click('#'+button)
            except Exception:
                print('Download error',p.inner_text('#exportState'),errors);raise
            return dl.value.path()
        data=json.loads(save('getReport').read_text())
        assert data['original']['comparison']['score']>data['revised']['comparison']['score']
        assert len(data['edits'])==1
        for variant in ['single','ieee','springer','acm','elsevier']:
            p.select_option('#format',variant)
            p.wait_for_timeout(1100)  # Allow Chromium to reset its burst download limit.
            result=PdfReader(save('getPDF'))
            text=' '.join(' '.join(pg.extract_text() for pg in result.pages).split())
            assert revised in text and all(x in text for x in content[3:]),text
            saved=Document(save('getWord'))
            assert revised in [para.text for para in saved.paragraphs]
            assert revised in save('getTex').read_text()
        if ext=='pdf':
            layout=PdfReader(save('layoutPDF'))
            assert len(layout.pages)==2 and revised in layout.pages[0].extract_text()
            assert 'Appendix A' in layout.pages[1].extract_text()
            assert len(layout.pages[0].images)>=1
        else:assert 'We make use of table readings.' in data['revised']['text']
        p.get_by_text('Use a private model on your computer').click()
        job=json.loads(save('sendJob').read_text())
        for row in job['sentences']:
            assert '[1]' not in row['before']
            row['after']=revised if row['before']==original else row['before']+' 999'
        p.set_input_files('#loadJob',dict(name='edits.json',mimeType='application/json',buffer=json.dumps(job).encode()))
        expect(p.locator('#changes article')).to_have_count(1)
        expect(p.locator('#changes ins')).to_have_text(revised)
        # A worker that completes normally must retain its result status.
        p.uncheck('#private')
        p.evaluate("""()=>{window.Worker=class {
            postMessage({text}) { queueMicrotask(()=>this.onmessage({data:{result:{text}}})) }
            terminate() {}
        }}""")
        p.select_option('#method','54')
        p.click('#rewrite')
        expect(p.locator('#editStatus')).to_contain_text('Rule-based alternatives for unchanged model output · 1')
        p.evaluate("""()=>{window.Worker=class {
            postMessage() { queueMicrotask(()=>this.onmessage({data:{error:'Test error'}})) }
            terminate() {}
        }}""")
        p.click('#rewrite')
        expect(p.locator('#editStatus')).to_contain_text('Test error')
        p.select_option('#method','rules')
        p.fill('#draft','New text')
        assert p.is_hidden('#finished') and not errors,errors
        if width==360:
            p.click('#historyPanel summary')
            p.fill('#historyKey','disposable version key')
            p.click('#saveVersion')
            expect(p.locator('#historyNote')).to_contain_text('saved on this device')
            p.fill('#draft','Another sentence here.')
            p.click('#diffVersion')
            expect(p.locator('#versionDiff del')).to_have_text('New text')
            p.once('dialog',lambda d:d.accept())
            p.click('#restoreVersion')
            expect(p.locator('#draft')).to_have_value('New text')
            p.once('dialog',lambda d:d.accept())
            p.click('#removeVersion')
            expect(p.locator('#versions option')).to_have_count(0)
            for code,s,expected in [('te','ఈ పరిశోధన యొక్క ఉద్దేశ్యం పరీక్ష చేయడం.','ఈ పరిశోధన ఉద్దేశ్యం'),('hi','वर्तमान समय में हम काम करते हैं।','वर्तमान में हम')]:
                p.select_option('#language',code)
                p.fill('#draft',s)
                p.click('#check');p.click('#goEdit')
                expect(p.locator('#changes ins')).to_contain_text(expected)
                expect(p.locator('#editMeter')).to_have_js_property('value',1)
        p.goto(site+'/vault.html')
        raw=root/('paper.'+ext)
        p.set_input_files('#file',raw)
        p.fill('#phrase','local synthetic test 000')
        with p.expect_download() as backup:p.click('#protect')
        assert backup.value.suggested_filename.endswith('.ot2')
        p.set_input_files('#file',dict(name='x.ot2',mimeType='application/octet-stream',buffer=backup.value.path().read_bytes()))
        with p.expect_download() as restored:p.click('#restore')
        assert restored.value.path().read_bytes()==raw.read_bytes()
        assert not errors,errors
        print('Validated',width,ext,'input, review, recheck and downloads',flush=True)
        p.close()
    b.close()
