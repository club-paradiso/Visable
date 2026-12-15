# 2026-12-14 HiKorea manual publication check

Official notice: [체류자격별 통합 안내 매뉴얼(최신)](https://www.hikorea.go.kr/board/BoardNtcDetailR.pt?BBS_SEQ=1&BBS_GB_CD=BS10&NTCCTT_SEQ=1062&page=1) (live page returned HTTP 200 on 2026-12-14 KST).

The notice listed these three attachments:

| Attachment filename | Locally ingested edition | Result |
| --- | --- | --- |
| 261106 사증민원 자격별 안내 매뉴얼.hwp | 2026-11-06 | Filename date matches |
| 261204 체류민원 자격별 안내 매뉴얼.hwp | 2026-12-04 | Filename date matches |
| 261204 사증.체류 민원 자격별 안내 매뉴얼 수정 이력.hwp | Not obtained in this check | Official listing only |

This is a publication-list check, not a byte-level verification. The official attachments themselves were not downloaded, so their SHA-256 values, legal effective dates and the revision-history content were not independently verified. The locally committed HWP hashes are pinned in `docs/source-manuals/source_manifest.json` and remain pending review. The notice also cautions that publication may lag behind guideline changes.

## Changes

- Derive the reader catalog edition from its two real sources; remove stale 2026-11-16 stay label. Current reader: 2026-11-06 visa / 2026-12-04 stay.
- Align manual-sync duplicate-detection baselines with the two latest locally ingested HWP/text pairs, without making them approved evidence. Keep the actual download URLs null because verified attachment download URLs are not available.
- Add regression checks for catalog labels and intake baselines; correct the source manual documentation.

## Approval and remaining work

- Approved grounding remains 2026-10-19 visa and 2026-11-02 stay. No policy wording, manual body, page references, source approvals, search corpus or AI grounding was changed.
- Obtain the official revision history and both HWP attachments; compare bytes to local hashes. Produce verified page-mapped PDFs, review changed passages against official rules, and record reviewer approval before promoting the new editions and rebuilding all downstream indexes and guidance.
- The full repository build/test suite could not be run locally in this environment; run `npm run test:manual-reader` and `npm run test:current-manuals` in checkout/CI before merge.
