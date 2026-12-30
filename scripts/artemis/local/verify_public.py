"""No authenticated requests, provider calls or writes. Test synthetic queries only."""
import hashlib
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

url = 'https://visable-mu.vercel.app/'
with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    ctx = browser.new_context(viewport={'width':390,'height':844},service_workers='block')
    for script in ('artemis.js','artemis-manual.js','artemis-session.js'):
        src = 'assets/js/'+script
        response = ctx.request.get(url+src)
        assert response.status==200 and response.body()==Path(src).read_bytes(), src
        print('MATCH',src,hashlib.sha256(response.body()).hexdigest())
    page = ctx.new_page()
    posts,errors = [],[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    def gate(route):
        req = route.request
        if req.method!='GET' or not req.url.startswith(url) or urlsplit(req.url).path.startswith(('/api/','/local/')):
            if urlsplit(req.url).path.startswith(('/api/','/local/')) and req.method!='GET':
                posts.append(urlsplit(req.url).path)
            route.abort()
        else:
            route.continue_()
    page.route('**/*',gate)
    page.set_default_timeout(25000)
    for host in (False,True):
        name='ai.html' if host else 'artemis.html'
        def submit(q):
            doc = page.goto(url+name,wait_until='domcontentloaded')
            assert doc.status==200
            assert not page.locator('html[data-local-models],html[data-hybrid]').count()
            if host:
                page.locator('#aiModeSelector [data-mode=fast]').click()
                page.locator('body[data-wm-model="artemis"]').wait_for(state='attached')
                page.locator('#aiQ').fill(q)
                page.locator('#sendBtn').click()
            else:
                page.locator('#question').fill(q)
                page.locator('#send').click()
            page.locator('#conversation .reply .meta').last.wait_for(state='attached')
        submit('D-2 연장 서류에 성적증명서도 포함되나요?')
        button=page.locator('#conversation [data-phrase]')
        button.wait_for()
        citations=page.locator('#conversation p:has(.citation)')
        before = citations.all_text_contents()
        assert before and not page.locator('[data-extract]').count()
        button.click()
        assert '성적증명서' in page.locator('#conversation mark').inner_text()
        assert before==citations.all_text_contents()
        print('PASS',name,'matched phrase, unchanged citations',len(before))
        for text in ('F4 사증 신청 예약 날짜를 언제까지 잡나요?', 'D2 허가 없이 일하다 적발'):
            submit(text)
            page.locator('#conversation .reply[data-status=hold]').last.wait_for(state='attached')
            assert not page.locator('[data-extract],[data-phrase]').count()
        print('PASS',name,'two protective holds')
    print('SUMMARY',len(errors),'page errors, blocked service writes',posts)
    assert not errors and not posts
    browser.close()
