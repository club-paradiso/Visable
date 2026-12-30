"""Smoke-test the final loopback UI with one real pinned model on each runner."""
from pathlib import Path
from threading import Thread
from time import monotonic
import sys
from serve import Handler, ThreadingHTTPServer
from runtime import Worker, WEIGHTS
from playwright.sync_api import sync_playwright

role, decoder, tmp = sys.argv[1:]
worker = Worker(decoder, {role: Path(tmp)/'model.gguf'}, threads=3)
print("VERIFIED", role, WEIGHTS[role])
with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
    server.authority = '127.0.0.1:' + str(server.server_port)
    server.hybrid = True
    server.worker = worker
    Thread(target=server.serve_forever,daemon=True).start()
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width':390, 'height':844})
    url = 'http://'+server.authority+'/'
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    replies, errors = [], []
    page.on('response',lambda r: replies.append(r) if r.request.method=='POST' else None)
    page.on('pageerror',lambda exc: errors.append(str(exc)))
    try:
        def open_reader(q):
            page.goto(url+'artemis.html'+('#athena' if role=='athena' else ''))
            page.reload()
            page.locator('#question').fill(q)
            page.locator('#send').click()
            page.locator('.reply .meta').last.wait_for(state='attached')
        for q in ('F-4 사증 신청 예약 날짜를 언제까지 잡나요?', 'D2 허가 없이 일하다 적발'):
            open_reader(q)
            assert page.locator('.reply').last.get_attribute('data-status')=='hold'
            assert not page.locator('[data-extract]').count()
        open_reader('디투 유학중임 학교에서 외국인등록을 일괄로 처리한다는데 재학 서류 단체접수꺼 뭐죠')
        page.locator('.reply[data-status=answer]').last.wait_for(state='attached')
        assert '단체접수' in page.locator('.reply').last.inner_text()
        assert not page.locator('[data-extract]').count()
        open_reader('학기 사이에 본가에서 쉬고 온 D2예요. 이번 연장 제출 서류 목록에 학업 성적을 보여 주는 증명도 있습니까?')
        action=page.locator('[data-extract]')
        action.wait_for()
        before=page.locator('p:has(.citation)').all_text_contents()
        assert before and not replies and worker.process is None
        start=monotonic()
        action.click()
        action.filter(has_text='모델 출력').wait_for(timeout=187000)
        assert [r.url for r in replies]==[url+'local/intent',url+'local/extract']
        assert all(r.ok and r.json()['role']==role for r in replies)
        assert replies[0].json()['label']=='A'
        assert '성적증명서' in page.locator('mark').inner_text()
        assert page.locator('p:has(.citation)').all_text_contents()==before and not errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        print('BROWSER',browser.version, 'viewport',page.viewport_size, 'citations',len(before))
        print('PASS', role, 'real loopback', [r.json() for r in replies], 'seconds', round(monotonic()-start,3))
    finally:
        print('SUMMARY',role,'posts',[(r.status,r.url.split('/')[-1]) for r in replies],'errors',errors)
        browser.close()
        server.shutdown()
        worker.close()
