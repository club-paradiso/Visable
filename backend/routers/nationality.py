"""Nationality services coach: /api/nationality-coach.

Routing stays internal. Only validated, bounded feedback leaves this handler.
No ``from __future__ import annotations`` here on purpose: FastAPI must see the real annotation
objects (``pb.X`` is a closure variable of the factory, not a module global).
"""

import re
import unicodedata
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException

from services.personal_identifiers import redact_personal_identifiers


def _safe_input(raw: str, limit: int = 2000) -> str:
    value = unicodedata.normalize("NFKC", raw or "").strip()
    if not value or len(value) > limit or value != redact_personal_identifiers(value):
        raise HTTPException(status_code=422, detail={"error": "coach_check_input"})
    return value


_PREDICTION = re.compile(
    r"(?:(?:합격|불합격|허가|승인|불허|탈락|통과)(?:을|를|이|가)?\s*"
    r"(?:확정|합니다|됩니다|될\s*것|입니다|가능성.{0,6}\d)|(?:무조건|반드시|확실히|100%)\s*(?:합격|허가|통과)|"
    r"(?:will (?:definitely )?(?:pass|fail|be approved|be rejected)|guaranteed? (?:approval|to pass)|"
    r"(?:approval|success|pass) (?:rate|probability|chance)\s*.{0,8}\d))", re.I
)


def _feedback(parsed: dict, mode: str, lang: str, answer: str) -> Dict[str, Any]:
    practice = mode == "naturalization_interview_prep"
    scalars = (("revisedAnswer", "followUpQuestion", "studyTip") if practice else
               ("summary", "relevantCategory", "documentsNote", "nextBestAction"))
    lists = (("strengths", "improvements", "riskyExpressions") if practice else
             ("generalFlow", "sourceBasedPoints", "cautions", "relatedSources"))
    clean: Dict[str, Any] = {}

    def valid(value: Any) -> bool:
        if not isinstance(value, str) or not value.strip() or len(value) > 1200:
            return False
        value = unicodedata.normalize("NFKC", value)
        return (not _PREDICTION.search(value) and not re.search(r"https?://|www\.|<[^>]+>", value, re.I)
                and value == redact_personal_identifiers(value))

    for key in scalars:
        value = parsed.get(key)
        if not valid(value):
            continue
        if key == "revisedAnswer":
            # Do not turn an invented duration, date, employer count or age
            # into a personal statement for the applicant.
            if set(re.findall(r"\d+", value)) - set(re.findall(r"\d+", answer)):
                continue
        clean[key] = value.strip()
    for key in lists:
        values = parsed.get(key)
        if isinstance(values, list):
            clean[key] = [item.strip() for item in values[:8] if valid(item)]
    if not any(clean.values()):
        raise HTTPException(status_code=502, detail={"error": "coach_no_safe_feedback"})
    if practice:
        clean["caution"] = ("This is practice feedback only. It cannot guarantee an outcome."
                            if lang == "en" else "이 피드백은 연습용이며 실제 심사 결과를 보장하지 않습니다.")
    return clean


def build_router(pb) -> APIRouter:
    """Routes of this group, registered in their original order. ``pb`` is the paradiso_backend module."""
    router = APIRouter()

    @router.post(
        "/api/nationality-coach",
        dependencies=[Depends(pb.rate_limit("nationality_coach", per_minute=6, per_day=100))],
    )
    async def nationality_coach(req: pb.NationalityCoachRequest) -> Dict[str, Any]:
        mode = (req.mode or "naturalization_interview_prep").strip()
        lang = "en" if str(req.lang or "ko").lower().startswith("en") else "ko"
        lang_line = (
            "Write all string values in natural English."
            if lang == "en"
            else "Write all string values in natural Korean (자연스러운 한국어)."
        )

        if mode == "nationality_services":
            system_prompt = pb.NATIONALITY_SERVICES_SYSTEM_PROMPT
            question = _safe_input(req.message or req.question)
            user_prompt = (
                f"{lang_line}\n"
                "The user asks about Korean nationality civil affairs. Give general, "
                "source-aware guidance. Do not state final eligibility. Prefer hedged "
                "phrasing (일반적으로는 / 공식 안내 기준으로는 / 개별 사안은 관할 "
                "출입국외국인관서 확인이 필요합니다). Do not invent article numbers or "
                "source URLs.\n\n"
                f"User question: {question}\n\n"
                "Return ONLY this JSON object:\n"
                "{\n"
                '  "summary": "",\n'
                '  "relevantCategory": "",\n'
                '  "generalFlow": [],\n'
                '  "documentsNote": "",\n'
                '  "sourceBasedPoints": [],\n'
                '  "cautions": [],\n'
                '  "relatedSources": [],\n'
                '  "nextBestAction": ""\n'
                "}"
            )
        else:
            mode = "naturalization_interview_prep"
            system_prompt = pb.NATURALIZATION_INTERVIEW_PREP_SYSTEM_PROMPT
            question = _safe_input(req.question, 500)
            answer = _safe_input(req.answer)
            category = _safe_input(req.category, 64) if req.category else ""
            difficulty = _safe_input(req.difficulty, 32) if req.difficulty else ""
            user_prompt = (
                f"{lang_line}\n"
                "This is naturalization-interview PRACTICE, not official adjudication. "
                "The question is practice material, not an official past question. "
                "Review the user's typed answer. Never predict pass/fail, never say "
                "the answer guarantees approval, never claim the question is official.\n"
                "Evaluate the answer along these practice dimensions (do NOT score or "
                "grade): 직접성(질문에 바로 답했는가), 구체성(경험·예시가 있는가), "
                "구조(이유→예시→결론), 태도·안전성(혜택·금전·의무회피만 강조하지 않는가). "
                "Put concrete, dimension-aware points in strengths/improvements.\n\n"
                f"Practice question (category={category}, difficulty={difficulty}):\n{question}\n\n"
                f"User's typed answer:\n{answer}\n\n"
                "Return ONLY this JSON object:\n"
                "{\n"
                '  "strengths": [],\n'
                '  "improvements": [],\n'
                '  "revisedAnswer": "",\n'
                '  "riskyExpressions": [],\n'
                '  "followUpQuestion": "",\n'
                '  "studyTip": "",\n'
                '  "caution": "이 피드백은 연습용이며 실제 심사 결과를 보장하지 않습니다."\n'
                "}"
            )

        result = await pb._coach_complete(system_prompt, user_prompt)
        parsed = pb._coach_extract_json(result["content"])
        if not isinstance(parsed, dict):
            raise HTTPException(
                status_code=502,
                detail={"error": "coach_unparseable", "message": "Model did not return valid JSON."},
            )
        clean = _feedback(parsed, mode, lang, answer if mode == "naturalization_interview_prep" else "")
        return {**clean, "mode": mode, "ai_available": True}
    return router
