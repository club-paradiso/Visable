# 검색어를 몰라도 시작하는 Visable

2026-12-13 · [초안 PR 801](https://github.com/club-paradiso/Visable/pull/801) · [27개 기능 점검표](../mobile-inventory.md) · [기존 A–L 통합 기록](../../STATUS.md)

## 모바일에서 도구를 바로 검색하기

가로 680px 이하에서 검색창과 **질문에 답하며 찾기**를 먼저 보여 준다. 검색 예시와 전체 도구는 필요할 때 펼친다. 검색창에 ‘도구’를 입력하고 Enter를 눌러도 목록을 열 수 있다. [예약](booking390.png), [신청](apply390.png), [웨이](waymaker390.png)처럼 이름의 앞부분만 아는 상황을 확인했다. ‘신청’과 ‘AI’가 명칭 중 일부와 겹쳐 뜨던 관련 없는 세부자격은 제외했다. ‘난민신청자’, ‘K-Trainee’처럼 구체적인 명칭을 입력하면 원래 결과를 찾을 수 있다. ‘출입국’처럼 포괄적인 단어만으로 범칙금 등 특정 업무를 제안하거나, 숫자가 다른 자격 코드로 교정하지 않는다.

| 화면 | 이전 `9aac01c` | 변경 후 |
|---|---|---|
| 모바일 홈 · 390px | [이전 홈](search-before390.png) | [검색 중심 홈](search-after390.png) |
| 데스크톱 홈 · 1280px | [이전 홈](search-before1280.png) | [도구 바로가기 유지](search-after1280.png) |
| 주소 변경 검색 | [390px](search-beforeResult390.png) · [1280px](search-beforeResult1280.png) | [390px](search-afterResult390.png) · [1280px](search-afterResult1280.png) |

공개 테마는 Visable Blue 한 가지다. 밝게·어둡게는 조절할 수 있다. 예전 테마는 저장값이 남아 있어도 적용하지 않으며 관련 자료와 기존 설정은 보존했다. 언어별 17개 도구와 내 준비의 정확한 이름 검색 270건, 홈의 주요 터치 영역 7개를 15개 언어에서 검증했다. 시각 기준선은 Linux CI 실행 `49060435644`의 실제 변경을 검토하고 갱신했다.

### 같은 환경에서 측정한 전후 중앙값

| 화면과 캐시 | LCP (ms) | E-7 첫 제안 (ms) | 주소 변경 결과 (ms) |
|---|---:|---:|---:|
| 390px 처음 | 164 → 144 | 25.6 → 31.7 | 143 → 182.8 |
| 390px 재방문 | 140 → 128 | 20.7 → 22 | 115.5 → 135.4 |
| 1280px 처음 | 152 → 140 | 24.2 → 24.6 | 148.9 → 152.4 |
| 1280px 재방문 | 148 → 140 | 26.7 → 25.9 | 185.5 → 133.3 |

측정 대상은 짧은 단어의 무관한 자격 제안을 추가로 거르기 전인 `a27df64`의 제품 코드다. Chromium 158.0.8127.0, 로컬 빌드, 외부 HTTPS 차단, 390×844와 1280×900에서 각각 5쌍을 번갈아 실행했다. 같은 환경의 다른 검사 부하도 있어 차이를 제품 효과로 단정할 수 없다. 특히 모바일 주소 변경 결과 중앙값은 두 조건 모두 늘었다. 실기기와 현장 방문자 자료는 없다. [원시값](../../../../experiments/search-cards/search-home.json)을 남겼다. 이전·현재 빌드의 dist를 각각 127.0.0.1의 4784·4785 포트에서 제공하고 `node experiments/search-cards/mobile.mjs --search-home`을 실행해 재현한다. `node scripts/compare_tool_titles.cjs`와 `node scripts/check_search_suggest.mjs`로 검색 순서와 예외를 확인한다.

## 앞선 작업 · 질문 안내와 도구 통합

기준은 PR 800이 병합된 `cfb356a`, 제품 변경 비교 대상은 `cd8bdc4`다. 실서비스는 조사 당시 검색 중심 홈이 열렸고 응답은 200이었다. 배포 커밋은 확인할 수 없었다. 화면 비교에는 동일 기기에서 빌드한 두 버전을 사용했다.

## 화면을 따라가며 확인하기

| 과제 | 이전 | 변경 후 |
|---|---|---|
| 모바일 홈 | [390px · 늘어선 검색 예시](before390.png) | [검색창 아래 쉬운 시작과 전체 도구](after390.png) · [첫 질문](ko390goal.png) |
| 넓은 화면 | [1280px](before1280.png) | [홈](after1280.png) · [목적 선택](ko1280goal.png) · [확인 요약](ko1280result.png) |
| 내 준비 검색 | [수정 직전 로딩](loadingBefore.png) · [결과](toolBefore.png) | [로딩](loadingAfter.png) · [결과](toolAfter.png) |
| 주소 변경 바로 검색 | [390px](beforeResult390.png) · [1280px](beforeResult1280.png) | [390px](afterResult390.png) · [1280px](afterResult1280.png). 기존 근거와 준비 목록 연결을 유지했다. |
| E-7의 세부코드를 모름 | 세부 유형을 골라야 개인별 안내 가능 | [확인할 내용과 질문 예시](ko390result.png) · [유형 선택](scope-parent.png) · [모름으로 진행](scope-unknown.png) · [내 준비](scope-prep.png) |
| 아랍어, 다크, 320px | | [검색](ar320home.png) · [목적](ar320goal.png) · [미확인 상태](ar320result.png) |
| Waymaker | | [보낼 내용 확인](waymakerReview.png) · [로컬 API의 제한 안내](waymakerReply.png) |

검색 예시는 필요할 때 펼친다. 목적을 먼저 고르는 한 화면 한 질문 방식과 기존 직접 검색을 나란히 뒀다. 도구를 모두 첫 화면에 나열하면 필요한 일을 찾기 어렵고, 문답만 제공하면 정확한 코드나 서식명을 아는 사용자도 단계를 반복한다. 이는 설계 가설이다. 실제 사용자 성공률은 측정하지 않았다.

### 상황·오류·개인정보

- **코드 없이 시작**한 뒤 주소 변경을 고르면 자격 질문 없이 내 준비로 간다. 직장 이동과 추가는 구분한다. 일상 표현으로 체류자격 변경을 확정하지 않는다. 모르는 답이 이어지면 해당 조건, [공식 도움 경로](https://immigration.go.kr/immigration/1530/subview.do)와 문의 예시를 제공한다.
- **상위·세부·미입력·모름**을 나눠 현재 자격과 희망 자격을 각각 관리한다. 상위 코드에서 하위 서류를 한꺼번에 요구하지 않는다. 검색에서 수정한 값은 다시 확인한다. 업무를 바꾸면 해당 업무에서 파생된 답을 버린다. 다른 사람을 돕는 경우 대상자가 따로 있음을 표시한다.
- **이전 답 수정**은 확인한 값을 유지한다. **처음부터 다시**는 현재 절차를 새로 시작한다. 브라우저 뒤로 가기로 이전 분류를 다시 볼 수 있다. 탭의 방문 기록에는 검증한 코드와 범주만 기록한다. 원문 질문은 방문 기록의 안내 상태에서 제외한다. 검색에서 이동한 뒤 브라우저가 원래 화면 메모리를 폐기하면 자유 입력은 복원되지 않을 수 있다. 공용 기기에서는 탭을 닫도록 안내한다.
- **Waymaker에 이어서 질문**을 누르면 해당 탭에서 초안과 선택 항목을 임시로 넘긴다. 받는 화면에서 즉시 삭제하며 30분 이상 지난 묶음은 사용하지 않는다. 전송 전 초안을 수정할 수 있고 선택한 답 포함은 기본 해제다. 수신 동의 계약과 기존 근거 검사를 유지한다. 저장 차단 시 직접 질문하는 경로를 제시한다. 서식 값, 체크 목록과 첨부파일은 인계하지 않는다.
- **문서와 저장**은 기존 계약을 유지한다. 사진·OCR·열기 암호·서식 내용은 영구 저장하지 않는다. 주소 후보를 수정하고 확인한 후 반영한다. 준비 업무만 선택 저장할 수 있다. [오프라인](../manual-offline.md)에서 미리 받은 공개 매뉴얼과 준비 내용을 검색·인쇄하고 삭제할 수 있다. 처음부터 오프라인인 홈, 온라인 조회, AI, 서식 작성 전체를 지원하지는 않는다.
- **느린 연결**에서 내 준비 링크가 252px 이동했다. 도구가 이미 있으면 그 아래에 로딩 문구만 표시한다. 도구명 일치 시 일반적인 코드 재질문을 생략한다. 결과 자료를 불러오지 못해도 기존 자격 카드와 쉬운 안내를 열 수 있다.

## 실행 결과

| 검사 | 관찰한 범위 |
|---|---|
| A–I 쉬운 안내 | [11개 시나리오](../../../../tests/e2e/easy-start.spec.mjs) × Chromium 320·360·390·430·768·1280px 모두 통과. 별도 390px Firefox와 WebKit에서 22건 통과 |
| G·J 도구 찾기 | 도구 17개와 내 준비, 언어 15개. 표시 이름과 첫 제안 일치 131/270 → 270/270. 색인 gzip 12,688 → 17,184바이트. 실제 입력 분포나 자유 문장 정답률과는 다르다. Enter와 제안 선택, 8개 생활 경로 포함 [도구별 사용](../mobile-inventory.md) 19개 과제 × 5개 폭 95건 통과 |
| 상태·복귀 | E-7, E-7-1, E-7-4, F-6, 현재 D-2-1과 목표 E-7-1, 체류자격 변경에서 희망 자격 미상, 연장에서 현재 자격 미상, 코드 수정, 도구 왕복, 저장 거부. [상태 검사](../../../../tests/e2e/status-scope.spec.mjs) · [인계 검사](../../../../tests/e2e/waymaker-guide.spec.mjs) |
| J 문서 | [HEIC와 암호 PDF](../form-documents.md), 여러 쪽 인식, 실패한 쪽 재시도와 취소. 합성 자료의 수정 주소를 [다운로드 6건에서 확인](../../../../scripts/forms/check-scan-exports.mjs). F06의 7pt 경고를 확인하고 진행했다. 제출·실물 인쇄는 하지 않았다. |
| 접근성 | [화면별 기록](../../../../experiments/search-cards/layout.json). 15개 언어와 추가 조건 5개에서 홈부터 결과까지 100개 상태 모두 가로 넘침 0px. 844×390 가로, RTL, 테마 4종, CSS 2배 확대 포함. axe-core 4.14.1은 한국어 2개 폭과 영·베트남·아랍·중국어 번체 각 1개 폭의 홈·목적·결과 18개 영역에서 적용 태그 위반을 보고하지 않았다. 전 화면 WCAG 판정은 하지 않았다. |
| 저장소 | Vite 빌드, 타입, 랜딩 검사 73건, 통합검색 81건, 라우터 32건, 자동완성 1,285건, 다국어 검색 363건, 체크리스트 647개 사례·26개 관서, 백엔드 108개 모듈, Waymaker 지식 평가 69건 통과. 빌드 대상 골든 기능 검사 130건 통과·6건 조건부 생략. [PR 검사](https://github.com/club-paradiso/Visable/pull/801/checks)에서 최종 상태 확인 |
| 오류와 범위 | 초기 병렬 실행의 브라우저 중단, 잘못된 다음 목록 가정, 접힌 예시 검사, 직업 코드 도구 선택 오류를 확인해 해당 경로를 다시 실행했다. 별도 공모전 앱 PreView의 독립성 검사 2건은 기준 브랜치의 브랜드·홈 링크와 충돌해 실패한다. 해당 앱과 검사 기준은 유지했다. |

실기기, 화면 읽기 소프트웨어, 사용자 관찰, 모든 번역의 원어민·법률 감수, 외부 운영 제공자의 응답, 실제 신청·예약·지도·전화는 확인하지 않았다. 쉬운 안내의 15개 언어와 기존 상세 안내 및 답변의 언어 지원은 다르다. 상세 안내 일부는 영어로 표시된다. 운영 모델이나 보호 행정 자료를 변경하지 않았다.

## 성능 측정

Linux x64, Chromium 158.0.8127.0, Playwright 1.66.0, 한국어, 로컬 HTTP, 외부 HTTPS 차단, 정적 자료, 별도 CPU·네트워크 제한 없음. 각 폭·조건별 5쌍이며 실행 순서를 바꿨다. 첫 방문은 새 브라우저 컨텍스트, 재방문은 같은 컨텍스트의 새 탭이다. 아래는 [최종 측정 원시값](../../../../experiments/search-cards/mobile.json)의 중앙값이다. 바이트 외 단위는 ms다.

| 폭·캐시 | load 이벤트 | 초기 LCP 관찰 | 초기 전송 바이트 | E-7 자동완성 | 주소 변경 안내 |
|---|---:|---:|---:|---:|---:|
| 390 첫 방문 | 191.0 → 196.3 | 152 → 120 | 8,427,929 → 6,451,355 | 23.2 → 26.1 | 324.1 → 121.6 |
| 390 재방문 | 182.6 → 172.5 | 132 → 132 | 4,803,640 → 2,693,035 | 21.8 → 23.8 | 345.1 → 133.1 |
| 1280 첫 방문 | 174.5 → 174.3 | 144 → 120 | 8,427,929 → 6,451,355 | 24.9 → 26.7 | 331.2 → 127.2 |
| 1280 재방문 | 159.8 → 165.9 | 132 → 140 | 4,803,640 → 2,693,035 | 25.0 → 25.6 | 362.1 → 126.2 |

검색은 입력 이벤트 또는 폼 제출 직후부터 제안·안내 DOM을 확인하고 다음 프레임까지다. 새 안내의 첫 방문 390px에서 시작·목적·분기·모름을 선택하고 두 프레임까지 각각 21.4·33.4·33.4·33.3ms였다. `visa_data.json` 요청은 2회에서 1회가 됐다. 초기 전송량과 LCP는 자료 준비 뒤 450ms까지만 관찰했다. [첫 비교](../../../../experiments/search-cards/mobile-first.json) 때는 390px 첫 방문 LCP가 152 → 164ms였다. 자동완성과 초기 표시가 일관되게 빨라졌다고 볼 수 없다. 실제 방문의 INP·CLS·LCP 75백분위나 안정적인 p95 자료는 없다.

[결과 렌더러만 바꾼 실험](../../../../experiments/search-cards/samples.json)은 390px에서 각 5쌍, 요청 가로채기로 HTTP 캐시가 꺼져 있다. 접힌 서류 탭을 필요할 때 생성하자 연장 검색의 목록 내부 요소 중앙값이 30,668개에서 1,035개로 줄었다. 두 프레임까지 첫 검색 811.9 → 170.6ms, 같은 페이지 재검색 451.1 → 31.4ms였다. E-7 단일 코드 재검색은 26.1 → 31.9ms였다. [기존 C++/WASM 비교](../../../../experiments/search-kernel/README.md)와 이번 렌더링 측정에 따라 기존 JS를 유지했다.

## 재현

저장소 루트에서 별도 Python 가상 환경과 Node 22 이상을 사용한다. 외부 계정은 필요 없다.

```bash
npm install --ignore-scripts --package-lock=false --no-audit --no-fund
python3 -m pip install -r backend/requirements-dev.txt -r scripts/requirements-manual-reader.txt pymupdf==1.28.2
npx playwright install chromium webkit firefox
node scripts/build_landing_shell.mjs
node scripts/check_landing_shell.mjs
npm run build
npm run typecheck
npm run validate
npm run test:status-guidance
npm run test:preparation
node scripts/compare_tool_titles.cjs
npx playwright test tests/e2e/{easy-start,status-scope,tool-entry,tool-journeys,search-lazy-cards,waymaker-guide}.spec.mjs --workers=2
npx playwright test -c playwright.webkit.config.mjs tests/e2e/easy-start.spec.mjs
CHECK_PREPARATION_PDF=1 node scripts/check_preparation_offline.mjs dist
GOLDEN_SERVE_DIR=dist npm run test:golden
npm run preview -- --host 127.0.0.1 --port 4173
```

다른 터미널에서 `node scripts/forms/check-scan-exports.mjs`를 실행한다. 화면 검사는 별도 임시 설치한 axe-core 4.14.1을 Node에서 찾을 수 있도록 하고 `dist`를 4775번으로 열어 `node experiments/search-cards/layout.mjs`를 실행한다. 전후 측정은 기준 커밋을 별도 worktree에 빌드해 4784번, 변경 빌드를 4785번에서 각각 `python3 -m http.server PORT --bind 127.0.0.1 -d dist`로 제공하고 `node experiments/search-cards/mobile.mjs`를 실행한다. 측정 스크립트는 결과와 비교 이미지를 다시 기록한다.

병합 전에는 초안을 닫으면 main은 그대로다. 개별 변경을 취소할 때는 의존하는 변경부터 역순으로 `git revert`하고 랜딩과 빌드 검사를 반복한다.
