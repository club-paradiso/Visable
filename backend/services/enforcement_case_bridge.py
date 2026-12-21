"""Read-only, fixed-query official court/administrative decision feed for Vercel.

The client sends only a supported violation code. The registered Railway backend
owns the credential and all upstream URLs. The response is a bounded projection
of official bodies, never a prediction, user case, arbitrary URL or raw envelope.
The Vercel analyzer still performs its own case-specific validation.
"""
from __future__ import annotations

import copy
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from . import law_tools as law
from .grounding_config import GroundingConfig, load_grounding_config

QUERIES = {
    "STATUS_OUTSIDE_ACTIVITY_ART20": ("체류자격외활동", "체류자격 외 활동"),
    "UNAUTHORIZED_STAY_OR_WORK_ART18_1": ("불법취업", "취업활동 체류자격"),
    "UNAUTHORIZED_EMPLOYMENT_ART18_2": ("지정된 근무처", "근무처 외"),
    "UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1": ("근무처 변경", "근무처 추가"),
    "OVERSTAY_ART25": ("체류기간 연장", "초과체류"),
}

_IDS = {
    "prec": ("판례일련번호", "판례정보일련번호"),
    "decc": ("행정심판재결례일련번호", "행정심판례일련번호"),
}
_FIELDS = {
    "prec": {"사건명": 500, "판례명": 500, "사건번호": 200, "법원명": 200, "선고일자": 30,
             "판시사항": 20000, "판결요지": 20000, "판례내용": 120000, "본문": 120000, "참조조문": 12000},
    "decc": {"사건번호": 200, "사건명": 500, "재결청": 200, "의결일자": 30, "처분일자": 30,
             "주문": 4000, "이유": 120000},
}
_MAX_RESPONSE_BYTES = 2_000_000
_MAX_RESPONSE_CHARS = 2_000_000
_MAX_ID = re.compile(r"^[0-9]{1,20}$")
_TIMEOUT_SECONDS = 4.0
_SUCCESS_TTL = 600.0
_FAILURE_TTL = 45.0
_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_locks = {code: threading.Lock() for code in QUERIES}


def _objects(value):
    """Walk only the already depth-checked official JSON/XML payload."""
    if isinstance(value, dict):
        yield value
        for v in value.values():
            yield from _objects(v)
    elif isinstance(value, list):
        for v in value:
            yield from _objects(v)


def _scalar(value):
    return str(value).strip() if isinstance(value, (str, int)) and not isinstance(value, bool) else ""


def _id(row, target):
    for key in _IDS[target]:
        value = _scalar(row.get(key))
        if _MAX_ID.fullmatch(value):
            return value
    return ""


def _upstream(cfg, path, params, transport):
    # The new bridge deliberately does NOT use the old HTTP scheme retry.
    # The shared opener refuses cross-host redirects and HTTPS downgrades.
    url = law._build_request_url(cfg, path, params)
    if not url.startswith("https://"):
        return None, "access"
    try:
        response = transport(url, min(_TIMEOUT_SECONDS, cfg.timeout_seconds))
        if not response.ok or response.status_code != 200:
            return None, ("access" if response.status_code in (401, 403)
                          else "timeout" if response.error_type == "timeout" else "network")
        if len(response.text) > _MAX_RESPONSE_CHARS:
            return None, "network"
        payload, error, _, _ = law._parse_payload(response.text)
        if error:
            return None, "access" if error == law.LAW_API_OFFICIAL_ERROR else "network"
        if not isinstance(payload, (dict, list)):
            return None, "network"
        return payload, None
    except Exception:
        # Do not publish an exception that may include an OC-bearing URL.
        return None, "network"


def _search(cfg, target, query, transport):
    payload, failure = _upstream(cfg, law._SEARCH_PATH, {
        "target": target, "type": "JSON", "search": "2",
        "query": query, "display": "6", "sort": "ddes",
    }, transport)
    if failure:
        return [], failure
    rows = list(_objects(payload))
    ids = list(dict.fromkeys(ident for row in rows if (ident := _id(row, target))))[:6]
    if ids:
        return ids, None
    # A broken/unrecognized body must never masquerade as a verified empty search.
    return ([], None) if any(_scalar(row.get("totalCnt")) == "0" for row in rows) else ([], "network")


def _detail(cfg, target, ident, transport):
    payload, failure = _upstream(cfg, law._SERVICE_PATH,
                                 {"target": target, "type": "JSON", "ID": ident}, transport)
    if failure:
        return None, failure
    row = next((r for r in _objects(payload) if _id(r, target) == ident), None)
    if row is None:
        return None, "network"
    body = {_IDS[target][1]: ident}
    for key, max_len in _FIELDS[target].items():
        value = _scalar(row.get(key))
        if not value:
            continue
        # Do not truncate a body that the downstream exact-facts gate needs.
        if len(value) > max_len:
            return None, "network"
        if cfg.law_api_credential:
            value = value.replace(cfg.law_api_credential, "[redacted]")
        body[key] = value
    if target == "prec" and not any(body.get(k) for k in ("판시사항", "판결요지", "판례내용", "본문")):
        return None, "network"
    if target == "decc" and not body.get("이유"):
        return None, "network"
    return {"target": target, "id": ident, "body": body}, None


def _result(code, documents, failures):
    return {
        "schemaVersion": 1, "violationCode": code, "source": "law.go.kr",
        "status": "partial" if failures and documents else "unavailable" if failures else "ok",
        "failures": sorted(set(failures)), "documents": documents,
    }


def retrieve_official_case_bodies(code: str, *, config: GroundingConfig | None = None,
                                  transport=None) -> dict[str, Any]:
    """At most three searches and six body requests; injected seam for tests."""
    if code not in QUERIES:
        raise ValueError("unsupported violation code")
    cfg = config or load_grounding_config()
    if not cfg.law_api_configured:
        return _result(code, [], ["access"])
    sender = transport or (lambda url, timeout: law._http_get_once(
        url, timeout, max_response_bytes=_MAX_RESPONSE_BYTES))
    first, second = QUERIES[code]
    tasks = [("prec", first), ("prec", second), ("decc", first + " 범칙금")]
    with ThreadPoolExecutor(max_workers=3) as pool:
        lists = list(pool.map(lambda task: _search(cfg, *task, sender), tasks))
    failures = [failure for _, failure in lists if failure]
    first_ids, second_ids, appeal_ids = (items for items, _ in lists)
    courts = [ident for i in range(max(len(first_ids), len(second_ids)))
              for seq in (first_ids, second_ids) if i < len(seq) for ident in (seq[i],)]
    targets = [("decc", i) for i in list(dict.fromkeys(appeal_ids))[:2]]
    targets.extend(("prec", i) for i in list(dict.fromkeys(courts))[:4])
    with ThreadPoolExecutor(max_workers=6) as pool:
        bodies = list(pool.map(lambda task: _detail(cfg, *task, sender), targets))
    failures.extend(failure for _, failure in bodies if failure)
    return _result(code, [body for body, _ in bodies if body], failures)


def cached_official_case_bodies(code: str) -> dict[str, Any]:
    """Fixed five-key cache + per-key single flight limits upstream quota use."""
    if code not in QUERIES:
        raise ValueError("unsupported violation code")
    with _locks[code]:
        cached = _cache.get(code)
        if cached and time.monotonic() < cached[0]:
            return copy.deepcopy(cached[1])
        result = retrieve_official_case_bodies(code)
        ttl = _SUCCESS_TTL if result["status"] == "ok" else _FAILURE_TTL
        _cache[code] = (time.monotonic() + ttl, result)
        return copy.deepcopy(result)
