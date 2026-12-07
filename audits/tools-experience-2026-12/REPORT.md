# 「전체 도구 보기」·개별 도구 경험 개선 — 2026-12-07

같은 날 머지된 범용 UX/UI 다듬기(PR #794, `audits/ux-ui-2026-12/`)와 겹치지 않게, 이번에는 **도구 탐색**과 **개별 도구의 실제 동작**에 집중했다. 그 PR이 이미 고친 항목(keep-all, 터치 영역, 12px 미만 글자, 떠 있는 테마 버튼 등)은 다시 하지 않았다.

## A. 도구 목록 (전체 도구 보기 17개 + 홈 노출 도구)

| # | 도구 | 종류 | URL / 진입 | 파일 처리 | 상태 |
|---|---|---|---|---|---|
| 1 | 신청서 작성 | 페이지 | `form-helper.html` | PDF 내보내기(Blob → a[download], 4초 뒤 revoke) | 정상 |
| 2 | 주소 도우미 | 페이지 | `address-helper.html` | 사진 업로드(온디바이스 OCR, 12MB, HEIC 허용, 세대 번호로 경쟁 방지, revoke 처리) | **드롭 업로드 추가** |
| 3 | E-7 취업비자 길잡이 | 페이지 | `e7-guide.html` | 없음 | 정상 |
| 4 | 내게 필요한 서류 | 페이지 | `immigration-checklists.html` | 인쇄(`window.print`), 체크 상태 localStorage | 정상 |
| 5 | 목적별로 둘러보기 | 홈 섹션 | `#visaManualSection` | 없음 | 정상 |
| 6 | 단기입국 경로 | 모달 | `data-action=open-short-stay` | 없음 | **대비 결함 수정** |
| 7 | 방문예약 안내 | 모달 | `open-hikorea-guide` | 없음 | **대비 결함 수정** |
| 8 | 매뉴얼 원문 읽기 | 페이지 | `manual.html` | 없음 | 정상 |
| 9 | 관할 출입국 찾기 | 모달 | `open-jurisdiction-modal` | 없음 | 정상 |
| 10 | 등록 민원대행기관 | 모달 | `open-agent-finder` | 없음 | 정상 |
| 11 | 법무부지정 병원 | 모달 | `open-med-finder` | 없음 | 정상 |
| 12 | 직업신고 코드 찾기 | 모달 | `open-jobcode-modal` | 없음 | 정상 |
| 13 | 생활 경로 | 홈 섹션 | `#pathwaySection` | 없음 | 정상 |
| 14 | 체류 기한 계산·알림 | 다이얼로그 | `#reminderDialog` | 없음 | 정상 |
| 15 | 국적·귀화 안내 | 페이지 | `new-home.html` | 없음 | **ARIA 결함 수정** |
| 16 | 출입국 사범처리 예상 | 페이지 | `enforcement.html` | 없음 | 정상 |
| 17 | Waymaker | 페이지 | `ai.html` | 없음 | 정상(백엔드 응답은 이 환경에서 확인 불가) |

전체 도구 보기에 없는 페이지(`content-studio`, `knowledge-studio`, `preview`, `nationality-interview-hub`)도 같은 점검(가로 넘침·페이지 오류)에 포함했다.

## B. 발견과 조치

| 심각도 | 문제 | 증거 | 조치 | 결과 |
|---|---|---|---|---|
| **High** | 전체 도구 검색이 **두 단어 이상이면 결과 0건** (`취업 서류`, `visa work`, `비자 연장`, `외국인등록증`) | 실행 전 측정: 모두 0건 | 공백 제거 뒤 통째 부분일치 → **단어별 AND**(순서 무관) | 같은 입력이 1~2건 |
| High | 경고 배지 「공식 최신성 확인 필요」 대비 **1.57:1**(사실상 안 읽힘) | axe color-contrast | 글자색을 본문색, 배경을 같은 호박색 옅은 바탕으로. 경고는 약해지지 않고 더 잘 보임 | axe 0건 |
| Medium | 검색 동의어가 **위치 기반 배열**이라 타일 순서가 바뀌면 엉뚱한 도구에 붙음 | 코드 | 키워드를 각 타일 정의 옆 `data-search-keywords`로 이동 | 순서 독립 |
| Medium | 빈 결과가 막다른 길(문장만 표시) | 스크린샷 | 「검색 지우기」·「Waymaker에게 물어보기」 버튼 추가 | 44px 버튼 |
| Medium | 도구를 열었다가 뒤로 가면 디렉터리가 닫히고 입력도 사라짐 | e2e로 재현 후 수정 | 열림·검색어·분류를 `sessionStorage`에 보관(탭 안에서만, 검색 결과 초기화 시 삭제) | Back 후 복원 |
| Medium | 모바일 분류 탭의 4번째(`상담·기관`)가 가로 스크롤 속에 잘려 있음 | 스크린샷 | 줄바꿈으로 전부 노출 | 4개 모두 보임 |
| Medium | Enter/방향키로 결과로 가는 길 없음 | 코드 | 결과가 하나면 Enter로 열기, 여럿이면 ↓로 첫 결과에 포커스 | 테스트 통과 |
| Medium | 주소 도우미에 데스크톱 드래그 앤 드롭 없음 | 코드 | 업로드 영역에 드롭 추가(기존 `installPhoto` 검증 그대로) | PNG는 미리보기, txt는 오류 안내 |
| Medium | 국적·귀화 정착 단계 목록: `role=list` 안에 `listitem` 없음(axe critical) | axe | 단계에 `listitem`, 연결선은 `aria-hidden` | axe 0건 |
| Low | 방문예약 모달 칩 대비 4.46:1, 주소 태그 9px | axe / CSS | 칩 배경 옅게, 12px로 | 통과 |

**의도적으로 하지 않은 것**
- 「최근 쓴 도구」·즐겨찾기: 도구가 17개뿐이라 이득이 작고 저장 상태가 늘어난다. 요구 사항의 "충분한 가치" 조건을 못 채워 도입하지 않음.
- 신청서 작성기의 입력값 자동 저장: 여권번호 등 개인정보가 localStorage에 남는다. 개인정보 보호 수준을 낮추지 않는다는 원칙에 따라 그대로 둠.
- 보호 파일 4개, 서류·요건·면책·주의 문구: 수정 없음. 새로 생긴 문자열은 검색 보조 버튼 2개뿐이며 16개 로케일 JSON에 추가(비한국어는 기존 관행대로 영어 값).

## C. 호환성 매트릭스 (이 컨테이너에서 실제로 한 것만)

| 환경 | 결과 |
|---|---|
| Chromium(headless) 320·375·390·430·768·1024·1280·1440·1920 + 가로 844×390, 13페이지 = 130조합 | **PASS** 가로 넘침 0, 페이지 오류 0 |
| 라이트·다크 axe-core(WCAG 2.2 AA 규칙) 10페이지 | **PASS** (new-home 1건 수정 후) |
| 디렉터리 열림·빈 결과·모달 6종 axe | **PASS** (대비 2건 수정 후) |
| 모달 6종 Escape → 열었던 버튼으로 포커스 복귀 | **PASS** |
| Firefox / WebKit(Safari) 로컬 | **NOT TESTED** — 이 환경엔 Chromium만 있음. 저장소 CI의 `webkit-e2e`·`mobile-webkit-qa`가 WebKit 엔진을 돌림 |
| iPhone·iPad Safari, Android Chrome, Samsung Internet, WebView 실기기 | **NOT TESTED** |
| VoiceOver / TalkBack | **NOT TESTED** |
| 주소 도우미 실제 OCR 정확도, 신청서 PDF 내용 | **NOT TESTED**(이번 변경과 무관, 기존 테스트에 의존) |

최소 지원 브라우저는 기존 정책을 바꾸지 않았다. 새 코드는 `sessionStorage`, `DataTransfer`, `color-mix`를 쓰며 `try/catch`·`classList` 수준의 기능 감지로 실패해도 기능이 유지된다(`color-mix`는 이미 같은 CSS에서 사용 중).

## D. 성능
번들·로딩 성능은 **측정하지 않았다**. 변경은 디렉터리 필터 로직(타일 17개)과 CSS 몇 줄이라 번들 크기 영향이 무시할 수준이며, 개선 전후 수치를 주장하지 않는다.

## E. 전후 화면
`audits/tools-experience-2026-12/shots/`
- `before-dir-m.png`·`before-dir-d.png`: 개선 전(모바일에서 마지막 탭 잘림)
- `after-empty-m.png`·`after-multi-m.png`(데스크톱 `-d`): 빈 결과 화면, 다단어 검색

## F. 검증 결과

| 명령 | 결과 |
|---|---|
| `npm run build` / `typecheck` | 통과 |
| `test:i18n` / `test:popup-i18n` | 통과 |
| `check_landing_shell`(정적 셸 재생성 포함) / `check_civic_tokens` | 통과 / 7 통과 |
| `check_search_tools_reliability`(새 단언 추가) | 통과 |
| `test:address-helper` | 통과(완전 일치 단언 → 정규식으로 완화: 키워드 인자가 생겼기 때문) |
| Playwright `search-first-home` desktop+mobile | 87 통과, 1건 실패 → 단독 5회 반복 5/5 통과, 변경 전에도 통과(부하 시 플래키로 판단) + 새 e2e 2/2 통과 |
| `test:golden` (desktop-1280 + mobile-390) | 126 통과, 6 건너뜀 |

## G. 남은 것
- WebKit/Firefox/실기기 검증은 CI와 사람이 확인해야 한다.
- 「생활 경로 8종」 타일 이름의 "8종"이 화면의 실제 개수와 일치하는지는 확인하지 못했다.
- 모바일 분류 탭이 두 줄이 되어 디렉터리 첫 화면이 약 50px 늘었다. 비주얼 골든은 디렉터리가 닫힌 상태라 영향이 없을 것으로 보나 CI에서 확인 필요.
