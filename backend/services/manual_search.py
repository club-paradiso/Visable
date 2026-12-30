"""BM25 search over the built manual FTS index, with approval-state separation.

Reads the SQLite FTS5 index produced by ``scripts/build_manual_search_index.py``.
The generated index is shipped in ``backend/data`` for the Railway build context.
Every entry point must still work when it is absent — a missing index degrades to an explicit
``index_unavailable`` state, never to a silent empty result set that would read as
"the manuals say nothing about this".

Approved and unapproved chunks are returned in separate buckets. A caller may show
both, but only ``approved`` may back a direct assertion (see ``manual_registry``).

Read-only, no network, no secrets.
"""

from __future__ import annotations

import os
import re
import sqlite3
from typing import Any, Dict, List, Optional

from . import manual_registry as mr

MANUAL_SEARCH_VERSION = "2026-07-manual-search-v1"

#: ``backend/`` — the directory that IS the Railway build context (Root
#: Directory = backend). Under that layout the old ``dirname`` x3 walk climbed
#: past the deploy root and produced an absolute ``/build/...`` path outside the
#: application, so the index could never be found even if one were shipped.
_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_REPO_ROOT = os.path.dirname(_BACKEND_DIR)

BACKEND_INDEX_PATH = os.path.join(_BACKEND_DIR, "data", "manual_search_index.sqlite3")
REPO_ROOT_INDEX_PATH = os.path.join(_REPO_ROOT, "build", "manual_search_index.sqlite3")

#: Where a locally built index lands. ``scripts/build_manual_search_index.py``
#: writes here, and it is gitignored — the index is a build artifact.
DEFAULT_INDEX_PATH = REPO_ROOT_INDEX_PATH


def candidate_index_paths(explicit: Optional[str] = None) -> List[str]:
    """Search order for the manual search index.

    1. ``explicit``, or ``MANUAL_SEARCH_INDEX_PATH`` — an operator override, and
       when set it is the ONLY candidate: silently searching a different index
       would answer immigration questions from sources nobody selected.
    2. ``backend/data/manual_search_index.sqlite3`` — an index shipped inside
       the deploy context, should one ever be committed or produced there.
    3. ``<repo-root>/build/manual_search_index.sqlite3`` — the local build
       output, used for development and CI.

    Nothing here builds an index. Absence is a supported state that degrades to
    ``index_unavailable``; see ``manual_index_blocker``.
    """
    chosen = (explicit or os.environ.get("MANUAL_SEARCH_INDEX_PATH") or "").strip()
    if chosen:
        return [chosen]
    return [BACKEND_INDEX_PATH, REPO_ROOT_INDEX_PATH]

STATUS_OK = "ok"
STATUS_NO_RESULTS = "no_results"
STATUS_INDEX_UNAVAILABLE = "index_unavailable"
STATUS_BAD_QUERY = "bad_query"

_MAX_SNIPPET = 320
_MAX_RESULTS = 25

# FTS5 treats these as syntax. A user query is data, not a query language, so they
# are stripped rather than escaped — a stray quote must not become an operator.
_FTS_SYNTAX_RE = re.compile(r'["*():^{}\[\]-]+')
_EXACT_CODE_RE = re.compile(r"(?<![A-Z0-9-])[A-H]-\d{1,2}(?:-[A-Z0-9]+)*(?![A-Z0-9-])", re.I)


def _sanitize_fts_query(query: str) -> str:
    cleaned = _FTS_SYNTAX_RE.sub(" ", str(query or ""))
    tokens = [t for t in cleaned.split() if t]
    if not tokens:
        return ""
    # Quote each token so it is matched literally; join with AND semantics.
    return " ".join(f'"{token}"' for token in tokens[:12])


def index_path(explicit: Optional[str] = None) -> str:
    """First candidate present on disk; the last candidate if none are.

    Returning a non-existent path when nothing is found keeps the failure
    reportable — callers degrade to ``index_unavailable`` and diagnostics can
    still say where the search looked.
    """
    candidates = candidate_index_paths(explicit)
    for candidate in candidates:
        if os.path.exists(candidate):
            return candidate
    return candidates[-1]


def index_available(path: Optional[str] = None) -> bool:
    return os.path.exists(index_path(path))


def index_composition(path: Optional[str] = None) -> Dict[str, Any]:
    """What the built index actually CONTAINS, by approval state.

    "The index file exists" and "approved evidence is searchable" are different
    facts, and conflating them is how a readiness probe reports green while the
    strongest evidence in the repository is unreachable. The index can be built
    and complete while holding zero current direct-evidence chunks.

    Returns counts only; no document text. Never raises — a probe must not be
    able to take down the endpoint that reports on it.
    """
    resolved = index_path(path)
    if not os.path.exists(resolved):
        return {"available": False, "totalChunks": 0, "directEvidenceChunks": 0,
                "byApprovalState": {}, "sources": []}
    try:
        con = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
        try:
            by_state = {
                str(state): int(count)
                for state, count in con.execute(
                    "SELECT approval_state, COUNT(*) FROM chunk GROUP BY approval_state"
                )
            }
            register_current_editions(con)
            direct = int(
                con.execute(
                    "SELECT COUNT(*) FROM chunk WHERE direct_evidence = 1 AND approval_state = 'approved' AND page > 0"
                    " AND current_edition(source_id, manual_version, source_file)"
                ).fetchone()[0]
            )
            sources = [
                str(row[0])
                for row in con.execute("SELECT DISTINCT source_id FROM chunk ORDER BY source_id")
            ]
        finally:
            con.close()
    except sqlite3.Error:
        return {"available": True, "totalChunks": 0, "directEvidenceChunks": 0,
                "byApprovalState": {}, "sources": [], "error": "index_unreadable"}

    return {
        "available": True,
        "totalChunks": sum(by_state.values()),
        "directEvidenceChunks": direct,
        "byApprovalState": by_state,
        "sources": sources,
    }


def register_current_editions(conn: sqlite3.Connection) -> None:
    """Recheck the live approval registry even when the shipped index is stale."""
    versions = mr.load_manual_versions()
    active = set()
    for family in ("stay_guide_manual", "visa_issuance_manual"):
        version = mr.current_version(versions, family)
        if version and version.reviewer.strip() and version.reviewed_at.strip():
            active.add((version.source_id, version.version, version.source_file))
    conn.create_function("current_edition", 3, lambda *key: int(key in active))


def search_manuals(
    query: str,
    *,
    limit: int = 8,
    domain: str = "",
    path: Optional[str] = None,
) -> Dict[str, Any]:
    """BM25 search returning approved and review-pending chunks in separate buckets.

    Never raises. ``status`` distinguishes a missing index from an empty result so
    the caller can render "not searchable right now" rather than "nothing found".
    """
    resolved = index_path(path)
    match_query = _sanitize_fts_query(query)
    if not match_query:
        return {"status": STATUS_BAD_QUERY, "query": query, "approved": [],
                "needs_review": [], "total": 0, "index_available": os.path.exists(resolved)}

    if not os.path.exists(resolved):
        return {"status": STATUS_INDEX_UNAVAILABLE, "query": query, "approved": [],
                "needs_review": [], "total": 0, "index_available": False,
                "hint": "python3 scripts/build_manual_search_index.py"}

    capped = max(1, min(int(limit or 8), _MAX_RESULTS))
    sql = (
        "SELECT c.source_id, c.family_key, c.approval_state, c.direct_evidence,"
        "       c.domain, c.page, c.heading, c.status_codes, c.manual_version,"
        "       snippet(chunk_fts, 1, '', '', '…', 24) AS excerpt,"
        "       bm25(chunk_fts) AS score"
        " FROM chunk_fts JOIN chunk c ON c.chunk_id = chunk_fts.rowid"
        " WHERE chunk_fts MATCH ?"
    )
    params: List[Any] = [match_query]
    # FTS tokenizes E-7-4 as E, 7, 4. Require the complete detected code too,
    # otherwise an unrelated page containing those three tokens can match.
    for code in dict.fromkeys(_EXACT_CODE_RE.findall(str(query).upper())):
        sql += " AND instr(' ' || c.status_codes || ' ', ?) > 0"
        params.append(" " + code + " ")
    if domain:
        sql += " AND c.domain = ?"
        params.append(domain)
    # Run approved and review-only searches independently. A large new pending
    # edition must never push the approved citations out of a shared BM25 LIMIT.
    # bm25() returns a negative score; lower is more relevant within each pool.
    # A contradictory row is unusable. Do not turn it into an approved hit
    # or silently reinterpret it as a normal review candidate.
    sql += (" AND c.direct_evidence = ?"
            " AND (c.direct_evidence = 0 OR (c.approval_state = 'approved' AND c.page > 0"
            " AND current_edition(c.source_id, c.manual_version, c.source_file)))"
            " ORDER BY score LIMIT ?")

    try:
        conn = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
    except sqlite3.Error:
        return {"status": STATUS_INDEX_UNAVAILABLE, "query": query, "approved": [],
                "needs_review": [], "total": 0, "index_available": False}

    try:
        conn.row_factory = sqlite3.Row
        register_current_editions(conn)
        approved_rows = conn.execute(sql, params + [1, capped]).fetchall()
        review_rows = conn.execute(sql, params + [0, capped]).fetchall()
        rows = approved_rows + review_rows
    except sqlite3.Error:
        return {"status": STATUS_INDEX_UNAVAILABLE, "query": query, "approved": [],
                "needs_review": [], "total": 0, "index_available": True}
    finally:
        conn.close()

    approved: List[Dict[str, Any]] = []
    pending: List[Dict[str, Any]] = []
    for row in rows:
        item = {
            "source_id": row["source_id"],
            "family_key": row["family_key"],
            "approval_state": row["approval_state"],
            "usable_as_direct_evidence": bool(row["direct_evidence"]),
            "domain": row["domain"],
            "page": row["page"],
            "heading": (row["heading"] or "")[:160],
            "status_codes": [c for c in (row["status_codes"] or "").split() if c],
            "manual_version": row["manual_version"],
            "excerpt": (row["excerpt"] or "")[:_MAX_SNIPPET],
            "score": round(float(row["score"] or 0.0), 4),
        }
        if item["usable_as_direct_evidence"]:
            approved.append(item)
        else:
            pending.append(item)

    approved = approved[:capped]
    pending = pending[:capped]
    total = len(approved) + len(pending)
    return {
        "status": STATUS_OK if total else STATUS_NO_RESULTS,
        "query": query,
        "approved": approved,
        "needs_review": pending,
        "total": total,
        "index_available": True,
        "direct_evidence_available": bool(approved),
        "review_pending_label_key": "manualEvidenceNeedsReview",
    }


def manual_evidence_state(result: Dict[str, Any]) -> str:
    """Collapse a search result into the answer-metadata evidence state."""
    status = (result or {}).get("status")
    if status == STATUS_INDEX_UNAVAILABLE:
        return "unavailable"
    if status in (STATUS_NO_RESULTS, STATUS_BAD_QUERY):
        return "no_results"
    if (result or {}).get("direct_evidence_available"):
        return "approved_direct"
    if (result or {}).get("needs_review"):
        return "review_pending_only"
    return "no_results"


__all__ = [
    "MANUAL_SEARCH_VERSION", "STATUS_OK", "STATUS_NO_RESULTS",
    "STATUS_INDEX_UNAVAILABLE", "STATUS_BAD_QUERY",
    "index_path", "index_available", "search_manuals", "manual_evidence_state",
    "DEFAULT_INDEX_PATH", "candidate_index_paths", "index_composition",
]
