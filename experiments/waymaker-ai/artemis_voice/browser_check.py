"""Optional Chromium test. Only synthetic input, localhost and demo speech."""
import os
import secrets
import threading
import time
from http.server import ThreadingHTTPServer

import voice


def main():
    from playwright.sync_api import sync_playwright

    pilot = voice.Pilot()
    key = secrets.token_hex(24)
    with ThreadingHTTPServer(("127.0.0.1", 0), voice.handler(pilot, key, True)) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("ARTEMIS_TEST_CHROMIUM"),
                                             args=["--use-fake-device-for-media-stream",
                                                   "--use-fake-ui-for-media-stream"])
                page = browser.new_page(viewport={"width": 390, "height": 844})
                page.goto(f"http://127.0.0.1:{server.server_port}/console")
                page.fill("#token", key)
                page.click("form button")
                page.wait_for_selector("#talk")
                assert page.evaluate("document.body.scrollWidth") <= 390
                assert not page.input_value("#token")
                for lang in voice.LANGS:
                    page.select_option("#lang", lang)
                    page.click("#talk")
                    page.wait_for_selector("#talk.active", timeout=4000)
                    page.wait_for_timeout(900)
                    start = time.monotonic()
                    page.click("#talk")
                    for _ in range(100):
                        if page.evaluate("document.querySelector('#player').readyState >= 2"):
                            break
                        page.wait_for_timeout(50)
                    else:
                        raise AssertionError("No playable demo audio")
                    print(lang, "demo submit to playable seconds", round(time.monotonic()-start, 3))
                    page.click("#cancel")
                    assert not page.get_attribute("#player", "src")
                assert pilot.health()["counters"]["demo"] == 3
                browser.close()
        finally:
            server.shutdown()
            worker.join()


if __name__ == "__main__":
    main()
