# Visable UX/UI 개선 결과 보고 (2026-12)

감사 `00-audit.md` → 방향 `01-direction.md` → 구현 → 검증 순서로 진행했다. 방향은 **다시 디자인하지 않고 다듬기**: 종이와 잉크 느낌, 주색, 정보 구조는 그대로 두고 읽기·누르기·찾아가기를 고쳤다.

## 1. 바꾼 것

| 영역 | 변경 | 파일 |
|---|---|---|
| 기반 레이어(신규) | 한국어 `word-break: keep-all`(`:lang(ko)`만, zh·ja는 normal 유지), 제목 `text-wrap: balance`·본문 `pretty`, 공통 포커스 링 3px(스킨 강조색), 선택 색, 숫자 tabular, 터치 지연 제거, 누를 때 `scale: .97`(동작 줄이기 설정 시 끔). 모두 `:where()`라 특이도 0이고 `!important`를 쓰지 않았다 | `assets/css/visable-foundation.css`, 13개 HTML의 `<link>` |
| 떠 있는 테마 버튼(A1) | 아래로 스크롤하면 비켜나고 위로 올리거나 페이지 끝·맨 위에서는 다시 나타남(rAF·passive). 페이지 끝에 버튼 높이만큼 여백. Waymaker는 좁은 화면에서도 헤더 안 버튼을 써서 입력창을 가리지 않음 | `assets/js/visable-theme.js`, `visable-theme-skins.css`, foundation |
| 한국어 줄바꿈(A2) | 모바일 결과 카드의 `word-break: normal` 규칙이 keep-all을 덮던 문제를 `html:lang(ko)`로 되돌림 | `visable-mobile-qa-hardening-20260905.css` |
| 체크리스트 헤더(A3) | 헤더 링크·언어 선택·운영자 모드·모드 탭을 44px로 키움. 640px 이하에서 모드 탭은 한 줄 전체 폭, 1100px 이하에서 액션 줄바꿈(768px 가로 넘침 213px 회귀를 이번에 같이 잡음). 숨겨져 있던 피드백 버튼 글자 복구(접근 가능한 이름이 사라졌던 문제) | `immigration-checklists.css` |
| 국적 허브(A4) | 히어로 좌우 여백 0 → 페이지 여백 적용, `◐` 글자 아이콘 → SVG, 컨트롤 44px | `nationality-interview-hub.html/.css` |
| 매뉴얼(A5·A6) | 고정 헤더 실제 높이를 JS로 재서 `--mr-top-h`로 넘기고, 앵커 이동 시 헤더 밑 12px에 맞춤. 글자 크기 버튼 28px → 44px. 개정 알림을 왼쪽 굵은 선에서 테두리+옅은 바탕으로 바꿔 더 잘 보이게 함(문구 그대로) | `manual-reader.js/.css`, `manual-reader-staging.css`, `manual-updates.css` |
| 대비(A7) | preview `--t3` #6E7A74→#5C6862, `--ac` #0E8A6B→#0B6E56, 입력 예시 문구 색. address-helper 회색 글자 4곳 | `preview.css`, `address-helper.css` |
| Waymaker 탭(A8) | 좁은 화면에서 4번째 탭 혼자 줄바꿈되던 것을 4칸 한 줄로 | `waymaker-workspace.css` |
| 홈 검색 예시 칩(A9) | "외국인등록증 분…" 말줄임 → 줄바꿈 | `visable-theme-layouts.css` |
| 모션(A10·A12) | `transition: all` 13곳을 속성 지정으로(체크리스트 8, content-studio 3 등), 튀는 이징 `cubic-bezier(.34,1.56,.64,1)` → ease-out `(.23,1,.32,1)` | `index-base.css`, `index-gateway-ratio-polish.css`, `content-studio.css`, `immigration-checklists.css` |
| theme-color(A11) | 빠져 있던 4개 페이지에 추가(스킨 전환 시 기존 `syncMeta`가 갱신) | ai, enforcement, content-studio, knowledge-studio |
| new-home 주의·출처 안내 | 왼쪽 3px 선 → 같은 색 테두리 1.5px+옅은 바탕. 경고를 약하게 하지 않고 한 덩어리로 보이게 함 | `new-home.css` |
| 작은 글씨·작은 탭 대상 | 12px 미만 선언을 12px로(체크리스트 27, 매뉴얼 8, 국적 6, form-helper 6, enforcement 4), 링크·요약·버튼 44px | 페이지별 CSS |

## 2. 그대로 둔 것

- 보호 파일 4개(visa_data.json, backend/data/visas.json, doc_master.json, backend/data/doc_master.json): 수정 없음.
- 매뉴얼 원문, 법령 인용, 서류 이름, 요건 설명, 면책·주의·"검토 전" 문구: **한 글자도 안 바꿈.** 바꾼 건 테두리·크기·여백뿐이다.
- 주색: `tokens.css`의 `#177366` 그대로. 새 토큰 없음(그래서 DESIGN.md도 미변경).
- 새 UI 문자열 없음. 그래서 i18n 키 추가도 없다. 주석 외 한국어 문구 변경 0건.
- 의도적으로 둔 항목: index-base의 레이아웃 `transition: all` 13곳(전환 애니메이션이 엉켜 있어 위험), 카드 안의 카드 구조(체크리스트 23·국적 8, 구조 변경 필요), 2026-10-20 결정으로 유지한 번호 라벨·대문자 키커, 홈의 격자 배경.

## 3. 전후 수치 (같은 스크립트, 같은 Chromium, 390×844 라이트)

| 페이지 | 최소 글자(px) | 12px 미만 요소 | 44px 미만 탭 대상 |
|---|---|---|---|
| manual | 11.5 → 12 | 53 → 0 | 32 → 12 |
| e7-guide | 12 → 12 | 0 → 0 | 16 → 3 |
| enforcement | 10.24 → 12 | 5 → 0 | 0 → 0 |
| form-helper | 11 → 12 | 1 → 0 | 6 → 1 |
| immigration-checklists | 10 → 12 (데스크톱 8 → 12) | 140 → 0 | 79 → 2 |
| nationality-interview-hub | 11 → 12 | 252 → 0 | 113 → 1 |
| new-home | 12 → 12 | 0 → 0 | 27 → 0 |
| index / ai / address / preview / content / knowledge | 변화 없음 | 0 / 0 / 3 / 2 / 0 / 0 그대로 | 6 / 0 / 6 / 1 / 6 / 3 그대로 |
| **합계** | | **456 → 5** | **295 → 41** |

| 지표 | 전 | 후 | 방법 |
|---|---|---|---|
| 한국어 단어 중간 줄바꿈(keep-all 아닌 한국어 블록) | 14개 화면 중 9곳 미적용(체크리스트 239/239, 국적 325/333 등) | 14개 화면 모두 0 | `getComputedStyle(word-break)`, 결과 카드 포함 |
| Impeccable 검출(13개 URL) | 130건 | 63건(작은 글씨 30·대비 9·straggler 14·side-tab 6·불균형 제목 6·bounce 1 → 모두 0), 새로 생긴 유형 0 | `impeccable detect --json` 같은 URL |
| 가로 넘침 | 0 | 0 (390·768·1280 라이트/다크, 320, 1280@200% 확대) | `scrollWidth - innerWidth` |
| 매뉴얼 앵커 위치(헤더 아래 거리) | 390: −21px(가려짐), 1280: +18px | 390: +12px, 1280: +12px | `#c-D-4.s.3` 이동 후 `getBoundingClientRect` |
| 검색창까지 | 첫 화면 276px, 0탭 | 같음 | 여정 1 |
| check_civic_tokens | 7 통과 | 7 통과 | |
| 콘솔 오류(네트워크 외) | 6(체크리스트 404) | 6(같은 404) | 기존 문제, 손대지 않음 |

전후 화면: `shots/compare-{home,ai,nationality,checklists,manual,new-home}-m.png`(왼쪽 전, 오른쪽 후), 여정 `shots/{before,after}-j*.png`, 수치 `shots/{before,after}-metrics.json`, 검출 `shots/impeccable-{before,after}/`.

로컬 비주얼 골든(ADR-005 방식: 같은 Chromium, 폰트 CDN 차단) 58개 상태 중 18개가 바뀌었고, 18개 모두 이번에 바꾼 화면에 해당한다(홈·Waymaker·매뉴얼 3개는 차이 이미지를 직접 열어 확인했고, 나머지는 바뀐 규칙과 위치로 대조): 칩 줄바꿈, Waymaker 탭 한 줄, 체크리스트 헤더, 국적 히어로 여백, 매뉴얼 버튼·개정 알림, new-home 안내 테두리, 문단 줄바꿈. CI 기준(`tests/golden/__screenshots__/ci/`)에서는 17개 상태가 달라져 golden-visual이 실패했다. 17개 모두 이번에 바꾼 페이지였다(홈 계열 모바일 +19px은 칩 줄바꿈 한 줄, 체크리스트·국적·new-home은 44px 대상·여백). Actions 결과물은 이 환경에서 내려받을 수 없다(blob 호스트 차단). 그래서 ADR-005의 경로를 따랐다. 바뀐 17개 기준 파일만 지우면 CI 러너가 같은 Chromium으로 다시 만들어 브랜치에 커밋한다. 의도하지 않은 상태의 기준은 건드리지 않았다.

## 4. 상태 구분

**구현·확인함(이 컨테이너의 headless Chromium)**
- 위 표의 수치 전부, 다크 모드 화면, 4개 스킨 홈 화면(골든 비주얼 상태), 320px와 200% 확대 넘침, Waymaker 테마 패널 열림 위치와 Escape 후 포커스 복귀, 매뉴얼 앵커, 키보드 Tab 순서(홈: 건너뛰기 링크 → 언어 → 테마 → 검색창, 모든 단계 포커스 링 표시).
- 명령 결과:

| 명령 | 결과 |
|---|---|
| `npm run build` | 통과 |
| `npm run typecheck` | 통과 |
| `npm run validate` | 통과. 처음엔 `fastapi`·`markdown_it`·`html5lib`가 없어 실패했고 `backend/requirements*.txt` 설치 후 통과(환경 문제) |
| `npm run test:i18n` / `test:popup-i18n` | 통과 / 통과 |
| `npm run test:manual-reader` | 통과(2185 + 227 checks) |
| `test:immigration-checklists` / `test:e7-guide` / `test:enforcement` / `test:address-helper` / `test:nationality-services` | 모두 통과 |
| `npm run test:preview` | 144/146. 실패 2건(마크업의 "Visable" 언급, index.html 링크)은 **HEAD에서도 똑같이 실패**하는 기존 결함 |
| `node scripts/check_civic_tokens.mjs` | 7 통과 |
| `npm run test:golden` | 126 통과, 6 건너뜀 |
| `npm run test:golden:visual` | 로컬 `local` 기준은 없어서 HEAD와 대조함(18/58이 의도대로 변경). CI는 17/58 변경 → 그 17개 기준만 재생성 |
| `npm run test:e2e` (로컬 전체 2004개) | 1776 통과 / 208 건너뜀 / 20 실패. 18건(landing-boot 워드마크 해시 파일명 ×12, e7-guide 폰트 CDN 차단 콘솔 오류 ×6)은 HEAD에서도 똑같이 실패한다(desktop에서 대조함, 환경·기존 결함). 2건(overlay-anchoring 부팅 30초 초과)은 같은 spec만 단독으로 다시 돌렸을 때 42/42 통과(전체 실행 중 부하) |
| GitHub CI (PR #794, 8845d85) | validate, golden-local, golden-visual, landing-restoration-e2e, **webkit-e2e**, **mobile-webkit-qa**, mobile-render-qa, checklists 모두 통과 |

**확인 못 함**
- iPhone Safari 실기기, Android Chrome 실기기(WebKit 엔진은 CI의 webkit-e2e·mobile-webkit-qa로 확인했지만 실기기는 아님), 실제 화면 낭독기(VoiceOver/TalkBack). 낭독 순서는 DOM 순서와 접근 가능한 이름까지만 봤다.
- 실제 Pretendard 폰트로 렌더링한 결과. 이 환경은 폰트 CDN이 막혀 있어 대체 글꼴로 측정했다.
- 운영 백엔드가 붙은 상태의 Waymaker 답변 화면. 답변 로직은 건드리지 않았다.
- 인쇄 미리보기 결과물. 체크리스트의 인쇄 버튼이 있고 클릭 가능한 것까지만 확인했다.

**막힘**: 없음.

## 5. skill 사용 기록

| skill | 상태 | 쓴 곳 |
|---|---|---|
| web-design-guidelines | 불러옴, 적용 | 규칙 대조(감사 A10·A11·포커스·터치) |
| no-slop-design | 불러옴, 적용 | Impeccable 검출기 전후 실행 |
| ui-taste | 불러옴, 적용 | 감사 체크리스트(라이브러리 clone) |
| wireflow-review | 불러옴, 적용 | 5개 여정 모델 |
| ui-ux-pro-max | 불러옴, 적용 | 방향(터치 44px, 대비, 줄바꿈) |
| interface-design | 불러옴, 적용 | 방향 체크포인트 |
| frontend-design-studio | 불러옴, 적용 | 다듬기 원칙, AI 템플릿 특징 점검 |
| impeccable | 불러옴, 적용 | 검출기, craft 기준 |
| better-typography | 불러옴, 적용 | 최소 글자, text-wrap, keep-all, tabular |
| make-interfaces-feel-better | 불러옴, 적용 | `transition: all` 제거, 누름 피드백, 44px |
| emil-design-eng | 불러옴, 적용 | 이징 ease-out 통일, 누름 `scale .97`, FAB 비켜나기 220ms, 동작 줄이기 대응 |
| ux-writing-ko | 불러옴, **해당 없음** | 새 UI 문구가 없음. 기존 문구는 법적·절차적 문구와 섞여 있어 손대지 않음 |
| taste-skill | 불러옴, **적용 안 함** | 새 마케팅 사이트를 처음부터 만드는 도구다(팔레트·히어로를 새로 정하고 사진 위주). 주색 고정·다듬기 조건과 충돌한다 |

불러오기에 실패한 skill은 없다.

## 6. 남은 위험

- 체크리스트 헤더가 390px에서 4줄(약 200px)이 됐다. 모든 항목이 44px이고 이름이 붙어 있지만 첫 화면을 더 차지한다. 메뉴로 접을지는 정보 구조 결정이라 남겨 둔다.
- 누름 피드백 `scale`은 개별 transform 속성이다. Safari 14.1 미만에서는 무시된다(기능 손실은 없음).
- 떠 있는 테마 버튼이 스크롤 방향을 따라 숨으므로, 처음 쓰는 사람이 위로 올려야 다시 보인다. 맨 위·페이지 끝·포커스 시에는 항상 보인다.
- `body::after` 여백이 페이지 맨 끝에 64px을 더한다. 끝에 고정 요소가 있는 페이지는 확인했지만(Waymaker는 제외), 앞으로 생길 페이지는 확인되지 않았다.
- 남은 Impeccable 63건은 주로 카드 안 카드(32), 번호 라벨(13), 줄 길이(11)다. 구조를 바꾸는 일이라 이번 범위에서 뺐다.

## 7. 사람이 정할 것

1. **브랜드 주색** — 처리함(2026-12-07 사용자 결정): DESIGN.md의 primary 계열을 기본 스킨 Visable Blue `#4E5FBA`로 맞춤. tokens.css civic layer의 `#177366`은 스킨이 없을 때의 대체값으로 코드에 그대로 둠(`civic-*` 키로 문서화). 버튼 대비(2026-12-07, 사용자 위임 판단): AA 5.72:1 유지로 결정. AAA를 위해 배경을 `#3A4796`으로 바꾸면 hover 색과 겹치고 브랜드색이 버튼에서 빠지며, AA(4.5:1)는 이미 충족한다. 근거는 DESIGN.md Colors 결정 메모.
2. **브랜치 이름**: 요청은 `claude/ux-ui-<topic>`이었지만 이 세션은 `claude/vibrant-wozniak-vdh0mh`에만 push할 수 있어 거기에 올렸다.
3. 체크리스트 헤더를 메뉴로 접을지(위 위험 1).
4. preview 테스트의 기존 실패 2건(브랜드 노출 규칙과 실제 헤더가 충돌)을 테스트와 화면 중 어느 쪽에 맞출지.
