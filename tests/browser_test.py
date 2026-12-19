"""Optional local Chromium test with a disposable classroom and synthetic draft."""
import os,sys,threading,tempfile,time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from classroom import server as s
from playwright.sync_api import sync_playwright
import uvicorn


def navigate(p, view):
    tab=p.locator(f'nav [data-view="{view}"]')
    tab.click()
    assert tab.get_attribute('aria-current')=='page'
    panel='#classroom' if view=='classes' and p.locator('#classroom').count() else '#'+view
    p.locator(panel).wait_for(state='visible')


def imports(p):
    from reportlab.pdfgen import canvas
    from docx import Document
    from zipfile import ZipFile, ZIP_STORED
    from playwright.sync_api import expect
    with tempfile.TemporaryDirectory() as folder:
        folder=Path(folder)
        text='Street trees cool the surrounding area during summer.'
        pdf=folder/'study.pdf'
        doc=canvas.Canvas(str(pdf))
        for i in range(95):
            doc.drawString(60,700,text)
            doc.showPage()
        doc.save()
        word=folder/'reference.docx'
        reference=Document()
        reference.add_paragraph(text)
        reference.add_table(rows=1,cols=1).cell(0,0).text='Details from a table'
        reference.save(word)
        with ZipFile(word,'a',compression=ZIP_STORED) as z:
            z.writestr('word/media/test-padding.bin',bytes(45*1024*1024))
        p.goto(s.ORIGIN)
        navigate(p,'workspace')
        p.locator('#sf').set_input_files(pdf)
        expect(p.locator('#draftStatus')).to_contain_text('study.pdf ·',timeout=30000)
        assert p.input_value('#s').count('Street trees')==95,(p.input_value('#s')[:170],p.locator('#draftStatus').text_content())
        p.locator('#rf').set_input_files(word)
        expect(p.locator('#fileList')).to_contain_text('reference.docx',timeout=20000)
        p.click('#check')
        expect(p.locator('#score')).to_have_text('100.0%')
        assert p.locator('#score').get_attribute('class')=='red'
        assert 'Details from a table' in p.locator('#source-0').text_content()
        assert p.evaluate('document.documentElement.scrollWidth')<=390
        navigate(p,'workspace')
        p.fill('#s','We restored the urban tree canopy. '*7500)
        p.fill('#r','We restored the urban tree canopy.')
        p.click('#check')
        expect(p.locator('#score')).to_have_text('100.0%',timeout=20000)
        navigate(p,'workspace')
        p.fill('#s','We restored the urban tree canopy. '+'abc '*700)
        p.click('#matching > summary')
        assert p.is_visible('#small')
        p.check('#small')
        p.click('#check')
        expect(p.locator('#score')).to_have_text('0.0%')
        navigate(p,'workspace')
        p.once('dialog',lambda d:d.accept())
        p.locator('#sf').set_input_files({'name':'damaged.docx','mimeType':'application/octet-stream','buffer':b'bad zip'})
        expect(p.locator('#draftStatus')).to_contain_text('not a readable')
        assert p.input_value('#s').startswith('We restored')
        p.close()
        print('Browser PDF (95 pages), 45 MiB DOCX with table, large comparison, threshold and import recovery passed')


def exercise_review(p):
    import json
    from playwright.sync_api import expect
    p.click('#nextHit')
    p.click('#inspectMatch summary')
    expect(p.locator('#compareOrigin option')).to_have_count(2)
    expect(p.locator('#sourceContext strong')).to_contain_text('direct sunlight')
    p.select_option('#compareOrigin','2')
    assert 'streets cool' in p.inner_text('#sourceContext')
    p.select_option('#sourceOrder','name')
    assert p.locator('#sources > source-metric').first.get_attribute('id')=='source-0'
    p.click('#showMatches')
    p.select_option('#groupScope','shared')
    expect(p.locator('#categories li:visible')).to_have_count(1)
    assert '8 matching words' in p.inner_text('#groupResult')
    assert p.inner_text('#score')=='38.2%'
    p.click('#showSources')
    p.click('#skipHit')
    assert p.inner_text('#score')=='29.2%'
    p.click('#toggleSource-1')
    expect(p.locator('#excludedList option')).to_have_count(2)
    p.select_option('#excludedList','span-1')
    p.click('#restoreItem')
    assert p.locator('#toggleSource-1').inner_text()=='Restore source'
    p.click('#restoreItem')
    assert p.inner_text('#score')=='38.2%'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.click('#showGrade')
    p.click('#freeze')
    p.select_option('#noteCriterion','3')
    p.fill('#paragraphNote','Explain the research context.')
    p.click('#addNote')
    assert 'Attribution · Explain' in p.inner_text('#paper')
    assert p.evaluate('ClarityReview.value().notes[0].criterion')==3
    p.click('[data-panel=historyPanel]')
    p.click('#snapshot')
    navigate(p,'workspace')
    p.fill('#s','Private wording for export test')
    navigate(p,'extras')
    p.click('#snapshot')
    p.click('#frameBack')
    assert 'A cooler walk' in p.inner_text('#playback')
    p.click('#frameNext')
    assert 'Private wording' in p.inner_text('#playback')
    with p.expect_download() as dl:
        p.click('#exportActivity')
    payload=dl.value.path().read_text()
    assert 'Private wording' not in payload and 'cooler walk' not in payload
    assert len(json.loads(payload)['revisions'])==2
    p.click('#clearHistory')
    assert not p.inner_text('#playback') and not p.is_visible('#historyNav')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')


def check(browser,teacher,student):
    errors=[]
    def page(width):
        p=browser.new_page(viewport={'width':width,'height':850})
        p.set_default_timeout(3500)
        p.on('pageerror',lambda e: errors.append(str(e)))
        return p
    # Serve only public assets on an intercepted secure origin. No model downloads.
    catalog=page(360)
    def asset(route):
        from urllib.parse import urlsplit
        path=urlsplit(route.request.url).path.lstrip('/') or 'index.html'
        if path in s.STATIC or path in ('index.html','research-models.json','writing-heads.json'):
            route.fulfill(path=s.ROOT/path)
        else:
            route.fulfill(status=404)
    catalog.route('https://clarity.test/**',asset)
    catalog.goto('https://clarity.test/#models')
    catalog.locator('#modelList[open]').wait_for(state='visible')
    for choice, count in [('all',66),('private',36),('compute',44),('browser',30)]:
        catalog.select_option('#modelWhere',choice)
        assert catalog.locator('#modelRows p').count()==count
    for key in ('48','55','68','72','73','218'):
        catalog.fill('#modelFilter',key)
        catalog.locator('#modelRows p').filter(has_text=key+' · ').first.get_by_role('button',name='Use ·').click()
        assert catalog.input_value('#extraID')==key
        assert catalog.locator('#extraCode').is_visible()==(key in ('68','72','73'))
    catalog.select_option('#modelWhere','private')
    catalog.fill('#modelFilter','228')
    catalog.locator('#modelRows button').click()
    assert 'ID 228' in catalog.inner_text('#computeName')
    assert catalog.evaluate('document.documentElement.scrollWidth')<=360
    catalog.close()
    demo=page(360)
    origin=(s.ROOT/'index.html').as_uri()
    demo.add_init_script("Object.defineProperty(navigator,'share',{value:args=>window.shared=args})")
    for sample in ('campus','te','hi','es','pt'):
        demo.goto(origin+'?demo='+sample)
        demo.locator('#report').wait_for(state='visible')
        assert demo.inner_text('#score').endswith('%')
        assert demo.input_value('#lang')==('en' if sample=='campus' else sample)
        assert 'demo=' not in demo.url
        assert demo.evaluate('document.documentElement.scrollWidth')<=360
        if sample=='campus':
            assert demo.inner_text('#score')=='38.2%'
        demo.click('#shareSample')
        assert demo.evaluate('window.shared')==dict(title='OpenTour Clarity',
            url='https://opentour-clarity.vercel.app/?demo='+sample)
    demo.goto(origin+'?demo=campus')
    exercise_review(demo)
    demo.goto(origin+'?demo=unknown')
    assert not demo.input_value('#s')
    demo.add_init_script("""document.addEventListener('DOMContentLoaded',()=>{
      document.getElementById('s').value='Existing draft'
    })""")
    demo.goto(origin+'?demo=campus')
    assert demo.input_value('#s')=='Existing draft'
    demo.close()
    mobile=page(360)
    mobile.goto((s.ROOT/'index.html').as_uri())
    mobile.fill('#s','We make use of data in order to compare results.\nThe finding is cited [2].')
    mobile.click('.direct [data-review]')
    mobile.click('#startReview')
    mobile.check('#allChanges')
    mobile.click('#applyBatch')
    mobile.wait_for_selector('#downloads')
    assert mobile.input_value('#s')=='We use data to compare results.\nThe finding is cited [2].'
    navigate(mobile,'revise')
    mobile.click('#undoEdit')
    assert mobile.input_value('#s').startswith('We make use of data')
    navigate(mobile,'workspace')
    mobile.once('dialog',lambda d:d.accept())
    mobile.click('#example')
    assert mobile.inner_text('#score')=='53.3%'
    assert mobile.evaluate('document.documentElement.scrollWidth')<=360
    assert mobile.locator('#report').evaluate('(el)=>el===document.activeElement')
    mobile.click('#nextHit')
    assert mobile.locator('#report').is_visible()
    mobile.click('#showMatches')
    assert mobile.locator('#categories li').count()>0
    navigate(mobile,'extras')
    mobile.click('#findRelated')
    mobile.locator('#relatedRows article').first.wait_for()
    mobile.click('#viewMode')
    assert not mobile.locator('#discovery').is_visible()
    assert not mobile.locator('#lab').is_visible()
    mobile.click('#viewMode')
    mobile.click('[data-panel="coach"]')
    navigate(mobile,'workspace')
    mobile.fill('#s','pаper\u200b citation (Jones, 2010)')
    navigate(mobile,'extras')
    assert mobile.locator('#coach').is_visible()
    assert 'Cyrillic' in mobile.inner_text('#docFlags')
    assert 'Jones' in mobile.inner_text('#hints')
    mobile.click('[data-panel="practice"]')
    mobile.locator('#practice summary').click()
    mobile.click('#begin')
    mobile.fill('#answer','First answer')
    mobile.reload()
    navigate(mobile,'extras')
    mobile.click('[data-panel="practice"]')
    mobile.locator('#practice summary').click()
    mobile.click('#resume')
    assert mobile.input_value('#answer')=='First answer'
    mobile.close()
    imports(page(390))
    def join(key,width):
        p=page(width)
        p.goto(s.ORIGIN)
        p.locator('#classroom input[type=password]').fill(key)
        p.get_by_role('button',name='Join',exact=True).click()
        p.get_by_text('Assignment workspace').wait_for()
        return p
    t=join(teacher,1280)
    t.get_by_text('Assignment settings and extensions').click()
    t.get_by_label('Blind marking until release').check()
    t.get_by_text('Save settings').click()
    t.locator('#classroom p').filter(has_text='Blind marking').first.wait_for()
    a=join(student,390)
    a.on('dialog',lambda d:d.accept())
    navigate(a,'workspace')
    a.fill('#s','This is an original example for a test.')
    navigate(a,'classes')
    a.get_by_text('Submit final',exact=True).click()
    a.get_by_text('Download receipt').wait_for()
    assert a.evaluate('document.documentElement.scrollWidth')<=390
    t.get_by_text('Refresh',exact=True).click()
    t.get_by_text('Grade final',exact=True).click()
    t.locator('#studio').wait_for(state='visible')
    assert t.locator('#rubric select').count()==4
    for item in t.locator('#rubric select').all():
        item.select_option('3')
    navigate(t,'classes')
    t.on('dialog',lambda d:d.accept())
    t.get_by_text('Save independent review for',exact=False).click()
    t.get_by_text('you graded this paper',exact=False).wait_for()
    t.get_by_text('Close and release grades').click()
    t.locator('#classroom').get_by_text('Read feedback ·',exact=False).wait_for()
    a.get_by_text('Refresh',exact=True).click()
    a.get_by_text('Read feedback · 75/100').click()
    a.locator('#studio').wait_for(state='visible')
    assert a.inner_text('#grade')=='75 / 100'
    assert not errors,errors
    print('Chromium mobile and desktop editor, practice restore, classroom submission, hidden grader and release passed')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        s.DB=Path(tmp)/'browser.db'
        with s.connection() as db:
            teacher=s.session(db,'test','teacher',True)
            student=s.session(db,'test','Student 1',False)
        server=uvicorn.Server(uvicorn.Config(s.app,host='127.0.0.1',port=8787,log_level='error'))
        worker=threading.Thread(target=server.run,daemon=True)
        worker.start()
        for _ in range(80):
            if server.started:break
            time.sleep(.05)
        assert server.started
        try:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
            check(browser,teacher,student)
            browser.close()
        finally:
            server.should_exit=True
            worker.join(4)
