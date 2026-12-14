# Visable 기능별 구현·검증표

개편 전 진입점, 문제, 변경한 파일, 동작 확인과 남은 범위를 함께 기록했다. [기준 조사](BASELINE.md)와 [행정정보의 범위](SOURCES.md)를 함께 읽는다. 사용자 계정, 실제 기관의 업무 처리, 사용자의 제출 성공이나 승인 여부는 검증 대상에 포함하지 않는다.

| 상태 | 이 표에서의 의미 |
| --- | --- |
| V · IMPLEMENTED & VERIFIED | 해당 행에서 정의한 동작을 구현했고 실행 결과를 확인했다. |
| I · IMPLEMENTED BUT NOT FULLY VERIFIED | 구현은 있고 일부 기기나 실제 외부 서비스에 대한 검증이 남았다. |
| P · PARTIALLY IMPLEMENTED | 명시된 범위만 구현했다. 빠진 기능을 오른쪽 열에 적었다. |
| N · NOT IMPLEMENTED | 만들지 않았거나 서비스 경계상 변경하지 않은 항목이다. |
| B · BLOCKED | 필요한 자산이나 권한이 없다. |

표의 `.js` 파일은 별도 폴더가 없으면 `assets/js/` 아래에 있다. `index.html`의 해시로 시작하는 경로는 기존 도구와 같은 컨트롤을 연다. 검사 이름은 `tests/e2e/<이름>.spec.mjs`, `scripts/`의 검사 이름, 또는 별도 증거 묶음의 `logs/` 기록이다. C와 W는 각각 모바일 크기의 Chromium과 WebKit이다. 실물 휴대전화에서 확인했다는 뜻은 아니다. 화면 단위의 상태는 그 행의 검사 범위에 한정하며 전체 서비스의 적합성 인증이 아니다.

`node scripts/check_simplicity_coverage.mjs`로 표와 파일 경로를 검사한다. 증거 묶음을 풀어 루트 디렉터리를 명령의 마지막 인자로 넘기면 인용한 측정 스크립트와 로그의 파일명도 대조한다. `tests/e2e/discovery.spec.mjs`는 브라우저에 표시되는 24개 도구의 ID와 링크형 진입점을 이 표와 비교한다. 경로 검사만으로 동작을 검증한 것으로 세지 않았다.

## 시작과 탐색

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| 홈 `index.html` | 검색과 긴 기능 소개가 경쟁 | 정적 워드마크, 한 줄 설명, 주 검색, 대표어와 보조 이동. `index.html`, `civic-search.js`, `assets/css/civic-search.css` | V | `check_landing_shell.mjs` 74개, `search-first-home`, `landing-boot` C/W | 외부 영상 보류 |
| 로고 배경 영상 | 원본 및 PR 페이지 불명 | 정적 로고를 사용하고 영상 재생 UI는 제외. `assets/brand/logos/visable-wordmark-blue.svg` | B | C/W 초기 화면과 모션 감소 상태에서 검색 가능 | 원본, 재생 구간, 포스터, 모바일 용량 확인 필요 |
| 공통 이동 | 페이지별 다른 이동 방식, 모달과 중복 | 검색·Waymaker·내 체류·도구로 연결하고 현재 위치와 화면 하단 여백을 맞춤. `service-navigation.js`, `assets/css/service-navigation.css` | V | `simplicity`, `tool-entry`, `tool-navigation` C/W | 네이티브 키보드 높이는 기기별 차이 |
| 기본 테마 | 과거 선택과 URL이 여러 화면의 표시를 바꿈 | 공개 스킨은 기본값으로 고정, 기존 스킨 자산·밝기·환경 설정 보존. `visable-theme.js`, `assets/css/visable-theme-layouts.css` | V | `simplicity`, `ui-consistency`, `build_theme_skin_map.py --check`, C/W 밝기 전환 | 독립 서비스는 적용 대상 밖 |
| 언어·음성·첫 입력 | 번역 도착 시 입력·커서가 사라짐 | 입력 노드 및 IME 조합 위치 유지, 이벤트 중복 등록 방지. `civic-search.js`, `visable-i18n.js`, `data/i18n/` | I | `early-typing`, `language-control` C/W, 베트남어 조기 입력 재현 전 5/6에서 수정 후 12/12 | 음성 권한이나 실제 키보드 인식 품질 미검증 |
| 검색 중 조합 입력 | 조합이 1.5초 넘게 이어지면 Enter로 검색이 실행되거나 끝 신호를 놓치면 첫 편집이 막힘 | 시작 신호·실제 편집·확정을 분리하고 다른 음절의 지연 이벤트를 무시. `civic-search.js` | V | `ime-continuity` C/W에서 8초 경과, 취소 후 입력, 연속 음절, 종료 누락. `early-typing` 및 `search-resilience` 회귀 | 모의 이벤트로 검증. 기기별 실제 입력기 검증은 별도 |
| 첫 화면에서 즉시 검색 | 실행 코드가 늦게 오면 Enter가 문서 이동을 일으켜 첫 검색이 사라짐 | 첫 입력창에서 제출 의사만 보류하고 편집·취소 시 해제. 기존 검색·식별자 검사로 한 번 연결. `index.html`, `civic-search.js`, `assets/css/civic-search.css`, `data/i18n/` | V | `landing-early-submit`, `landing-early.cjs` C/W 375px 한·베트남어 입력·수정·초점 이동, 아랍어 전환, 차단 스크립트 오류 및 검색 모듈 장애 | 네트워크 응답을 보류한 로컬 실험. 실물 단말기 테스트 미실시 |
| 도구 목록 `index.html#tools` | 기능을 모두 읽어야 찾을 수 있음 | 기존 17개 도구와 7개 추가 경로, 분류·검색·선택 저장 최근 목록. `discovery.js`, `journey-copy.js`, `civic-search.js` | V | `tools-directory`, `discovery`, `check_live_feature_surface.mjs`, C/W 키보드·필터 | 공유 기기 최근 목록은 직접 켜야 함 |
| 대화상자·기존 북마크 | 뒤로 가기 시 열린 창과 스크롤 불일치 | 9개 모달 라우트, 팝업 중첩·비활성 배경·포커스·위치 복원. `src/features/tool-navigation.js`, `src/features/modals-ai.js`, `reminder-dialog.js` | V | `tool-navigation` C/W, `nav-audit.cjs` 11개 해시, `overlay-anchoring`, `ui-consistency` | 비공개 입력 본문은 주소나 이력에 넣지 않음 |
| 코드·문장·자동완성 | D2 2, 오타와 일상어의 누락 | 표기 통일, 정식 코드 우선, 모호한 문장은 질문과 후보. `search-router.js`, `search-suggest.js`, `civic-search.js` | P | `check_search_suggest.mjs`, `check_search_multilingual.mjs`, `question-understanding` C/W | 모든 자연어 표현 및 오타의 정답률은 보장할 수 없음 |
| 여권 발급·사진·신고 | 수령일 기준 기한 오해, 갱신 전에도 신고 경로 | 발급 전후 질문, 등록 대상·근거 표시, 사진과 사본을 서류 사전에 연결. `search-router.js`, `status-guidance.js` | V | `passport-guidance` C/W, `check_search_router.mjs` 15개 언어 긍정·부정 사례 | 개별 기산일은 관할 기관 확인 |
| 모바일 결과와 뒤로 가기 | 긴 카드와 원문이 선택을 가림. 늦은 색인이 모달을 닫음 | 절차·서류·수수료·출처·도구별 선택, 유형 필터, 뒤로·앞으로·새로고침 및 포커스 복원. `search-choices.js`, `status-browser.js`, `unified-search.js`, `src/search/results.js`, `src/boot.js` | V | `matched-results`, `result-hierarchy`, `search-lazy-cards`, `search-context`, `tool-navigation` C/W | 탭 종료 후 민감한 검색 복원 제외 |
| 질문에 답하며 찾기 | 코드가 없는 경우 진입 장벽 | 목적과 위치, 모름, 답 수정, 이전 단계로 안내. `easy-start.js`, `civic-search.js` | V | `easy-start`, `easy-mode`, `purpose` C/W | 후보의 실제 자격은 기관 심사 |
| 목적별 탐색 `index.html#purpose` <!-- tool=browse --> | 해외 사증과 국내 체류 업무 혼동 | 입국 전·후 분리, 업무별 선택과 돌아가기, 기존 항목 유지. `civic-search.js`, `src/boot.js` | V | `purpose` C/W, 42개 연결 경로 검사 | 일부 가족·직업별 예외 추가 확인 |
| 자격·세부 유형 | 모든 세부 코드가 장문으로 반복 | 공통 분기와 세부 유형 검색, 질문, 근거·기간·주의·도구 연결. `status-browser.js`, `status-guidance.js`, `complex-status-guide.js` | P | `status-scope`, `complex-status-guide`, `procedure-first-search` C/W, 37개 상위 코드 111개 문서 보기 | 일부 유형에는 세부 서류 원자료 없음. 설명 본문은 한국어·영어 중심 |
| 상위 자격 이름 검색 | 7개 언어에서 영어·한국어 제목만 제공 | 검색 제안과 결과, 내 체류 자격 찾기, 체크리스트에 탐색용 이름 259개. `journey-copy.js`, `src/i18n/runtime.js`, `preparation-select.js`, `immigration-checklists.js`, `civic-search.js`, `discovery.js`, `search-suggest.js` | V | `status-labels` C/W, 37×7 이름·코드 일치, 독일어·프랑스어 선택 | 공식 번역 검수 전. 세부코드 설명에는 적용하지 않음 |
| 자격의 쓰임과 세부 유형 필터 | 명칭만으로 판단하기 어려움. 아래쪽 유형을 선택해도 페이지 끝이 먼저 보임 | 상위 37개 예시, 질문과 경고 번역, 필터 조합, 원래 행 복귀. `data/i18n`, `status-browser.js`, `src/search/results.js` | V | `status-browser` C/W 및 `status-audit.cjs` 320px 15개 언어 | 입력한 이름은 메모리에서만 유지. 유형명 필터는 한·영 명칭, 코드 기준 |
| 미확인 세부코드 정정 | 자료에 없는 세부코드가 상위 자격 서류로 바로 이어질 수 있음 | 후보 선택, 다른 코드로 정정, 모름, 두 원문의 판본 날짜. `status-guidance.js`, `civic-search.js`, `data/i18n/` | V | `check_status_resolver.mjs` 37개 자격에서 미등재 입력 132건 및 유효 4개 대조. `status-scope` C/W, `status-confirm.cjs` 320px 15개 언어 | 자료에 없는 코드는 1345 등에서 실제 자격 확인 |
| 자격 안내의 한계와 언어 | 정정한 뒤에도 처음 경고만 보여 현재 기준을 구분하기 어려웠고 안내 기준은 한·영으로 고정 | 처음 코드와 선택한 코드 구분, Waymaker 안내·출처 확인·심사 한계 다국어 제공. `status-guidance.js`, `assets/css/status-guidance.css`, `data/i18n/` | V | `status-labels`, `status-scope` C/W, `status-confirm.cjs` 15개 언어 320px | 법령 확인일은 기존 안내에 기록된 날짜. 변경된 법령의 실시간 확인 아님 |
| 현행 여부·기존 소지자·폐지 | 상위 자격에 서류가 있으면 확인 안 된 코드도 신청 경로로 연결 | 적용 범위와 날짜 표시, 원문 보존, 미확인·폐지 코드의 사전 선택 억제. `status-guidance.js`, `search-suggest.js`, `waymaker-navigator.js` | V | `status-lifecycle` C/W, `check_status_resolver.mjs`, 한·영 각 4,386개 검색 조합 | 원본 35개 미확인 코드의 효력을 새로 검증하지 않음 |
| F-4 등 추가 경로 | 공개 조건과 특정 지역 조건을 혼동하기 쉬움 | 기존 별도 확인 단계 및 출처를 유지하고 목적 탐색에 연결. 첫 검색까지 안내 로딩을 지연하고 뒤늦게 도착한 이전 응답을 무시. `visa-route-guide.js`, `f4-route-guide.js`, `src/features/guide-loader.js` | I | `check_f4_route_guide.mjs`, `tool-journeys`, `guide-loading` C/W | 전 세계 공관별 최신 요건을 대조하지 않음 |
| 경로 8종·전환 탐색 `index.html#eligibility-path` <!-- tool=pathways --> | 현재·목표가 섞임 | 현재와 목표 선택, 확인할 절차와 서류, 내 체류 연결. `status-path.js`, `preparation-stay.js` | V | `status-path` C/W, 예외·알 수 없는 코드, 변경과 신규 구분 | 승인 확률 또는 허용 보장 없음 |
| FAQ `index.html#questions` <!-- tool=faq --> | 자료 지연, 중복 요청, 첫 입력 포커스 이탈 | 한 번만 가져오기, 재시도, 검색 및 복귀. `src/features/modals-ai.js`, `src/features/tool-navigation.js` | V | `discovery`, `tool-navigation` C/W, 지연된 첫 글자 회귀 | 기존 FAQ 기준일 및 언어 범위 |

## 서류·서식·근거

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| 업무별 서류·기존 서류 창 | 상위 코드의 공통 목록에서 사증·연장·변경 조건이 섞일 수 있음 | 업무와 세부 유형별 원문 및 예외 유지, 확인되지 않은 서류를 자동 합치지 않음. `src/docs/normalize.js`, `src/features/modals-ai.js`, `src/render/cards/procedure-panels.js` | V | `procedure-documents` C/W, 37개 코드 × 3개 업무, C-3·F-6·D-2 및 원본 장애 | 원문이 부족한 업무는 빈 상태를 알리고 확인 경로 제공 |
| 체크리스트 `immigration-checklists.html` <!-- tool=checklists --> | 제한 문구도 서류로 세고 다른 상황에 체크 전파 | 업무·자격·상황 선택, 원문 및 대안 묶음 유지, 진행률·안내 연결. `immigration-checklists.js`, `checklist-copy.js`, `preparation-scope.js` | V | `checklist-progress`, `immigration-checklists`, `ck-published` 647건 대조, `check_checklist_release_fallback.mjs`, C/W | 541개 목록, 15개 제한과 91개 독립 목록 없음. 전체 647건의 원자료 검토 표식 보존 |
| 체크 저장·과거 기록 | 기존 표시를 다른 목록과 구분하기 어려움 | 상황별 판본 및 항목 일치 검사, 이전 상태 검토·가져오기·삭제, 중복 탭 및 저장 거부 처리. `checklist-progress.js`, `preparation-stay.js` | V | `checklist-progress` C/W, 새로고침·언어·저장소 한도·충돌 | 달라진 항목 자동 승계 제외 |
| 목록 오류 의견 | 저장·제출의 차이가 불명확 | 개인 식별 문자열 검사, 선택적 기기 보관, 복사와 삭제, 제출 경로 상태 표시. `checklist-feedback.js` | V | `checklist-progress` C/W, 저장 실패와 비공개 입력 | 서버 접수 서비스 없음 |
| 서류 사전 `index.html#document-library` <!-- tool=docs --> | 서류 명칭·일반 설명·자격별 제출 조건이 분산 | 공통 색인, 이름·예시·출처·관련 양식, 진입한 업무의 조건 유지. `document-library.js`, `document-help.js`, `data/document_forms.json` | P | `document-library`, `reference-tools` C/W, `doc-links.cjs` 3,966개 렌더링 행 중 2,691개를 확인 가능한 항목에 연결 | 목록에 없는 서류의 발급처·기한·대체 조건은 추정하지 않음 |
| 서류별 발급 안내 | 증명서별 발급 경로를 찾기 어려움 | 한국 발급 서류 7종의 정부24·법원 안내 6개 링크. 국세와 지방세, 등본과 초본, 국내외 등록부 구별. `document-library.js`, `data/document_terms/ko.json` 외 14개 언어 | V | `document-issuers` C/W. 320px 아랍어·독일어, 경로·검색어 비전송, 원문 HTTP 200 및 제목·메뉴 확인 | 로그인·실제 발급 및 본인 자격은 확인하지 않음. [근거와 확인일](SOURCES.md) |
| 최초 등록과 본인 방문 | 172건의 빈 신청인 안내를 일부 언어에서 본인 출석으로 일괄 단정 | 외국인등록 의무·임의등록·F-4 거소신고와 미성년 신청을 구분. `immigration-checklists.js`, `checklist-copy.js`, `visable-i18n.js` | V | `checklist-registration`, `multilingual-checklists` C/W. 면제 문구 4건, 등록·거소신고 분기 | [법 제31·38·79조](SOURCES.md) 범위. 실제 대리 접수 가능 여부는 관할에서 확인 |
| 체크 항목의 원문·용어 설명 | 정확히 대응하는 항목이 없는 행의 출처를 읽기 어려움 | 서류 상세에 신청 상황 전체의 조건·예외와 개별 원문·판본을 분리. 선택지와 조건이 겹치면 함께 표시하고 원래 한 행 유지. `document-library.js`, `immigration-checklists.js`, `checklist-copy.js` | V | `checklist-explanations`, `reference-audit.cjs` 320px C/W 각 647건. 2,691행 직접 대응, 425행 관련 용어, 850행 원문으로 확인 | 용어 설명은 제출 의무·대체 인정·서식 확정에 쓰지 않음 |
| 다국어 서류 검색 | 원문 이름을 모르면 검색 곤란 | 공식 이름과 설명 보조 문구 분리, 언어별 지연 로드와 실패 후 재시도. `data/document_terms/`, `document-library.js` | V | `document-languages`, `check_document_terms.mjs`, 107개 이름 × 15개 언어, `library.cjs` C/W 너비 320 | 번역은 공식 인증 명칭이나 제출 기준으로 사용하지 않음 |
| 신청서 `form-helper.html` <!-- tool=forms --> | 빈 원본 확인과 입력 단계가 분리됨 | 단계별 작성·검사·수정, 빈 원본 페이지 확대, 서류 사전에서 양식 선택. `form-helper-app.js`, `scripts/build_document_library.mjs` | P | `form-helper`, `form-batch`, `form-documents`, `document-library` C/W, 빈 원본 14/15개 대조 | F06은 작성·저장 전 판본 경고와 확인 링크 제공. 최신본 [대조 보류](SOURCES.md) |
| 서식 찾기와 번역 | 같은 업무가 여러 그룹에 중복 표시되고 예시 검색어 75개 중 51개는 첫 결과가 달랐음 | 12개 업무와 필터 6개, 제외 서식 원문, 15개 언어로 검색·항목·오류 표시 및 한국어 병기. `form-engine.js`, `form-helper-app.js`, `form-guides.js`, `data/i18n/form-guides` | V | `form-guides`, `check_form_guides.mjs`, `verify109-audit-c4.jsonl`, `verify109-audit-w4.jsonl`. 320px C/W 각 615개 첫 결과와 기본 705단계, 2,760개 입력 항목 | 번역의 전문 감수와 모든 조건부 항목 조합의 실기기 검증은 별도 |
| PDF 내보내기·인쇄 | 미리보기와 실제 양식 판본이 다를 위험 | 공식 템플릿·입력 위치 보존, 판본별 해시 및 원본 연결. `form-helper-app.js`, `data/document_forms.json` | I | `check_form_helper.mjs` 2,492개 검사, 샘플 20개와 필드 위치 533개 확인. `document-library` 다운로드 | 실물 프린터 인쇄 미검증 |
| 주소 `address-helper.html` <!-- tool=address --> | 상세 주소·개인 식별자 전송, 실패 후 과거 결과 오인 위험 | 공통 15개 언어와 기존 힌디어, 언어 변경·밝기 유지, 건물별 동·호수 초기화, 복사 오류와 관할·서식·신고 연결, 상세주소 전송 차단·응답 검사·재시도. `address-helper.html`, `assets/css/address-helper.css`, `address-copy.js`, `data/i18n/address/`, `address-helper.js`, `address-query.js`, `api/address/search.js` | I | `reference-tools`, `address-helper` C/W, 성공·빈 입력·실패·정보 차단 | 운영 주소 API의 가용성과 최신 데이터 미확인 |
| 주소 사진 인식·취소 | 사진 선택만으로 외부 스크립트 요청. 일부 브라우저에서 HEIC 미리보기 불가 | 한국어 인식기와 선택적 HEIC 변환기를 같은 출처에서 실행. 키보드와 슬라이더로 이미지 범위 조절, 인식 시작·취소 후 직접 검토해 검색. `address-helper.js`, `form-scan-batch.mjs`, `form-scan-image.mjs` | V | `address-reader`, `reference-tools` C/W 합성 예시, 외부 차단 상태의 실제 인식·요청 수·버튼 취소·사진 교체·장애 복구 | 실물 스마트폰 카메라·임의 문서 인식 정확도는 미검증 |
| 신청서 사진·주소 불러오기 | 인식 결과를 확정 주소로 오인할 수 있음 | 기기 내 확인과 별도 적용 선택, 파일 검토와 수정, 서식 연결. `form-documents.js`, `form-helper-app.js` | I | `form-documents`, `form-heic` C/W. 이미지, HEIC 및 스캔 PDF | 실제 신분증과 기기별 카메라로 시험하지 않음 |
| 공식 자료 `manual.html` <!-- tool=reader --> | 권·업무 전환과 복귀 시 문맥 손실 | 두 권을 구별하고 목차, 검색어·위치 복원, 원문과 PDF 페이지 이동, 판본별 체크 상태. `manual-reader.js`, `manual-reader-route.js`, `manual-reader-state.js` | V | `manual-safety`, `manual-reader`, `check_manual_reader.mjs`, `manual-audit.cjs` 320px C/W, 82개 조합 | 모바일 OS의 PDF 뷰어별 동작은 다를 수 있음 |
| 원문 소제목과 E-7-4 붙임 | 일부 장의 61번째부터 목차에서 누락, 붙임 링크가 본문 처음만 가리킴 | 판본과 소제목 순서를 구분한 링크, 목차 안에서 검색, 언어 전환 시 펼친 본문 유지. `manual-reader-route.js`, `manual-reader.js`, `manual-reader-copy.js`, `assets/css/manual-reader.css`, `e7-guide.js`, `e7-guide.html` | V | `manual-contents`, `check_manual_reader.mjs`, `manual-contents.cjs` 320px C/W, 82개 장·504개 소제목 연결 및 각 55곳 이동 | 판본이 바뀌면 기존 소제목을 자동 추정하지 않고 목차로 안내. 원문 제목은 한국어 |
| 오프라인 자료 `prepare.html` · `manual.html` | 원문에서 연결한 설명을 오프라인으로 읽기 어려움 | 선택 다운로드·상태·정리, 공개 설명 파일과 무결성 검사. `preparation-offline.js`, `preparation-sw.js`, `document-offline-index.json` | V | `check_preparation_offline.mjs` C/W, PDF 포함 및 차단 후 새로고침 | 서류 설명과 양식 작성기의 전체 네트워크 기능을 구별. 저장 공간에 따라 삭제 가능 |

## 입국·기관·직업

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| 무사증·단기체류 `index.html#short-stay` <!-- tool=short --> | 시한부 예외와 일반 대상 혼동 | 국적, 목적, 나이와 여행 조건으로 결과 분기, 출처 및 만료 주의. `short-stay-checker.js` | I | `visit-and-entry`, `short-rules`, `short-fresh`, C/W, 198개 국가·지역 데이터 | 제주 출처 2개 재확인, K-ETA 한시 면제 2026-12-31 이후 상태 확인 필요 |
| 방문예약 `index.html#prepare-visit` <!-- tool=reservation --> | 인증정보 잔류, 안내 진행을 실제 예약으로 오인 | 설명·확대·단계 확인, 계정과 인증 경로, 창을 닫을 때 입력 정리. `hikorea-reservation-helper.js`, `src/features/modals-ai.js` | V | `visit-and-entry`, `hi-pure`, `higolden`, 가입·인증 안내와 내 일정 연결 C/W | 예약 자체는 하이코리아에서 수행 |
| 주소별 관할 `index.html#prepare-office` <!-- tool=office --> | 지역명 중복·복수 관할 예외를 단일 기관으로 오인 | 시·도와 구·군 구분, 담당 기관 후보, 연락·지도·원문. `area-lookup.js`, `src/features/jurisdiction.js` | I | `places`, `golden-places`, 부산 등 분리 관할·영문 지역명 C/W | 출장소 업무 변경 및 길찾기 앱은 방문 전 확인 |
| 민원대행기관 `index.html#agencies` <!-- tool=agencies --> | 명부의 중복·기준일·연락 정보 한계 | 지역·기관명 검색, 등록부 시점과 빠진 연락처 표시. `area-lookup.js`, `src/features/finders.js` | I | `places`, `tool-navigation` C/W, 원본 3,967행·중복 제외 3,964건 | 4월 30일 명부 기준. 현재 등록·영업 상태를 조회하지 않음 |
| 대행기관 전체 목록 `agency-directory/index.html` <!-- tool=offices --> | 압축 미지원 시 빈 목록, 키보드와 필터 불일치 | 같은 판본의 대체 파일과 재시도, 언어, 선택·내보내기. `agency-directory/app.js`, `agency-directory/labels.js` | V | `places` C/W, gzip 지원·미지원, 오류·CSV·언어 변경 | 파일 다운로드 후 기기에 남는 사본 관리 필요 |
| 안내문과 QR `agency-directory/poster.html` · `agency-directory/qr.html` | 저해상도와 잘린 글자, 잘못된 주소로 재출력 | 대상 검증, 언어별 안내, 여백 있는 QR과 A4 인쇄. `agency-directory/poster.js`, `agency-directory/poster-labels.js`, `agency-directory/poster.css` | V | `agency-posters` C/W, `decode-posters.py` 이미지·PDF 106/106 판독, A4 30장 | 실제 인쇄물, 거리와 조명에 따른 판독 미확인 |
| 지정병원 `index.html#designated-hospitals` <!-- tool=hospitals --> | 검사 목적과 기관 지정 범위가 모호, 느린 로딩 중 목록이 닫힘 | 목적·지역·기관 검색, 원자료와 적용 범위 명시, 지연 응답 중 선택 유지. `src/features/finders.js`, `unified-search.js` | I | `places`, `tool-navigation` C/W, `med-race2` 20회, 1,130행 기준 | 2026-11-02 게시 자료 기준. 당일 검사와 예약 가능 여부는 기관 확인 |
| E-7 가이드 `e7-guide.html` <!-- tool=e7guide --> | 직업 탐색과 자격 조건 분리 미흡 | 직종 선택 후 상세, 뒤로 가기, 번호 충돌 시 시범·매뉴얼·옛 코드 구별. 원문·재시도, 조건 수정 시 과거 결과 무효화. `e7-guide.js`, `scripts/check_e7_guide_core.mjs` | V | `e7-guide`, `e7-loading`, `e7-lookup`, `reference-tools` C/W, 임금 수정·언어 전환 | 입력에 근거한 안내이며 허가 판정은 제공하지 않음 |
| E-7 직종 검색·표시 언어 | 3개 언어와 한국어 직종명에 의존, 예시 번호가 좁은 화면에서 잘림 | 15개 언어와 한국어 원명, 번호·직종 예시 버튼, 검색어 보존, 사전 오류 시 재시도. `e7-copy.js`, `data/i18n/e7-guide`, `e7-guide.js` | V | `e7-locales`, `e7-matrix.cjs` C/W 320px 각 언어별 91개 직종·134개 번호, 지연·오염·재시도 검사 | 번역명은 검색용. 공식 한국어 표현은 원문 참조, 전문 감수 미실시 |
| E-7 입력·계산기·기준금액 | 미입력·0 혼동, 같은 이름의 입력이 양식 간 복사, 저장 차단 시에도 성공 표시 | 숫자별 검증과 입력 오류 안내, 체류자격 모름·점수 누락 명시, 제한 우선 표시, 양식별 임시 복원과 저장 실패 처리. `e7-guide.js`, `assets/css/e7-guide.css` | V | `e7-input` C/W 인원·연수·금액, 두 계산기, 저장·삭제 거부, 재계산, 모름, 공란. `e7-limit.cjs`로 변경 제한 전후 대조 | 모의 브라우저 오류. 실제 진단값은 저장하지 않으며 개별 심사·원문 갱신은 별도 |
| E-7 근로자 자가진단 | 직종에 무관한 학력·경력 질문, 단위 혼동 | 58개 일반, 31개 별도, 2개 학력·경력 별도 요건 없음으로 분기. 특별요건 원문·15개 언어 제목, 원화 환산. `e7-guide.js`, `e7-copy.js` | V | `e7-forms.cjs` C/W 320px 각 1,365회, `e7-input` 직종·언어 변경 및 환산값 | 한 가지 가상 답변 조합으로 원자료와 대조. 기관 원문과 개별 결과 본문은 한국어 |
| E-7 고용비율 간편 계산 | 한 고용인원을 조선업 및 숙련기능인력 계산에서도 차감 | 일반·조선업 E-7-3·E-7-4 입력과 근거를 구분. `e7-guide.js`, `scripts/check_e7_guide_core.mjs` | V | `e7-input`, `e7-forms.cjs` C/W 320px 7행 × 15개 언어, 미입력·오류·반올림 | 단순 비율 비교. 업종·사업장·지역 예외까지 합친 실제 허용 인원은 별도 확인 |
| E-7 기업 진단·직종별 계산기 | 비적용 직종도 인원·특례를 묻고 해외 온라인 판매 여부를 수출액으로 추정 | 적용 직종 31개에 필요한 수치와 특례 분리, 60개는 근거 조회. 직종 변경 시 추천서·인원 초기화. `e7-guide.js`, `e7-copy.js`, `assets/css/e7-guide.css` | V | `e7-input`, `e7-forms.cjs` C/W 320px 각각 2,970회. 진단 항목·서류·산식·인원 대조 | 2842 업무 미확인 또는 온라인 수출 0은 기준만 제공. 한국어 원문과 모의 계산으로 실제 허용 여부는 판단 불가 |
| E-7-4 추천·고용 조건 | 미선택 추천에 50점, 기본 고용 요건을 최저 인원 특례와 혼용 | 추천 한 번만 확인, 근속 가점 충돌 경고. H-2 또는 기존 전환과 현재 E-9·E-10 고용 분리. `e7-guide.js`, `e7-guide-core.js` | V | `e7-score.cjs`, `e7-input` C/W 390px, `scripts/check_e7_guide_core.mjs` 기본·예외 분기 | 시범 안내 보관본 범위. 추천서 보유와 실제 적용 여부는 본인 및 기관 확인 |
| E-7-4 점수·고용 진단과 유예 | 기준을 넘기는 날짜가 기기 시간대에 따라 달라지고 건설업과 타 업종의 수치가 함께 보임 | 15개 언어의 점수·조건·서류 구분, 업종별 입력, 한국 날짜 확인. `e7-guide.js`, `e7-copy.js`, `assets/css/e7-guide.css` | V | `e7-forms.cjs` C/W 320px 1,380조합씩, `e7-input` 390px 시차·저장·업종 변경 | 보관본의 날짜를 비교하는 화면. 개인별 접수 시각이나 유예 연장 여부는 확인 불가 |
| E-7 제출서류와 내 체류 | 요건까지 포함한 일회성 표시, 숙련기능 선택 시 신규 초청 표시 | 서류만 선택 저장·재개·삭제, 판본 및 충돌 차단, 숙련기능의 신청 구분 수정. `e7-checklist.js`, `checklist-progress.js`, `checklist-copy.js`, `preparation-transfer.js`, `preparation-app.js`, `e7-guide.js` | V | `e7-lists` C/W 390px 저장 거부·변경 충돌·번역 재시도·개인 링크·언어 전환·새로고침, `checklist-progress` | 이 기기의 준비 표시. 화면의 요건 체크와 민감한 진단 답변은 미저장. 행별 표시는 개별 서류의 필수 판정이 아님 |
| E-7 신청별 서류·인쇄 | 연장과 근무처 변경에서 신청서 중복, 신고·허가 수수료 혼동, 보증서 이중 표시 | 목적별 근거와 대체 문구 보존. 서류 용어·원문·작성 도우미, 확인 항목 이동, 종이용 서명란. `e7-guide.js`, `document-library.js`, `e7-checklist.js`, `assets/css/e7-guide.css` | V | `e7-documents`, `e7-forms.cjs` 320px C/W 각각 15개 언어로 16,560개 목록을 대조. `e7-print.cjs` Chromium A4 18개 | 시범 자료의 한국어 조건 원문 유지. 용어 설명 범위는 항목별로 다름. E-7-4 근무처 변경의 개별 필요 서류는 관할 기관에서 확인. 실물 출력 미검증 |
| E-7 해외 판매·일반 요건의 예외 | 해외 영업원 전부에 사후 신고와 신원보증서 문구가 함께 나오고 추가 조건이 있는 일반 직종도 긍정 판정 | 2842의 일반 영업·온라인 판매·모름 구분. 신고·사전 허가 목록을 독립 저장. 14개 세부 조건은 결과에서 우선 확인. `e7-guide.js`, `checklist-progress.js`, `preparation-app.js`, `scripts/check_e7_guide_core.mjs` | V | `e7-sales`, `e7-forms.cjs` 320px C/W 각각 1,365개 진단, `e7-lists`, 시범·사증발급·체류 매뉴얼 3개 절 대조 | 업무·직종의 정확한 적용은 소관 기관 확인. [판본별 근거와 저장 범위](SOURCES.md) |
| E-7 FAQ·자료·기준금액 | 외국어 예시를 검색할 수 없고 문답·참고 표가 한꺼번에 표시됨 | 언어별 주제, 이전 언어로 검색, 6개씩 열람, 원문 유지. 조건부 고용추천과 기준금액 출처 구분. `e7-guide.js`, `e7-copy.js`, `scripts/check_e7_guide_copy.mjs` | V | `e7-reference`, `e7-forms.cjs` C/W 320px에서 각 36문답 × 15개 언어, 원문·자료 8종·링크 확인 | 행정 문답은 한국어 원문. 외부 사이트 3곳은 [이 환경에서 503 응답](SOURCES.md) |
| E-7-4 점수표·연락처·지역 | 좁은 화면의 금액 줄바꿈, 일부 괄호 조건 누락, 유예 특례와 기본 기준 혼동 | 11개 주제, 행별 점수 비교, 한국 시각 기준 특례 구분, 연락처·지역 탐색과 검색어 지우기. `e7-guide.js`, `assets/css/e7-guide.css`, `e7-copy.js`, `data/i18n/e7-guide` | V | `e7-info`, `e7-forms.cjs` reading, C/W 각 15개 언어 320px에서 24행, 25개 연락처, 89개 지역 대조 | [시범 자료와 보관 판본](SOURCES.md). 실제 전화 연결 및 현행 운영 여부 미확인 |
| E-7-4 신청 목적별 준비 | 근무처 변경·연장에도 전환 점수표와 요일이 등장. 길잡이와 매뉴얼의 연장 서류 설명 차이 | 사전허가 서류 4묶음과 이적동의서 예외, 소득·업종 증빙 대조, 전환과 별도 진행률. `e7-guide.js`, `e7-copy.js`, `assets/css/e7-guide.css`, `scripts/check_e7_guide_core.mjs` | V | `e7-skilled-lists` C/W, 구판 체크 격리, 인쇄 전후 복원. `check-e7-pdf.py` 3개 언어에서 공동 연장 자료가 A4 한 장 | [체류 매뉴얼 붙임 3과 시범 안내](SOURCES.md)의 차이는 관할 관서에 확인. 개인별 제출 필요성 미확정 |
| 취업 신고용 분류표 `index.html#job-codes` <!-- tool=jobs --> | 숫자와 문장, 직종과 산업 분류가 섞임 | 체계별 코드·공식 명칭 조회, 상하위 관계를 따라 세부 분류 탐색. `src/features/jobcode.js`, `scripts/employment_code_analyzer.mjs` | V | `employment-search` C/W. 직종 728행·산업 2,038행 대조. 신고 단위 한글 명칭 1,699개, 표에 있는 영문명 494개, 코드·출처·입력 제한 검사 | 명칭 일치는 실제 업무 분류나 취업 허가 판정과 별개 |
| 일상어 직업 검색과 확인 질문 | 직원의 직종을 관리자의 직종으로 오해할 수 있고, 문장 해석에 시간이 걸림 | 역할과 사업 활동 구분, 단어 경계 검사 비용 절감, 신뢰도 제한, 재질문과 취소. `scripts/employment_work_relations.mjs`, `backend/services/employment_nl.py` | P | `question-understanding` C/W, `check_employment_benchmark.mjs`, 다국어 표현·부정문·고용 관계 평가 | 별도 평가 집합의 상위 1개 정답률이 기본 평가 집합보다 낮음. 짧은 설명만으로 사업장 업종 확정 불가 |
| 직종·업종 선택과 메모 | 두 번째 분류 검색이 이전 선택을 지움 | 명시적으로 선택을 유지하고 반대편을 별도로 조회. 소득 구간 선택, 메모 복사, 다시 찾기와 닫기. `src/features/jobcode.js` | V | `employment-search` C/W 두 방향 선택·언어 전환·요청 본문·지연된 복사 거부·닫기, `check_employment_checklist.mjs` 480개 | 테스트 안에서 클립보드 응답 대체. 실제 신고는 HiKorea에서 확인 |

## 내 체류

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| 대시보드 `prepare.html` <!-- tool=stay --> | 내 준비와 만료 일정이 분산 | 입력한 자격, 날짜·남은 일수, 다음 일정과 업무 연결. `preparation-app.js`, `preparation-stay.js` | V | `simplicity`, `preparation-home` C/W, 빈 화면·기존 업무 복원 | 저장한 항목만 표시 |
| 내 상태 `prepare.html#stay` | 검색어 또는 준비 대상을 본인 정보로 오인 | 본인이 등록·수정, 기본·세부·모름, 목표·만료일, F-5 카드 유효기간 분리. `preparation-stay-store.js`, `preparation-scope.js` | V | `simplicity`, `checklist-progress` C/W, 입력 검증·언어 전환·영주증 날짜 분기 | 개인정보 최소화를 위해 국적과 증명서 번호 미수집 |
| 일정 `prepare.html#stay-schedule` · `prepare.html#stay-appointment` | 방문일과 법정 기한 혼동 | 일정 추가·수정·삭제, 준비 날짜·방문일과 등록한 만료일 정렬. `preparation-stay.js`, `preparation-calendar.js` | V | `simplicity`, `visit-and-entry`, `reminder-storage` C/W, 날짜별 남은 일수와 내보내기 | 본인 입력 일정, 실제 방문예약 여부 확인 불가 |
| 내 서류 `prepare.html#my-checklists` · 업무별 목록 | 매번 다시 입력, 판본 변경 시 이전 체크 오인 | 기존 업무 상태와 출처·진행률, 일치 확인 후 체크 가져오기, 해당 서류 설명과 양식. `preparation-store.js`, `checklist-progress.js`, `preparation-app.js` | V | `checklist-progress`, `preparation-workspace` C/W, 양방향 열기·자기 기록 지우기 | 다른 조건·판본은 새로 확인. 파일 업로드·보관 없음 |
| 업무 시작 · 준비 목록 | 연장 외 여러 업무 연결이 끊김 | 기존 등록·연장·주소 이전 유지, 재발급·자격 변경·귀화 준비 추가. `preparation-guides.js`, `preparation-transfer.js`, `preparation-store.js` | V | `stay-guides`, `xfer-store`, `build_preparation_guides.mjs --check` C/W, 일회 전송·손상·만료 | 변경·귀화는 계획과 확인 경로, 개인별 확정 서류 목록 아님 |
| 내 기록 `prepare.html#stay-history` | 과거 업무와 앞으로의 일정이 혼동될 수 있음 | 날짜에 자격 또는 방문·등록·연장·이사·재발급·자격 변경·귀화 준비 중 하나를 직접 기록. `preparation-stay.js`, `preparation-stay-store.js` | V | `stay-history`, `preparation-status-finder` C/W, `my-stay.test.js`. 과거 자격·종류 변경·초안·삭제와 취소·저장 충돌·새 기록 날짜 경계 | 기기 내 자기 기록. 접수·처분 내역 조회나 자유 서술은 제공하지 않음 |
| 내 경로 `index.html#stay-path` | 현재 자격과 목표 반복 입력 | 선택한 두 코드로만 기존 전환 경로 탐색을 시작. `status-path.js`, `preparation-stay.js` | V | `simplicity`, `status-path` C/W, 일회 사용 후 폐기 | 개별 심사와 예외 확인 필요 |
| 기존 알림 `index.html#prepare-reminders` · `index.html#reminderSection` <!-- tool=reminders --> | 메모 노출과 개인 일정 혼동, 저장 충돌 | 기존 기록 호환, 수정·삭제, 홈 표시 범위 축소, 일정 합쳐 보기. `src/features/reminders.js`, `reminder-dialog.js` | V | `reminder-storage`, `ui-consistency`, `calgolden2` C/W, 손상·동시 수정·복원 | 공용 기기에서는 사용 후 삭제 권장 |
| 개인 알림과 캘린더 | 내보낸 일정의 형식과 내용 확인이 어려움 | 사용자가 기한 전 알림 선택. 기기용 ICS 및 확인 후 기존 Google Calendar 경로 사용. `preparation-calendar.js` | I | `simplicity`, `reminder-storage`, `cal-core`, UTF-8 75옥텟 줄 접기 및 알림 값 확인 | 실제 알림은 가져온 달력의 설정에 따름. 백그라운드 푸시 미제공 |
| 내 Waymaker | 프로필 자동 공유 위험 | 선택한 코드만 일회 전달, 편집·제외·취소. `preparation-stay.js`, `waymaker-start.js`, `waymaker-consent.js` | V | `simplicity`, `private-input` C/W, 날짜·이력·업무 ID 비포함 검사 | 기기 간 동기화와 계정 없음 |
| 저장·삭제·과거 자료 | 쓰기 실패 시 덮어쓰기 또는 저장 성공 오인 | 탭 기본, 기기 저장 선택, 동시 수정 비교, 대상 확인 및 실패 복구. `preparation-stay-store.js`, `preparation-store.js`, `checklist-progress.js` | V | `prep-safety2`, `wk-prep-safety2`, `checklist-progress` C/W | 이전 버전의 오프라인 탭을 새로 열어야 새 업무를 인식 |

## Waymaker와 개인화

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| 시작 화면 `ai.html` <!-- tool=waymaker --> | 여러 메뉴와 예문이 입력란을 밀어냄 | 상황 선택, 한 번에 한 가지 확인 질문, 질문 수정, 예시 펼치기, 새 대화. `waymaker-start.js`, `ai.html` | V | `simplicity`, `waymaker-recovery` C/W. `wl68-*.jsonl` 320×568에서 15개 언어·2개 엔진, 선택 후 입력과 초점 검사 | 화면 키보드 높이와 실제 단말 입력기는 별도 확인 |
| 질문 초안 아래의 전송 전 안내 | 전송이 실패한 뒤에야 기기에서 바로 볼 수 있는 경로를 제시 | 초안을 바탕으로 한 번에 한 가지 확인·준비 업무·근거 연결. `waymaker-start.js`, `waymaker-options.js`, `assets/css/waymaker-workspace.css` | V | `waymaker-local` C/W, `waymaker-direct.cjs` 320px 15개 언어 120개 상태 | 모든 자유 문장 해석은 지원하지 않음. 선택지로 안내하며 공식 판단을 만들지 않음 |
| 검색에서 질문 이어가기 | URL이나 새 탭에 질문이 남거나 자동 제출될 위험 | 단기 인계 후 검토·수정, 뒤로 가기, 만료 또는 손상 시 입력 화면 유지. `pages/ai-navigator-handoff.js`, `src/features/modals-ai.js` | V | `waymaker-guide`, `private-input`, `matched-results` C/W. 식별값·가짜 링크·예전 형식 검사 | 만료된 질문이나 다른 탭에서 시작한 내용은 다시 입력 |
| 진행 중 대화·응답 제어 | 중복 요청, 늦은 응답으로 초점 변경, 편집 중 손실 | 전송 중 취소, 읽는 위치 유지, 새 답변 이동, 입력 변경 확인, 요청별 동의 철회. `pages/ai-main.js`, `waymaker-consent.js`, `waymaker-start.js` | I | `waymaker-recovery`, `private-input` C/W. 지연·취소·실패·확인·재시도와 키보드 | 실물 iOS 키보드·백그라운드 전환, 외부 모델의 장시간 스트리밍 |
| Waymaker 입력과 한도 | 공백도 전송 가능으로 보임. 한도 초과와 오류를 작은 화면에서 확인하기 어려움 | 질문 길이와 일일 한도를 구분하고 다른 탭 변경 반영. 경고와 편집 영역의 실제 크기로 스크롤 조절. `ai.html`, `pages/ai-main.js`, `waymaker-start.js`, `waymaker-ui-copy.js` | V | `waymaker-limits` C/W, `composer-viewport.cjs` 320×300 모의 표시 영역 | 실제 모바일 키보드와 시스템 글자 확대 조합은 추가 확인 필요 |
| 답변과 서류·근거 | 요약과 근거, 불확실한 서류와 서식이 섞일 위험 | 답변·목록·조건·근거 원문 분리. 검증된 한 묶음의 대체서류 유지, 매뉴얼 판본별 이동. `pages/ai-main.js`, `waymaker-ui-copy.js`, `manual-reader-route.js` | I | `waymaker-answer-card`, `waymaker-recovery` C/W. 로컬 `/api/ask` 24건 중 D-2·E-7 관련 4건에 출처 포함, 20건은 503으로 답변 보류 | 상용 모델 연결, 모든 개별 사건 답변은 검증 밖 |
| 답변 없음·연결 장애 | 응답 실패와 빈 답변이 정상 결과처럼 읽힐 수 있음 | 답변 없음 명시, 상황을 묻고 로컬 안내·검색·내 체류·공식 확인 경로 제공. `waymaker-options.js` | V | `waymaker-recovery` C/W. 등록증 분실·일반 문의·이사 구분, 중복 전송·오류 원문·임의 URL 차단 | 로컬 경로 선택은 개인별 법률 판단을 제공하지 않음 |
| 답변에서 준비 목록으로 | 단독으로 언급한 타인의 코드나 목표가 현재 자격으로 넘어갈 수 있었음 | 코드 사용 여부를 나눠 선택. 미등재나 여러 코드에는 자동 지정 없음. `waymaker-options.js`, `waymaker-workspace.js` | V | `waymaker-recovery`, `waymaker-preparation` C/W, 성공·실패 응답, 빈 코드와 명시적 선택 | 대상자의 실제 자격은 이용자가 확인해야 함 |
| 간단 답변과 후속 질문 | 생성 문구와 검증 자료의 경계 및 전달 범위 불명확 | 허용된 자료 범위와 요청별 동의, 전달 전 검토, 시간 제한·취소. `waymaker-quick-answer.js`, `api/waymaker/quick-answer.js` | I | `waymaker-quick-answer` C/W 및 `check_waymaker_quick_answer.mjs`. 실패·취소·반복 진입 | 실제 공급자 도달·응답 품질 |
| 절차 찾기 `ai.html?nav=1` <!-- tool=next --> | 세부 유형 선택 전 공통 목록을 확정할 위험 | 입국 전·후, 현재 자격과 세부 코드, 신청 유형을 분리. 제한된 경우 원문 또는 추가 선택으로 연결. `waymaker-navigator.js`, `backend/services/procedure_packet_builder.py` | V | `waymaker-navigator`, `packet-guidance` C/W. `navloc3-*.jsonl`, 로컬 API 37개 비교, 261개 코드 × 8개 업무의 범위 검사 | 안내가 제한된 조합은 [범위 설명](SOURCES.md)에 기록 |
| 절차별 체크·뒤로 가기 | 판본이 다른 체크가 옮겨가거나 이전 단계에서 상태를 잃음 | 자료와 항목 판본이 맞는 경우만 불러오기. 기기 저장 선택, 지우기, 뒤로 가기. `waymaker-progress.js`, `waymaker-trail.js`, `preparation-app.js` | V | `packet-guidance`, `waymaker-preparation` C/W. 서로 다른 조건·판본·기존 체크·원문 모달·저장 실패 확인 | 이전의 불명확한 체크는 사용자가 다시 확인 |
| 근거 검증·신뢰도·식별자 차단 | 개인정보 또는 확인되지 않은 생성 결과가 요청이나 답변에 남을 위험 | 생성 전 동의·식별자 검사, 기존 근거·법령·안전성 검증 유지, 기본 텍스트 기록 제한. `backend/routers/ask.py`, `backend/services/personal_identifiers.py`, `backend/services/knowledge/privacy.py` | I | `private-input`, 백엔드 회귀 검사와 오프라인 지식 평가. 무동의, 민감 입력, 모델 비활성 검사 | 식별자 탐지만으로 모든 자연어 개인정보를 감지할 수 없음 |

## 국적과 정착

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| New Home `new-home.html` <!-- tool=newhome --> | 질문지와 관련 업무·근거의 관계가 불분명 | 질문 없이도 국적 취득·귀화·회복 관련 10개 자료 그룹과 학습 화면을 열 수 있음. `nationality-view.js`, `new-home.html` | V | `new-home`, `nationality-paths` C/W. 화면 내 이동, 자료 연결, 손상 시 재시도 | 공식 내용에 해당 언어가 없는 경우 제공되는 언어로 원문 표시 |
| 상황별 국적 절차 | 접수와 허가 후 절차를 혼동할 수 있음 | 선택과 이전 답변 수정 시 다음 분기 재평가, 허가 전후 분리, 날짜가 지난 시행 예정 표시 구분. `nationality-view.js` | V | `nationality-paths` C/W. 접수·신청 준비·허가 후 읽음 상태, 8개 선택지 | 신청 여부·결과는 기관에 확인 |
| 국적 경로의 원문과 번역 | 기존 본문이 없는 언어에서 한국어가 길게 이어짐. 작은 화면에서 긴 문구가 다음 버튼을 밀어냄 | 한국어 문구 단위의 선택 언어 자료, 번역 상태와 다시 시도, 원문 함께 읽기, 읽던 위치와 선택 유지. `nationality-guide.js`, `data/i18n/nationality`, `assets/css/new-home.css` | I | `check_nationality_guides.mjs`, `nationality-language` C/W. `nh-111c-chromium.jsonl`, `nh-111c-webkit.jsonl` 320px. 지연·손상·순서 역전, 러시아어 버튼 | 공인 번역·전문가 검수 없음. 공식 메뉴명·판본·법조문은 원문 |
| 국적법 조문 대조 | 과거 기준의 시행 예정 안내와 경로별 확인할 법조문이 따로 있음 | 16개 주제에서 관련 제도와 2026-12-03 시행판 조문을 구분. 동일 출처 파일의 무결성 검사 후 한국어 본문 열람. `data/nationality-act-286415.json`, `nationality-guide.js` | V | `nh-compare-111.txt` 20개 대조, `nationality-language` C/W 표시 대상 17개, 손상·재시도·Web Crypto 미지원 | 이후 개정 여부와 개인별 적용은 공식 기관에 확인. 외부 사이트 응답 불안정 |
| 국적 점검 후 이동 | 로그인 필요 여부나 신청 단계가 다른 목적지 혼동 | 여섯 가지 목적별로 해당 기관의 메뉴, 관할 확인, 준비 공간 또는 문의 경로 우선 표시. `assets/js/pages/new-home-main.js` | I | `nationality-language` C/W 설문값 제외·브라우저 뒤로가기 및 초점, `nh-public111b.jsonl` 외부 응답 | 일부 공식 사이트에서 응답 실패. 본인인증, 실제 신청·처분 확인은 검증하지 않음 |
| 경로별 확인 사항 | 10개 국적 절차에 딸린 주의 항목 22개가 상세 화면에서 빠짐 | 해당할 때 관할기관에 확인하도록 안내. 점수·선택지·서류와 분리. `assets/js/pages/new-home-main.js`, `assets/css/new-home.css` | V | `nationality-paths` C/W에서 원문·서류 개수 대조, `verify110-notes-c.jsonl` 320px, `verify110-notes-w.jsonl` 390px | 개인별 법률 판단은 하지 않음 |
| 학습 진척·관련 자료 | 읽은 항목 수를 실제 준비·심사 단계로 오해 | 열람 여부 직접 표시, 언어 전환 중 유지, 초기화. `nationality-view.js` | V | `nationality-paths` C/W. 처음에는 0개, 표시 변경과 해제 | 현재 화면에서만 유지 |
| 면접 학습 `nationality-interview-hub.html#interview` <!-- tool=interview --> | 긴 질문 목록과 탭 이동 때 작성 중인 답변 손실 | 주제 필터·구간 이동, 질문별 초안 분리, 키보드 탭, 기기 내 점검. `nationality-interview-hub.js`, `interview-copy.js` | V | `interview-practice` C/W. 질문 52개, 8개 주제, 6개 구간과 언어 전환 | 예시·연습 자료로 사용. 실제 면접 출제·합격 보장 없음 |
| 답변별 선택 코칭 | 응답 지연 중 다른 질문에 결과가 붙거나 외부 전송 범위가 불분명 | 선택한 한 답변에만 동의, 식별자 검사·취소·이전 응답 무효화·기기 내 점검 표시. `backend/routers/nationality.py` | I | `interview-practice` C/W, `test_nationality_coach.py`. 동의·오류·빈 응답·늦은 답변 | 실제 외부 코칭 서비스 품질 |
| 면접 자료실 `nationality-interview-hub.html#about`, `nationality-interview-hub.html#laws`, `nationality-interview-hub.html#flow`, `nationality-interview-hub.html#kiip`, `nationality-interview-hub.html#videos`, `nationality-interview-hub.html#waymaker` | 메뉴와 출처 분리, 미디어 실패 복구 부족 | 절차·법령과 원문, 사회통합프로그램, 기존 영상, Waymaker 연결 및 메타데이터 재시도. `nationality-interview-hub.js` | I | `interview-practice` C/W. 15개 절차, 출처 18개, 기존 영상 6개 연결 | 외부 동영상 재생 상태, 최신 기관 공고 |

## 사범처리와 법령·판례

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| Enforcement Intelligence `enforcement.html` · 사실관계 <!-- tool=enforcement --> | 입력과 추출 사실을 혼동할 수 있음 | 식별자 검사와 수정·취소, 명시적 사실 확인 후 진행. `scripts/enforcement-ui.mjs`, `api/enforcement/extract.js`, `enforcement-copy.js` | V | `enforcement-safety` C/W. 빈 입력·사실 수정, 15개 언어 전환, 뒤로 가기, 보조 모듈 누락 및 실패 | 세부 법률 용어와 원문 일부는 한국어 |
| 근거·적용 조건과 한계 | 불확실한 기간·금액을 확정값처럼 표시할 위험 | 규칙 기반 분석, 확인할 사실과 출처, 확인되지 않은 금액 보류. `lib/enforcement-public.js`, `lib/enforcement-fallback.js`, `backend/services/enforcement_service.py` | V | `enforcement-safety` C/W, 로컬 Node 함수·백엔드 검사, 사업장·기간·근거 링크. `ei-webkit-*` 초점 전환 재검사 | 사실과 법률 효과의 최종 확인은 권한 있는 기관이나 전문가에게 요청 |
| 추가 분석과 예측 | 기본 분석과 선택적인 외부 처리의 경계 부족 | 별도 요청으로 분리. 검증 범위 밖의 응답과 늦은 결과 폐기. `api/enforcement/analyze.js`, `api/enforcement/confirm.js`, `lib/enforcement-grounded-ai.js`, `backend/services/enforcement_prediction.py` | I | `enforcement-safety` C/W, `check_enforcement_*`와 `test_enforcement_intelligence.py`. 확정 전 전송 방지 및 실패 | 공급자 연결·실제 처분 정확도는 검증 밖. 심사 결과 예측 보장 없음 |
| 법령 검색 `ai.html#legalSourceSearchRoot` <!-- tool=legal --> | 검색 문구가 주소에 노출되거나 판본 구분이 어려움 | 본문 전송, 고정된 공개 주제만 옛 서버용 대체 요청 허용, 공식 명칭·판본·조문과 페이지 이동. `legal-source-search.js`, `backend/routers/legal.py` | I | `legal-lookup` C/W, `test_legal_source_search_api.py`. 로컬 요청·오류·기관 확인·다음 결과 | 실시간 공식 서버 응답, 외부 원문 서비스 지속성 |
| 판례와 상세 원문 | 다른 사건의 본문을 연결하거나 긴 내용을 한 번에 노출할 위험 | 일치하는 사건 일련번호만 연결하고 발췌·전체 원문을 구분. `legal-source-search.js` | V | `legal-lookup` C/W. 다른 일련번호·빈 결과·오류·취소·잘못된 링크 검사 | 사건의 적용 여부는 확인 필요 |
| 고급 탐색·법률 조사 | 조회와 생성 해설 요청이 혼합됨 | 조회·조사·생성 요청을 구분하고 사용자가 선택한 한 질문에만 동의 적용. `legal-lookup-copy.js`, `waymaker-workspace.js`, `backend/services/legal_research.py` | I | `legal-lookup` C/W. 스트림 중단, JSON 대체·중복 요청 방지, 언어 전환과 인증된 참조만 사용. `law-py4` | 실제 모델·긴 네트워크 장애, 검증되지 않은 법률 번역 |

## 공개 범위와 운영자 화면

| 기능 · 진입 경로 | 개편 전 문제 | 구현 · 주요 파일 | 상태 | 검사와 모바일 결과 | 남은 범위 |
| --- | --- | --- | --- | --- | --- |
| 운영자 지식 관리 `knowledge-studio.html` | 전체 도구나 검색에 운영자 화면이 섞이면 안 됨 | 공개 목록 제외, 토큰과 역할 검사 유지. `discovery.js`와 기존 권한 경계 | V | `knowledge-studio`에서 미설정·잘못된 토큰·저장 금지·출처·차이·감사·키보드 검사 | 운영자 계정으로 운영 자료를 변경하지 않음 |
| 콘텐츠 검토 `content-studio.html` | 관리 작업과 공개 목록의 분리 필요 | 공개 도구에 추가하지 않음. 기존 검토·검증·게시 권한 유지 | V | `content-studio`의 대체 응답으로 HTTPS 근거 검사·권한·비교·게시·복원 경로 회귀 검사 | 실제 게시나 되돌리기 미실행 |
| 독립 PreView `preview.html`, 별도 시제품 | 독립 서비스와 실험 화면은 개편 대상 밖 | 기존 파일과 경로 유지. 새 공개 디렉터리와 연결하지 않음 | N | 기준 검사 `npm run test:preview`에서 격리 관련 기존 실패 2건. [기준 조사](BASELINE.md) | 별도 제품의 격리 정책과 링크는 별도 결정 필요 |
| 동기화·기기 밖 알림·정부 비공개 시스템 | 별도 권한과 인프라 필요 | 계정 없는 사용과 직접 내보내기에 범위 한정 | N | 외부 계정 생성, 문자·푸시 전송, 비공개 시스템 로그인과 실제 신청 미실행 | 향후 별도 결정 사항 |
