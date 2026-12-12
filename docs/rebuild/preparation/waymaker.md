# Waymaker preparation handoff

## Reproduction and controls

Open `ai.html?lang=zh-TW` and type `D-2-1 → E-7-1, 체류자격 변경?`. At `2d3a10c`, the context strip showed only D-2-1, and the answer-language resolver picked Korean. In the updated build it shows the directed pair and submits zh-TW. For “D-2-1 vs E-7-T” there is no inferred direction. The reply selector can override the shell for a question. The UI registry covers 15 display choices. Only ko/en/zh-CN/zh-TW have explicit backend answer instructions in `backend/services/answer_quality.py`. Other choices send a preference with a visible warning. English remains the fallback for untranslated controls. No model or legal translation quality claim.

The direct chat reads a preparation summary only on `?from=prepare`. Users have to tick the displayed task categories and consent before sending. Current code, target code and procedure can accompany the typed question. Dates, task identifiers, forms and checks are omitted. Earlier successful chat turns still provide conversation history. The control for stopping the wait aborts the client request. It does not verify server-side cancellation. Failed and cancelled turns restore the draft in memory. Only terminal answer events can count toward the client quota.

Actions derive from local codes, procedures and fixed destinations. For a move the destination choice is made in My preparation. The question never determines a community centre over an immigration office. Guidance availability and official review are unchanged.

| Width | Before | After |
| --- | --- | --- |
| 1280 | [Chat](waymaker-before-1280.png) | [Chat](waymaker-after-1280.png) |
| 390 | [Chat](waymaker-before-390.png) | [Chat](waymaker-after-390.png) |

## Verification

Run from the repository root. Browser tests intercept the provider or run against a static server. No production traffic or live answer verification is involved.

```sh
npm run test:waymaker-navigator
node scripts/check_ai_shell_semantics.js
python3 -m unittest backend.tests.test_scenario_procedure_variants
npx playwright test waymaker --project=desktop-1280 --project=mobile-390 --project=mobile-320
npx playwright test -c playwright.golden.config.mjs pages.spec.mjs --grep 'consent-first' --project=desktop-1280 --project=mobile-390
```

Navigator logic 404 checks, DOM 32 checks, shell semantics and 105 backend scenario tests passed. Chromium ran 93 Waymaker cases across 1280, 390, 320, with a separate address destination and consent refusal case at 1280 and 390. The two consent golden cases passed after restoring the original legal disclaimer in the subtitle. A focus-dependent sticky composer obscured Copy at 390px during development. After correction, repeated mobile layout and copy cases passed 12 of 12. Screenshots use browser viewports, not physical devices. Translation meaning, screen-reader output and live provider behaviour were not certified.

The six new preparation scenarios also passed at 390px in Firefox and WebKit, across reruns. The initial Linux WebKit host check rejected the image, so the installed headless binary was launched with Playwright host preflight omitted. A separate static server corrected a Firefox runner port collision. A registry walk across the 15 UI languages initially timed out because an external stylesheet blocked DOM readiness. An isolated rerun used a longer runner budget. After moving the optional Pretendard stylesheet off the critical path, the same walk passed both engines, as did an additional test that deliberately hangs the stylesheet while operating the composer. The latter test directly verifies the fallback. Browser test wall time under variable external network conditions is not a Web Vitals result.
