"""Local transport tests. AGI is scripted, no connection to a PBX."""
import io
import json
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import Request, urlopen

import agi
import phone_bench as bench
from test_voice import audio, speech, record
from voice import Pilot, MESSAGES, handler, wav_bytes, release_text


class ASR:
    text = "D-2 extension"
    probability = 0

    def transcribe(self, *_args, **_kwargs):
        return [SimpleNamespace(text=self.text, no_speech_prob=self.probability)], None


class TestTurns(unittest.TestCase):
    def setUp(self):
        self.asr = ASR()
        self.received = []
        def guard(text, *_args):
            self.received.append(text)
            return record()
        self.p = Pilot(self.asr, guard, lambda _: None, [], {}, speech)

    def test_confirmation_binding_and_veto(self):
        _, headers = self.p.process("en", audio())
        proof = headers["X-Confirm"]
        self.assertNotIn("D-2", proof)
        for lang, blob in [("vi", audio()), ("en", wav_bytes(b"\0"*8000))]:
            self.assertEqual(self.p.process(lang, blob, proof)[0][1], MESSAGES[lang]["repeat"])
        expired = self.p.process("en", audio())[1]["X-Confirm"]
        self.assertNotEqual(proof, expired)
        self.asr.text = "D-4 extension"
        self.p.process("en", audio(), proof)
        self.assertFalse(self.received)
        self.asr.text = "D-2 extension"
        self.assertEqual(self.p.process("en", audio(), proof)[0][1], "Verified sample.")
        self.assertEqual(self.p.process("en", audio(), proof)[0][1], MESSAGES["en"]["repeat"])
        with patch("voice.time.monotonic", return_value=int(expired.split(".")[0])+90):
            self.assertEqual(self.p.process("en", audio(), expired)[0][1], MESSAGES["en"]["repeat"])
        self.assertEqual(self.received, [self.asr.text])
        self.assertNotIn(self.asr.text, json.dumps(self.p.health()))

    def test_omitted_identifier_and_control(self):
        self.asr.text = "extend my visa"
        self.p.guard = lambda *_: record(released=dict(status="answered", citations=["doc1"], answer="D-2 test"))
        self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["withhold"])
        self.assertEqual(self.p.health()["counters"]["identifier_veto"], 1)
        for text in ("D-2 D-4", "D two appeal", "디 투", "D2", "trục xuất"):
            self.asr.text = text
            self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["withhold"])
        self.asr.probability = .9
        self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["repeat"])
        self.assertEqual(release_text(record(released_provenance="system_clarification"), "en"), MESSAGES["en"]["withhold"])

    def test_detected_language_must_agree(self):
        self.p.detect = True
        for lang, probability in [("vi", .99), ("en", .45), ("ru", .99)]:
            def recognize(*args, **kwargs):
                self.assertIsNone(kwargs["language"])
                return [], SimpleNamespace(language=lang, language_probability=probability)
            self.asr.transcribe = recognize
            self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["repeat"])
        self.assertEqual(self.p.health()["counters"]["language_uncertain"], 3)
        self.assertFalse(self.received)

    def test_cache_and_busy(self):
        self.p.busy.acquire()
        try:
            self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["withhold"])
            self.assertEqual(self.p.health()["counters"]["busy"], 1)
        finally:
            self.p.busy.release()
        self.assertEqual(set(self.p.cache), {("en", "withhold")})

    def test_playback_and_readback(self):
        with patch("agi.command", side_effect=["57", "57", "35"]) as call:
            self.assertEqual(agi.playback(Path("prompt.wav")), "35")
            self.assertEqual(call.call_count, 3)
        with patch("agi.command", side_effect=["0", "49"]) as call:
            self.assertEqual(agi.confirm(Path("prompt.wav")), "49")
            self.assertEqual(call.call_args.args[0], "WAIT FOR DIGIT 6000")

    def test_local_http_and_scripted_agi(self):
        self.p.speech = lambda *_: audio()
        token = "z"*32
        with ThreadingHTTPServer(("127.0.0.1", 0), handler(self.p, token)) as server, tempfile.TemporaryDirectory() as tmp:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            base = "http://127.0.0.1:" + str(server.server_port)
            make_dir = tempfile.TemporaryDirectory
            def scripted(cmd):
                if cmd.startswith("GET DATA"):
                    return "2"
                if cmd.startswith("RECORD FILE"):
                    Path(cmd.split()[2]+".wav").write_bytes(audio())
                    return "35"
                if '"*12"' in cmd:
                    return "49"
                if '"*#9"' in cmd:
                    return "42"
                return "0"
            try:
                with (patch.object(agi, "SERVER", base), patch("agi.command", side_effect=scripted),
                      patch("agi.signal.signal"), patch("sys.stdin", io.StringIO("agi_extension: 7000\n\n")),
                      patch.dict("os.environ", ARTEMIS_VOICE_TOKEN=token),
                      patch("agi.tempfile.TemporaryDirectory", side_effect=lambda **kw: make_dir(dir=tmp))):
                    agi.run()
                self.assertFalse(list(Path(tmp).iterdir()))
                self.assertEqual(self.received, ["D-2 extension"])
                with urlopen(Request(base+"/health", headers={"Authorization": "Bearer "+token}), timeout=3) as resp:
                    health = json.load(resp)
                self.assertEqual(health["counters"]["released"], 1)
                self.assertNotIn("D-2", str(health))
            finally:
                server.shutdown()
                worker.join()

    def test_cer_and_identifier(self):
        self.assertEqual(bench.distance("abc", "ax"), 2)
        self.assertTrue(bench.exact_code("D-2 비자", "D-2"))
        for phrase in ("D-2-1", "D-20", "D two", "D-2 D-4", "D2"):
            self.assertFalse(bench.exact_code(phrase, "D-2"))


class ManualReadbackTests(unittest.TestCase):
    def setUp(self):
        self.asr = ASR()
        self.asr.text = "According to the X-8 manual, can an X-8-3 holder work?"
        self.selected = {"X-8-3"}
        self.calls = []
        self.answer = "X-8-3 example."
        def ask(text, lang, token):
            self.calls.append(text)
            return {"route": "artemis", "answer": self.answer}
        self.core = SimpleNamespace(resolve_codes=lambda text, lang: self.selected, ask=ask)
        self.p = Pilot(asr=self.asr, core=self.core, speech=speech)

    def test_confirm_exact_child_preserve_input_and_veto_parent(self):
        for lang in ("ko", "en", "vi"):
            prompt, headers = self.p.process(lang, audio())
            self.assertIn({"ko": "X 하이픈 8 하이픈 3", "en": "X dash 8 dash 3",
                           "vi": "X gạch ngang 8 gạch ngang 3"}[lang], prompt[1])
            self.assertFalse(self.calls)
            response, _ = self.p.process(lang, audio(), headers["X-Confirm"])
            self.assertEqual(response[1], self.answer)
            self.assertEqual(self.calls.pop(), self.asr.text)
        _, headers = self.p.process("vi", audio())
        self.answer = "X-8 example."
        self.assertEqual(self.p.process("vi", audio(), headers["X-Confirm"])[0][1],
                         MESSAGES["vi"]["withhold"])
        self.assertNotIn("X-8", json.dumps(self.p.health()))

    def test_resolver_cannot_drop_all_invent_or_choose_between_peers(self):
        for selected in (None, set(), {"X-8"}, {"X-8-3", "X-8"}, {"A-1"}):
            self.selected = selected
            _, headers = self.p.process("en", audio())
            self.assertNotIn("X-Confirm", headers)
        self.selected = {"X-8-3"}
        self.asr.text = "X-8-3 or X-8-4?"
        self.assertNotIn("X-Confirm", self.p.process("en", audio())[1])
        self.assertFalse(self.calls)

    def test_mixed_malformed_or_competing_code_stays_blocked(self):
        for malformed in ["D 2", "D- 2", "D–2", "디 투", "D two", "F bốn"]:
            self.asr.text = "X-8-3 or " + malformed
            self.assertEqual(self.p.process("en", audio())[0][1], MESSAGES["en"]["withhold"])
        self.assertFalse(self.calls)

    def test_paired_telephone_channels(self):
        self.assertEqual(set(bench.CHANNELS), {(c, n) for c in ("mulaw", "alaw") for n in (None, 15)})
        with patch.object(bench, "synth", return_value=audio()), \
             patch.object(bench, "phone", return_value=audio()) as phone:
            groups = bench.evaluate()
            self.assertEqual(len(groups), 12)
            self.assertEqual(sum(g["samples"] for g in groups.values()), 36)
            self.assertEqual([c.args[3] for c in phone.call_args_list[:4]], [42] * 4)

    def test_unresolved_reference_gets_a_safe_prompt_in_all_three_languages(self):
        self.selected = None
        for lang in ("ko", "en", "vi"):
            prompt, headers = self.p.process(lang, audio())
            self.assertEqual(prompt, (lang, MESSAGES[lang]["ambiguous"]))
            self.assertNotIn("X-8", prompt[1])
            self.assertFalse(headers)
        self.assertEqual(self.p.health()["counters"]["withhold"], 3)
        self.assertEqual(self.p.health()["counters"]["ambiguous"], 3)
        self.assertNotIn("errors", self.p.health()["counters"])
        self.assertFalse(self.calls)

    def test_new_or_garbled_codes_are_not_spoken_after_confirmation(self):
        for added in ["D–4", "D- 4", "D two", "Ｄ-４", "F bốn", "디 투"]:
            proof = self.p.process("en", audio())[1]["X-Confirm"]
            self.answer = "X-8-3 and " + added
            self.assertEqual(self.p.process("en", audio(), proof)[0][1], MESSAGES["en"]["withhold"])

    def test_currency_and_vietnamese_word_boundaries(self):
        from voice import uncertain_identifier
        self.assertFalse(uncertain_identifier("Tôi có thể nộp hồ sơ."))
        self.assertFalse(uncertain_identifier("The fee is a 31,000 won payment."))
        self.assertTrue(uncertain_identifier("F bốn"))


class KeypadTests(unittest.TestCase):
    def setUp(self):
        import keypad
        self.keys = keypad
        self.calls = []
        self.codes = ("X-8-3", "Y-9")
        self.answer = {"route": "artemis", "answer": "X-8-3 example.", "language": "en",
                       "status": "answered", "citations": ["ok"]}
        def ask(*args):
            self.calls.append(args)
            return self.answer
        self.asr = ASR()
        self.core = SimpleNamespace(extension_options=lambda: self.codes, ask_extension=ask, ask=ask)
        self.pilot = Pilot(asr=self.asr, core=self.core, speech=speech)
        self.ticket = keypad.menu(self.pilot, "en")[1]["X-Menu"]

    def select(self, selection=b"11", proof="", lang="en"):
        return self.keys.select(self.pilot, lang, selection, self.ticket, proof)

    def test_explicit_confirmation_binds_menu_order_code_topic_and_language(self):
        spoken, headers = self.select()
        self.assertIn("X dash 8 dash 3", spoken[1])
        self.assertIn("extension fee", spoken[1])
        proof = headers["X-Confirm"]
        for selection in (b"12", b"21", b"3", b"31", b"99", b"", b"1*"):
            self.assertFalse(self.select(selection, proof)[1])
        self.assertFalse(self.select(proof=proof, lang="vi")[1])
        self.codes = self.codes[::-1]
        self.assertFalse(self.select(proof=proof)[1])
        self.codes = self.codes[::-1]
        with patch("keypad.time.monotonic", return_value=int(proof.split(".")[0])+91):
            self.assertFalse(self.select(proof=proof)[1])
        self.assertFalse(self.calls)
        self.assertEqual(self.select(proof=proof)[0][1], "X-8-3 example.")
        self.assertEqual(self.select(proof=proof)[0][1], MESSAGES["en"]["withhold"])
        self.assertEqual(self.calls, [("X-8-3", "fee", "en")])
        self.assertNotIn("X-8-3", json.dumps(self.pilot.health()))

    def test_unavailable_and_oversized_menus_are_closed(self):
        for option in [(), ("bad",), ("X-8", "X-8"), tuple("X-"+str(i) for i in range(9))]:
            self.codes = option
            self.assertFalse(self.keys.menu(self.pilot, "ko")[1])
            self.assertFalse(self.select()[1])
        self.assertFalse(self.keys.menu(Pilot(speech=speech), "en")[1])
        self.assertFalse(self.calls)

    def test_rechecks_answer_and_holds_conflicts_without_reading_price(self):
        for lang in ("ko", "en", "vi"):
            self.ticket = self.keys.menu(self.pilot, lang)[1]["X-Menu"]
            proof = self.select(b"12", lang=lang)[1]["X-Confirm"]
            self.answer.update(route="artemis", language=lang)
            for answer in ["wrong code X-8-4", "missing code", "X-8-3 123456789", "X-8-3 D two"]:
                self.ticket = self.keys.menu(self.pilot, lang)[1]["X-Menu"]
                proof = self.select(b"12", lang=lang)[1]["X-Confirm"]
                self.answer["answer"] = answer
                self.assertEqual(self.select(b"12", proof, lang)[0][1], MESSAGES[lang]["withhold"])
            self.ticket = self.keys.menu(self.pilot, lang)[1]["X-Menu"]
            proof = self.select(b"12", lang=lang)[1]["X-Confirm"]
            self.answer.update(route="source_conflict", answer="X-8-3 123 won")
            self.assertEqual(self.select(b"12", proof, lang)[0][1], MESSAGES[lang]["conflict"])
        self.assertTrue(all(args[1] == "documents" for args in self.calls))
        self.assertNotIn("released", self.pilot.health()["counters"])

    def test_uncertain_language_offers_manual_restart_without_selecting_a_code(self):
        self.pilot.detect = True
        for lang in ("ko", "en", "vi"):
            reply, headers = self.pilot.process(lang, audio(), phone=True)
            self.assertFalse(headers)
            self.assertIn(self.keys.COPY[lang][0], reply[1])
            self.assertNotIn("D-2", reply[1])
            self.assertNotIn(self.keys.COPY[lang][0], self.pilot.turn(lang, audio())[1])
        self.assertFalse(self.calls)

    def test_recover_with_a_new_menu_only_on_the_phone(self):
        for lang in ("ko", "en", "vi"):
            hint = self.keys.COPY[lang][0]
            for text in ("status", "D2", "D two", ""):
                self.asr.text = text
                reply, headers = self.pilot.process(lang, audio(), phone=True)
                self.assertIn(hint, reply[1])
                self.assertFalse(headers)
                self.assertNotIn(hint, self.pilot.turn(lang, audio())[1])
                self.assertNotIn(hint, self.pilot.process(lang, audio(), continuation="x", phone=True)[0][1])
        self.asr.probability = .99
        self.assertIn(self.keys.COPY["ko"][0], self.pilot.process("ko", audio(), phone=True)[0][1])
        self.codes = ()
        self.assertEqual(self.pilot.process("ko", audio(), phone=True)[0][1], MESSAGES["ko"]["repeat"])
        self.assertFalse(self.calls)

    def test_dropped_code_cannot_trigger_a_generic_answer(self):
        self.asr.text = "visa information"
        self.answer["answer"] = "My answer contains no code."
        self.assertEqual(self.pilot.turn("en", audio())[1], MESSAGES["en"]["withhold"])
        self.assertFalse(self.calls)
        self.core.is_topic = lambda text, lang: text == "extension of stay"
        self.asr.text = "extension of stay"
        self.answer.update(route="clarify", answer="Which code?", continuation="synthetic")
        self.assertEqual(self.pilot.process("en", audio())[1], {"X-Continue": "synthetic"})

    def test_agi_keypad_without_speech_posts_real_http_and_allows_cancellation(self):
        self.pilot.speech = lambda *args: audio()
        token = "k"*32
        with ThreadingHTTPServer(("127.0.0.1", 0), handler(self.pilot, token)) as server:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            base = "http://127.0.0.1:"+str(server.server_port)
            try:
                with tempfile.TemporaryDirectory() as tmp, patch.object(agi, "SERVER", base), \
                        patch.dict("os.environ", ARTEMIS_VOICE_TOKEN=token):
                    root = Path(tmp)
                    for confirm in ["50", "0", "49"]:
                        with patch.object(agi, "command", side_effect=["49", "49", confirm, "0", "0", "0"]):
                            agi.extension_menu("en", root / "p.wav", root)
                        if confirm != "49":
                            self.assertFalse(self.calls)
                    self.assertEqual(self.calls, [("X-8-3", "fee", "en")])
                    with patch.object(agi, "command", return_value="42"), self.assertRaises(agi.Hangup):
                        agi.extension_menu("en", root / "p.wav", root)
            finally:
                server.shutdown()
                worker.join()

    def test_asr_diagnostic_observes_only_first_turn(self):
        from collections import Counter
        for text, expected in (("X-8-3 visa", 1), ("No status heard", 0), ("D two", 0)):
            row = Counter()
            bench.audit_turn([SimpleNamespace(text=text)], None, audio(), "en", row)
            self.assertEqual(row["confirmation"], expected)
            self.assertEqual(row["errors"] + row["released"] + row["passed_to_guard"], 0)

    def test_same_second_callers_cannot_share_selection(self):
        proof = self.select()[1]["X-Confirm"]
        self.ticket = self.keys.menu(self.pilot, "en")[1]["X-Menu"]
        self.assertEqual(self.select(proof=proof)[0][1], MESSAGES["en"]["withhold"])
        self.assertFalse(self.calls)
        for lang in ("ko", "en", "vi"):
            self.assertNotEqual(self.keys.spoken("X-8-3", lang), self.keys.spoken("X-83", lang))

    def test_zero_discards_voice_before_menu_and_clears_topic(self):
        token = "k"*32
        self.pilot.speech = lambda *args: audio()
        with ThreadingHTTPServer(("127.0.0.1", 0), handler(self.pilot, token)) as server:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            base = "http://127.0.0.1:"+str(server.server_port)
            new_directory = tempfile.TemporaryDirectory
            try:
                with new_directory() as tmp:
                    keypresses = iter(["49", "50", "49"])
                    clips = []
                    def run(cmd):
                        if cmd.startswith("GET DATA"):
                            return "2"
                        if cmd.startswith("RECORD FILE"):
                            self.assertIn('"*#0"', cmd)
                            clips.append(Path(cmd.split()[2]+".wav"))
                            clips[-1].write_bytes(audio())
                            return "48"
                        if '"*12345678"' in cmd or '"*12"' in cmd:
                            self.assertFalse(clips[-1].exists())
                            return next(keypresses)
                        if '"*#9"' in cmd:
                            return "42"
                        return "0"
                    with (patch.object(agi, "SERVER", base), patch("agi.command", side_effect=run),
                          patch("agi.signal.signal"), patch("sys.stdin", io.StringIO("agi_extension: 7000\n\n")),
                          patch.dict("os.environ", ARTEMIS_VOICE_TOKEN=token),
                          patch("agi.tempfile.TemporaryDirectory", side_effect=lambda **kw: new_directory(dir=tmp))):
                        agi.run()
                    self.assertEqual(self.calls, [("X-8-3", "documents", "en")])
                    self.assertFalse(list(Path(tmp).iterdir()))
            finally:
                server.shutdown()
                worker.join()


class NumberPrivacyTests(unittest.TestCase):
    def test_unicode_phone_separators(self):
        from voice import private_number
        for number in ('010\u200b1234\u200b5678', '010‑1234‑5678', '٠١٠−١٢٣٤−٥٦٧٨'):
            self.assertTrue(private_number('D-2 ' + number))
        self.assertFalse(private_number('F-6-1 연장 수수료 30,000원'))
