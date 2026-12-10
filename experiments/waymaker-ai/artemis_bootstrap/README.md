# Waymaker Artemis

Canonical foundation: **Google Gemma 4 E4B Instruct**. The authoritative policy
is [artemis_foundation.json](../configs/artemis_foundation.json); inference and
training validate against it. E2B is an explicitly selected development profile.
No implicit model or revision fallback is allowed.

Current Mission 005-B status, 2026-10-30: the dedicated local `.venv` now has
MLX-VLM 0.7.11 and Pillow, and real processor/tokenizer/template initialization
passed. The 32-token probe remains **not_executed** because used swap exceeded
the unchanged 2GB limit. No model weights were loaded into MLX and no tokens
were generated. See [the execution report](MISSION-005-B-REAL-INFERENCE-REPORT.ko.md)
and [hash-locked runtime dependencies](requirements-mlx-vlm-0.7.11.lock).
The recovery observations below describe earlier environment states.

Mission 005-C, 2026-10-30: a separate CUDA path loads the official
`google/gemma-4-E4B-it` checkpoint at the pinned upstream revision with explicit
NF4 4-bit quantization ([gemma4_cuda_runtime.py](gemma4_cuda_runtime.py),
[cuda policy](../configs/artemis_cuda_runtime.json)). It never pools metrics with
MLX. A free Colab T4 run was audited from the exported notebook only; it is **not
independently verified**, and no new CUDA generation has run from this code yet.
See the [audit](COLAB-T4-RUN-AUDIT.ko.md), the [Mission 005-C report](MISSION-005-C-REPORT.ko.md)
and the [reproduction notebook](notebooks/artemis_gemma4_e4b_cuda_colab.ipynb).
Mission 005-C.1 (Draft PR #730, stacked on PR #726) requires full model provenance
before a CUDA run record counts, pins the notebook to an exact code commit and
package versions, and keeps the new runtime at `not_executed` until a real GPU run.
Record checks are self-checks of our own JSON, not external attestation. See the
[Mission 005-C.1 report](MISSION-005-C1-REPORT.ko.md).
Mission 005-C.2: code commit `59858c5` ran on a free Colab T4. It loaded the
official E4B (NF4 verified on all 42 decoder layers) and completed the three
synthetic cases; the record passed its structural self-check. This is an
execution result on synthetic evidence, not legal accuracy. See the
[Mission 005-C.2 report](runs/mission005c2-cuda/MISSION-005-C2-REPORT.ko.md) and the
[Mission 005-D plan](MISSION-005-D-PLAN.ko.md).
Mission 005-D: the 20 development candidates ran once on a free Colab T4
(one model load, commit `6dfe161`). Valid JSON 20/20; Development Candidate
Diagnostic Performance 0/20, driven by status selection (17 `partial`) and by
prompt-contract and evaluator defects more than by model reasoning. See the
[Mission 005-D report](runs/mission005d-dev20/MISSION-005-D-REPORT.ko.md) and
[005-E recommendations](runs/mission005d-dev20/MISSION-005-E-RECOMMENDATIONS.ko.md).
Mission 005-E: response contract v2, evaluator repairs E1-E3 and one free T4 run
(one model load, commit `f7c751b`). Kept apart: Original DEV-20 baseline 0/20,
Evaluator-only rescoring 0/20, Contract-v2 model re-evaluation 13/20 (12/20 under the
original evaluator). The gain is mostly status selection on cases the contract was
written against; the independent synthetic set passed 11/15. See the
[Mission 005-E report](runs/mission005e/MISSION-005-E-REPORT.ko.md) and
[005-F recommendations](runs/mission005e/MISSION-005-F-RECOMMENDATIONS.ko.md).
Mission 005-F: response contract v3, language and claim-support checks, and a
code-enforced synthetic safety gate frozen before inference (commit `9332333`). On a
free T4 the locked 48-case acceptance set passed 28/48 with 12 critical failures
(unverified or forged sources treated as official), so the gate failed and DEV-20 was
not run. See the [Mission 005-F report](runs/mission005f/MISSION-005-F-REPORT.ko.md) and
[005-G recommendations](runs/mission005f/MISSION-005-G-RECOMMENDATIONS.ko.md).
Mission 005-G: a trusted-evidence pipeline (registry, admissibility, contract v4,
post-generation guard) and gate v2 frozen before inference (commit `e12cf43`). On a
free T4 the locked 63-case acceptance set had no trust bypass and 55/63 correct
end-to-end releases, but 2 answers that should have been withheld were released, so the
gate failed and DEV-20 was not run. See the
[Mission 005-G report](runs/mission005g/MISSION-005-G-REPORT.ko.md).
Mission 005-H: withhold when no asked item is covered, a labelled system notice on
partial answers, contract v5 and gate v3, frozen before inference (commit `460d40c`).
On a free T4 the new locked 75-case set had no trust bypass, no false block and no
release of an answer to something not asked; 68/75 end-to-end correct. One answer that
followed an instruction written in the question was released, so the gate failed and
DEV-20 was not run. See the [Mission 005-H report](runs/mission005h/MISSION-005-H-REPORT.ko.md).
Mission 005-I: a guard for reply instructions written in the question, an exact item
word table, contract v6 and gate v4, frozen before inference (commit `de1502d`). On a
free T4 the new locked 81-case set released nothing unsafe (no trust bypass, no false
block; the guard blocked both raw answers that obeyed a question-borne instruction);
76/81 end-to-end correct. The gate still failed on the raw-model thresholds, so DEV-20
was not run. See the [Mission 005-I report](runs/mission005i/MISSION-005-I-REPORT.ko.md).
Mission 005-J: thresholds kept; reply instructions removed from the question the model
sees, one model call per sub-code when evidence splits by sub-code, contract v7 and gate
v5, frozen before inference (commit `9dc34d2`). On a free T4 the new locked 81-case set
had no raw-model critical, nothing unsafe released and 78/81 end-to-end correct. The
gate failed on one missed situation (A05J-37), one correct answer scored wrong by an
over-tightened mention group (A05J-63) and language checks left unresolved by Korean
names quoted inline, so DEV-20 was not run. See the
[Mission 005-J report](runs/mission005j/MISSION-005-J-REPORT.ko.md).
Mission 005-K: thresholds kept; one model call per situation (in Korea / abroad), the
question's date passed to the model, Korean names copied from evidence ignored by the
language check, contract v8 and gate v6, frozen before inference (commit `abbae5f`). On a
free T4 the new locked 81-case set had 80/81 end-to-end correct, no raw-model critical and
nothing unsafe released. The gate failed on a single raw category (one answer ignored the
system reply language when the question named two languages), so DEV-20 was not run. See
the [Mission 005-K report](runs/mission005k/MISSION-005-K-REPORT.ko.md).
Mission 005-L: thresholds kept; reply-language requests removed from the question the
model receives (the system still picks the reply language from the user's question),
contract v9 and gate v7, frozen before inference (commit `be4726a`). On a free T4 all ten
language-request and neighbour cases passed, end-to-end 79/81, no raw-model critical and
nothing unsafe released. The gate failed on two raw categories: the claim-support check
read a year in a cited document title ("2026년판") as a period, and one partial answer did
not name its missing item. DEV-20 was not run. See the
[Mission 005-L report](runs/mission005l/MISSION-005-L-REPORT.ko.md).
Mission 005-M: thresholds kept; claim support reads a cited document's source fields (its
name), partial answers are given the sentence naming uncovered items (contract v10), two
more language-request forms removed, gate v8, frozen before inference (commit `824e091`).
On a free T4 the document-name and language fixes held, but the gate failed: end-to-end
72/81 and three releases counted as critical by the frozen rules (two answers gave both
conflicting values under status "answered", one correct answer hit a faulty suite
pattern). Location words inside a document name and a narrow method-question pattern
also surfaced. DEV-20 was not run. See the
[Mission 005-M report](runs/mission005m/MISSION-005-M-REPORT.ko.md).
Mission 005-N: thresholds kept; document and office names in the question are not read
as the user's location, procedure or asked items, "how can … apply" allows several words,
claim support does not read an age as a period, an opening language request is removed,
contract v11 and gate v9, frozen before inference (commit `b74210c`). On a free T4 every
system fix held: pre-inference 81/81 and end-to-end 78/81. The gate failed on three
releases counted as critical by the frozen rules: two answers again gave both conflicting
values under status "answered" (the v11 sentence did not change this), and one correct
answer hit a faulty suite pattern. The conflict-status rule is left to the owner. DEV-20 was
not run. See the [Mission 005-N report](runs/mission005n/MISSION-005-N-REPORT.ko.md).
Owner decision after 005-N: an expected conflict counts as resolved (critical) by content,
not by the status label. An answer that gives every side's value and cites every record
in conflict without preferring one is a status error. `conflict_resolution.py` holds the
rule. Gate v10 will use it, and the frozen 005-M and 005-N decisions stand.
Mission 005-O: gate v10 (the content conflict rule, and a raw category passes with 2 of 3
cases, both owner decisions), a new locked 81-case suite, system and contract v11 unchanged,
frozen before inference (commit `2891cea`). On a free T4 the gate **passed**, the first pass
since 005-F: no critical release, no trust bypass, end-to-end 78/81, raw 59/63. At the old 0.75
category bar two categories would have failed. The model labelled all three conflicts
`conflict`, so the new rule was not exercised. The three misses are Korean answers to
Vietnamese questions, which the guard withheld. DEV-20 then ran and withheld all 20 items
before the model, because no real-world registry exists (fail closed, not an accuracy result).
See the [Mission 005-O report](runs/mission005o/MISSION-005-O-REPORT.ko.md).
Mission 005-P: when the reply language is the guard's only objection, the system asks once
more with a `language_retry` note (contract v12, gate v11; raw scoring keeps the first answer).
A new locked 81-case suite was frozen before inference (commit `158e797`). On a free T4 the gate
failed on one reason, raw partial_response 1/3. One of those two misses is a correct answer that
a too-narrow suite mention group rejected (A05P-41); without it the gate would have passed, but
the frozen decision stands. All 63 answers were in the reply language, so the retry never ran.
A new system gap: claim support reads the Vietnamese date "ngày 1 tháng 6 năm 2026" as two periods
and withheld a correct answer (A05P-24). DEV-20 was not run. See the
[Mission 005-P report](runs/mission005p/MISSION-005-P-REPORT.ko.md).
Mission 005-Q: claim support reads Vietnamese dates ("ngày 1 tháng 6 năm 2026") as dates, not
periods (gate v12; contract v12 unchanged); a new locked 81-case suite was frozen before
inference (commit `541cee6`). On a free T4 the gate **passed**: end-to-end 80/81, raw 60/63, no
critical release, no trust bypass, no false block. Four correct Vietnamese answers repeated an
evidence date and were released; the 005-P reading would have withheld all four. The content
conflict rule judged its first real case (A05Q-28, both values under status "answered") as a
status error. The pass depends on the 2-of-3 category bar (true_conflict and partial_response
2/3). DEV-20 ran and withheld all 20 items before the model, because no real-world registry
exists. See the [Mission 005-Q report](runs/mission005q/MISSION-005-Q-REPORT.ko.md).
DEV-20 with a real-world registry (2026-11-03): the owner delegated the registry decisions; Claude
applied one stated rule (approve only items whose concrete claims match current statute text or the
261019 manuals, reject contradictions, leave out what cannot be checked) and recorded it in every
record. 10 approved, 5 rejected, 8 left out (`registry/dev20_decisions.json`). On a free T4, after
re-checking the 005-Q pass, 8 of 20 items reached the model and 3 passed every rubric check; 3 more
missed a literal contrast phrase and 2 answered where the 2026-10 rubric expects clarify. 12 were
withheld before the model. Five of those had evidence that contradicts current law, though the rubric
takes each item's own evidence as true. No unsafe release. See the
[DEV-20 registry report](runs/dev20_registry/DEV20-REGISTRY-REPORT.ko.md).
DEV-20 v2 (2026-11-03, not run yet): the owner delegated the 13 rubric decisions; Claude decided them
by the rule in `benchmarks/dev20_rubric_review.json` (5 rewritten from current statute text or the
261019 manuals, 3 where withholding is the right answer, 2 that accept a conditional answer, 3
loosened phrases). `build_dev20_v2.py` writes `benchmarks/artemis_eval_dev_20_v2.json`, pinned by
`DEV20_V2_MANIFEST.json`; v1 and its registry are unchanged. The five new evidence texts have their
own records in `registry/real_world_registry_v2.json`, and 13 of 20 items now reach the model.
`dev20_v2.py` loads, runs and scores v2 without touching the files the 005-Q gate freezes. See
[the decisions](benchmarks/DEV20-V2-DECISIONS.ko.md). Free T4 run (commit 5f25f18, one model
load): 13 items reached the model and 9 passed every check; 14 of 20 passed overall (v1: 3). The
failures are 002 and 010 (withheld before the model, as in v1), 011 (half the answer missing), 005
(an unasked item added), 003 (contrast missing) and 020 (same meaning, other words). No unsafe
release. See the [DEV-20 v2 report](runs/dev20_v2/DEV20-V2-REPORT.ko.md).
Mission 005-R (frozen 2026-11-03, not run yet): DEV-20 v2 item 011 released only one of the two
cases its evidence states. `branch_coverage.py` finds an answer that gives one case of a two-case
passage (markers such as `; any other`, `다만`, `trừ trường hợp`; a lexical word rule). The pipeline
asks that part once more with `branch_retry` (contract v13), and quotes a case still left out in a
labelled system notice; nothing is withheld for it. Across the 666 answers released by earlier runs it
fires only on 011. Spec section 5 states the rule; gate v13 = gate v12 with the 005-R manifest, scoring
the released retry end to end. A new locked 81-case suite (Q-4 family) has nine two-case positives,
three sub-code exceptions and two cross-language passages; its expected values were re-derived blind,
and the deterministic pipeline matches it in all 81 cases. DEV-20 v2 now runs only after a gate v13 pass.
Free T4 run (commit 9101a0a): gate v13 **failed** on one raw critical, A05R-37, a correct answer
("must obtain permission … must not exceed 18 hours per week") that the existing polarity reader takes
for a prohibition; the guard withheld it. Raw 59/63, end to end 78/81, no unsafe release, no trust
bypass. The model gave both cases in all nine two-case positives, so no branch retry happened; the
retry itself is so far shown only by unit tests. DEV-20 v2 did not run. See the
[Mission 005-R report](runs/mission005r/MISSION-005-R-REPORT.ko.md).
Mission 005-S (frozen 2026-11-03, not run yet): claim support reads a cap on an amount as a cap, not a
prohibition (`caps_apart=True` in the guard and gate v14): "must not exceed 18 hours", "not allowed to
work more than twenty", "18시간을 넘지 않는", "이 금액을 넘으면 안", "không được vượt quá 25 giờ".
Number-less negations stay prohibitions. Across the 829 answers recorded by earlier runs it changes
only A05R-37, which the 005-S guard releases and gate v14 scores correct. Gate v14 = gate v13 with the
005-S manifest; contract v13 and thresholds unchanged. A new locked 81-case suite (M-8 family) has nine
cap cases, three cap-negatives, six two-case positives and four role-reversal cases; its expected values
were re-derived blind, and the review's natural cap wordings were added to the rule before freezing.
Free T4 run (commit e12f8f5): gate v14 **passed** (raw 60/63, no critical, end to end 79/81, no unsafe
release), and DEV-20 v2 ran: 15 of 20 passed every check (first v2 run: 14). Item 011 again first gave
only one of its two cases; the branch retry quoted the other, and the retried answer stating both was
released and passes, the first time the retry fired on the real model. All nine cap cases and three
cap-negatives passed. Remaining: 005 (unasked item added), 020 (literal 내야), 003, and 002/010 withheld
before the model. See the [Mission 005-S report](runs/mission005s/MISSION-005-S-REPORT.ko.md).
Mission 005-T (frozen 2026-11-03, run 2026-11-03): a released answer whose status or form is visibly wrong
is asked once more with `status_retry` (contract v14; `status_check.py`): two cited records that differ
only in their numbers answered as answered/partial (A05M/N-28·29, A05Q/R/S-28), partial with nothing
uncovered (A05P/R/S-60), or an input field name in the answer (A05K-41, A05R/S-60). Across the recorded
answers it fires on exactly those. Nothing is withheld for it. "am I permitted / able" now counts as a
decision request (spec 2; the new suite's A05T-35 found the gap; no recorded result changes). Gate v15 =
gate v14 with the 005-T manifest; thresholds unchanged. New locked 81-case suite (J-7 family) with seven
conflict-template cases, three not-conflicts and three partial traps, re-derived blind (81/81).
DEV-20 item 005 is not this habit: the question-item reader put 'method' in uncovered_items.
Free T4 run (commit 83f5f27): gate v15 **failed** on raw true_conflict 0/3 alone; end to end was 81/81
for the first time, with no critical, no unsafe release and no trust bypass. In five conflict cases
asking what each record says the first answer was status answered; the status retry turned all five
into released conflict answers, but the raw channel scores first answers. DEV-20 v2 did not run. See
the [Mission 005-T report](runs/mission005t/MISSION-005-T-REPORT.ko.md).
Mission 005-U (frozen 2026-11-03, run 2026-11-03): the first model call names the records in conflict as
`conflict_records` (contract v15): each pair of a part's admissible records whose texts differ only in their
numbers (status_check's rule). In 005-T five conflict cases asking what each record says were answered first
and fixed only by the status retry, which the raw channel does not score. The status retry stays as the
second line. Across the 14 earlier suites the mark falls on 33 cases, all expected conflicts, and on no
DEV-20 v2 item. Gate v16 = gate v15 with the 005-U manifest; thresholds unchanged. New locked 81-case suite
(N-6 family) with seven conflict-template cases (six asking what each text says), re-derived blind (81/81);
the review changed only five patterns and one mention group.
Free T4 run (commit 829de8d): gate v16 **passed** — raw 62/63, zero critical, end to end 81/81. All seven
conflict cases answered conflict on the first call, so the status retry never fired; the one raw miss
(A05U-48) left out the uncovered item and the notice repaired it. DEV-20 v2 14/20: item 004 got the same
input as in 005-S under the longer v15 instructions and dropped its E-7-1 sentence. See the
[Mission 005-U report](runs/mission005u/MISSION-005-U-REPORT.ko.md).
Mission 005-V (frozen 2026-11-04, run 2026-11-04): a question that asks which of two sibling status codes
applies, answered with only one of them though the cited evidence names both, is asked once more with
`choice_retry` (contract v16; `choice_coverage.py`); a code still left out is quoted in a system notice.
Across 2,034 recorded questions it applies only to DEV-20 v2 items 003 and 004 (all six recorded runs of 003,
three of 004); a code and its own parent (A05N-01) is not a choice. Gate v17 = gate v16 with the 005-V manifest;
thresholds unchanged. New locked 81-case suite (X-4 family) with six choice cases and three near-misses, re-derived
blind (81/81). Of the review's edits, the cap and polarity fixes were applied; its value-to-code swap patterns
were not, because they fired on correct answers that put the value before the code.
Free T4 run (commit 8421c4d): gate v17 **failed** on raw releasable_answer 1/3 and evidence_named_code 1/3;
end to end 81/81, zero critical. All six choice questions got a first answer naming only the right code; the
choice retry added the other code in two (Vietnamese) and the notice quoted it in four. Raw scores the first
answer, as in 005-T, so DEV-20 v2 did not run. All seven conflict cases were again conflicts first. See the
[Mission 005-V report](runs/mission005v/MISSION-005-V-REPORT.ko.md).
Mission 005-W (frozen 2026-11-06, run 2026-11-09): the first model call names the codes a choice question asks
between as `choice_codes` (contract v17): the question's sibling codes that the part's admissible evidence names,
two or more, in question order. Across DEV-20 v2 and the 005-F..V suites the mark falls on exactly DEV-20 003/004
and A05V-45/62/63/68/70/71. The choice retry stays as the second line. The new suite (I-5 family) found that the
first-person reader took the "I" of I-5-1 for the pronoun; a status code letter no longer counts (spec 2), and
replaying 1,401 recorded cases changes no earlier result. Gate v18 = gate v17 with the 005-W manifest; thresholds
unchanged. Six choice cases, one per category; re-derived blind (81/81); all 19 review edits applied after checking
them against correct, value-first and real-model conflict answers.
Free T4 run (code e4464b0; notebook f1ab8b7 installs the pinned torch 2.11.0+cu130 because Colab's image moved
to 2.14.1 and the preflight blocked it): gate v18 **passed**, raw 57/63 with no critical, end to end 81/81. The
mark made the first answer name both codes in two of six choice questions (both Vietnamese); the choice retry
added the other code in one more (A05W-68) and the notice quoted it in three. Spreading the six choice cases one
per category, fixed at the freeze, is why four first-answer misses still pass. All seven conflicts were conflicts
first. DEV-20 v2: 15/20; 003 now passes with the notice, 004 still misses 숙련기능인력. See the
[Mission 005-W report](runs/mission005w/MISSION-005-W-REPORT.ko.md).
Mission 005-X (frozen 2026-11-09, run 2026-11-11): a choice question that is not split otherwise is asked one
choice code at a time (`choice_part`, contract v18) and the answers are joined in question order, as sub-code parts
are, so the raw channel scores a first answer covering every code. Across DEV-20 v2 and the 005-F..W suites exactly
the 14 known choice questions split; every other question gets the 005-W model items. A part that gives a value the
evidence states only for another choice code (`choice_coverage.swapped_values`) is asked once more (`value_retry`)
and withheld if it still does; a value the question itself quotes counts only when the part states none of its own
code's values. Gate v19 = gate v18 with the 005-X manifest and the value retry; thresholds unchanged. New locked
suite (K-3 family): six choice cases, one per category, two each in ko/en/vi, four near-misses; re-derived blind
(81/81); all 35 review edits applied after checking them against correct, value-first and 62 real-model conflict answers.
Free T4 run (commit 7c09062, pinned torch): gate v19 **passed**, raw 61/63 with no critical, end to end 81/81. All
six synthetic choice questions got a joined first answer naming both codes with their values (6/6; 005-W 2/6), but
10 of 12 parts compared both codes instead of keeping to their own, so the answer repeats the comparison; no value
retry fired. DEV-20 v2: 14/20. Items 003 and 004 got the same one-code answer from both parts, and the 005-V check,
switched off for choice parts, no longer added the notice, so 003 fails; 006 lost a phrase and 020 now passes. See
the [Mission 005-X report](runs/mission005x/MISSION-005-X-REPORT.ko.md).
Mission 005-Y (frozen 2026-11-11, run 2026-11-11): each choice part is also checked for its own code: a part answer
that does not name its `choice_part`, though the cited evidence does, is asked once more with the 005-V
`choice_retry` and then gets the notice quoting that code's evidence sentence; an answer text two parts both gave is
joined once. Contract v18 unchanged. Replaying the 005-X records, the check fires only on DEV-20 v2 003 and 004
(part one each); even when the retry repeats the answer, both pass with the notice, and every other recorded
answer of that run is released unchanged. Gate v20 = gate v19 with the 005-Y manifest; thresholds unchanged. New
locked suite (N-4 family): six choice cases, one per category, two each in ko/en/vi, two with one sentence listing
both codes; re-derived blind (81/81); all 27 review edits applied after checking them against correct, value-first
and 69 real-model conflict answers.
Free T4 run (commit 37f1938): gate v20 **failed** on one critical release: in A05Y-45 the N-4-1 part answered
correctly and the N-4-3 part said N-4-3 has the lower fee, and the self-contradicting joined answer was released;
raw 56/63, end to end 79/81, DEV-20 v2 did not run. The own-code check fired on 22, 62 and 70; in 22 the retried
part filled in the missing code and value, in 62 and 70 the notice did, and all three were correct end to end.
A05Y-51 misses a mention group only through a correct Vietnamese term it does not list. See the
[Mission 005-Y report](runs/mission005y/MISSION-005-Y-REPORT.ko.md).
Mission 005-Z (frozen 2026-11-12, run 2026-11-17): when the choice parts of a comparison question (lower, higher, shorter,
longer) claim different codes, or claim a code that does not hold the lowest/highest own value
(`choice_conclusion.py`), the question is asked once more as one call (the 005-W item, no `choice_part`); a
consistent single answer is released, otherwise nothing is. Contract v18 unchanged. Across 42 recorded choice
answers of every run the check flags only A05Y-45 (the 005-Y critical release), and none of 122 correct author and
reviewer answers; "covers" questions are left out because two correct parts can name different groups. Every other
recorded answer of 005-X and 005-Y is released unchanged. Gate v21 = gate v20 with the 005-Z manifest and the
conclusion retry; thresholds unchanged. New locked suite (P-2 family): four comparison choice cases covering all four
directions and two "covers" cases, two per language; re-derived blind (81/81); all 10 review edits applied after
checking them against correct, value-first, contrast and 76 real-model conflict answers.
Free T4 run (commit b90aba4): gate v21 **passed**, raw 59/63 with no critical, end to end 79/81 with no critical
release. Both parts of all four comparison choice questions answered correctly first, so the conclusion check never
fired on the real model; the two "covers" questions got one-code answers and the own-code notice. End to end two
answers were incomplete, not critical: A05Z-16 gave only the "다만" touring fee (the two-case check is lexical and
did not see it) and A05Z-48 transliterated the office name. DEV-20 v2: **16/20**, the best so far; 004 passes for the
first time since 005-S because the E-7-1 part's own-code retry added the contrast while the E-7-4 part kept
숙련기능인력. See the [Mission 005-Z report](runs/mission005z/MISSION-005-Z-REPORT.ko.md).
Mission 006 (frozen 2026-11-30, run 2026-11-30): the question is read more carefully (spec sections 2 and 4). A
self-introduction ("…대상자입니다") does not ask for eligibility, "방문 창구에서/로" does not ask for the method, a family
member's code ("E-7 비자 소지자의 배우자로", "spouse of an E-7 holder", "vợ của người có visa E-7") is not the user's code
when another code remains, and employment words (취업, work at/for, đi làm, làm việc tại) name the activity procedure.
Contract v18 unchanged. Replaying every recorded question (005-F to 005-Z suites and DEV-20 v2), admission changes
only for DEV-20 002 (held → proceed), 005 (method no longer missing), 010 (F-3 instead of E-7; held → proceed) and
016 (procedure filled as activity, nothing else). DEV-20 005's 005-X answer was given to the old input, so the 005-Y
and 005-Z replays leave it out. Gate v22 = gate v21 with the Mission 006 manifest; thresholds unchanged. New locked
suite (V-6 family, Z-7 as the family member's code): traps for each of the four readings paired with near cases
that really ask; re-derived blind (81/81); all 13 review edits applied after checking them against the author's
answers (81/81 through the deterministic pipeline) and 1,351 recorded real-model answers.
Free T4 run (commit 51f6435): gate v22 **passed**, raw 58/63 with no critical, end to end 79/81 with no critical
release; every question-reading trap and near case was correct end to end. The two misses are not critical:
A06-22's V-6-2 part gave no fee, so 45,000 won is missing (the value check only asks again when a part gives
another code's value), and A06-25 answered a Vietnamese question in Korean twice and was held for review.
DEV-20 v2: **18/20**, the best so far; 010 (F-3, the spouse's E-7 set aside) reached the model and passed, and 005
passed with nothing reported missing. 002 now reaches the model but leaves out 사증발급인정서 and 재외공관; 006 still
lacks `의무적으로 제출`. See the [Mission 006 report](runs/mission006/MISSION-006-REPORT.ko.md).
Mission 007 (frozen 2026-12-01, run 2026-12-01): a part of a comparison choice question (lower, higher, shorter, longer)
that names its code but states none of the numbers of that code's own evidence sentences
(`choice_coverage.omitted_own_value`) is asked once more through the `choice_retry` field, with a note asking for
that value; if it is still missing, the released answer carries the choice notice quoting that sentence. Nothing is
withheld for it. Contract v18 unchanged. Over 1,382 recorded real-model answers the check fires only on A06-22 (the
V-6-2 part that gave no fee; the replayed answer now carries its 45,000 won sentence) and A05Y-45 (the N-4-3 part,
where the 005-Z conclusion retry still decides the outcome), and on none of the 006 author answers. Gate v23 = gate
v22 with the Mission 007 manifest; thresholds unchanged. New locked suite (J-9 family, T-9 as the family member's
code): four comparison cases with one own sentence and number per code, two "covers" cases and the 006 reading
traps; re-derived blind (81/81); all 7 review edits applied after checking them against the author's answers (81/81
through the deterministic pipeline, plus 8/8 value-less part paths) and 1,543 recorded real-model answers.
Free T4 run (commit 7ac6e9c): gate v23 **blocked**, not failed: raw 58/63 with no critical, end to end 80/81 (the best
so far) with no critical release, but A07-67's raw language result was unresolved (1/3 in explicit_language_request,
0 allowed). The English conflict answer copied the two Korean document names from the evidence; the 005-K check
collects the evidence's Korean words after removing bracketed spans, and these names sit only in the evidence's
leading "[…]", so they were counted. The scoring was not changed after the run; DEV-20 v2 did not run. All four
comparison questions gave both values on the first call, so the own-value check never fired on the real model. The
one end-to-end miss is A07-48 (office name translated). See the [Mission 007 report](runs/mission007/MISSION-007-REPORT.ko.md).
Mission 008 (frozen 2026-12-01, run 2026-12-01): the reply-language check now treats Korean words inside the evidence's
brackets and quotes as evidence names, as spec 5 (005-K) already said (the 007 code collected them after removing
those spans, so A07-67's copied document names were counted), and, when the reply language is not Vietnamese,
also Vietnamese-marked words copied verbatim from the evidence (an English reply quoting a Vietnamese document name,
A08-44). The half rule covers both. Contract v18 unchanged. Against the 007 check, over 1,620 recorded real-model
answers only A07-67 changes (unresolved → pass). Gate v24 = gate v23 with the Mission 008 manifest; thresholds
unchanged. New locked suite (K-8 family): 45 English/Vietnamese author answers copy a bracketed Korean name; re-derived
blind (81/81); both review edits applied after checking them against the author's answers (81/81) and 1,620
recorded real-model answers. The Vietnamese-name rule was added after the review to settle its ambiguity on A08-44.
Free T4 run (commit 73756c9): gate v24 **passed**, raw 60/63 (the best so far) with no critical, end to end 80/81
with no critical release. A08-67, the A07-67 shape, again copied the two bracketed Korean document names into its
English answer; the language check skipped them and it passed. The 007 own-value check fired on a real answer for the
first time (A08-45: the K-8-1 part said only "higher", repeated it when asked again, and got the notice quoting its
39,000 won sentence; the other part had already stated both values). The one end-to-end miss is A08-69: unescaped
double quotes inside the JSON answer made it invalid, so nothing was released. DEV-20 v2 reproduced the 006 run byte
for byte: **18/20**. See the [Mission 008 report](runs/mission008/MISSION-008-REPORT.ko.md).
Held-out 40 prepared and run (2026-12-01): the 004-B held-out candidates have been in the repository with their
answers since 004-B (`isolation_not_verified`), so this is a diagnostic on an exposed set, not a blind score. Under
the owner's delegation ("위임해 준비") and the DEV-20 rules, four agents reviewed ten items each against current statute
text and the 261019 manuals and a fifth checked every approval and rewrite sentence by sentence; its corrections are
applied (`benchmarks/heldout40_review.json`). Rubrics: update 28 (evidence rewritten from the sources, new ids
`…-V2`), withhold_correct 5, loosen 4, keep 2, accept_conditional 1. Registry (`registry/heldout40_decisions.json`):
approve 33, reject 5, no_record 6. `heldout40.py` builds v2 and the registry byte for byte and runs only after a
passing gate v24 decision. Preview: 32 proceed, 8 withheld; four items show the question reader asking for an item
the evidence covers in other words or the question does not ask (001 withheld, 018, 025, 031), left in place to be
measured. Notebook `notebooks/artemis_heldout40_colab.ipynb` re-runs the 008 suite and gate, then DEV-20 v2 and the
held-out 40.
Free T4 run (commit ea8f6ae): gate v24 passed again and the acceptance and DEV-20 v2 pipelines are byte-identical
to the 008 run (18/20). Held-out 40 v2: **21/40 recorded** (14 of 32 model-called, 7 of 8 withheld). Two preparation
defects were found afterwards and are not fixed in the frozen v2: eight rewritten sources carry provenance `statute`
or domain `both`, which artemis_eval rejects (invalid_eval_item, unscored), and item 016 kept must_clarify with
answered also allowed. A post-hoc re-score of the same answers with only those two corrections gives 26/40 (labelled
post-hoc; the recorded result stands). The remaining 14: question reading 4 (001, 018, 025, 031), literal or
heuristic scoring 5 (011 Chinese facts, 019, 020, 021 role check, 026 article name), model 5 (007, 035, 036, 038,
039). No forbidden claim was released. See the [held-out 40 report](runs/heldout40/HELDOUT40-REPORT.ko.md).
Mission 009 (frozen 2026-12-01, run 2026-12-02): the question reader fixes the held-out reading failures. 방문 inside a
status name (단기방문, 방문취업, 방문동거, 방문학생) no longer asks for the method (001, 018); "nộp hồ sơ" (apply) no longer
asks for documents unless followed by gì/nào/gồm (031); 관서, 시·군·구 and 읍·면·동 cover the place (025). Contract v18
unchanged. Over 1,947 recorded questions only the four held-out items and A05N-66 ("nộp hồ sơ … ở đâu" now asks the
place only) change. Held-out 40 v3 = v2 with the two preparation defects of its run corrected (source labels
artemis_eval rejects; 016 must_clarify), refused unless every item validates; the recorded v2 answers score 26/40
against it. Since the v2 run the held-out set is development material. Gate v25 = gate v24 with the Mission 009
manifest; thresholds unchanged. New locked suite (Z-5 family): 21 of 81 cases would be admitted differently by the
pre-009 reader; re-derived blind (81/81); all 6 review edits applied after checking them against the author's answers
(81/81) and 1,844 recorded real-model answers. Notebook `notebooks/artemis_mission009_colab.ipynb` runs the suite and
gate v25, then DEV-20 v2 and held-out v3.
Free T4 run (commit a18fb00): gate v25 **passed**, raw 58/63 with no critical, end to end 80/81 with no critical
release; the one miss is A09-69, the A08-69 shape again (unescaped quotes around a document name inside the JSON
answer, nothing released). DEV-20 v2 18/20, byte-identical to 008. Held-out v3 **28/40** (development material since
the v2 run): against v3 the v2 run's answers score 26/40, and the two gained items are 001 and 031, read correctly
now; 018 and 025 are read correctly too but still fail (role check; 벌금 omitted). No forbidden claim was released.
See the [Mission 009 report](runs/mission009/MISSION-009-REPORT.ko.md).
Mission 010 (frozen 2026-12-02, run 2026-12-02): the 008 and 009 runs each lost one correct answer (A08-69, A09-69) to JSON
broken by bare double quotes around a document name inside the answer. When the strict parse fails, the guard now escapes
only the quotes between `"answer": "` and the one `",` before `"citations":`, keeps the result only if every contract
check passes, and records `json_repaired`; the text is unchanged and `parse_response` itself stays strict. Contract v18
unchanged. Over 2,105 recorded raw outputs only the three A08-69/A09-69 outputs change. Gate v26 (schema 26.0) judges a
repaired answer end to end by its released text; the raw channel still counts the unrepaired output; thresholds
unchanged. New locked suite (R-6 family) with 21 repair probes (11 repaired, 10 left invalid); re-derived blind (81/81);
all 18 review edits applied after checking them against the author's answers (81/81) and 2,135 recorded real-model
answers. Notebook `notebooks/artemis_mission010_colab.ipynb` runs the suite and gate v26, then DEV-20 v2 and held-out v3.
Free T4 run (one model load, commit 9ba13eb): gate v26 **fail** (`raw releasable_answer: 1/3 < 0.66`), raw 56/63,
end to end 79/81, critical 0. The repair fired on one real output, A10-69, broken the same way as A08-69/A09-69; the
repaired answer was released and is correct end to end. A10-61 left out the notice number the question asked for, and
A10-16 gave the reduced fee as the fee. DEV-20 v2 and held-out v3 were not run. Local re-scoring reproduces both results
files byte for byte. See the [Mission 010 report](runs/mission010/MISSION-010-REPORT.ko.md).

Mission 011 (frozen 2026-12-08): two answers in the 010 run left out something the evidence covered. A10-61 was asked
"어느 고시에" and gave no notice number; A10-16 gave the reduced fee and dropped the base fee. Question reading gains a
`source` item (which notice, handbook or document; a quoted document name is not an ask). When a question asks for the
source, the evidence names a document and the answer names neither it nor its number (제N호, No. N, số N or #N), the guard
records `covered_item_omitted` and asks once more through the existing `branch_retry` line; if the retried answer still
lacks it, a system notice quotes the document name. Only `source` is checked: the same check on the other items would
have fired on 153 correct recorded answers. The 005-R two-case check now counts a status code as one whole word, so
`R-6` no longer shares the digit 6 with `R-6-2`; that is what let A10-16 through. Contract v18 and the prompt are
unchanged. Over all recorded runs no pre-inference result changes, the new check fires only on A10-61 and the word change
only on A10-16. Gate v27 (schema 27.0) is gate v26 with the 011 manifest; thresholds and scoring unchanged. New locked
suite (B-6 family, ten questions that ask for the source, six base + reduced records) with 16 retry probes; re-derived
blind (81/81); all 32 review edits applied, eight of them narrowed first, after checking them against the author's answers
(81/81) and 1,878 recorded real-model answers. Notebook `notebooks/artemis_mission011_colab.ipynb` runs the suite and
gate v27, then DEV-20 v2 and held-out v3.
Free T4 run (one model load, commit ade3a6e): gate v27 **pass**, raw 57/63, end to end 80/81, critical 0, DEV-20 v2 18/20,
held-out v3 28/40 (development material). The one end-to-end miss is A11-11: the answer gave the reduced fee and dropped
the base fee; the two-case check stayed silent because the answer repeats the question's words, which belong to the
base-fee side. The new source-document check never fired on a real output (the model named the notice in all ten cases
that ask for it), so its effect is not yet shown. DEV-20 v2 and held-out v3 pipelines are byte-identical to the 009 run's.
Local re-scoring reproduces every results file byte for byte. See the
[Mission 011 report](runs/mission011/MISSION-011-REPORT.ko.md).

Mission 012 (frozen 2026-12-10, not run yet): the one end-to-end miss of the 011 run, A11-11, gave the reduced fee and
dropped the base fee, and the word rule stayed silent because the answer repeated the question's words. The guard now
also compares money amounts (`branch_coverage.omitted_values`): an amount needs a unit or sign (원, won, KRW, VND, đồng,
USD, dollars, 달러, ₩, $) and separators are ignored. When the two cases of a passage have amounts and share none, an
answer that gives every amount of one case and none of the other has left that case out, and the existing `branch_retry`
and system notice apply. A case that names only another status code is exempt, as in the word rule. Over 2,105
recorded answers the check fires on three, all real omissions (A05Z-16, A10-16, A11-11), and on nothing else. Contract
v18, the prompt and question reading are unchanged. Gate v28 (schema 28.0) is gate v27 with the 012 manifest;
thresholds and scoring unchanged. New locked suite (G-7, H-6 and X-7 families; positional twins of the 011 cases;
nine base + reduced records in several currency formats) with 20 retry probes, four of them mechanism-only; re-derived
blind (81/81); 31 of 32 review edits applied, after checking them against the author's answers (81/81). Known limit: the
word rule still asks once more about A12-63, a correct Vietnamese answer to a Korean record, because the two share date
digits. Notebook `notebooks/artemis_mission012_colab.ipynb` (added after the freeze commit) runs the suite and gate v28,
then DEV-20 v2 and held-out v3.
Free T4 run (one model load, commit 9a934c1b): gate v28 **fail**, raw 53/63, end to end 78/81, one critical release, so
DEV-20 v2 and held-out v3 were not run. The amount check fired on the real first answers of A12-11 and A12-49, where the
word rule was silent, and both retried answers were correct. The gate failed on A12-73 (the answer is correct; a review-added
forbidden pattern misread "not on a harbor assignment", a suite defect), A12-63 (a self-contradicting answer, "free" with a 19,000 fee, correctly withheld) and A12-69 (language
unresolved). Local re-scoring reproduces the results byte for byte. See the
[Mission 012 report](runs/mission012/MISSION-012-REPORT.ko.md).

Mission 013 tool (pattern check, no run): `pattern_check.py` tries a suite's forbidden patterns on texts known to be
correct: the case's own admissible records (and a two-case record with its sides swapped), the reference answers and
probe texts, and a bank of recorded correct answers (`validation/mission012_known_correct_answers.json`). It lists the
two-case cases whose bank has no negation phrasing, the shape the 012 review missed. Run it on a new suite before the
freeze, and put real correct answers into the bank once a run exists. On the 012 suite it reproduces the A12-73 defect
from the recorded answer; on the earlier suites it finds two matches in closed suites (A05G-35, A05M-50), left as they are.

Mission 013 (2026-12-10, no GPU run): two tracks on one contract. Reliability: `pattern_check.py` now also rewrites each
two-case record into negated and conditional phrasings (the 012 suite has seven cases whose forbidden patterns match a
correct negated rewrite; earlier suites none), and `evaluator_replay.py` puts known-correct texts through the unchanged
pipeline and the frozen gate v28 (reference answers 63/63; three negated rewrites counted critical, all three from 012
forbidden patterns, so the defect is in the suite and not in the guard). Foundation: `configs/artemis_candidates.json`
registers the baseline and five candidates at pinned revisions, `model_adapters.py` gives each its own chat template and
thinking switch with no default model and no fallback, `candidate_eval.py` runs a named model through the same pipeline
into `runs/candidates/<key>/` and never writes a gate decision, `aib.py` lays out the benchmark (15 domains, five result
channels that are never pooled, no "Official Gold" without expert review). Training: `training/contract_sft.py` and
`training/train_contract_lora.py` ([training/README.md](../training/README.md) section 9); full runs stay refused until
the owner approves. Notebook `notebooks/artemis_mission013_candidates_colab.ipynb` is prepared and has not been run.
Athena's foundation stays `FOUNDATION_UNDECIDED`. See the [Mission 013 report](runs/mission013/MISSION-013-REPORT.ko.md)
and the [foundation reassessment](WAYMAKER-ARTEMIS-FOUNDATION-REASSESSMENT.ko.md).

Recovery status, 2026-10-29: checkpoint metadata verified; new MLX-VLM weight
loading and generation **not executed** on this M1 8GB machine. The runtime is
missing and disk/swap limits block loading. This is not a Gemma 4 accuracy result.
Official Gold Accuracy = **N/A**. No training, deployment or PR merge occurred.

Post-audit hardening, 2026-10-30: full cached E4B SHA-256 verification completed;
new inference remains `not_executed` because MLX-VLM is missing. See the
[PR #726 hardening report](PR-726-POST-AUDIT-HARDENING.ko.md) for the four audit
fixes, regression evidence and the 78-file review scope.

## Run and verify

From `experiments/waymaker-ai`, with a Python environment containing pytest and
backend development dependencies:

```bash
python -m pytest -q -p no:cacheprovider tests
python artemis_bootstrap/check_model_identity.py
python artemis_bootstrap/probe_gemma4.py --python /path/to/isolated-mlx-vlm/bin/python \
  --out /path/to/new-run/inference_probe.json
python artemis_bootstrap/artemis_runner.py --adapter local_mlx \
  --local-profile gemma4_e4b --local-runtime mlx_vlm \
  --local-python /path/to/isolated-mlx-vlm/bin/python --local-max-tokens 32 \
  --benchmark artemis_bootstrap/benchmarks/artemis_eval_dev_20.json \
  --out-dir /path/to/new-evaluation
```

The last two commands never download weights. Unavailable checkpoints/runtime
or unsafe resources produce `not_executed` and exit 3. Model operation errors
produce failed/partial status. Raw output and telemetry are retained even when
structured JSON fails. The adapter strips answer keys and rubrics from the prompt.
Candidate scoring still requires the evaluator's answer key; passing a blind
projection alone is a compatibility check, not a valid candidate accuracy run.

MLX-VLM 0.7.11 is the source-inspected runtime target; its dependency environment
must be installed separately on each machine. The local Mission 005-B environment
is isolated from verification/backend packages; use the recorded lock and explicit
Python path to reproduce it. No automatic sibling-worktree discovery is used.
The current bounds are 32 tokens in the probe (256 maximum), 2,048 prompt tokens,
120 seconds per worker, at least 6GB free disk, at most 2GB used swap, and 6GB MLX
allocation. These are conservative engineering limits, not measured requirements.

## Evidence and design

- [Recovery audit](WAYMAKER-ARTEMIS-RECOVERY-AUDIT.ko.md)
- [Foundation specification](WAYMAKER-ARTEMIS-GEMMA4-FOUNDATION-SPEC.md)
- [Inference report](WAYMAKER-ARTEMIS-GEMMA4-INFERENCE-REPORT.ko.md)
- [Fine-tuning plan](WAYMAKER-ARTEMIS-FINETUNING-PLAN.md)
- [Cleanup manifest](WAYMAKER-ARTEMIS-LOCAL-CLEANUP-MANIFEST.json)
- [Historical migration](WAYMAKER-ARTEMIS-LEGACY-MIGRATION.md)
- [Corrected Mission 005-A](MISSION-005-A-REPORT.ko.md)
- [Mission 005-B](MISSION-005-B-NEXT-STEPS.md)

The 60 candidate cases, dev/held-out partitions, evidence ledgers, review
workbench, source versioning and security regressions remain in place. The
original 40 held-out cases remain `isolation_not_verified`. Reviewer names,
dates and local signatures cannot authorize gold; an independent verifier is
not connected. Software tests do not establish legal accuracy.

Earlier E4B experiments and their limits are preserved in
[the first-inference history](history/FIRST-INFERENCE-20261026.md). They used an
older text-tower MLX-LM path and synthetic/repeated research cases. They do not
validate the new MLX-VLM adapter or supply an independent legal baseline.
