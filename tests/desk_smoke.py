"""Run from the repository root after npm run build.
Requires Python Playwright with Chromium, python-docx, openpyxl, python-pptx and reportlab.
Use CHROME_PATH to override the Playwright browser executable.
"""
import threading,os,tempfile
from reportlab.pdfgen import canvas
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import openpyxl,pptx
from docx import Document
from playwright.sync_api import sync_playwright
class Static(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory="dist/public",**kw)
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),Static);threading.Thread(target=srv.serve_forever,daemon=True).start()
tmp=tempfile.TemporaryDirectory()
folder=Path(tmp.name)
sample='Research is conducted in order to answer a question about trees'
c=canvas.Canvas(str(folder/'ex.pdf'))
c.drawString(40,700,sample)
c.save()
d=Document()
d.add_table(1,1).cell(0,0).text=sample
d.save(folder/'ex.docx')
wb=openpyxl.Workbook();wb.active['A1']=sample;wb.save(folder/'sample.xlsx')
ppt=pptx.Presentation();s=ppt.slides.add_slide(ppt.slide_layouts[0]);s.shapes.title.text=sample;ppt.save(folder/'sample.pptx')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME_PATH'))
 for w in [390,1320]:
  p=b.new_page(viewport={'width':w,'height':880});p.set_default_timeout(2700)
  errors=[];p.on('pageerror',lambda e:(errors.append(str(e)),print('ERROR',e)))
  p.on('console',lambda m:print(m.text[:150]) if m.type=='error' else None)
  p.goto('http://127.0.0.1:'+str(srv.server_port)+'/')
  def check(view):
   p.locator('#'+view).wait_for()
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(view,p.evaluate("[...document.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>innerWidth+1).map(x=>x.id||x.tagName).slice(0,10)"))
  def go(view):p.click('[data-view="'+view+'"]');check(view)
  def click(sel):p.click('#'+sel)
  check('workspace');go('report');go('workspace')
  p.select_option('#demoLang','campus');click('example');check('report')
  print(w,p.inner_text('#score'));assert p.inner_text('#score')=='38.2%'
  click('nextHit'); click('showMatches');assert p.is_visible('#categories');click('showSources')
  click('skipHit');click('restoreReview')
  click('reviseHit');check('revise')
  p.fill('#newWords','Tree cover shields the path from the sun and helps the ground stay cooler')
  p.fill('#cite','Field notes, 2026');click('attribute');click('applyEdit');check('report')
  print('after edit',p.inner_text('#score'));assert p.inner_text('#score')!='38.2%'
  go('revise');click('undoEdit');check('report');assert p.inner_text('#score')=='38.2%'
  go('extras')
  for panel in ['discovery','coach','lab','studio','historyPanel','practice']:
   p.click('[data-panel="'+panel+'"]');check(panel)
  go('classes');click('archive');assert p.locator('#tasks button').count()==2
  for role in ['peer','instructor','admin','student']:
   p.click('[data-role="'+role+'"]');check(role)
  go('downloads')
  with p.expect_download() as a:click('wordOut')
  a.value.save_as(folder/'export.docx')
  assert '\n'.join(x.text for x in Document(folder/'export.docx').paragraphs)==p.input_value('#s')
  for key in ['evidence','reportData','saveEdits','txtOut']:
   with p.expect_download() as a:click(key)
   print(a.value.suggested_filename)
  go('workspace');p.on('dialog',lambda d:d.accept())
  for file in [folder/'ex.pdf',folder/'ex.docx',folder/'sample.xlsx',folder/'sample.pptx']:
   p.set_input_files('#sf',str(file));p.locator('#sf:enabled').wait_for()
   print(file,p.inner_text('#draftStatus')[:120]);assert Path(file).name in p.inner_text('#draftStatus')
  p.fill('#r',sample);click('removeRefs');p.fill('#r',sample);click('check');check('report')
  assert p.inner_text('#score')=='100.0%'
  click('reviseHit');click('simplify');print(p.input_value('#newWords'));assert 'in order to' not in p.input_value('#newWords')
  assert not errors
  p.close()
 b.close()
srv.shutdown()
tmp.cleanup()
