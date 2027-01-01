"""Run from the repository root with Playwright and local Chromium. No model needed."""
from pathlib import Path
import os
import sys
from threading import Thread
from unittest.mock import Mock

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from serve import Handler, ThreadingHTTPServer


def run():
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        server.authority = f'127.0.0.1:{server.server_port}'
        server.hybrid = True
        worker = server.worker = Mock()
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://{server.authority}/'
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), headless=True)
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        page.set_default_timeout(30000)
        errors = []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        q = 'D-2 체류기간 연장 제출 서류'

        def submit(role, text):
            page.goto(url + ('#athena' if role == 'athena' else ''))
            page.reload()
            page.locator('#question').fill(text)
            page.locator('#send').click()
            page.locator('#conversation .reply[data-status]').last.wait_for(state='attached')

        def snapshot():
            return page.locator('.reply p:has(a.citation)').evaluate_all(
                'ps => ps.map(p => [p.textContent,Array.from(p.querySelectorAll("a"),a=>a.href)])')

        try:
            for role in ['artemis', 'athena']:
                for case in ['veto', 'failed', 'bad-index', 'agree']:
                    worker.reset_mock()
                    worker.classify.side_effect = RuntimeError('offline') if case == 'failed' else None
                    worker.classify.return_value = [dict(role=role, label='L' if case == 'veto' else 'A')]
                    worker.extract.return_value = dict(role=role, index=99 if case == 'bad-index' else 0, tokens=8)
                    submit(role, q)
                    button = page.locator('[data-extract]')
                    button.wait_for()
                    worker.classify.assert_not_called()
                    before = snapshot()
                    assert before
                    button.click()
                    button.filter(has_text='모델 출력' if case == 'agree' else '확인하지 못').wait_for()
                    worker.classify.assert_called_once_with(role, [q])
                    assert worker.extract.call_count == int(case in ('bad-index', 'agree'))
                    assert snapshot() == before
                    assert page.locator('mark').count() == int(case == 'agree')
                    assert page.locator('.reply').last.get_attribute('data-status') == 'answer'
                for query in ['D2 무단취업 적발', '연장 서류', 'E7 연장 여권번호', 'F6 연장 수수료']:
                    worker.reset_mock()
                    submit(role, query)
                    assert not page.locator('[data-extract]').count()
                    worker.classify.assert_not_called()
                    worker.extract.assert_not_called()
            server.hybrid = False
            worker.reset_mock()
            worker.classify.return_value = [dict(role='artemis', label='L')]
            submit('artemis', q)
            assert page.locator('.reply').last.get_attribute('data-status') == 'hold'
            worker.classify.assert_called_once()
            assert not errors, errors
            print('PASS', browser.version, 'hybrid UI 8 model cases, 8 guards and strict control')
        finally:
            browser.close()
            server.shutdown()


if __name__ == '__main__':
    run()
