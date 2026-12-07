# Visable UX/UI 감사 — 2026-12-07 (Phase 0, 코드 수정 없음)

## 방법 (실제로 실행한 것)

| 항목 | 방법 | 결과 위치 |
|---|---|---|
| 빌드·실행 | `npm install --ignore-scripts --package-lock=false` (`npm ci`는 lockfile이 없어 실패, STATUS.md 기록과 같은 우회) → `npm run build` → `vite preview --port 4173` | 성공 |
| 스크린샷 | Playwright Chromium, 13개 페이지 × 390×844 / 768×1024 / 1280×800 × 라이트·다크 (태블릿 다크는 수치만) | 원본 66장은 용량(약 26MB) 때문에 저장소에 넣지 않음. 대표 비교는 `shots/compare-*.png`, 수치는 `shots/before-metrics.json` |
| 수치 | 같은 스크립트로 가로 스크롤, 최소 글자 크기, 12px 미만 글자 수, 44px 미만 터치 영역, 콘솔 오류 | `shots/before-metrics.json` |
| 한글 줄바꿈 | 2글자 이상 한글 문장을 직접 담은 보이는 요소 중 `word-break: keep-all`이 아닌 비율 (390px) | 아래 표 |
| 여정 | 390px에서 5개 여정을 직접 클릭 | `shots/before-j*.png` |
| skill | `web-design-guidelines`(규칙 대조 + grep), `no-slop-design`(Impeccable 4.13.2 `detect` 결정적 검출기를 13개 URL에 실행), `ui-taste`(라이브러리 edbf0b6, `start.py other`), `wireflow-review`(v0.5.5 ZIP 체크섬 확인, 여정 모델) | `shots/impeccable-before/imp-*.json` |

외부 폰트·jsdelivr·백엔드 요청은 이 샌드박스 네트워크에서 막혀 있다. 콘솔 오류 1~2건은 전부 `ERR_TUNNEL_CONNECTION_FAILED`(네트워크 차단)이며 제품 오류가 아니다. `immigration-checklists`의 404 1건은 별도 확인 필요(P3).

## 기준 수치 (개선 전, 390×844 라이트)

| 페이지 | 가로 스크롤 | 최소 글자 | 12px 미만 글자 요소 | 44px 미만 터치 영역 | keep-all 아닌 한글 요소 |
|---|---|---|---|---|---|
| index | 없음 | 12 | 0/82 | 6 | 0/37 |
| index 검색 결과(F-6 연장) | 없음 | — | — | — | **15/24** |
| manual | 없음 | 11.5 | 53/366 | 32 | 0/173 |
| ai (Waymaker) | 없음 | 12.5 | 0/36 | 0 | 6/12 |
| e7-guide | 없음 | 12 | 0/82 | 16 | 0/25 |
| enforcement | 없음 | 10.24 | 5/29 | 0 | 10/10 |
| form-helper | 없음 | 11 | 1/114 | 6 | 46/51 |
| address-helper | 없음 | 11 | 3/38 | 6 | 18/18 |
| immigration-checklists | 없음 | 10 (데스크톱 8) | 140/580 | 79 | 239/239 |
| nationality-interview-hub | 없음 | 11 | 252/635 | 113 | 325/333 |
| new-home | 없음 | 12 | 0/350 | 27 | 87/201 |
| preview | 없음 | 11.52 | 2/56 | 1 | 0/27 |
| content-studio | 없음 | 12 | 0/22 | 6 | 13/13 |
| knowledge-studio | 없음 | 13 | 0/8 | 3 | 2/2 |

`check_civic_tokens.mjs`: 7 checks passed. 다크 모드 가로 스크롤 0건.

## 발견 사항

심각도: P0 막힘 / P1 큰 혼란 / P2 거슬림 / P3 다듬기.

| # | 심각도 | 화면 | 증거 | 원인 |
|---|---|---|---|---|
| A1 | P1 | 공통 플로팅 테마 버튼(V) — index를 뺀 모든 페이지, 모바일 | `before-manual-m-light.png`(원문 발췌 배지 가림), `before-j3-manual-anchor-m.png`(체크박스 가림), `before-form-helper-m-dark.png`(자동작성 배지 가림), `before-ai-m-light.png`(입력창 가림) | `.vt-fab`가 `position:fixed; left:14px; bottom:14px`로 항상 떠 있고, 페이지 아래 여백 확보도 없다. 저시력·고령 사용자가 체크박스·배지를 못 누르거나 못 읽는다. |
| A2 | P1 | 한글 단어 중간 줄바꿈 — 검색 결과 질문 카드, 체크리스트, 국적 허브, 서류 작성 도우미, 주소 도우미, 단속 페이지, 스튜디오 | `before-j1-result-full-m.png`("정확한 안/내", "이루어집니/다"), `before-immigration-checklists-m-light.png`("단계별 찾/기"), `before-form-helper-m-dark.png`("거/소신고") | 이 페이지들의 CSS에 `word-break: keep-all`이 없다(위 표). 한국어 학습자에게 끊긴 단어는 다른 단어로 읽힌다. |
| A3 | P1 | immigration-checklists 헤더 | `before-immigration-checklists-m-light.png`, metrics(`open-feedback-btn 20x12`, `mode-nav-btn 86x19`, `lang-select 165x29`) | 헤더 링크·피드백 버튼·언어 선택이 12~30px 높이. 10px 칩 30개(Impeccable `undersized-ui-text`), 카드 안 카드 23개(`nested-cards`). |
| A4 | P1 | nationality-interview-hub 히어로 | `before-nationality-interview-hub-m-light.png` | 히어로 설명 문단이 390px 화면 양끝에 닿는다(좌우 여백 0, 마지막 글자 잘림). 밝기 버튼 아이콘이 글자 `◐`라 작게 깨져 보인다. 252/635 요소가 12px 미만. |
| A5 | P2 | 매뉴얼 앵커 이동 | `before-j3-manual-anchor-m.png` | 고정 헤더(105px)가 이동한 항목 제목 윗부분을 가린다. 원문 줄 위로 `scroll-margin-top`이 헤더 높이를 따르지 않는다. |
| A6 | P2 | manual 글자 크기 버튼 `가-`/`가+` | metrics `mr-fsm 42x28` | 28px 높이. 손떨림 사용자에게 작다. |
| A7 | P2 | address-helper, preview 대비 | `imp-address-helper.html.json`(#cf7057 on #f6f3eb 3.1:1, 보조 문단 4.3:1, 구분선 글자 3.2:1), `imp-preview.html.json`(주 버튼 흰 글자 on #0e8a6b 4.3:1, 키커 3.8:1) | 페이지 전용 색이 토큰 층 밖에 있어 `check_civic_tokens`가 보지 않는다. |
| A8 | P2 | ai.html 상단 탭(모바일) | `before-ai-m-light.png` | 4개 탭이 3+1로 꺾여 "전체 도구"만 둘째 줄에 홀로 남는다. |
| A9 | P2 | index 첫 화면 추천 칩 | `before-index-m-light.png` | "외국인등록증 분…" 말줄임 — 핵심 추천어가 잘린다. |
| A10 | P2 | `transition: all` | index-base.css 13건, immigration-checklists.css 8건, content-studio.css 3건 | 필요 없는 속성까지 전환되어 테마 전환·호버가 끈적인다(web-design-guidelines 위반). |
| A11 | P3 | `theme-color` 없음 | ai, enforcement, content-studio, knowledge-studio | 모바일 브라우저 주소창 색이 페이지와 따로 논다. |
| A12 | P3 | index 배경 | `imp-index.json` `codex-grid-background`, `bounce-easing` | 두 축 격자선 배경, 튕기는 이징(1.56 오버슈트). 신뢰형 공공 화면에 장난스러운 움직임. |
| A13 | P3 | 측면 굵은 선 알림 | `imp-manual.html.json` `aside.mu-notice`(border-left 4px + radius 12px), new-home 5건 | AI 템플릿 느낌. 단, 이 선은 "검토 전" 알림의 시각 신호이므로 제거하지 않고 전체 테두리+색면으로 바꿀지 검토(기능 유지가 우선). |
| A14 | P3 | 숫자 섹션 라벨·대문자 키커 | checklists `01 / GUIDED DISCOVERY`, form-helper `VISABLE`, preview 키커 | 2026-10-20 감사에서 "공문서 질감"으로 유지 판정한 항목. 이번에도 유지(근거: 기존 결정, 콘텐츠 아님). |

### 여정별 기록 (390px)

1. **검색 → 필요 서류**: 검색창은 첫 화면 276px 위치, 높이 46px — 탭 1번, 스크롤 0으로 도달(양호). "F-6 연장" 입력 → 유형 질문 카드(F-6-1/2/3/잘 모르겠어요)로 이어진다. 막힘 없음. 질문 카드 설명 문장이 단어 중간에서 끊김(A2). 면책 문구는 결과 아래에 유지됨.
2. **E-7 길잡이**: 진입·스크롤 정상, 가로 스크롤 없음. 헤더 링크 42px(2px 모자람).
3. **매뉴얼 원문·개정 알림**: 첫 화면에 판본·검토 전 안내가 바로 보인다(양호). 앵커 이동 시 제목이 헤더에 일부 가림(A5). 체크박스가 플로팅 버튼에 가림(A1).
4. **Waymaker 질문**: 첫 질문 전에 개인정보·면책 동의 시트가 뜬다(fail-closed 안내 유지, 양호). 동의 후 백엔드 차단 상태는 이 샌드박스에서 확인 불가(네트워크).
5. **체크리스트 인쇄·저장**: "체크리스트 인쇄 / PDF 저장" 버튼 존재. 헤더 터치 영역(A3)과 단어 중간 줄바꿈(A2)이 가장 심한 페이지.

### 키보드

index 첫 10개 Tab 순서: 본문 건너뛰기 → 로고 → 언어 → 테마 → 검색 입력 → 검색 → (닫기) → 추천 칩. 모두 포커스 표시 있음. 7번째 "닫기"가 무엇을 닫는지 화면에 안 보임(P3, 구현 단계에서 확인).

## skill별 메모

- web-design-guidelines: 확대 막기 없음(통과). 위반은 A10(`transition: all`), A11(`theme-color`), A5(`scroll-margin-top`), `outline: none` 66건 중 대체 포커스 링 여부는 Tab 순회로 index만 확인.
- no-slop-design / Impeccable: 13개 URL 결과 `shots/impeccable-before/imp-*.json`. 0건: ai, form-helper, content-studio, knowledge-studio. 최다: immigration-checklists 57건, nationality hub 27건, new-home 21건.
- ui-taste: 도구형 화면 규칙(한 강조색, 글자 크기로 위계, 존 별 밀도) 기준으로 index·manual은 이미 기준 충족. 체크리스트·국적 허브는 칩·카드 중첩·작은 글자로 밀도가 뒤죽박죽.
- wireflow-review: v0.5.5 ZIP 받아 체크섬 확인. 5개 여정을 실제 브라우저로 따라간 결과가 위 "여정별 기록"이다. 막다른 길(P0)은 없었다. viewer HTML 생성은 하지 않았다(이번 작업은 기존 화면 개선이라 새 흐름 설계가 아님 — 99-report에 명시).
