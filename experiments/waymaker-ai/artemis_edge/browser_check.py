"""Optional, local only. Give PYTHONPATH the experiments/waymaker-ai root that holds artemis_service."""
import json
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


class SyntheticPilot(voice.Pilot):
    def process(self, lang, blob, proof="", continuation=""):
        bridge.check_pcm(blob)
        if not any(blob[44:]):
            raise ValueError("Silent synthetic input")
        return super().process(lang, blob, proof, continuation)


class CountingEngine(engine.Engine):
    def __init__(self):
        super().__init__()
        self.calls = []

    def ask(self, question, lang, continuation=None):
        self.calls.append((question, lang))
        return super().ask(question, lang, continuation)


def main():
    mobile, core, speech = [secrets.token_hex(24) for _ in range(3)]
    model, pilot = CountingEngine(), SyntheticPilot()
    with serve(server.handler(model, core)) as c, serve(voice.handler(pilot, speech)) as v, \
         sync_playwright() as pw:
        class Switch(bridge.handler(mobile, core, speech, c, v)):
            offline = False

            def handle(self):
                if not self.offline:
                    super().handle()

        with serve(Switch) as port:
            exercise(pw, port, Switch, mobile, model, pilot)


def exercise(pw, port, switch, mobile, model, pilot):
    webkit = os.getenv("ARTEMIS_WEBKIT") == "1"
    if webkit:
        browser = pw.webkit.launch(executable_path=pw.webkit.executable_path)
    else:
        browser = pw.chromium.launch(executable_path=os.environ.get("ARTEMIS_TEST_CHROMIUM"),
            args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    page = browser.new_context(viewport={"width":390, "height":844}, is_mobile=True).new_page()
    print(browser.browser_type.name, browser.version)
    if webkit:
        # Exercise WebKit's actual audio worklet and resampler, without physical microphone access.
        page.add_init_script("""MediaDevices.prototype.getUserMedia=async()=>{
          const audio=new AudioContext(), tone=audio.createOscillator()
          const dest=audio.createMediaStreamDestination()
          tone.connect(dest);tone.start();await audio.resume()
          tone.stop(audio.currentTime+2)
          return dest.stream
        }""")
    errors = []
    page.set_default_timeout(5500)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{port}/")
    expect(page.locator("#cache")).to_contain_text("준비")
    handoff = page.context.new_page()
    handoff.goto(f"http://127.0.0.1:{port}/#extension-vi")
    expect(handoff.locator("#mode")).to_have_value("hybrid")
    assert handoff.input_value("#lang") == "vi" and not handoff.input_value("#key")
    assert handoff.input_value("#text") == bridge.PROFILE["vi"]["extension"]
    assert not model.calls and "#" not in handoff.url
    handoff.close()
    switch.offline = True
    if not webkit:
        page.context.set_offline(True)
    page.reload()
    page.click("summary")
    page.click("#bench")
    assert page.inner_text("#metrics").startswith("1200 / 1200")
    page.fill("#text", "user@example.invalid")
    page.select_option("#device", "simulator")
    assert page.is_disabled("#export")
    page.click("#bench")
    with page.expect_download() as event:
        page.click("#export")
    report = json.loads(event.value.path().read_text())
    assert report["device_reported"] == "simulator" and report["pass"] == 1200
    assert report["code_errors"] == 0 and "example.invalid" not in json.dumps(report)
    print("Offline fixture batches", report)
    page.click("#go")
    assert not page.input_value("#text")
    page.select_option("#mode", "hybrid")
    page.fill("#key", mobile)
    page.click("#go")
    expect(page.locator("#result")).to_contain_text("실패")
    assert not model.calls
    switch.offline = False
    if not webkit:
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
