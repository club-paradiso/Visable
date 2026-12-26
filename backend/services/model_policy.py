"""Visable model role policy.

This module keeps model routing policy explicit and testable:

- Gemma is the default low-risk router / translation model.
- Gemma 4 31B is the Basic final-answer model (Gemma 4 26B as fallback), and
  Gemma 4 26B is the Fast model (31B as fallback).
- Gemma 4 31B is the verifier / structured audit model.
- China-origin model families are reserved for Chinese-language tasks only by policy.

Why Gemma only (2026-10-21): on OpenRouter a ':free' route is governed by the
terms of the provider that serves it, not by the model licence. The NVIDIA
(Nemotron) ':free' routes are served under the NVIDIA API Trial terms, which
exclude production use and personal data, and the Thinking Machines (Inkling)
':free' routes under a free research tier that excludes personal data and keeps
a licence to train on prompts and outputs. Of the free routes that remain, only
Gemma 4 (served by Google AI Studio) is a general chat model outside the
China-only families. See docs/ai/waymaker-genesis/09-training-and-distillation.md
§6 and 15-security-and-deployment.md (SEC-02).

The module never reads or exposes provider secrets. It only resolves public model
catalog identifiers from environment variables.
"""
from __future__ import annotations

import os
import re
import unicodedata
from typing import Any, Dict, List, Optional, Sequence

MODEL_POLICY_VERSION = "waymaker-routing-v2"
OPENROUTER_MODEL_OVERRIDE_OPT_IN_ENV = "OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES"

# Employment interpretation uses exactly this Groq model and never silently
# falls back to another hosted/paid provider. Using it at no cost additionally
# requires the deployment's Groq organization to remain on the Free plan.
EMPLOYMENT_GROQ_FREE_MODEL = "openai/gpt-oss-20b"

DEFAULT_ROUTER_MODEL = "google/gemma-4-31b-it:free"
DEFAULT_TRANSLATION_MODEL = "google/gemma-4-31b-it:free"

# Basic answer tier (final answers). Both identifiers were checked against
# OpenRouter's public catalog on 2026-10-21. Both are served by one provider
# (Google AI Studio), so an outage there takes the whole chain down and the
# deterministic answer is shown; that is the accepted cost of leaving the
# NVIDIA trial and Thinking Machines research-tier routes (see the module
# docstring).
DEFAULT_FINAL_ANSWER_MODEL = "google/gemma-4-31b-it:free"
DEFAULT_FINAL_ANSWER_MODEL_CANDIDATES: List[str] = [
    "google/gemma-4-31b-it:free",
    "google/gemma-4-26b-a4b-it:free",
]

# ---------------------------------------------------------------------------
# Answer-speed tiers ("Waymaker" answer modes)
# ---------------------------------------------------------------------------
# Waymaker sends auto on each turn. Other API consumers retain the legacy
# Basic default and explicit tier contracts. Auto never crosses model families
# on a retry or accepts a caller-supplied model id.
ANSWER_MODES = ("auto", "fast", "basic", "pro")
DEFAULT_ANSWER_MODE = "basic"

# Fast is a latency promise for genuinely small questions, not a request to
# answer a source-heavy or multi-factor immigration problem with a weaker
# model.  These issue families are deterministic signals that the Basic chain
# is the safer minimum.  The list intentionally uses issue *types* produced by
# legal_analysis rather than visa-code exceptions.
_BASIC_MINIMUM_ISSUES = frozenset({
    "denial_revocation_or_remedy",
    "constitutional_or_fundamental_rights",
    "discretionary_or_ambiguous_interpretation",
    "overstay_or_risk",
    "nationality_or_refugee_context",
    "workplace_change_addition",
    "status_change",
    "outside_status_activity",
    "work_on_non_work_status",
    "employment_restriction",
    "approval_condition",
    "post_status_change_residual_duty",
})

_SOURCE_HEAVY_RE = re.compile(
    r"판례|재결례|행정심판|행정소송|불허|취소처분|강제퇴거|출국명령|"
    r"난민|귀화\s*불허|법령\s*(?:과|및|·)?\s*판례|조문|법적\s*근거|"
    r"precedent|case\s+law|administrative\s+appeal|litigation|denial|"
    r"revocation|deportation|statutory\s+basis",
    re.IGNORECASE,
)

_PROCEDURE_RISK_RE = re.compile(
    r"근무처\s*(?:변경|추가)|고용주\s*변경|체류자격\s*변경|"
    r"체류자격\s*외\s*활동|사전\s*허가|신고\s*기한|허가\s*전|"
    r"과태료|범칙금|벌금|위반|"
    r"change\s+(?:of\s+)?(?:employer|workplace|status)|"
    r"activities?\s+outside\s+status|prior\s+permission|reporting\s+deadline|penalt",
    re.IGNORECASE,
)

# Fast tier: the light Gemma 4 MoE first, the dense 31B as fallback when it is
# rate-limited (429) or unavailable (503). The same single-provider caveat as the
# Basic chain applies.
#
# qwen/* is intentionally NOT used here — it is reserved for Chinese-language
# routes by policy.
DEFAULT_FAST_ANSWER_MODEL = "google/gemma-4-26b-a4b-it:free"
DEFAULT_FAST_ANSWER_MODEL_CANDIDATES: List[str] = [
    "google/gemma-4-26b-a4b-it:free",
    "google/gemma-4-31b-it:free",
]

# Enforcement structured extraction/prediction is deliberately isolated from
# the deploy-wide Fast answer env overrides. Railway can carry older Fast-tier
# settings for unrelated features; enforcement must not inherit those silently.
# Keep this chain short: both models are current free OpenRouter endpoints with
# JSON-mode support, and the caller applies a hard total latency budget.
DEFAULT_ENFORCEMENT_STRUCTURED_MODEL = "google/gemma-4-26b-a4b-it:free"
DEFAULT_ENFORCEMENT_STRUCTURED_MODEL_CANDIDATES: List[str] = [
    "google/gemma-4-26b-a4b-it:free",
    "google/gemma-4-31b-it:free",
]

DEFAULT_VERIFIER_MODEL = "google/gemma-4-31b-it:free"

DEFAULT_CHINESE_MODEL = "minimax/minimax-m3"
DEFAULT_CHINESE_FALLBACK_MODELS: List[str] = [
    "inclusionai/ling-3.0-flash-sante:free",
    "inclusionai/ling-3.0-flash-fin:free",
]

# These are public provider/model-family labels, not secrets.
# They are excluded from Visable's default final-answer candidate chain unless a
# Chinese-language route explicitly asks for them.
CHINESE_ONLY_MODEL_PREFIXES = (
    "deepseek/", "qwen/", "moonshotai/", "z-ai/", "minimax/", "inclusionai/"
)


# Providers whose ':free' routes are excluded by policy (see the module
# docstring). This is enforced in code, not only in the defaults, because a
# deploy-time override (Railway variables, opted in via
# OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES) can otherwise pin an excluded model
# again: on 2026-10-23 production was still routing /api/ask to Nemotron through
# stale OPENROUTER_*_CANDIDATES values even though the committed defaults were
# Gemma-only.
POLICY_BLOCKED_MODEL_PREFIXES = ("nvidia/", "thinkingmachines/")


def model_is_policy_blocked(model_id: str) -> bool:
    """True when ``model_id`` belongs to a provider excluded by policy."""
    low = (model_id or "").strip().lower()
    return any(low.startswith(prefix) for prefix in POLICY_BLOCKED_MODEL_PREFIXES)


def drop_policy_blocked_models(items: Sequence[str]) -> List[str]:
    """Return ``items`` without policy-blocked models, order preserved."""
    return [item for item in items if not model_is_policy_blocked(item)]


def _env(name: str, default: str) -> str:
    """Read a model id from the environment, ignoring policy-blocked values."""
    value = os.environ.get(name, "").strip()
    if not value or model_is_policy_blocked(value):
        return default
    return value


def model_env_overrides_allowed() -> bool:
    """Return whether deploy-time OpenRouter model overrides are trusted.

    Model identifiers are operational configuration, but stale Railway values
    can otherwise pin a removed catalog entry indefinitely. Requiring a separate
    opt-in keeps the catalog-reconciled committed policy authoritative by
    default while retaining an explicit emergency override path.
    """
    return (os.environ.get(OPENROUTER_MODEL_OVERRIDE_OPT_IN_ENV) or "").strip().lower() in {
        "1", "true", "yes", "on",
    }


def _model_env(name: str, default: str) -> str:
    return _env(name, default) if model_env_overrides_allowed() else default


def _model_csv_env(name: str, default: List[str]) -> List[str]:
    return _csv_env(name, default) if model_env_overrides_allowed() else list(default)


def _csv_env(name: str, default: List[str]) -> List[str]:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return list(default)
    out: List[str] = []
    seen = set()
    for item in raw.split(","):
        clean = item.strip()
        if clean and clean not in seen and not model_is_policy_blocked(clean):
            out.append(clean)
            seen.add(clean)
    return out or list(default)


def _dedupe_preserve_order(items: List[str]) -> List[str]:
    out: List[str] = []
    seen = set()
    for item in items:
        clean = (item or "").strip()
        if clean and clean not in seen:
            out.append(clean)
            seen.add(clean)
    return out


def resolve_model_role_policy() -> Dict[str, Any]:
    final_model = _model_env("OPENROUTER_MODEL", DEFAULT_FINAL_ANSWER_MODEL)
    final_candidates = _dedupe_preserve_order(
        [final_model, *_model_csv_env("OPENROUTER_MODEL_CANDIDATES", DEFAULT_FINAL_ANSWER_MODEL_CANDIDATES)]
    )
    enforcement_model = _model_env(
        "OPENROUTER_ENFORCEMENT_MODEL", DEFAULT_ENFORCEMENT_STRUCTURED_MODEL
    )
    enforcement_candidates = _dedupe_preserve_order(
        [
            enforcement_model,
            *_model_csv_env(
                "OPENROUTER_ENFORCEMENT_MODEL_CANDIDATES",
                DEFAULT_ENFORCEMENT_STRUCTURED_MODEL_CANDIDATES,
            ),
        ]
    )

    return {
        "version": MODEL_POLICY_VERSION,
        "model_env_overrides_allowed": model_env_overrides_allowed(),
        "router_model": _env("AI_ROUTER_MODEL", DEFAULT_ROUTER_MODEL),
        "translation_model": _env("AI_TRANSLATION_MODEL", DEFAULT_TRANSLATION_MODEL),
        "final_answer_model": final_model,
        "final_answer_model_candidates": final_candidates,
        "verifier_model": _env("AI_VERIFIER_MODEL", DEFAULT_VERIFIER_MODEL),
        "enforcement_structured_model": enforcement_model,
        "enforcement_structured_model_candidates": enforcement_candidates,
        "chinese_model": _env("AI_CHINESE_MODEL", DEFAULT_CHINESE_MODEL),
        "chinese_fallback_models": _csv_env("AI_CHINESE_FALLBACK_MODELS", DEFAULT_CHINESE_FALLBACK_MODELS),
        "chinese_only_model_prefixes": list(CHINESE_ONLY_MODEL_PREFIXES),
        "policy_notes": [
            "Gemma 4 is the default for routing, translation, Basic and Fast final answers, the verifier, and structured enforcement extraction.",
            "NVIDIA (Nemotron) and Thinking Machines (Inkling) ':free' routes are excluded by policy and are dropped even when a deploy-time override lists them.",
            "DeepSeek, Qwen, Kimi, Z.ai, MiniMax, and InclusionAI families are reserved for Chinese-language routes by policy.",
            "Random OpenRouter routing such as openrouter/auto or openrouter/free is not allowed.",
        ],
    }


def normalize_answer_mode(mode: Any) -> str:
    """Coerce an arbitrary client value into a supported answer mode label."""
    value = str(mode or "").strip().lower()
    if value in ANSWER_MODES:
        return value
    return DEFAULT_ANSWER_MODE


_IDENTIFIERS = re.compile(
    r"@|(?:\d[\s().+\-]*){6}|[a-z]\d{3}[a-z]\d{4}|여권\s*번호|주민번호|등록번호|"
    r"전화\s*번호|연락처|휴대폰|생년월일|이름은|[가-힣]{2,5}\s*(?:씨의|님의)|"
    r"passport (?:no|number)|my name|mobile number|date of birth|số hộ chiếu|tên tôi|ngày sinh", re.I)


def contains_identifier(text: str) -> bool:
    return bool(_IDENTIFIERS.search(unicodedata.normalize("NFKC", text)))


_CODE = re.compile(r"(?<![a-z0-9])([a-hy])\s*-?\s*(10|[1-9])(?:\s*-\s*(\d{1,2}))?(?!\d)", re.I)
_COMPARISON = re.compile(
    r"비교|차이|유리(?:해|한|할|하)|유불리|어느\s*쪽|뭐가\s*(?:더|나)|"
    r"\b(?:vs\.?|compar(?:e|ing|ison)|difference|better|versus)\b|"
    r"so sánh|khác nhau|có lợi hơn|比较|比較|区别|區別|どちら|比較する", re.I)
_INTERACTION = re.compile(
    r"예외|특례|면제.{0,12}(?:대상|적용|가능)|혼인\s*단절|이혼|동시에|"
    r"exception|waiver|divorc|even if|ngoại lệ|ly hôn|đồng thời|"
    r"khiếu nại|trục xuất|đổi (?:nơi làm việc|tư cách)|例外|不許可|上诉", re.I)
_FACTS = tuple(re.compile(term, re.I) for term in (
    r"수수료|비용|요금|얼마(?!나)|\bfees?\b|\bcosts?\b|\bphí\b|费用|費用",
    r"처리\s*(?:기간|시간)|얼마나\s*걸|processing time|how long|thời gian xử lý|办理时间",
    r"서류|준비물|documents?|paperwork|hồ sơ|giấy tờ|材料",
    r"신청\s*(?:장소|방법)|어디서|where (?:do|can|to)|ở đâu",
    r"신청\s*기한|언제까지|deadline|hạn chót",
    r"대상자|신청\s*자격|eligib|đủ điều kiện",
))


def _complexity(text: str) -> List[str]:
    reasons = []
    codes = {m.groups() for m in _CODE.finditer(text.lower())}
    if len(codes) > 1 or _COMPARISON.search(text):
        reasons.append("comparison")
    if _INTERACTION.search(text):
        reasons.append("conditional_exception")
    # A long greeting, repeated punctuation or one verbose task adds no depth.
    if sum(bool(pattern.search(text)) for pattern in _FACTS) >= 2:
        reasons.append("multi_factor_question")
    return reasons


def automatic_plan(effective: str) -> Dict[str, Any]:
    """Bind the final answer to one reviewed free route, independent of overrides."""
    primary = {"fast": DEFAULT_FAST_ANSWER_MODEL, "basic": DEFAULT_FINAL_ANSWER_MODEL}[effective]
    return {"mode": effective, "primary": primary, "candidates": [primary], "available": True}


def resolve_question_answer_mode(
    mode: Any,
    *,
    question: str = "",
    legal_issue_types: Optional[Sequence[str]] = None,
    risk_level: str = "",
) -> Dict[str, Any]:
    """Resolve the user-requested tier into the minimum safe answer tier.

    Auto starts on Fast on every turn.  Basic is never downgraded, and
    the existing Pro-unavailable behavior remains explicit.  The router is
    deterministic, secret-free, and returns public reason codes so the client
    can explain why a question took the more careful path.
    """
    requested = normalize_answer_mode(mode)
    if requested == "pro":
        return {
            "requested_mode": "pro",
            "effective_mode": "basic",
            "auto_escalated": False,
            "available": False,
            "escalation_reasons": ["pro_unavailable_basic_fallback"],
            "version": MODEL_POLICY_VERSION,
        }
    if requested not in ("fast", "auto"):
        return {
            "requested_mode": requested,
            "effective_mode": requested,
            "auto_escalated": False,
            "available": True,
            "escalation_reasons": [],
            "version": MODEL_POLICY_VERSION,
        }

    text = " ".join(unicodedata.normalize("NFKC", str(question or "")).split())
    text = re.sub("[‐‑‒–—−]", "-", text)
    reasons: List[str] = []
    issues = {str(v or "").strip() for v in (legal_issue_types or []) if str(v or "").strip()}
    if issues & _BASIC_MINIMUM_ISSUES:
        reasons.append("complex_legal_issue")
    if str(risk_level or "").strip().lower() == "high":
        reasons.append("high_risk_question")
    if _SOURCE_HEAVY_RE.search(text):
        reasons.append("source_heavy_question")
    if _PROCEDURE_RISK_RE.search(text):
        reasons.append("permission_or_deadline_risk")

    reasons.extend(_complexity(text))

    reasons = list(dict.fromkeys(reasons))
    return {
        "requested_mode": requested,
        "effective_mode": "basic" if reasons else "fast",
        "auto_escalated": bool(reasons),
        "available": True,
        "escalation_reasons": reasons,
        "version": MODEL_POLICY_VERSION,
    }


def resolve_answer_mode_models(mode: Any) -> Dict[str, Any]:
    """Resolve the OpenRouter primary model + candidate chain for an answer mode.

    Returns a dict with ``mode`` (normalized), ``primary``, ``candidates`` and
    ``available``. The ``pro`` tier is intentionally NOT wired to a model yet
    ("coming soon") — callers should fall back to the basic chain and surface the
    tier as unavailable rather than silently answering with a different depth.
    Opted-in env overrides keep deploys flexible: ``OPENROUTER_FAST_MODEL`` /
    ``OPENROUTER_FAST_MODEL_CANDIDATES`` for the fast tier; the basic tier reuses
    ``OPENROUTER_MODEL`` / ``OPENROUTER_MODEL_CANDIDATES``.
    """
    normalized = normalize_answer_mode(mode)

    if normalized == "auto":
        return automatic_plan("fast")
    if normalized == "fast":
        primary = _model_env("OPENROUTER_FAST_MODEL", DEFAULT_FAST_ANSWER_MODEL)
        candidates = _dedupe_preserve_order(
            [primary, *_model_csv_env("OPENROUTER_FAST_MODEL_CANDIDATES", DEFAULT_FAST_ANSWER_MODEL_CANDIDATES)]
        )
        return {"mode": "fast", "primary": primary, "candidates": candidates, "available": True}

    # basic (and pro -> basic fallback)
    primary = _model_env("OPENROUTER_MODEL", DEFAULT_FINAL_ANSWER_MODEL)
    candidates = _dedupe_preserve_order(
        [primary, *_model_csv_env("OPENROUTER_MODEL_CANDIDATES", DEFAULT_FINAL_ANSWER_MODEL_CANDIDATES)]
    )
    return {
        "mode": normalized if normalized == "basic" else "basic",
        "primary": primary,
        "candidates": candidates,
        # 'pro' is requested-but-not-yet-available; we answered on the basic chain.
        "available": normalized == "basic",
        "requested_mode": normalized,
    }


def sanitize_model_role_policy_for_public() -> Dict[str, Any]:
    # All values are public model identifiers or plain policy labels. Keep this
    # helper anyway so /health never has to know about secrets or raw env access.
    return dict(resolve_model_role_policy())


def model_family_is_chinese_only(model_id: str) -> bool:
    low = (model_id or "").strip().lower()
    return any(low.startswith(prefix) for prefix in CHINESE_ONLY_MODEL_PREFIXES)
