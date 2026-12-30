"""Optional UI integration test. Uses system Chromium, Playwright and a loopback test double."""
from pathlib import Path
import sys
from threading import Thread
from unittest.mock import Mock
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from serve import Handler, ThreadingHTTPServer

with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as playwright:
    server.authority = '127.0.0.1:' + str(server.server_port)
    server.worker = worker = Mock()
    server.hybrid = True
    Thread(target=server.serve_forever, daemon=True).start()
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(9000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    url = 'http://' + server.authority + '/'
    page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())

    def submit(text, target):
        page.locator('#question').fill(text)
        page.locator('#send').click()
        page.locator('#conversation .reply').last.locator(target).first.wait_for(state='attached')

    q = 'D-2 연장 제출 서류'
    for label, extract, marked in [('L', False, False), ('A', True, True), ('A', True, False)]:
        worker.reset_mock()
        worker.classify.return_value = [dict(role='artemis', label=label)]
        worker.extract.return_value = dict(role='artemis', index=1 if marked else -1, tokens=12)
        page.goto(url)
        submit(q, '[data-extract]')
        worker.classify.assert_not_called()
        before = page.locator('p:has(.citation)').all_text_contents()
        assert before
        page.locator('[data-extract]').click()
        page.wait_for_function("!document.querySelector('[data-extract]').textContent.includes('대조하는 중')")
        worker.classify.assert_called_once_with('artemis', [q])
        assert worker.extract.call_count == int(extract)
        assert page.locator('mark').count() == int(marked)
        assert before == page.locator('p:has(.citation)').all_text_contents()
    for query in ['D2 허가 없이 일하다 적발', 'D-2 연장 010-0000-0000', '연장 서류', 'D2 등록 및 재입국 절차']:
        worker.reset_mock()
        page.goto(url)
        submit(query, '.meta')
        assert page.locator('[data-extract]').count() == 0
        worker.classify.assert_not_called()
    server.hybrid = False
    worker.classify.return_value = [dict(role='artemis', label='L')]
    page.goto(url)
    submit(q, '.meta')
    assert page.locator('.reply').last.get_attribute('data-status') == 'hold'
    worker.classify.assert_called_once()
    # Serve the unmodified public HTML on the same origin. It must not
    # discover a loopback model even when its own origin is localhost.
    original = Path('artemis.html').read_text()
    page.route(url, lambda route: route.fulfill(content_type='text/html', body=original))
    for width in (320,390,1280):
        worker.reset_mock()
        page.set_viewport_size(dict(width=width,height=820))
        page.goto(url)
        submit('D-2 연장 서류에 성적증명서도 포함되나요?', '[data-phrase]')
        assert not page.locator('[data-extract]').count()
        before = page.locator('p:has(.citation)').all_text_contents()
        page.locator('[data-phrase]').click()
        assert '성적증명서' in page.locator('mark').inner_text()
        assert before == page.locator('p:has(.citation)').all_text_contents()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        worker.classify.assert_not_called()
        worker.extract.assert_not_called()
    assert not errors, errors
    browser.close()
    server.shutdown()
    print('PASS loopback UI, hybrid opt-in, veto, highlight, abstention, protected inputs and original default')
