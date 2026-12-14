#!/usr/bin/env bash
set -euo pipefail

if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR: Python 3 is required for repository validation but was not found on PATH." >&2
  exit 1
fi


TEST_PYTHON="python3"
ALLOW_BACKEND_TEST_SKIP="${ALLOW_BACKEND_TEST_SKIP:-0}"

run_offline_backend_checks() {
  echo "INFO: Running offline-safe backend syntax checks..."
  if ! python3 -m py_compile backend/services/*.py backend/services/knowledge/*.py backend/paradiso_backend.py backend/routers/*.py backend/tests/test_paradiso_backend.py backend/tests/test_e7_workplace_change_law_grounding.py; then
    echo "ERROR: Offline-safe backend syntax checks failed." >&2
    exit 1
  fi
  echo "INFO: Offline-safe backend syntax checks passed."
}

ensure_backend_test_runtime() {
  if python3 - <<'PY' >/dev/null 2>&1
import fastapi  # noqa: F401
import httpx  # noqa: F401
import pydantic  # noqa: F401
PY
  then
    return 0
  fi

  echo "INFO: Backend test dependencies not found in current interpreter. Bootstrapping local .venv-check..."

  if ! python3 -m venv .venv-check; then
    echo "ERROR: Failed to create .venv-check virtual environment." >&2
    exit 1
  fi

  if ! .venv-check/bin/python -m pip install --upgrade pip; then
    echo "ERROR: Failed to upgrade pip in .venv-check." >&2
    exit 1
  fi

  if ! .venv-check/bin/python -m pip install -r backend/requirements.txt; then
    echo "WARNING: Backend dependency bootstrap failed; likely network/package-index restriction." >&2
    echo "WARNING: Could not install backend requirements into .venv-check." >&2
    echo "         Recovery (full mode): .venv-check/bin/python -m pip install -r backend/requirements.txt" >&2
    return 1
  fi

  TEST_PYTHON=".venv-check/bin/python"
}

echo "[1/12] Validating visa_data.json format..."
python3 -m json.tool visa_data.json > /tmp/visa_data_check.json

echo "[2/12] Scanning visa data for U+FFFD replacement characters..."
python3 scripts/check_visa_text_corruption.py

echo "[3/12] Validating representative manual-aware visa schema..."
python3 - <<'PY'
import json
import sys
import re

with open("visa_data.json", encoding="utf-8") as f:
    visas = json.load(f)
with open("doc_master.json", encoding="utf-8") as f:
    docs = json.load(f)

doc_ids = {d.get("id") for d in docs if isinstance(d, dict)}
records = {v.get("code"): v for v in visas if isinstance(v, dict)}
required = ["C-3", "D-2", "F-6", "K-STAR"]
missing = [code for code in required if code not in records]
if missing:
    raise SystemExit(f"Missing representative manual-aware records: {', '.join(missing)}")

def iter_doc_refs(value):
    if isinstance(value, list):
        for item in value:
            yield item
    elif isinstance(value, dict):
        for item in value.values():
            yield from iter_doc_refs(item)

errors = []
for code in required:
    record = records[code]
    for field in ("manualDomains", "procedures", "sourceManualStatus"):
        if field not in record:
            errors.append(f"{code}: missing {field}")
    status = record.get("sourceManualStatus") or {}
    if status.get("needsManualReview") is not True:
        errors.append(f"{code}: representative record must remain needsManualReview=true")
    procedures = record.get("procedures") or {}
    for proc_name, proc in procedures.items():
        for doc_ref in iter_doc_refs((proc or {}).get("requiredDocs", [])):
            if isinstance(doc_ref, str) and doc_ref.startswith("doc_") and doc_ref not in doc_ids:
                errors.append(f"{code}.{proc_name}: unknown doc_master id {doc_ref}")

status_code_re = re.compile(r"^(?:[A-H]-\d|K-STAR$|REGION-S$)")
for record in visas:
    code = record.get("code")
    if not isinstance(code, str) or not status_code_re.match(code):
        continue
    procedures = record.get("procedures") or {}
    audit = record.get("manualRequiredDocAudit")
    for proc_name in ("extension", "registration"):
        proc = procedures.get(proc_name)
        if not isinstance(proc, dict):
            errors.append(f"{code}: missing procedures.{proc_name}")
            continue
        refs = proc.get("manualRefs")
        docs_group = proc.get("requiredDocs")
        if not isinstance(refs, list) or not refs:
            errors.append(f"{code}.{proc_name}: missing manualRefs")
        if not isinstance(docs_group, dict) or not isinstance(docs_group.get("requiredDocs"), list):
            errors.append(f"{code}.{proc_name}: requiredDocs.requiredDocs must be a list")
    if not isinstance(audit, dict):
        errors.append(f"{code}: missing manualRequiredDocAudit")
    elif audit.get("manualVersion") != "2026.5":
        errors.append(f"{code}: manualRequiredDocAudit.manualVersion must be 2026.5")

if errors:
    raise SystemExit("\\n".join(errors))
PY

echo "[4/12] Validating current source manuals..."
python3 scripts/check_source_manuals.py

echo "[5/12] Running source-monitoring report (local-only)..."
# Report-only. Network entries are skipped. Not flaky: only fails if
# data/source_registry.json itself is malformed.
python3 scripts/check_source_updates.py --local-only > /dev/null

echo "[5a2/14] Validating manual-sync pipeline (structured diff + board monitor)..."
# Stdlib-only, offline. Unit tests for the manual-version structured diff and the
# HiKorea board-change detector, plus an offline run of the detector to confirm
# its watch config parses and the offline default is a safe no-op. None of these
# touch the network or any production/protected data file.
python3 scripts/tests/test_diff_manual_versions.py
python3 scripts/tests/test_monitor_hikorea_manual_board.py
# 배포용 HWP decryptor: AES core pinned to the FIPS-197 vector, key schedule and
# the record/text walkers checked against synthetic payloads. Stdlib-only — the
# pure-Python AES path is exercised deliberately, because a subtly wrong one
# does not raise, it yields plausible-length garbage.
python3 scripts/tests/test_decrypt_hwp_distribution.py > /dev/null
# Railway live smoke: the readiness loop is executed against canned responses,
# offline. It used to accept any healthy process as a ready one, so every
# post-merge run tested the deploy the merge had just replaced. The gate that
# fixed it only works if it is really there.
python3 scripts/tests/test_railway_live_smoke.py > /dev/null
python3 scripts/monitor_hikorea_manual_board.py > /dev/null

echo "[5b/14] Validating source-grounding metadata model (schema + registry/manifest parity)..."
# Stdlib-only, offline. Enforces the SourceRecord/EvidenceRecord/AnswerGrounding
# model in data/schemas/source_grounding_schema.json. Fails only on schema/enum
# violations, manual-version invariant breaks, or registry<->manifest hash drift
# (e.g. updating source_manifest.json without source_registry.json). Freshness
# gaps are non-blocking warnings. See
# docs/audits/source-grounding-and-law-mcp-audit-2026-06-14.md.
python3 scripts/check_source_grounding_metadata.py
python3 backend/tests/test_source_grounding_metadata_schema.py > /dev/null 2>&1 \
  || { echo "ERROR: source-grounding metadata schema tests failed." >&2; \
       python3 backend/tests/test_source_grounding_metadata_schema.py >&2; exit 1; }

echo "[5c/14] Validating current PDF corpus and shipped search index..."
node scripts/check_current_manual_corpus.mjs
python3 scripts/tests/test_current_manual_index.py

echo "[5d/14] Validating the manual reader (manual.html)..."
# Offline, stdlib Node: data completeness, inert chapter HTML, text-preservation
# budget, editorial links, and status/procedure → chapter routing.
node scripts/check_manual_reader.mjs
# Rebuild-and-compare needs the pinned parsers (scripts/requirements-manual-reader.txt).
if python3 -c "import markdown_it, bs4, html5lib, PIL" 2>/dev/null; then
  python3 scripts/build_manual_reader.py --check
else
  echo "  SKIP build_manual_reader.py --check (pip install -r scripts/requirements-manual-reader.txt)"
fi

echo "[6/12] Validating manual-grounding candidates (if any)..."
# Passes cleanly when no candidate.json files exist. Only fails if a
# committed candidate file is structurally invalid.
python3 scripts/validate_manual_grounding_candidate.py > /dev/null

echo "[7/12] Validating Paradiso coverage matrix..."
# Structural validation only. The matrix is metadata, not read by
# /api/ask. Fails only if a row claims active_grounded for a fixture
# that does not exist, or otherwise breaks the schema rules in
# scripts/validate_coverage_matrix.py.
python3 scripts/validate_coverage_matrix.py > /dev/null

echo "[8/14] Running git diff --check..."
git diff --check -- index.html ai.html visa_data.json doc_master.json data/i18n scripts/check_repo.sh scripts/check_source_manuals.py scripts/check_visa_text_corruption.py scripts/check_i18n.js scripts/check_i18n_coverage.mjs scripts/check_index_hardcoded_text.mjs scripts/smoke_static_i18n.mjs scripts/smoke_ai_payload.js docs/data docs/design docs/source-manuals docs/i18n docs/backend

echo "[8b/14] Validating the civic landing first-paint shell..."
# Offline, stdlib Node. The static #civicLanding shell in index.html must equal the
# Korean output of civic-search.js homeHtml() (regenerate with
# scripts/build_landing_shell.mjs), <body> must carry civic-refresh statically, the
# critical hide rules must be inline, and every locale pack must carry the civic
# copy. This is what keeps the legacy hero out of the first painted frame.
node scripts/check_landing_shell.mjs
node scripts/check_search_tools_reliability.mjs
node scripts/check_address_helper.mjs
node scripts/check_e7_guide_core.mjs
node scripts/check_e7_guide_copy.mjs

echo "[8c/14] Checking index.html for dead design-token declarations..."
# Offline, stdlib Python. A token declared earlier in an identical unconditional
# rule than a later declaration of the same property never renders; duplicates
# like that are how the inline token layers drifted apart.
python3 scripts/check_index_dead_tokens.py

echo "[9/14] Validating EN/KO UI translations..."
if [[ -f scripts/check_i18n.js ]]; then
  if command -v node >/dev/null 2>&1; then
    node scripts/check_i18n.js
    node scripts/smoke_static_i18n.mjs
  else
    echo "ERROR: Node.js is required to run scripts/check_i18n.js but was not found on PATH." >&2
    echo "       Install Node.js (>=14) or run via your existing Node toolchain." >&2
    exit 1
  fi
else
  echo "INFO: scripts/check_i18n.js not present; skipping i18n validation."
fi

echo "[9b/14] Validating HiKorea employment-reporting helper dataset & UI logic..."
# Stdlib-only data test: KSCO8/KSIC11 counts, source metadata, edition-correctness
# (8th not 7th), type-scoped duplicate handling, required samples.
python3 scripts/tests/test_employment_reporting_dataset.py
if command -v node >/dev/null 2>&1; then
  # Loads the real helper functions from index.html and exercises search,
  # ambiguity, E-7 boundary, empty-state recovery, and the copy memo.
  node scripts/check_employment_reporting_helper.mjs
  # Deterministic natural-language analyzer: no hallucinated codes, 직종/업종
  # track separation, ambiguity follow-ups, and source metadata present.
  node scripts/check_employment_work_relations.mjs
  node scripts/check_employment_code_analyzer.mjs
  # Mode suites (field_labor/professional/service/arts/ambiguous): 500+ fixtures —
  # mode detection, parsed signals, cluster coverage, never a silent dead-end.
  node scripts/check_employment_analyzer_modes.mjs
  # Source/data integrity: registry + visa scope + no hallucinated codes/vocab.
  node scripts/audit_employment_sources.mjs
  # Guided-checklist state model + real DOM render smoke (candidate≠confirmed,
  # ambiguous/공식 코드 확인 필요 never complete, HiKorea never complete).
  node scripts/check_employment_checklist.mjs
  # Any-language input: foreign phrases reach the same official codes as the
  # Korean wording; look-alike words are not mistranslated; no codes in the pivot.
  node scripts/check_employment_multilingual.mjs
  # Realistic-input benchmark: top-1/top-3 accuracy and how often a question
  # hides the candidates. The main set is gated; held-out sets report only.
  node scripts/check_employment_benchmark.mjs
  node scripts/check_employment_benchmark.mjs --report-only --file data/employment/heldout_benchmark.json
  node scripts/check_employment_benchmark.mjs --report-only --file data/employment/heldout2_benchmark.json
else
  echo "INFO: Node.js not found; skipping employment-reporting helper UI logic test."
fi

echo "[9c/14] Validating F-4 (재외동포) global official-source hub..."
# Stdlib/Node-only, offline. Validates the search-first diagnostic, country-ready
# data architecture, country overlays + source-coverage matrix, accessible modal,
# procedure-based FAQ, and the legal/accuracy guardrails (거소증 separation,
# 90-day deadline, US-specific terms confined to the US overlay, no bare 수수료).
if command -v node >/dev/null 2>&1; then
  node scripts/check_f4_route_guide.mjs
  node scripts/smoke_f4_hub.mjs
  # End-to-end (offline) verification of the unified F-4 complex-status guide:
  # drives the REAL step renderer + result-model builder against data/f4/*.json
  # so every flow path is checklist-first, source-grounded, and never invents
  # documents (uncertain items flagged "공식근거 확인 필요").
  node scripts/check_f4_guide_flow.mjs
  # Popup chrome i18n parity for the standalone guide modules (F-4 route hub,
  # short-stay checker, HiKorea reservation helper): KO/EN chrome packs paired,
  # option labels carry labelEn, no hardcoded Korean in aria-label/title/placeholder.
  node scripts/check_popup_i18n.mjs
  # 하이코리아 예약 도우미 / HiKorea Reservation Helper: exercises the REAL pure
  # logic (computeReservationPath) against the spec scenarios, the status-specific
  # suggestions (incl. the F-5 specific-label rule), the friendly one-question flow
  # + result sections, cautious-wording/disclaimer/same-day guarantees, the
  # LLM-free guarantee, a11y/theme tokens, index wiring, and KO/EN pack parity.
  node scripts/check_hikorea_reservation_helper.mjs
  # Public-service availability guard: every live entry must retain both a
  # landing control and a working implementation hook, including restored
  # track/pathway/deadline sections and HiKorea account preparation tools.
  node scripts/check_live_feature_surface.mjs
else
  echo "INFO: Node.js not found; skipping F-4 hub validation."
fi

echo "[9d/14] Validating subcode detail modal + scanning user-facing data for dummy text..."
# Stdlib/Node-only, offline. check_subcode_modal exercises the pure subcode-modal
# builder against every subcode in visa_data.json (structure, a11y wiring, no raw
# value leaks, honest source-gap copy). check_dummy_text fails if user-facing data
# files reintroduce dummy/placeholder/stale markers.
if command -v node >/dev/null 2>&1; then
  node scripts/check_subcode_modal.mjs
  node scripts/check_dummy_text.mjs
  # Wider public-surface guard: scans all shipped HTML entry files + assets/js|css
  # for forbidden dummy/professional-name/legacy wording. Rendered-surface scan
  # self-skips when jsdom is absent; the raw unambiguous-term scan always runs.
  node scripts/check_public_dummy_text.mjs
  # Unified search layer: escaping, official-host allow-list, AI Overview state
  # resolution, evidence-state bucketing and suggestion-row typing. These encode
  # safety invariants (a failed lookup is never "not found"; an unrecognized code
  # is never echoed as real), so they belong in CI rather than in npm scripts.
  node scripts/check_unified_search.mjs
  # Sitewide civic palette (Figma UX-10 Foundations): computes the real WCAG
  # ratios from the shipped CSS. The unified-search accent regression shipped
  # because its >=5:1 floor lived only in prose, so the sitewide floors that the
  # token migration had to hold are asserted here rather than described.
  node scripts/check_civic_tokens.mjs
else
  echo "INFO: Node.js not found; skipping subcode-modal and dummy-text checks."
fi

echo "[9d-2/14] Validating unified visa/status route-guidance layer..."
# Stdlib/Node-only, offline. Loads the real pure functions from
# assets/js/visa-route-guide.js and exercises the adapter (guidance model +
# procedure availability), the URL state machine (?code/subcode/procedure with
# graceful fallback), and the one-question route finder against every record in
# visa_data.json. Also asserts the index.html wiring (show-detail delegation,
# Escape handling) and the trilingual/no-dummy-text guarantees.
if command -v node >/dev/null 2>&1; then
  node scripts/check_visa_route_guide.mjs
else
  echo "INFO: Node.js not found; skipping visa route-guidance validation."
fi

echo "[9d-3/14] Validating multi-status ComplexStatusGuide (F-6/G-1/E-7/F-5/D-2/D-4)..."
# Stdlib/Node-only, offline. Loads the real pure functions from
# assets/js/complex-status-guide.js and exercises them against visa_data.json via
# the ParadisoRoute adapter: recommended-start block + single CTA per status,
# source-backed flow options only (active subcodes / available procedures), a
# checklist-first result that never invents documents (hands off to the
# source-backed detail, marks uncertain items 공식근거 확인 필요), and the
# index.html / visa-route-guide CTA-suppression wiring. F-4 stays untouched.
if command -v node >/dev/null 2>&1; then
  node scripts/check_complex_status_guide.mjs
else
  echo "INFO: Node.js not found; skipping ComplexStatusGuide validation."
fi

echo "[9d-4/14] Validating complex status guide QA regression matrix (F-4 + 6 statuses)..."
# Stdlib/Node-only, offline stand-in for the real-browser QA suite (browser
# automation can't run in CI). Loads the REAL guide modules and asserts, across
# all seven statuses in KO + EN: recommended-start block + document-checklist CTA
# copy, demoted secondary actions, one-question-per-step + "I am not sure",
# checklist-first result section labels, full-screen/wide overlay + a11y
# attributes, theme-token CSS, source-safety (no overconfident wording;
# needs-confirmation present), F-4 regression, and the CTA-suppression wiring.
# The real-browser Playwright suite (tests/e2e/) is run manually in a browser env.
if command -v node >/dev/null 2>&1; then
  node scripts/check_complex_status_guide_qa.mjs
else
  echo "INFO: Node.js not found; skipping complex status guide QA matrix."
fi

echo "[9d-5/14] Validating post-search status guidance (coverage manifest + document QA + resolver QA + procedure-first search)..."
# Offline. The September 2026 manuals (plus the regulation articles quoted in
# scripts/status_guidance/author_rules.py) are the only authority for this layer:
#   * build_status_coverage_manifest.py --check  → data/status-coverage-202609.json and
#     data/status-guidance-202609.json are byte-identical to a fresh build from
#     scripts/status_guidance/author_rules.py (every anchor still resolves to a page);
#   * check_status_coverage_manifest.mjs → every chapter / status / substatus /
#     special program is inventoried with provenance and a valid state;
#   * check_document_guidance.mjs → every document item has a requirement level,
#     applicant role, 2026.9 page (or a quoted regulation) and no invented text;
#   * check_status_resolver.mjs → resolver flows A–H + cross-status matrix;
#   * check_search_router.mjs → procedure-first routing (외국인등록증 재발급 never
#     dead-ends on "체류자격을 찾지 못했어요"; context requirements come from the registry);
#   * check_search_multilingual.mjs → the home search in all 15 UI languages (procedures, tools,
#     typing without tones/accents, Traditional Chinese)
#   * check_search_suggest.mjs → home search suggestions: the derived index is current
#     and reads like the bundle, every suggested code exists, every suggestion reads
#     back as the status/procedure its label promises, unknown codes are never matched;
#   * check_document_physical_form.mjs → original/copy form only from a transcribed
#     source phrase, SOURCE_DOES_NOT_SPECIFY otherwise (writes the form QA report);
#   * check_fee_rules.mjs → fee registry: amounts, payment instruments, exemptions
#     as conditional rules, conflicts surfaced, no fee rendered as a document;
#   * check_local_practice.mjs → local-practice truth layers, Jeju report stays an
#     unverified report, report API/client reject identifiers;
#   * check_waymaker_quick_answer.mjs → Quick Answer modes, AI grounding validator,
#     server handler states (no key → NOT_CONFIGURED; hallucination → rejected).
#   * check_search_result_unification.mjs → one result system: definitive wording for
#     exact codes, no internal source ids or stale labels, one fee note, tiered common
#     rules, intent-aware evidence ranking (D-2 연장 never tops with D-2 → E-1).
python3 scripts/status_guidance/author_rules.py --check
python3 scripts/build_status_coverage_manifest.py --check
if command -v node >/dev/null 2>&1; then
  node scripts/check_status_coverage_manifest.mjs
  node scripts/build_status_picker.mjs --check
  node --test tests/unit/status-picker.test.mjs
  node --test tests/unit/study-periods.test.mjs
  node scripts/check_document_guidance.mjs
  node scripts/check_status_resolver.mjs
  node scripts/check_search_router.mjs
  node scripts/check_question_understanding.mjs
  node scripts/check_search_suggest.mjs
  node scripts/check_search_multilingual.mjs
  node scripts/check_document_physical_form.mjs
  echo "[13c/14] Validating the Form Helper (inventory, exclusions, template drift, engine, exports)..."
  node scripts/check_form_helper.mjs
  node --test tests/unit/hikorea-proof.test.mjs
  node scripts/check_form_guides.mjs
  node scripts/build_document_library.mjs --check
  node scripts/check_document_terms.mjs
  node --test tests/unit/checklist-terms.test.mjs
  node scripts/check_fee_rules.mjs
  node scripts/check_legal_verification_scope.mjs
  node scripts/check_local_practice.mjs
  node scripts/check_waymaker_quick_answer.mjs
  node scripts/check_search_result_unification.mjs
else
  echo "INFO: Node.js not found; skipping status-guidance JS validation."
fi

echo "[9e/14] Validating 사증발급(visa issuance) UI + scenario-guide popup..."
# Stdlib/Node-only, offline. check_visa_issuance_ui executes the real route-chip
# derivation + F-4 exclusion guard for every record; validate_visa_issuance_enrichment
# validates the issuance/evidence data layer; check_visa_issuance_scenario_guide locks
# the E-8/E-9/E-10 scenario-guide popup contract and the E-9 wrong-document fix.
if command -v node >/dev/null 2>&1; then
  node scripts/check_visa_issuance_ui.mjs
  node scripts/check_official_external_sources.mjs
  node scripts/validate_visa_issuance_enrichment.js
  node scripts/check_visa_issuance_scenario_guide.mjs
else
  echo "INFO: Node.js not found; skipping visa-issuance UI/scenario-guide validation."
fi

echo "[9f/14] Validating Waymaker procedure navigator (all-status + adapter parity + coverage-limited)..."
# Stdlib/Node-only, offline. check_waymaker_navigator exercises the REAL adapter /
# catalog / coverage / checklist / AI-context-safety logic against visa_data.json;
# the DOM smoke test self-skips when jsdom is not installed. The Python contract
# tests bind the navigator to the deterministic packet builder (coverageSummary,
# EN labels, no-fabrication invariant, and the JS<->backend taxonomy drift guard).
if command -v node >/dev/null 2>&1; then
  node scripts/build_navigator_catalog.mjs --check
  node scripts/check_waymaker_navigator.mjs
  node scripts/check_waymaker_navigator_dom.mjs
  # Waymaker "법령·판례 근거 검색 / Legal source search" module: pure builders
  # (HTML escaping + law.go.kr URL allow-listing + state machine + KO/EN parity)
  # and a jsdom DOM smoke test (self-skips without jsdom) proving malicious
  # upstream law/precedent HTML is rendered inert.
  node scripts/check_legal_source_search.mjs
  node scripts/check_legal_source_search_dom.mjs
else
  echo "INFO: Node.js not found; skipping Waymaker navigator JS validation."
fi
python3 -m unittest backend.tests.test_procedure_packet_builder
python3 -m unittest backend.tests.test_manual_location_and_answer_review
python3 -m unittest backend.tests.test_waymaker_navigator_contract

echo "[9g/14] Validating 국적민원·귀화면접 준비 data (source registry + guides + interview/video safety)..."
# Stdlib/Node-only, offline. check_nationality_services_data validates the
# task-schema source registry + guide dataset (enum/field/reference integrity,
# official-host rule for primary sources, local-notice non-generalization, no
# copied long text). check_naturalization_interview_data validates the 50+
# practice questions + video sources (no fabricated official-past-question
# claims, YouTube no-transcript guarantee, permission_status enum).
if command -v node >/dev/null 2>&1; then
  node scripts/check_nationality_services_data.mjs
  node scripts/check_nationality_guides.mjs
  node scripts/check_naturalization_interview_data.mjs
else
  echo "INFO: Node.js not found; skipping nationality-services data validation."
fi

echo "[9h/14] Validating 사범처리 예상(Enforcement Intelligence) contracts..."
# Stdlib/Node-only, offline. check_enforcement_ui asserts the three-step flow,
# the deterministic-baseline/AI-prediction separation, and that no credential
# ever reaches the client. check_enforcement_nl_ux asserts the assessment-date
# contract (today default, bounded input, validated resolver). The extraction
# quality suite pins colloquial Korean parsing for the same-origin JS fallback
# so it cannot drift back behind the Python service.
if command -v node >/dev/null 2>&1; then
  node scripts/check_enforcement_ui.mjs
  node scripts/check_enforcement_nl_ux.mjs
  node scripts/check_enforcement_extraction_quality.mjs
  node scripts/check_enforcement_calendar_boundary.mjs
  node scripts/check_enforcement_provider_reliability.mjs
  node scripts/check_enforcement_law_validity.mjs
else
  echo "INFO: Node.js not found; skipping enforcement contract validation."
fi
python3 -m unittest backend.tests.test_enforcement_intelligence backend.tests.test_enforcement_extraction_quality backend.tests.test_enforcement_case_registry

echo "[10/14] Scanning key user-facing files for forbidden branding strings..."
KEY_FILES=(
  "index.html"
  "ai.html"
  "assets/js/pages/ai-main.js"
  "assets/js/pages/ai-navigator-handoff.js"
  "assets/js/pages/ai-surface-switcher.js"
  "assets/js/pages/ai-theme-button.js"
  "visa_data.json"
  "moonshot_backend_fastapi.py"
)

FORBIDDEN_REGEX='Moonshot|moonshot|Paradiso 39|PARADISO 39|paradiso 39|Paradiso39|PARADISO39|paradiso39|P/39|p39|Visable 39|VISABLE 39|visable 39|Visable39|VISABLE39|visable39'

EXISTING_FILES=()
for file in "${KEY_FILES[@]}"; do
  if [[ -f "$file" ]]; then
    EXISTING_FILES+=("$file")
  else
    echo "INFO: Skipping missing optional file: $file"
  fi
done

if [[ ${#EXISTING_FILES[@]} -eq 0 ]]; then
  echo "WARNING: No key files found to scan."
else
  if command -v rg >/dev/null 2>&1; then
    if rg -n -i -e "$FORBIDDEN_REGEX" "${EXISTING_FILES[@]}"; then
      echo "ERROR: Found forbidden branding string(s) in key user-facing files." >&2
      exit 1
    fi
  else
    echo "INFO: ripgrep (rg) not found; using grep fallback."
    if grep -RniE "$FORBIDDEN_REGEX" "${EXISTING_FILES[@]}"; then
      echo "ERROR: Found forbidden branding string(s) in key user-facing files." >&2
      exit 1
    fi
  fi
fi

echo "[11/14] Verifying backend deploy-context visa data file is in sync..."
python3 scripts/sync_visa_data.py --check

echo "[12/14] Checking required-documents rendering coverage..."
python3 scripts/check_required_documents_coverage.py

echo "[12a/14] Checking procedure document/summary semantics (no extraction bleed in doc chips)..."
python3 scripts/visa/check_procedure_doc_semantics.py

echo "[12b/14] Checking duplicate / misclassified status-result rendering (SEVERE only)..."
# Validation mode: fails only on SEVERE rendering issues that would reach the
# user (identical tile repeated in a section, rendered doc tile >160 chars,
# prose rendered as a doc tile, same item in 공통+필수 for one result, parent
# rendering a subcode rule as a generic doc, 사증발급<->체류 procedure
# contamination, or discovered!=audited code count). Medium/low data-hygiene
# findings are warn-only and documented in audits/dedup-rendering-audit.md.
python3 scripts/audit_duplicate_render_content.py --check

echo "[12c/14] Running the AI architecture guard (offline, no credentials)..."
# Structural invariants for the AI layer: provider hosts confined to approved
# adapters, credentials read in one auditable place, model ids governed by
# services.model_policy, no random routing, no committed secrets, no
# frontend-to-provider calls, and — specifically — no caller unpacking the
# completion result as a tuple. That last one shipped twice and left two
# endpoints reporting a healthy provider as an outage for their entire lives.
python3 scripts/check_ai_architecture.py

echo "[13/14] Running backend regression tests (FULL suite)..."
# This step used to run 5 of the 47 backend test modules by name. The other 42
# were committed, maintained, and never executed — which is exactly how the AI
# provider suites, the unified-search API suite and the employment-interpretation
# suite could all be failing while this script printed "Success".
#
# run_backend_tests.py runs every module and classifies each one. A NEW failure
# fails the build; a registered pre-existing failure is reported loudly with a
# reason and an owner; and a registered failure that starts PASSING also fails
# the build, so the register cannot rot into a permanent excuse list.
if ensure_backend_test_runtime; then
  $TEST_PYTHON scripts/run_backend_tests.py
else
  run_offline_backend_checks
  if [[ "$ALLOW_BACKEND_TEST_SKIP" == "1" ]]; then
    echo "WARNING: Backend tests skipped due dependency bootstrap failure (ALLOW_BACKEND_TEST_SKIP=1)." >&2
  else
    echo "ERROR: Backend tests could not run because dependency bootstrap failed." >&2
    echo "       Re-run with network/package-index access, or use:" >&2
    echo "       ALLOW_BACKEND_TEST_SKIP=1 bash scripts/check_repo.sh" >&2
    echo "       (skip mode is for restricted environments only; not for strict CI)." >&2
    exit 1
  fi
fi

echo "[14/14] Running Paradiso AI golden eval (non-strict)..."
# Non-strict: known gaps are reported but do not fail the repo check.
# Regression failures (a previously-passing expectation now fails) still
# exit nonzero because the runner returns 0 in non-strict mode only when
# there are zero regression failures.
if [[ "$ALLOW_BACKEND_TEST_SKIP" == "1" ]]; then
  echo "WARNING: Skipping golden eval because backend dependency bootstrap was allowed to skip." >&2
elif ensure_backend_test_runtime; then
  ${TEST_PYTHON} scripts/evaluate_paradiso_ai_golden_questions.py
else
  echo "ERROR: Golden eval requires backend dependencies and could not run." >&2
  echo "       Re-run with network/package-index access, or set ALLOW_BACKEND_TEST_SKIP=1 for restricted environments." >&2
  exit 1
fi

echo "[14b/14] Running the Waymaker Knowledge Platform eval corpus (offline, strict)..."
# Deterministic: a throwaway in-memory knowledge store seeded from the committed
# repository data, no network, no model. Every approved eval case (the seed
# corpus in backend/data/knowledge/eval_corpus_seed.json + the referenced
# golden questions) must pass: a factual regression fails the build even when
# the answer prose would have looked fine.
if [[ "$ALLOW_BACKEND_TEST_SKIP" == "1" ]]; then
  echo "WARNING: Skipping knowledge evals because backend dependency bootstrap was allowed to skip." >&2
elif ensure_backend_test_runtime; then
  ${TEST_PYTHON} scripts/knowledge/knowledge_cli.py --db :memory: eval --selector all --strict
else
  echo "ERROR: Knowledge evals require backend dependencies and could not run." >&2
  exit 1
fi

echo "Success: repository validation passed. JSON is valid, representative manual schema is valid, source manuals are registered, git diff check is clean, and no forbidden branding strings were found in existing key user-facing files."
