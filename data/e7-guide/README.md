# E-7 guide data (Visable `e7-guide.html`)

## Source
- 법무부 출입국·외국인정책본부, 「취업비자(E-7·E-7-4) 안내 길잡이」 (시범운영, 2026.11. 기준)
- URL: https://www.immigration.go.kr/sites/immigration/file/e7guide.html
- Retrieved 2026-12-02 (server Last-Modified: Tue, 10 Nov 2026 07:45:00 GMT)
- Snapshot (repo only, not deployed): `docs/source-snapshots/moj-e7guide/2026-12-02/e7guide.html`
- SHA-256 `deb4c5a1775235640c5d692a913d9e89e691147e8b72b2239fe8f0952b89de2e`, 242,680 bytes
- The page states its own basis: 「사증발급 안내매뉴얼」·「외국인체류 안내매뉴얼」(2026.8.) and the
  E-7-4 standard in force from 2026.11.2.

## What was copied
`moj_e7guide.json` is produced by `scripts/extract_moj_e7guide.mjs`: the page's data block only
(`BASE`, `COMMON`, `ALL_OCC` = 91 E-7-1·2·3 occupations, `E74`, `E7S`, `FAQ`, `INFO`), run in an empty
`node:vm` context. Texts are verbatim. The page's UI code, icons and mascot are not copied; the
pilot survey is not reproduced (on the ministry's site it only saved answers in the respondent's
own browser because the storage API it calls, `window.claude.use('db')`, does not exist there).

Status: **secondary source**. The visa/stay manuals and statutes remain the primary authority.
Differences found against the manuals are listed in `docs/audits/e7-guide-manual-crosscheck-2026-12-02.md`
and are **not** silently edited into this file.

## Behaviour changes versus the ministry page (`assets/js/e7-guide-core.js`)
Pinned by `npm run test:e7-guide`, which also runs the ministry's own functions from the snapshot
on ~17,000 inputs and fails on any difference other than these:

| # | Ministry page | Visable |
|---|---|---|
| F1 | Ratio caps used `Math.round(n*0.7)`; 0.7 is stored as 0.6999…, so 45 × 70% = 31.5 → **31** although the page's own rule is "첫째 자리 5 이상 올림" | integer arithmetic → **32** (also 85, 165, 175 … people) |
| F2 | GNI-percentage wage floors rounded to whole 만원 (80% of 4,995.5 = 3,996.4 → 3,996), so 3,996만원 passed | compares against the exact 3,996.4만원 |
| F3 | 한국어 요건 한시 유예 "’26.12.31.까지", 아시아 QS 시범 "’27.10월까지", 육성형 시범 "’26.6~’28.6" had no end-date check | not counted after the date written in the source text; the user is told to confirm any extension with ☎1345 |
| F4 | "기준금액 설정" saved the whole `BASE` (incl. `year`) and restored it over newer defaults | overrides are tied to the snapshot hash and ignored when the data changes; `year` is never overridable; a banner shows when overrides are active |
| F5 | People counts accepted decimals | counts are truncated to whole people and flagged |

Also: labels are bound to their inputs, checklist boxes are real checkboxes (keyboard/print),
the menu wraps instead of hiding items, a stale-year banner appears from 1 January of the next year,
and the page fails closed (no content) if this JSON cannot be loaded.
