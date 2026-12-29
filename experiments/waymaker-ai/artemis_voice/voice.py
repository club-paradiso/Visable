"""Loopback-only, offline-first Artemis Voice pilot. No raw caller/model logging."""
from __future__ import annotations

import argparse
from datetime import datetime
import hmac
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import threading
import time
import unicodedata
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo
import wave

import keypad

LANGS = ("ko", "en", "vi")  # grounding_guard v18 supports only these languages
MAX_WAV = 512_000
MAX_ANSWER = 900
MESSAGES = {
    "ko": {
        "conflict": "자료마다 안내가 달라 답변을 보류합니다. 담당 기관에 적용 기준을 확인해 주세요.",
        "extension_menu": keypad.COPY["ko"][3],
        "menu": "한국어는 일 번을 눌러 주세요.",
        "greeting": "안녕하세요. 비저블의 독립적인 AI 시험 안내 서비스입니다. 정부 기관이 아닙니다. 일반 정보만 안내합니다. 여권번호나 등록번호, 이름은 말씀하지 마세요. 질문 전체를 말씀해 주세요. 별표를 누르면 종료됩니다.",
        "wait": "확인하고 있습니다.",
        "repeat": "잘 듣지 못했습니다. 개인정보 없이 질문 전체를 다시 말씀해 주세요.",
        "ambiguous": "체류자격을 하나로 확인하기 어렵습니다. 현재 본인의 체류자격과 질문을 다시 말씀해 주세요. 여러 자격의 비교는 담당 기관에 문의해 주세요.",
        "withhold": "확인된 답변을 제공하기 어렵습니다. 담당 기관에 직접 문의해 주세요.",
        "demo": "현재는 시험 통화 모드로, 실제 출입국 답변을 제공하지 않습니다.",
        "clarify": "앞의 질문과 추가 정보를 함께 말씀해 주세요.",
        "goodbye": "이용해 주셔서 감사합니다."
    },
    "en": {
        "conflict": "The sources disagree. Please ask the responsible office which rule applies.",
        "extension_menu": keypad.COPY["en"][3],
        "menu": "For English, press two.",
        "greeting": "Welcome to Visable, an independent AI pilot, not a government office. We provide general information only. Do not share names, passport numbers or registration numbers. Please ask your complete question. Press star to end.",
        "wait": "I am checking.",
        "repeat": "I did not hear that clearly. Please repeat the whole question without personal information.",
        "ambiguous": "I could not confirm a single status. Please repeat your own current status and question. Contact the responsible office for a comparison.",
        "withhold": "I cannot provide a verified answer. Please contact the responsible office.",
        "demo": "This is a test call only, not a live immigration consultation.",
        "clarify": "Please repeat your original question together with the additional information.",
        "goodbye": "Thank you for calling."
    },
    "vi": {
        "conflict": "Các nguồn có thông tin khác nhau. Vui lòng hỏi cơ quan phụ trách quy định nào được áp dụng.",
        "extension_menu": keypad.COPY["vi"][3],
        "menu": "Tiếng Việt, bấm phím ba.",
        "greeting": "Xin chào. Đây là dịch vụ AI thử nghiệm độc lập của Visable, không phải cơ quan nhà nước. Chỉ cung cấp thông tin chung. Không cung cấp tên hoặc số hộ chiếu hay số đăng ký. Vui lòng nói đầy đủ câu hỏi. Bấm phím sao để kết thúc.",
        "wait": "Tôi đang kiểm tra.",
        "repeat": "Tôi chưa nghe rõ. Vui lòng nói lại đầy đủ câu hỏi, không nêu thông tin cá nhân.",
        "ambiguous": "Tôi chưa xác định được một tư cách lưu trú cụ thể. Xin nhắc lại tư cách hiện tại của bạn và câu hỏi. Nếu cần so sánh, hãy liên hệ cơ quan có thẩm quyền.",
        "withhold": "Không thể cung cấp câu trả lời đã xác minh. Vui lòng liên hệ cơ quan phụ trách.",
        "demo": "Đây chỉ là cuộc gọi thử nghiệm, không phải tư vấn xuất nhập cảnh thực tế.",
        "clarify": "Vui lòng nói lại câu hỏi ban đầu cùng thông tin bổ sung.",
        "goodbye": "Cảm ơn bạn đã gọi."
    }
}

STATUS = re.compile(r"(?<![A-Z0-9])([A-Z]-\d{1,2}(?:-[A-Z0-9]{1,3})?)(?![A-Z0-9-])")
UNCERTAIN_CODE = re.compile(r"\b[A-H]\s*\d|(?:디|에프|이)\s*(?:투|포|세븐)|\b(?:dee|eff|ee)\s+(?:two|four|seven)\b", re.I)
HIGH_RISK = re.compile(r"소송|강제퇴거|불법체류|난민|행정심판|appeal|deport|asylum|overstay|trục xuất|tị nạn|quá hạn", re.I)
CONFIRM = {
    "ko": "체류자격을 {code} 로 들었습니다. 맞으면 일 번, 다시 말씀하시려면 이 번을 눌러 주세요.",
    "en": "I heard {code}. Press one to confirm, or two to say your question again.",
    "vi": "Tôi nghe thấy {code}. Bấm một để xác nhận, hoặc bấm hai để nói lại.",
}
CONTROLS = {
    "ko": "안내 중 우물정자를 누르면 다음 질문으로 넘어갑니다. 다시 들으려면 구 번을 누르세요.",
    "en": "During an answer press pound to interrupt or nine to repeat.",
    "vi": "Khi nghe trả lời, bấm phím thăng để ngắt hoặc bấm chín để nghe lại.",
}
for _lang in LANGS:
    MESSAGES[_lang]["greeting"] += " " + CONTROLS[_lang]


def validate_wav(blob):
    if not 44 < len(blob) <= MAX_WAV:
        raise ValueError("invalid audio length")
    with wave.open(io.BytesIO(blob), "rb") as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 2, 8000):
            raise ValueError("expected mono PCM16 8kHz WAV")
        n = w.getnframes()
        if not 0 < n <= 8000 * 20 or len(w.readframes(n)) != n * 2:
            raise ValueError("invalid audio frames")

def wav_bytes(pcm):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(pcm)
    return buf.getvalue()

def synth(lang, text):
    if lang not in LANGS or not isinstance(text, str) or not 0 < len(text) <= 1300:
        raise ValueError("invalid speech input")
    library = os.getenv("ARTEMIS_ESPEAK_LIBRARY") == "1"
    command = ([sys.executable, str(Path(__file__).with_name("local_speech.py")), lang] if library else
               ["espeak-ng", "-v", lang, "-s", "155", "--stdout", "--stdin"])
    speech = subprocess.run(command, input=text.encode(), stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, timeout=10, check=True).stdout
    fmt = ["-f", "s16le", "-ar", "22050", "-ac", "1"] if library else []
    pcm = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", *fmt, "-i", "pipe:0",
                          "-f", "s16le", "-ac", "1", "-ar", "8000", "pipe:1"],
                         input=speech, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                         timeout=10, check=True).stdout
    if not pcm or len(pcm) > 1_920_000:
        raise ValueError("invalid synthesized speech")
    return wav_bytes(pcm)

def uncertain_identifier(text):
    residual = STATUS.sub(" ", unicodedata.normalize("NFKC", text).upper())
    residual = re.sub(r"\bA (?=\d{1,3}(?:[.,]\d{3})+\s*(?:KRW|WON)\b)", "", residual)
    return bool(UNCERTAIN_CODE.search(residual) or re.search(
        r"(?<!\w)(?:[A-H]\s*[-–—−]\s*\d|[DEF]\s+(?:two|four|seven|hai|bốn|bảy)\b)",
        residual, re.I))


def private_number(text):
    # Narrow, conservative heuristic, not a complete PII detector. No text is persisted.
    # Preserve the transcript. Ignore invisible separators only for this check.
    probe = "".join("-" if unicodedata.category(c) == "Pd" or c == "−" else c
                    for c in unicodedata.normalize("NFKC", text) if unicodedata.category(c) != "Cf")
    return bool(re.search(r"\d(?:[\s()+.-]*\d){6,}|@|[A-Za-z]\d{3}[A-Za-z]\d{4}", probe))

def load_evidence(path):
    obj = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(obj, dict) or set(obj) != {"evidence"} or not isinstance(obj["evidence"], list):
        raise ValueError("expected separately reviewed voice evidence bundle")
    rows = obj["evidence"]
    if not 0 < len(rows) <= 100 or any(
        not isinstance(e, dict) or set(e) != {"id", "title", "text"} or
        any(not isinstance(e[k], str) or not e[k].strip() for k in ("id", "title", "text")) or
        len(e["text"]) > 6000 for e in rows
    ) or len({e["id"] for e in rows}) != len(rows):
        raise ValueError("invalid evidence bundle")
    return rows

def release_text(record, lang):
    # Speak ONLY the existing trust pipeline's released response, never raw model text.
    fallback = MESSAGES[lang]["withhold"]
    if not isinstance(record, dict) or record.get("reply_language", {}).get("language") != lang:
        return fallback
    release = record.get("released")
    if not isinstance(release, dict):
        return fallback
    provenance = record.get("released_provenance")
    if provenance not in {"model_generated", "model_generated_with_system_notice", "system_clarification"}:
        return fallback
    status = release.get("status")
    if status not in {"answered", "partial", "clarify"}:
        return fallback
    if provenance == "system_clarification" and status != "clarify":
        return fallback
    if provenance.startswith("model_generated"):
        if (record.get("guard") or {}).get("decision") != "release":
            return fallback
        if status != "clarify":
            citations = release.get("citations")
            if (not isinstance(citations, list) or not citations or
                any(not isinstance(c, str) for c in citations) or
                not set(citations) <= set(record.get("admissible_ids") or [])):
                return fallback
    answer, notice = release.get("answer"), release.get("system_notice")
    if not isinstance(answer, str) or not answer.strip() or (notice is not None and not isinstance(notice, str)):
        return fallback
    if STATUS.search(answer.upper()) and not re.search(r"[A-Za-z가-힣À-ỹ]", STATUS.sub("", answer.upper())):
        return fallback
    if (status == "partial" or provenance.endswith("notice")) and not (notice or "").strip():
        return fallback
    text = " ".join(x for x in (answer, notice, MESSAGES[lang]["clarify"] if status == "clarify" else None) if x)
    # Do not truncate a legal answer or omit a system notice.
    return text if len(text) <= MAX_ANSWER else fallback

class Pilot:
    def __init__(self, asr=None, guard=None, generate=None, evidence=None, registry=None, speech=synth, core=None, detect=False):
        self.asr, self.guard, self.generate = asr, guard, generate
        self.evidence, self.registry, self.speech = evidence, registry, speech
        self.core, self.detect = core, detect
        self.live = asr is not None and (core is not None or all(
            x is not None for x in (guard, generate, evidence, registry)))
        self.busy = threading.Lock()
        self.lock = threading.Lock()
        self.metrics = Counter()
        self.spent = {}
        self.challenges = {}
        self.cache = {}
        self.key = os.urandom(32)
        self.admission = threading.BoundedSemaphore(4)

    def count(self, event, n=1):
        with self.lock:
            self.metrics[event] += n

    def health(self):
        with self.lock:
            return dict(mode="reviewed" if self.live else "demo", busy=self.busy.locked(),
                        counters=dict(self.metrics))

    def prompt(self, lang, kind):
        # Only fixed, finite public messages. Never cache answers or caller audio.
        text = MESSAGES[lang][kind]
        key = (lang, kind)
        with self.lock:
            if key in self.cache:
                return self.cache[key]
        if kind == "greeting" and keypad.available(self):
            return self.speech(lang, text + " " + keypad.COPY[lang][0])
        audio = self.speech(lang, text)
        with self.lock:
            return self.cache.setdefault(key, audio)

    def menu(self):
        frames = []
        for lang in LANGS:
            with wave.open(io.BytesIO(self.prompt(lang, "menu")), "rb") as w:
                frames.append(w.readframes(w.getnframes()))
                frames.append(b"\x00" * 4000)
        return wav_bytes(b"".join(frames))

    def _proof(self, lang, text, blob, stamp, continuation, codes):
        # Bind readback to this audio, language, exact ASR text and topic. No transcript store.
        body = json.dumps([lang, text, stamp, continuation, sorted(codes)], ensure_ascii=False).encode() + blob
        return stamp + "." + hmac.digest(self.key, body, "sha256").hex()

    def turn(self, lang, blob):
        return self.process(lang, blob)[0]

    def fixed(self, lang, kind):
        self.count(kind)
        return self.prompt(lang, kind), {}

    def conflict(self, lang):
        self.count("withhold")
        return self.fixed(lang, "conflict")

    def deliver(self, lang, answer, codes, started, require_code=False):
        # No new or silently changed status identifier, including after NFKC.
        found = set(STATUS.findall(unicodedata.normalize("NFKC", answer).upper()))
        if uncertain_identifier(answer) or not found <= codes or (require_code and found != codes):
            self.count("identifier_veto")
            return self.fixed(lang, "withhold")
        if not answer.strip() or private_number(answer) or len(answer) > MAX_ANSWER:
            return self.fixed(lang, "withhold")
        audio = self.speech(lang, answer)
        if time.monotonic() - started >= 50:
            self.count("late")
            return self.fixed(lang, "withhold")
        self.count("released")
        return audio, {}

    def process(self, lang, blob, proof="", continuation="", *, phone=False):
        validate_wav(blob)
        started = time.monotonic()
        self.count("requests")
        self.count("language_" + lang)
        def message(kind):
            self.count(kind)
            return self.prompt(lang, kind), {}
        def unclear(kind):
            # The next turn must start over. No ASR text is promoted to a code.
            if phone and not proof and not continuation and keypad.available(self):
                self.count(kind)
                self.count("keypad_offered")
                return self.speech(lang, MESSAGES[lang][kind] + " " + keypad.COPY[lang][0]), {}
            return message(kind)

        if not self.live:
            return message("demo")
        if not self.busy.acquire(blocking=False):
            self.count("busy")
            return message("withhold")
        try:
            segments, info = self.asr.transcribe(io.BytesIO(blob), language=None if self.detect else lang, task="transcribe",
                                                 vad_filter=True, beam_size=3, condition_on_previous_text=False)
            if self.detect and (getattr(info, "language", None) != lang or
                                getattr(info, "language_probability", 0) < 0.80):
                self.count("language_uncertain")
                return unclear("repeat")
            parts = list(segments)
            if any(getattr(s, "avg_logprob", 0) < -0.85 or getattr(s, "no_speech_prob", 0) > 0.65 for s in parts):
                return unclear("repeat")
            text = unicodedata.normalize("NFKC", " ".join(s.text.strip() for s in parts)).strip()
            if not text:
                return unclear("repeat")
            if len(text) > 500 or private_number(text):
                return message("repeat")
            codes = set(STATUS.findall(text.upper()))
            # A recognized code does not make a second garbled code safe.
            if uncertain_identifier(text):
                self.count("uncertain_identifier")
                return unclear("withhold")
            resolve = getattr(self.core, "resolve_codes", None)
            if resolve and codes:
                resolved = resolve(text, lang)
                # Never invent a code, skip readback or choose between two subtypes.
                if not resolved or len(resolved) != 1 or not resolved <= codes:
                    self.count("withhold")
                    return message("ambiguous")
                if resolved != codes:
                    child = next(iter(resolved))
                    if not re.fullmatch(r"[A-Z]-[0-9]{1,2}-[0-9]{1,2}", child) or codes != {
                            child, child.rsplit("-", 1)[0]}:
                        return message("withhold")
                    self.count("manual_reference")
                codes = resolved
            if re.search(r"연장|extend|extension|gia hạn", text, re.I):
                self.count("topic_extension")
            elif re.search(r"자격.*변경|change.*status|chuyển đổi", text, re.I):
                self.count("topic_change")
            else:
                self.count("topic_other")
            if len(codes) > 1 or HIGH_RISK.search(text):
                return message("withhold")
            now = int(time.monotonic())
            # Each fresh readback receives an opaque one-use handle, even if
            # two clips are byte-identical in the same second. Keep only the
            # binding and expiry in memory. The pilot busy lock covers this turn.
            self.challenges = {k: v for k, v in self.challenges.items() if v[0] > now}
            if proof:
                pending = self.challenges.get(proof)
                if not pending or not codes:
                    return message("repeat")
                expected = self._proof(lang, text, blob, proof.split(".", 1)[0], continuation, codes)
                if not hmac.compare_digest(pending[1], expected):
                    return message("repeat")
                del self.challenges[proof]
            elif codes:
                if len(self.challenges) >= 128:
                    return message("withhold")
                code = next(iter(codes))
                prompt = self.speech(lang, CONFIRM[lang].format(code=keypad.spoken(code, lang)))
                ticket = str(now) + "." + os.urandom(32).hex()
                self.challenges[ticket] = (now + 90, self._proof(lang, text, blob, str(now), continuation, codes))
                self.count("confirmations")
                return prompt, {"X-Confirm": ticket}
            if not codes:
                # Whisper can drop the entire identifier. Only a generic topic
                # may ask for more information without explicit code readback.
                topic = getattr(self.core, "is_topic", None)
                if not topic or not topic(text, lang) or continuation:
                    self.count("identifier_veto")
                    return unclear("withhold")
                result = self.core.ask(text, lang)
                if result["route"] != "clarify":
                    return message("withhold")
                return self.speech(lang, result["answer"]), {"X-Continue": result["continuation"]}
            if self.core is not None:
                result = self.core.ask(text, lang, continuation or None)
                if result["route"] == "clarify":
                    return self.speech(lang, result["answer"]), {"X-Continue": result["continuation"]}
                if result["route"] == "source_conflict":
                    return self.conflict(lang)
                if result["route"] != "artemis":
                    return message("repeat" if result["status"] == "clarify" else "withhold")
                answer = result["answer"]
            else:
                today = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
                calls = 0
                def bounded(item):
                    nonlocal calls
                    calls += 1
                    if calls > 4:
                        raise RuntimeError("Call budget")
                    return self.generate(item)
                result = self.guard(text, None, self.evidence, self.registry, today, bounded)
                answer = release_text(result, lang)
                if answer == MESSAGES[lang]["withhold"]:
                    return message("withhold")
            return self.deliver(lang, answer, codes, started)
        except Exception:
            self.count("errors")
            return message("withhold")
        finally:
            self.count("processing_ms", int(1000 * (time.monotonic() - started)))
            self.busy.release()


def local_recognizer(path):
    folder = Path(path).resolve(strict=True)
    if not all((folder / name).is_file() for name in ("config.json", "model.bin", "tokenizer.json")):
        raise ValueError("Incomplete local ASR model")
    import onnxruntime
    onnxruntime.disable_telemetry_events()
    from faster_whisper import WhisperModel
    return WhisperModel(str(folder), device="cpu", compute_type="int8", local_files_only=True)


def real_pilot(args):
    # Research models and training fixtures must not be promoted by the voice service.
    if os.environ.get("ARTEMIS_VOICE_REVIEWED_PILOT") != "yes":
        raise SystemExit("Real model mode requires explicit reviewed-pilot authorization.")
    if not all((args.evidence, args.registry, args.asr_model)):
        raise SystemExit("Explicit evidence, registry and local ASR model paths are required.")
    if args.use_core:
        parent = Path(__file__).resolve().parent.parent
        sys.path.insert(0, str(parent))
        from artemis_service.engine import reviewed
        core = reviewed(Path(args.evidence), Path(args.registry))
        asr = local_recognizer(args.asr_model)
        return Pilot(asr=asr, core=core, detect=args.detect_language)
    evidence = load_evidence(args.evidence)
    for path in (args.evidence, args.registry):
        resolved = Path(path).resolve()
        if any(p in ("benchmarks", "validation", "datasets", "runs", "artemis_bootstrap") for p in resolved.parts):
            raise SystemExit("Research/evaluation data may not serve live callers.")
    registry_doc = json.loads(Path(args.registry).read_text(encoding="utf-8"))
    if registry_doc.get("kind") != "real_world":
        raise SystemExit("An independently controlled real-world registry is required.")
    parent = Path(__file__).resolve().parent.parent
    sys.path[:0] = [str(parent), str(parent / "artemis_bootstrap")]
    from waymaker_ai.evidence_registry import load_real_world_registry, content_sha256
    from artemis_runner import CudaTransformersAdapter
    import grounding_guard
    registry = load_real_world_registry(Path(args.registry))
    for e in evidence:
        rec = registry.get(e["id"])
        if (not rec or rec["content_sha256"] != content_sha256(e["text"]) or
            rec["review_state"] not in ("approved", "not_required") or
            rec["authority"] != "official" or rec["verification"]["result"] != "verified"):
            raise SystemExit("Every pilot document must match its verified registry record.")
        # Registry-controlled titles, not self-declared document titles, enter the prompt.
        if not isinstance(rec["source_locator"], str) or not rec["source_locator"].strip():
            raise SystemExit("Verified registry record is missing its source locator.")
        e["title"] = rec["source_locator"]
    asr = local_recognizer(args.asr_model)
    adapter = CudaTransformersAdapter(max_tokens=256, verify_weights=True,
                                     contract_version=grounding_guard.CONTRACT_VERSION)
    ready, _ = adapter.check_availability()
    if not ready:
        raise SystemExit("Pinned Artemis foundation unavailable; no fallback model.")
    def generate(item):
        response = adapter.generate(item)
        telemetry = response.telemetry or {}
        return telemetry.get("raw_output") if telemetry.get("execution_status") == "completed" else None
    return Pilot(asr, grounding_guard.run_case, generate, evidence, registry, detect=args.detect_language)

def handler(pilot, token, console=False):
    class VoiceHandler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(10)
        def log_message(self, *_):
            pass
        def authorized(self):
            value = self.headers.get("Authorization", "")
            return value.isascii() and hmac.compare_digest(value, "Bearer " + token)
        def send_audio(self, audio, headers=None):
            self.send_response(200)
            for key, value in (headers or {}).items():
                self.send_header(key, value)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(audio)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(audio)
        def do_GET(self):
            if console and self.path == "/console":
                if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
                    return self.send_error(403)
                body = Path(__file__).with_name("console.html").read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Security-Policy",
                                 "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                                 "media-src blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                return self.wfile.write(body)
            if not self.authorized():
                return self.send_error(401)
            if self.path == "/health":
                body = json.dumps(pilot.health()).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                return self.wfile.write(body)
            parts = self.path.split("/")
            try:
                if len(parts) == 3 and parts[1] == "keypad" and parts[2] in LANGS:
                    if not pilot.admission.acquire(blocking=False):
                        return self.send_error(429)
                    try:
                        return self.send_audio(*keypad.menu(pilot, parts[2]))
                    finally:
                        pilot.admission.release()
                if self.path == "/menu":
                    return self.send_audio(pilot.menu())
                if len(parts) == 4 and parts[1] == "prompt" and parts[2] in LANGS and parts[3] in MESSAGES[parts[2]]:
                    return self.send_audio(pilot.prompt(parts[2], parts[3]))
            except Exception:
                return self.send_error(503)
            self.send_error(404)
        def do_POST(self):
            if not self.authorized():
                return self.send_error(401)
            parts = self.path.split("/")
            if len(parts) != 3 or parts[1] not in ("turn", "keypad") or parts[2] not in LANGS:
                return self.send_error(404)
            try:
                length = int(self.headers.get("Content-Length", "0"))
                manual = parts[1] == "keypad"
                mime = "application/octet-stream" if manual else "audio/wav"
                size_ok = length == 2 if manual else 44 < length <= MAX_WAV
                if (not size_ok or self.headers.get("Content-Type") != mime
                        or self.headers.get("Transfer-Encoding") or len(self.headers.get_all("Content-Length")) != 1):
                    return self.send_error(400)
                blob = self.rfile.read(length)
                if len(blob) != length:
                    return self.send_error(400)
                proof, follow = self.headers.get("X-Confirm", ""), self.headers.get("X-Continue", "")
                if (proof and not re.fullmatch(r"[0-9]{1,16}[.][a-f0-9]{64}", proof)
                        or follow and not re.fullmatch("[A-Za-z0-9_-]{32}", follow)):
                    return self.send_error(400)
                if not pilot.admission.acquire(blocking=False):
                    return self.send_error(429)
                try:
                    if manual:
                        if follow or len(self.headers.get_all("X-Menu", [])) != 1:
                            return self.send_error(400)
                        pilot.count("requests")
                        return self.send_audio(*keypad.select(pilot, parts[2], blob, self.headers["X-Menu"], proof))
                    options = {"phone": True} if self.headers.get("X-Artemis-Phone") == "agi" else {}
                    audio, headers = pilot.process(parts[2], blob, proof, follow, **options)
                    return self.send_audio(audio, headers)
                finally:
                    pilot.admission.release()
            except (ValueError, wave.Error, EOFError):
                return self.send_error(400)
            except Exception:
                return self.send_error(503)
    return VoiceHandler

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--console", action="store_true", help="Enable localhost /console")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--mode", choices=("demo", "reviewed-pilot"), default="demo")
    parser.add_argument("--evidence")
    parser.add_argument("--registry")
    parser.add_argument("--asr-model")
    parser.add_argument("--detect-language", action="store_true",
                        help="Require automatic language detection to agree with the menu")
    parser.add_argument("--use-core", action="store_true", help="Requires the separate Core pilot and both approvals")
    args = parser.parse_args()
    token = os.environ.get("ARTEMIS_VOICE_TOKEN", "")
    if len(token) < 32 or not token.isascii() or not token.isalnum():
        raise SystemExit("Set a random alphanumeric ARTEMIS_VOICE_TOKEN (32+ characters).")
    if args.mode == "demo" and (args.use_core or args.detect_language):
        raise SystemExit("Core and language detection require reviewed-pilot mode.")
    pilot = Pilot() if args.mode == "demo" else real_pilot(args)
    # Refuse startup when one of the pilot's supported TTS voices is unavailable.
    for lang in LANGS:
        if os.getenv("ARTEMIS_ESPEAK_LIBRARY") != "1":
            voices = subprocess.run(["espeak-ng", "--voices=" + lang], capture_output=True,
                                    text=True, timeout=10, check=True).stdout
            if not any(line.split()[1:2] == [lang] for line in voices.splitlines()[1:]):
                raise SystemExit("Missing eSpeak NG voice: " + lang)
        for kind in MESSAGES[lang]:
            pilot.prompt(lang, kind)
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler(pilot, token, args.console)) as server:
        server.serve_forever()

if __name__ == "__main__":
    main()
