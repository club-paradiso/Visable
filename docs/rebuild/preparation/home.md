# Search and preparation

Compare the local Chromium captures below. The same synthetic search and fixed example order were used in the default light skin with external requests blocked.

| Screen | Before | After |
| --- | --- | --- |
| Home · 1280 | [Before](home-1280-before.png) | [After](home-1280-after.png) |
| Home · 390 | [Before](home-390-before.png) | [After](home-390-after.png) |
| 주소 변경 신고 · 1280 | [Before](search-1280-before.png) | [After](search-1280-after.png) |
| 주소 변경 신고 · 390 | [Before](search-390-before.png) | [After](search-390-after.png) |

The address search previously opened the generic form list. It now leads to the F08 explanation with the residence-report procedure selected. Back from the form or preparation page restores the selected link after the desktop columns and translations have settled. The history marker contains only the action type. Direct links to the office and booking tools are limited to two known fragments. No appointment or submission is made.

The same query previously fetched both full manual text files, 1,988,148 and 1,300,468 bytes on the uncompressed local server. Both stay unloaded while evidence is closed. Opening evidence searches both editions. A direct page preview loads its cited edition only. These are request and byte observations. Hosting compression, latency and field performance vary.

Run the following from the source root with the project's Chromium installation or set PARADISO_PW_EXECUTABLE.

```sh
node scripts/check_landing_shell.mjs
node scripts/check_search_tools_reliability.mjs
npm run test:i18n
npx playwright test tests/e2e/preparation-home.spec.mjs --project=desktop-1280 --project=mobile-390
```

The simulated screen sweep exercised the home, address search and available action at 320/ar, 390/ko, 640/zh-CN, 768/vi, 844/zh-TW and 1280/en in Chromium, Firefox and WebKit. The open excerpt and Escape focus return were exercised at 390 in all three. The four dark skins were checked for horizontal overflow at 320, 768 and 1280 in Chromium with Arabic selected. These checks do not establish real iOS, screen-reader or native translation coverage.

The Korean pairing switch affects the three preparation shortcuts. Speech input requires a secure context, an available local pack and processLocally. The user reviews text before search. Reading is offered for Korean and English summary text with a matching local voice on supported preparation results. Headless Chrome lacks a working speech service here despite exposing browser APIs. The synthetic dictation test exercises cancellation and explicit start. Real audio capture and playback still require device testing.
