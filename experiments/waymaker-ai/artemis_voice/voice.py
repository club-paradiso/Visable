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
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo
import wave

LANGS = ("ko", "en", "vi")  # grounding_guard v18 supports only these languages
MAX_WAV = 512_000
MAX_ANSWER = 900
MESSAGES = {
    "ko": {
        "menu": "한국어는 일 번을 눌러 주세요.",
        "greeting": "안녕하세요. 비저블의 독립적인 AI 시험 안내 서비스입니다. 정부 기관이 아닙니다. 일반 정보만 안내합니다. 여권번호나 등록번호, 이름은 말씀하지 마세요. 질문 전체를 말씀해 주세요. 별표를 누르면 종료됩니다.",
        "wait": "확인하고 있습니다.",
        "repeat": "잘 듣지 못했습니다. 개인정보 없이 질문 전체를 다시 말씀해 주세요.",
        "withhold": "확인된 답변을 제공하기 어렵습니다. 담당 기관에 직접 문의해 주세요.",
        "demo": "현재는 시험 통화 모드로, 실제 출입국 답변을 제공하지 않습니다.",
        "clarify": "앞의 질문과 추가 정보를 함께 말씀해 주세요.",
        "goodbye": "이용해 주셔서 감사합니다."
    },
    "en": {
        "menu": "For English, press two.",
        "greeting": "Welcome to Visable, an independent AI pilot, not a government office. We provide general information only. Do not share names, passport numbers or registration numbers. Please ask your complete question. Press star to end.",
        "wait": "I am checking.",
        "repeat": "I did not hear that clearly. Please repeat the whole question without personal information.",
        "withhold": "I cannot provide a verified answer. Please contact the responsible office.",
        "demo": "This is a test call only, not a live immigration consultation.",
        "clarify": "Please repeat your original question together with the additional information.",
        "goodbye": "Thank you for calling."
    },
    "vi": {
        "menu": "Tiếng Việt, bấm phím ba.",
        "greeting": "Xin chào. Đây là dịch vụ AI thử nghiệm độc lập của Visable, không phải cơ quan nhà nước. Chỉ cung cấp thông tin chung. Không cung cấp tên hoặc số hộ chiếu hay số đăng ký. Vui lòng nói đầy đủ câu hỏi. Bấm phím sao để kết thúc.",
        "wait": "Tôi đang kiểm tra.",
        "repeat": "Tôi chưa nghe rõ. Vui lòng nói lại đầy đủ câu hỏi, không nêu thông tin cá nhân.",
        "withhold": "Không thể cung cấp câu trả lời đã xác minh. Vui lòng liên hệ cơ quan phụ trách.",
        "demo": "Đây chỉ là cuộc gọi thử nghiệm, không phải tư vấn xuất nhập cảnh thực tế.",
        "clarify": "Vui lòng nói lại câu hỏi ban đầu cùng thông tin bổ sung.",
        "goodbye": "Cảm ơn bạn đã gọi."
    }
}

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
    speech = subprocess.run(["espeak-ng", "-v", lang, "-s", "155", "--stdout", "--stdin"],
                            input=text.encode(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                            timeout=10, check=True).stdout
    pcm = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", "pipe:0",
                          "-f", "s16le", "-ac", "1", "-ar", "8000", "pipe:1"],
                         input=speech, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                         timeout=10, check=True).stdout
    if not pcm or len(pcm) > 1_920_000:
        raise ValueError("invalid synthesized speech")
    return wav_bytes(pcm)

def private_number(text):
    # Narrow, conservative heuristic, not a complete PII detector. No text is persisted.
    return bool(re.search(r"\d(?:[\s-]*\d){6,}|[\w.+-]+@[\w.-]+\.\w+", text))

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
    if status == "partial" and not notice:
        return fallback
    text = " ".join(x for x in (answer, notice, MESSAGES[lang]["clarify"] if status == "clarify" else None) if x)
    # Do not truncate a legal answer or omit a system notice.
    return text if len(text) <= MAX_ANSWER else fallback

class Pilot:
    def __init__(self, asr=None, guard=None, generate=None, evidence=None, registry=None, speech=synth):
        self.asr, self.guard, self.generate = asr, guard, generate
        self.evidence, self.registry, self.speech = evidence, registry, speech
        self.live = all(x is not None for x in (asr, guard, generate, evidence, registry))
        self.busy = threading.Lock()

    def prompt(self, lang, kind):
        return self.speech(lang, MESSAGES[lang][kind])

    def menu(self):
        frames = []
        for lang in LANGS:
            with wave.open(io.BytesIO(self.prompt(lang, "menu")), "rb") as w:
                frames.append(w.readframes(w.getnframes()))
                frames.append(b"\x00" * 4000)
        return wav_bytes(b"".join(frames))

    def turn(self, lang, blob):
        validate_wav(blob)
        if not self.live:
            return self.prompt(lang, "demo")
        if not self.busy.acquire(blocking=False):
            return self.prompt(lang, "withhold")
        try:
            segments, _ = self.asr.transcribe(io.BytesIO(blob), language=lang, task="transcribe",
                                              vad_filter=True, beam_size=3, condition_on_previous_text=False)
            text = " ".join(s.text.strip() for s in segments).strip()
            if not text or len(text) > 500 or private_number(text):
                return self.prompt(lang, "repeat")
            # Pilot turns are intentionally stateless. No caller ID, audio, transcript or raw generation
            # is logged or added to the existing evaluation record.
            today = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
            calls = 0
            def bounded(item):
                nonlocal calls
                calls += 1
                if calls > 4:
                    return None
                return self.generate(item)
            result = self.guard(text, None, self.evidence, self.registry, today, bounded)
            return self.speech(lang, release_text(result, lang))
        except Exception:
            return self.prompt(lang, "withhold")
        finally:
            self.busy.release()

def real_pilot(args):
    # Research models and training fixtures must not be promoted by the voice service.
    if os.environ.get("ARTEMIS_VOICE_REVIEWED_PILOT") != "yes":
        raise SystemExit("Real model mode requires explicit reviewed-pilot authorization.")
    if not all((args.evidence, args.registry, args.asr_model)):
        raise SystemExit("Explicit evidence, registry and local ASR model paths are required.")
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
    from faster_whisper import WhisperModel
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
    asr = WhisperModel(str(Path(args.asr_model).resolve()), device="cpu", compute_type="int8", local_files_only=True)
    adapter = CudaTransformersAdapter(max_tokens=256, verify_weights=True,
                                     contract_version=grounding_guard.CONTRACT_VERSION)
    ready, _ = adapter.check_availability()
    if not ready:
        raise SystemExit("Pinned Artemis foundation unavailable; no fallback model.")
    def generate(item):
        response = adapter.generate(item)
        telemetry = response.telemetry or {}
        return telemetry.get("raw_output") if telemetry.get("execution_status") == "completed" else None
    return Pilot(asr, grounding_guard.run_case, generate, evidence, registry)

def handler(pilot, token):
    class VoiceHandler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(10)
        def log_message(self, *_):
            pass
        def authorized(self):
            return hmac.compare_digest(self.headers.get("Authorization", ""), "Bearer " + token)
        def send_audio(self, audio):
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(audio)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(audio)
        def do_GET(self):
            if not self.authorized():
                return self.send_error(401)
            parts = self.path.split("/")
            try:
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
            if len(parts) != 3 or parts[1] != "turn" or parts[2] not in LANGS:
                return self.send_error(404)
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 44 < length <= MAX_WAV or self.headers.get("Content-Type") != "audio/wav":
                    return self.send_error(400)
                blob = self.rfile.read(length)
                if len(blob) != length:
                    return self.send_error(400)
                audio = pilot.turn(parts[2], blob)
                return self.send_audio(audio)
            except (ValueError, wave.Error, EOFError):
                return self.send_error(400)
            except Exception:
                return self.send_error(503)
    return VoiceHandler

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--mode", choices=("demo", "reviewed-pilot"), default="demo")
    parser.add_argument("--evidence")
    parser.add_argument("--registry")
    parser.add_argument("--asr-model")
    args = parser.parse_args()
    token = os.environ.get("ARTEMIS_VOICE_TOKEN", "")
    if len(token) < 32 or not token.isascii() or not token.isalnum():
        raise SystemExit("Set a random alphanumeric ARTEMIS_VOICE_TOKEN (32+ characters).")
    pilot = Pilot() if args.mode == "demo" else real_pilot(args)
    # Refuse startup when one of the pilot's supported TTS voices is unavailable.
    for lang in LANGS:
        voices = subprocess.run(["espeak-ng", "--voices=" + lang], capture_output=True, text=True, check=True).stdout
        if not any(line.split()[1:2] == [lang] for line in voices.splitlines()[1:]):
            raise SystemExit("Missing eSpeak NG voice: " + lang)
        pilot.prompt(lang, "greeting")
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler(pilot, token)) as server:
        server.serve_forever()

if __name__ == "__main__":
    main()
