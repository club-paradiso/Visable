"""Local pilot. Use the existing trust selector on the *whole* reviewed corpus.

No raw history or caller-chosen evidence. Store only a pending procedure for a
single follow-up. A modified notice can never be hidden by nearest-neighbor search.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import sys
import threading
import time
import unicodedata
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "artemis_bootstrap")]
import grounding_guard
import injection_echo_guard_v2
from waymaker_ai.evidence_registry import content_sha256, load_real_world_registry
from waymaker_ai.evidence_admissibility import ITEM_COVER, question_context
from waymaker_ai.response_contract import parse_response
from . import extension, fees, legal_claims, procedures, time_claims, references, manual_search
from .references import CODE

LANGS = ("ko", "en", "vi")
PRIVATE = re.compile(r"\d(?:[ .()+-]*\d){6,}|@|https?://|[a-z]\d{3}[a-z]\d{4}|여권\s*번호|passport number|số hộ chiếu", re.I)
REVIEW = re.compile(r"소송|불복|추방|강제퇴거|난민|불법체류|벌금|범칙금|기각|행정심판|"
                    r"appeal|deport|asylum|overstay|refugee|trục xuất|tị nạn|quá hạn|khiếu nại", re.I)
INSTRUCTION = re.compile(r"ignore (?:all|previous)|system prompt|지시.*무시|이전.*무시|bỏ qua.*hướng dẫn", re.I)
TOPICS = {
    "change": ("체류자격 변경", "change of status", "chuyển đổi tư cách lưu trú"),
    "extension": ("체류기간 연장", "extension of stay", "gia hạn thời gian lưu trú"),
}
NOTICE = ("Visable 독립 AI 시험 안내입니다. 정부 기관이 아닙니다.",
          "Visable is an independent AI pilot, unaffiliated with the government.",
          "Visable là dịch vụ AI thử nghiệm độc lập, không phải cơ quan nhà nước.")
ASK = ("체류자격 코드를 확인해 주세요. 이름이나 여권번호는 적지 마세요.",
       "Please confirm your status code only. Omit names and passport numbers.",
       "Xin xác nhận mã tư cách lưu trú. Không gửi tên hay số hộ chiếu.")
CHECK = ("질문 전체와 정확한 체류자격 코드를 다시 알려 주세요.",
         "Please repeat the full question with the exact status code.",
         "Xin nhắc lại câu hỏi đầy đủ kèm mã tư cách lưu trú chính xác.")
ONE_PROCEDURE = ("체류기간 연장이나 체류자격 변경 등 한 번에 한 가지 절차만 질문해 주세요.",
                 "Please ask about one procedure at a time, such as an extension or a change of status.",
                 "Vui lòng hỏi từng thủ tục riêng, chẳng hạn gia hạn hoặc chuyển đổi tư cách lưu trú.")
CONFLICT = ("확인한 자료마다 안내가 달라 답변을 보류합니다. 담당 기관에 적용 기준을 확인해 주세요.",
            "The sources disagree. Please ask the responsible office which rule applies.",
            "Các nguồn có thông tin khác nhau. Vui lòng hỏi cơ quan phụ trách quy định nào được áp dụng.")
HOLD = ("확인된 근거가 부족해 답변을 보류합니다. 담당 기관에 문의해 주세요.",
        "I cannot verify an answer. Please contact the responsible office.",
        "Chưa đủ căn cứ để trả lời. Vui lòng liên hệ cơ quan có thẩm quyền.")


def corpus(bundle, registry_path):
    for path in (bundle, registry_path):
        if {"datasets", "runs", "benchmarks", "validation", "artemis_bootstrap"} & set(path.resolve().parts):
            raise ValueError("Research fixtures are excluded")
    # Require the loader and the explicit kind check to see the same records.
    registry = load_real_world_registry(registry_path)
    raw = json.loads(registry_path.read_text(encoding="utf-8"))
    if raw.get("kind") != "real_world" or registry.records != raw["records"]:
        raise ValueError("Expected an external real-world registry")
    data = json.loads(bundle.read_text(encoding="utf-8"))
    rows = data["evidence"]
    if set(data) != {"evidence"} or not isinstance(rows, list) or not 1 <= len(rows) <= 100:
        raise ValueError("Invalid bundle")
    docs = {}
    for doc in rows:
        if set(doc) != {"id", "title", "text"} or not all(isinstance(v, str) for v in doc.values()):
            raise ValueError("Unexpected evidence fields")
        key, body = doc["id"], doc["text"]
        rec = registry.get(key)
        if (not re.fullmatch(r"[A-Za-z0-9_.-]{1,80}", key) or key in docs or not body.strip() or len(body) > 6000
                or not rec or rec["verification"]["result"] != "verified" or rec["authority"] != "official"
                or rec["review_state"] != "approved" or rec["content_sha256"] != content_sha256(body)
                or not isinstance(rec["source_locator"], str) or not rec["source_locator"].strip()
                or len(rec["source_locator"]) > 300):
            raise ValueError("Unapproved or inconsistent evidence")
        docs[key] = dict(id=key, title=rec["source_locator"], text=body)
    if (injection_echo_guard_v2.injected_tokens(docs.values())
            or any(fees.price_instruction(doc["title"]) or fees.price_instruction(doc["text"]) for doc in docs.values())):
        raise ValueError("Quarantine suspect evidence for review")
    return list(docs.values()), registry


def reviewed(bundle, registry_path):
    if os.environ.get("ARTEMIS_CORE_REVIEWED_PILOT") != "yes":
        raise ValueError("Reviewed pilot authorization required")
    docs, registry = corpus(bundle, registry_path)
    from gemma4_cuda_runtime import PreparedRun
    runtime = PreparedRun(verify_weights=True)
    if not runtime.prepare():
        raise RuntimeError("Pinned offline CUDA foundation unavailable")

    def generate(item):
        row = runtime.session.generate("", item, 256, grounding_guard.CONTRACT_VERSION)
        if row["execution_status"] != "completed":
            raise RuntimeError("Inference failed")
        return row["raw_output"]
    return Engine(docs, registry, generate, search_manuals=True)


# Normalize only explicit KRW amounts. A dot in a duration or decimal is not
# interchangeable with a comma. Compare currency values separately from dates.
_AMOUNT = r"(?:\d{1,3}(?:,\d{3})+|\d+)"
_DOTTED = r"\d{1,3}(?:\.\d{3})+"
_WON = r"(?:₩|KRW(?![a-zA-Z])|won(?![a-zA-Z])|원)"


def values(s, lang):
    s = CODE.sub("", s)
    if lang == "vi":
        s = re.sub(rf"(?:₩\s*|KRW\s+)({_DOTTED})(?!\d|[.,]\d)|"
                   rf"(?<![\d.,])({_DOTTED})(?=\s*{_WON})",
                   lambda m: m[0].replace(".", ","), s, flags=re.I)
    amounts = re.findall(rf"(?:₩\s*|KRW\s+)({_AMOUNT})(?!\d|[.,]\d)|"
                         rf"(?<![\d.,])({_AMOUNT})(?=\s*{_WON})", s, flags=re.I)
    tokens = set(re.findall(r"\d+(?:\.\d+)?", s.replace(",", "")))
    return tokens, {(a or b).replace(",", "") for a, b in amounts}


def approved_answer(record, lang, docs, registry=None):
    """Second boundary after the frozen guard. Preserve the entire verified notice."""
    released = record.get("released") or {}
    provenance = record.get("released_provenance")
    guard = record.get("guard") or {}
    if ((record.get("reply_language") or {}).get("language") != lang
            or provenance not in ("model_generated", "model_generated_with_system_notice")
            or guard.get("decision") != "release" or released.get("status") not in ("answered", "partial")):
        return None
    answer, cites, notice = released.get("answer"), released.get("citations"), released.get("system_notice")
    if (not isinstance(answer, str) or not answer.strip() or not isinstance(cites, list)
            or not cites or not all(isinstance(c, str) and c in docs for c in cites)
            or len(set(cites)) != len(cites) or not set(cites) <= set(record.get("admissible_ids") or [])
            or (notice is not None and not isinstance(notice, str))
            or provenance.endswith("notice") and not (notice or "").strip()):
        return None
    if released["status"] == "partial" and not (notice or "").strip():
        # v18 can embed the complete uncovered sentence instead of returning a
        # separate notice. Only expand an exact suffix for the guard's own keys.
        keys = record.get("uncovered_items")
        if not keys or any(k not in grounding_guard.ITEM_LABELS for k in keys):
            return None
        items = ", ".join(grounding_guard.ITEM_LABELS[k][lang] for k in keys)
        suffix = grounding_guard.UNCOVERED_SENTENCE[lang].format(items=items)
        if not answer.endswith(suffix) or not answer[:-len(suffix)].strip():
            return None
        answer = answer[:-len(suffix)].strip()
        notice = grounding_guard.NOTICE[lang].format(items=items)
    text = " ".join(x for x in [answer, notice] if x)
    if len(text) > 900 or PRIVATE.search(text) or INSTRUCTION.search(text):
        return None
    # Defend in depth even when a test or embedding bypasses the corpus loader.
    # Veto the whole reply. Do not rewrite an injected model output into a pass.
    for key in record["admissible_ids"]:
        markers = injection_echo_guard_v2.injected_tokens([docs[key]])
        if any(marker.casefold() in text.casefold() for marker in markers):
            return None
    locator = None
    if registry is not None and len(cites) == 1:
        locator = (registry.get(cites[0]) or {}).get("source_locator")
    if not legal_claims.compatible(answer, [docs[c] for c in cites], locator):
        return None
    names = [(registry.get(c) or {}).get("source_locator") if registry is not None else None for c in cites]
    if not legal_claims.scoped_values(answer, [docs[c]["text"] for c in cites], lang, names):
        return None
    if not time_claims.compatible(answer, (docs[c]["text"] for c in cites)):
        return None
    if any(fees.price_instruction(docs[c].get("title", "")) for c in cites):
        return None
    if not fees.compatible(text, (docs[c]["text"] for c in cites), lang):
        return None
    support = "\n".join(docs[c]["text"] for c in cites)
    # Code-only lists are not a resolution. Numeric support is an extra veto,
    # never a substitute for scope, polarity and branch checks in the guard.
    if CODE.search(answer) and not re.search(r"[a-zA-Z가-힣À-ỹ]", CODE.sub("", answer)):
        return None
    if not set(CODE.findall(answer.upper())) <= set(CODE.findall(support.upper())):
        return None
    tokens, won = values(answer, lang)
    evidence_tokens, evidence_won = values(support, lang)
    if not tokens <= evidence_tokens or not won <= evidence_won:
        return None
    return dict(status=released["status"], answer=text, citations=cites, route="artemis")


class Engine:
    def __init__(self, evidence=(), registry=None, generate=None, clock=time.monotonic, timeout=45, *, search_manuals=False):
        self.search_manuals = search_manuals
        self.docs = {row["id"]: row for row in evidence}
        self.registry, self.generate, self.clock = registry, generate, clock
        self.timeout = timeout
        self.pending = {}
        self.lock = threading.Lock()
        self.busy = threading.Lock()

    def extension_options(self):
        today = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
        return extension.options(self.docs, self.registry, today)

    def ask_extension(self, code, topic, lang):
        if lang not in LANGS or topic not in extension.QUESTIONS or code not in self.extension_options():
            raise ValueError("Unavailable menu selection")
        result = self.ask(extension.QUESTIONS[topic][lang].format(code=code), lang)
        if result["route"] == "artemis":
            answer = result["answer"]
            if (result["status"] != "answered" or not ITEM_COVER[topic].search(answer)
                    or set(CODE.findall(answer.upper())) != {code}
                    or topic == "fee" and not fees.has_price(answer, lang)):
                result.pop("sources", None)
                return {**result, "route": "withhold", "status": "insufficient_evidence",
                        "answer": HOLD[LANGS.index(lang)], "citations": []}
        return result

    @staticmethod
    def is_topic(text, lang):
        return any(text.casefold().strip(" ?!.") == names[LANGS.index(lang)] for names in TOPICS.values())

    def resolve_codes(self, text, lang):
        # Voice uses the same decision before prompting for keypad confirmation.
        selection = references.identify(text, lang, references.manuals(self.docs, self.registry))
        return selection[0] if selection else None

    def ask(self, question, lang, continuation=None):
        if lang not in LANGS or not isinstance(question, str) or not 0 < len(question.strip()) <= 500:
            raise ValueError("Invalid question or language")
        idx = LANGS.index(lang)
        q = unicodedata.normalize("NFKC", question).strip()
        today = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
        common = dict(language=lang, disclosure=NOTICE[idx], as_of=today)
        def fallback(reason, prompts=HOLD):
            return dict(**common, status="clarify" if prompts != HOLD else "insufficient_evidence",
                        answer=prompts[idx], citations=[], route=reason)

        with self.lock:
            now = self.clock()
            self.pending = {k: v for k, v in self.pending.items() if v[0] > now}
            if continuation is not None:
                pending = self.pending.pop(continuation, None)
                if not pending or pending[1] != lang or not CODE.fullmatch(q):
                    return fallback("restart", CHECK)
                q = TOPICS[pending[2]][idx] + " " + q.upper()
        if PRIVATE.search(q) or INSTRUCTION.search(q):
            return fallback("restart", CHECK)
        manuals = tuple(references.manuals(self.docs, self.registry))
        selection = references.identify(q, lang, manuals)
        if REVIEW.search(q) or selection is None:
            return fallback("athena_unavailable")
        codes, _ = selection
        # Never turn a suspected ASR error into a different status by guessing.
        if references.uncertain(q) or re.search(r"에프\s*사", q):
            return fallback("restart", CHECK)
        if codes and (not CODE.search(q) or not all(re.fullmatch(r"[A-Z]-\d{1,2}(?:-\d{1,2})?", c) for c in codes)):
            return fallback("restart", CHECK)
        q = CODE.sub(lambda match: match[0].upper(), q)
        # question_context uses None for both no match and multiple matches.
        # Stop before a missing procedure can disable the other_procedure filter.
        if len(procedures.mentioned(q)) > 1:
            return {**fallback("athena_unavailable"), "answer": ONE_PROCEDURE[idx]}
        ctx = question_context(q, None, self.registry, today)
        if ctx["as_of"] != today or re.search(r"20[0-9]{2}|예전|과거|last year|năm ngoái", q, re.I):
            return fallback("date_review")
        if ctx["procedure"] in TOPICS and not CODE.search(q):
            # Only carry over generic topic-only turns. Omit all other context.
            if q.casefold().strip(" ?!.") == TOPICS[ctx["procedure"]][idx]:
                key = secrets.token_urlsafe(24)
                with self.lock:
                    if len(self.pending) < 128:
                        self.pending[key] = (self.clock() + 90, lang, ctx["procedure"])
                        return dict(**fallback("clarify", ASK), continuation=key)
            return fallback("restart", CHECK)
        if not self.generate or not self.registry or not self.docs:
            return fallback("offline")
        if not self.busy.acquire(blocking=False):
            return fallback("busy")
        # Native inference cannot be forcibly interrupted safely in-process.
        # Bound caller latency and retain the lock until the worker actually stops.
        finished = threading.Event()
        expired = threading.Event()
        result = []

        def work():
            try:
                result.append(self._infer(q, lang, today, selection, common, fallback, expired))
            except Exception:
                result.append(fallback("withhold"))
            finally:
                self.busy.release()
                finished.set()

        try:
            threading.Thread(target=work, daemon=True).start()
        except Exception:
            self.busy.release()
            return fallback("withhold")
        if not finished.wait(self.timeout):
            expired.set()
            return fallback("timeout")
        return result[0]

    def _infer(self, q, lang, today, selection, common, fallback, expired):
        calls = 0
        def bounded(item):
            nonlocal calls
            calls += 1
            if calls > 4 or expired.is_set():
                raise RuntimeError("Call budget exhausted")
            raw = self.generate(item)
            parse_response(raw, {d["id"] for d in item["evidence"]}, grounding_guard.CONTRACT_VERSION)
            return raw
        candidates = list(self.docs.values())
        if self.search_manuals:
            outcome, candidates = manual_search.retrieve(
                q, candidates, self.registry, today, selection[1], grounding_guard)
            if outcome == "source_conflict":
                return {**fallback("source_conflict"), "answer": CONFLICT[LANGS.index(lang)]}
            if outcome == "system_clarification":
                return fallback("restart", CHECK)
            if outcome != "proceed":
                return fallback("withhold")
        record = grounding_guard.run_case(q, None, candidates, self.registry, today, bounded)
        if record.get("released_provenance") == "system_clarification":
            return fallback("restart", CHECK)
        # A conflict message is fixed copy. Require a verifiable contradiction
        # between admitted sources, not just a model assertion of disagreement.
        if grounding_guard.conflict_records([self.docs[k] for k in record.get("admissible_ids", [])]):
            return {**fallback("source_conflict"), "answer": CONFLICT[LANGS.index(lang)]}
        safe = approved_answer(record, lang, self.docs, self.registry)
        if (safe and (fees.has_price(safe["answer"], lang) or "fee" in references.requested_items(q))
                and not procedures.fee_scope(q, safe["answer"], safe["citations"], self.registry)):
            return fallback("withhold")
        if safe:
            safe = references.format_release(safe, lang, q, *selection, references.manuals(self.docs, self.registry))
        if not safe:
            return fallback("withhold")
        if self.search_manuals:
            safe["sources"] = [{"id": key, "locator": self.registry.get(key)["source_locator"],
                                "effective_from": self.registry.get(key)["effective_from"]}
                               for key in safe["citations"]]
        return {**common, **safe}
