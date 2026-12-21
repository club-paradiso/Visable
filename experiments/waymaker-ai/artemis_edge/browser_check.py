"""Optional, local only. Give PYTHONPATH the waymaker-ai root of PR 838."""
import os
import secrets
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

import bridge
from test_bridge import serve

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "artemis_voice"))
import voice
from artemis_service import engine, server


class CountingEngine(engine.Engine):
    def __init__(self):
        super().__init__()
        self.calls = []

    def ask(self, question, lang, continuation=None):
        self.calls.append((question, lang))
        return super().ask(question, lang, continuation)


def main():
    mobile, core, speech = [secrets.token_hex(24) for _ in range(3)]
    model, pilot = CountingEngine(), voice.Pilot()
    with serve(server.handler(model, core)) as c, serve(voice.handler(pilot, speech)) as v, \
         serve(bridge.handler(mobile, core, speech, c, v)) as port, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("ARTEMIS_TEST_CHROMIUM"),
            args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        page = browser.new_page(viewport={"width":390, "height":844})
        errors = []
        page.set_default_timeout(5500)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}/")
        expect(page.locator("#cache")).to_contain_text("준비")
        page.context.set_offline(True)
        page.reload()
        page.click("summary")
        page.click("#bench")
        assert page.inner_text("#metrics").startswith("1200 / 1200")
        page.fill("#text", "user@example.invalid")
        page.click("#go")
        assert not page.input_value("#text")
        page.select_option("#mode", "hybrid")
        page.fill("#key", mobile)
        page.click("#go")
        expect(page.locator("#result")).to_contain_text("실패")
        assert not model.calls
        page.context.set_offline(False)
        for lang in bridge.PROFILE:
            page.select_option("#lang", lang)
            for scenario in bridge.SCENARIOS:
                page.select_option("#sample", scenario)
                page.click("#go")
                expect(page.locator("#result")).to_contain_text("ms")
                assert bridge.PROFILE[lang]["hold"] in page.inner_text("#result")
                assert model.calls[-1] == (bridge.PROFILE[lang][scenario], lang)
        assert len(model.calls) == 12
        page.select_option("#mode", "server")
        page.fill("#key", mobile)
        page.click("#go")
        expect(page.locator("#go")).to_contain_text("끝내고")
        page.click("#reset")
        for lang in bridge.PROFILE:
            page.select_option("#lang", lang)
            page.click("#go")
            expect(page.locator("#go")).to_contain_text("끝내고")
            page.wait_for_timeout(800)
            page.click("#go")
            for _ in range(100):
                if page.evaluate("document.querySelector('audio').readyState") >= 2:
                    break
                time.sleep(.08)
            else:
                raise AssertionError("No playable answer: " + page.inner_text("#result"))
            print(lang, page.inner_text("#result"))
            page.click("#reset")
            assert not page.get_attribute("#player", "src")
        assert pilot.health()["counters"]["demo"] == 3
        for width in [320,390,844]:
            page.set_viewport_size({"width":width, "height":844})
            assert page.evaluate("document.body.scrollWidth") <= width
        cached = page.evaluate("""async()=> (await Promise.all((await caches.keys()).map(async k=>
            (await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)))).flat()""")
        assert sorted(cached) == sorted(set(bridge.ASSETS) - {"/sw.js"})
        assert not errors, errors
        print("PASS offline reload, drop, reconnect, 12 Core holds, 3 Voice demos, cancel, static cache")
        browser.close()


if __name__ == "__main__":
    main()
