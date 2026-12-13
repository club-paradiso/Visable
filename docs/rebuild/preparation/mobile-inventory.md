# 모바일 기능 검증표

2026-12-13 · 시작점 `cfb356a` · 검토 브랜치 `codex/easy-start`. [랜딩과 전체 도구](../../../assets/js/civic-search.js), [동작 연결](../../../src/boot.js), [자동완성](../../../assets/js/search-suggest.js), [별도 페이지 목록](../../../vite.config.mjs)을 대조했다. 시작점에서 전체 도구에 17개 항목이 있었고 ‘내 준비’는 별도 진입점이었다. 하위 도구와 직접 진입 URL도 따로 확인했다. 동일 기능의 단축 버튼과 다른 언어판은 하나로 셌다.

표의 **통과**는 기재한 경로로 기능을 실행한 결과다. **부분**은 외부 데이터, 모의 응답, 제공 언어 등 한계가 있는 경우다. [브라우저 검증 폴더](../../../tests/e2e)에서 이름 뒤에 `.spec.mjs`를 붙이면 해당 검사를 찾을 수 있다. **여정**은 [tool-journeys](../../../tests/e2e/tool-journeys.spec.mjs), **탐색**은 [tool-entry](../../../tests/e2e/tool-entry.spec.mjs)를 뜻한다. 전자는 진입 후 사용자 행동을, 후자는 검색 제목과 Enter·자동완성 선택의 목적지를 점검한다. 각 행은 대표 경로다. 실제 사람을 대상으로 한 조사, 전 기기 검증, 행정 기준의 재검토는 포함하지 않는다.

[주요 화면 비교, 실행 방법과 성능](easy/README.md) · [검색과 안내 변경](https://github.com/club-paradiso/Visable/pull/801)

## 입력에서 실행까지

| 기능 | 목적 | 실제 진입 | 미리 알아야 할 것 | 입력 → 출력 | 정상 흐름 | 중요 실패 | 발견 | 조치 | 검증·근거 |
|---|---|---|---|---|---|---|---|---|---|
| 상황 검색 | 안내 찾기 | 홈 검색창 | 키워드 또는 상황 | 문장·코드 → 절차·도구 | 입력 후 선택 또는 Enter | 모호한 표현·무응답 | 도구명과 검색 색인 불일치 | 표시 이름과 목적지 연결, 상황 안내 제공 | 통과 · 탐색, question-understanding |
| 질문에 답하며 찾기 | 검색어 없이 시작 | 홈 안내 또는 검색 결과 | 없음 | 목적 → 다음 행동·확인 방법 | 답변·수정 후 필요한 도구로 이동 | 코드 미상·타인 도움 | 이름이나 분류를 알아야 했음 | 목적부터 물어보고 모름과 미입력 구별 | 통과 · [easy-start](../../../tests/e2e/easy-start.spec.mjs) |
| 목적별로 둘러보기 | 입국 전후 구분 | 전체 도구 → `#civicBrowsePanel` | 입국 전후와 목적 | 선택 → 후보 또는 절차 | 유학 → D-2 발급 서류, 국내 → 연장 안내 | 응답 지연·다시 선택 | 전역 함수 5개가 없어 클릭 오류. 기존 등록 분기는 발급 서류를 호출 | 실제 버튼으로 교체, 입국 후에는 통합 절차 검색 재사용 | 통과 · 여정, landing-boot |
| 생활 경로 8종 | 활동 예시 검색 | 전체 도구 → `#pathwaySection` | 관심 분야 | 예시 → 검색 결과 | 유학 → D-2 | 예시 코드를 확정값으로 오인할 가능성 | 기존 탐색 예시임 | 예시 성격 유지, 자동 유형 선택 없음 | 8개 모두 통과 · 여정 |
| 체류자격별 추가 안내 | 실제 상황 분류 | 자격 검색 결과의 안내 | 상위 분류 또는 세부 정보 | 응답 → 안내와 확인 사항 | 해당 세부 유형과 근거 보기 | 부모·하위 서류 혼합 위험 | 세부 정보가 비어 있을 수 있음 | 조건 선택 흐름을 검사 | 통과 · complex-status-guide, application-form-wording |
| 신청서 작성 | 공식 서식에 입력 | `form-helper.html` | 신청 목적 | 직접 입력 → 검토용 PDF | 서식 선택·수정·미리보기·다운로드 | 미지원 서식·칸 초과 | 자동작성 미지원 자료 존재 | 기존 제외 안내와 출력 경고 유지 | 통과 · form-helper. 관청 제출 없음 |
| 문서에서 주소 가져오기 | 타이핑 줄이기 | 지원 서식의 주소 입력 | 파일과 열기 암호 | 사진·PDF → 후보 → 확인값 | 원본 대조 후 한 값만 반영 | 손상·과대 입력·암호 오류·취소 | 주소 인식만 지원 | 기존 수동 대안과 원본 보존 검증 | 통과 · form-documents, form-heic, form-batch, 아래 PDF 확인 |
| 주소 도우미 | 도로명·영문 주소 확인 | `address-helper.html` | 주소 일부 | 검색어 → 한영 표기 | 후보 선택 | 조회 API 미설정 | 외부 주소 조회 필요 | 미설정 시 수동 안내 유지 | 부분 · address-helper가 `/api/address/search` 응답 모의 |
| E-7 취업비자 길잡이 | 직종별 조건 확인 | `e7-guide.html` | 직무 또는 조건 | 직종·조건 → 확인표 | 직종 찾기·점수·인쇄 | 자료 로드 실패 | 외부 서체 CSS 응답 없음 | 외부 서체 CSS 요청 제거, 기존 서체 대체 경로 사용 | 통과 · e7-guide, 7개 탭 |
| 내게 필요한 서류 | 시나리오별 준비 | `immigration-checklists.html` | 업무, 유형은 확인 시 선택 | 조건 → 체크 항목 | 절차와 조건 선택·체크 | 자료 공백·제한 대상 | 일괄 필수로 오인할 위험 | 공백·제한 시 임의 목록 금지 | 통과 · immigration-checklists, multilingual-checklists |
| 내 준비 | 여러 업무 이어가기 | `prepare.html` | 업무 | 분류·상태·날짜 → 업무별 준비표 | 비교·체크·서식·일정·다시 열기 | 저장 거부·이전 판본 | 업무 전환·복원 혼동 위험 | 사용자 선택 저장, 판본별 재확인 검사 | 통과 · preparation-workspace, preparation-evidence |
| 매뉴얼 원문 읽기 | 근거와 주변 문맥 확인 | `manual.html` | 주제 또는 용어 | 검색어 → 문단 | 판본·절차 전환, 본문 검색 | 근거 위치 없음 | 사증·체류 혼동 위험 | 구분과 원문 복귀 확인 | 통과 · manual-reader, preparation-evidence |
| 오프라인 자료 | 통신 장애 대비 | 내 준비 → 오프라인 | 선택할 공개 자료 | 선택 → 저장 항목 | 내려받기·망 차단·검색·인쇄·삭제 | 부분 실패·오래된 자료 | 외부 조회 불가 | 캐시 선별과 복구 확인 | 통과 · check_preparation_offline, Chromium |

## 방문·일정·추가 지원

| 기능 | 목적 | 실제 진입 | 미리 알아야 할 것 | 입력 → 출력 | 정상 흐름 | 중요 실패 | 발견 | 조치 | 검증·근거 |
|---|---|---|---|---|---|---|---|---|---|
| 단기입국 경로 | 공식 확인 대상 찾기 | `open-short-stay` | 국적·목적 | 나라·일수 → 경로와 주의 | 국가 자동완성·결과·초기화 | 국적 누락 | 정확한 명칭은 자동완성 목록 생략 | 누락 뒤 키보드로 다시 선택하는 검사 | 통과 · 여정 |
| 방문예약 안내 | 예약 목적과 준비 확인 | `open-hikorea-guide` | 방문 목적, 모름 허용 | 선택 답변 → 목적·확인 방법 | 선택·수정·복사·내 준비 | 코드 미상·복사 차단 | 내부값 노출, 이전 자격 부활, 세부코드 축약, 저장과 복사 혼동 | 미확인 유지, 이전 답 수정, 등록된 코드만 준비로, 수동 복사 | 통과 · 여정, check_hikorea_reservation_helper 106개. 예약 미실행 |
| 관할 출입국 찾기 | 관서 찾기 | `open-jurisdiction-modal` | 시·군·구 | 지역 → 관서·근거 링크 | 서울 → 제주로 변경 | 이전 관서 잔류 위험 | 기존 초기화 정상 | 실제 지역 전환 검사 추가 | 통과 · 여정 |
| 등록 민원대행기관 | 공식 공개 목록 찾기 | `open-agent-finder` | 지역이나 이름 | 입력 → 목록·지도 링크 | 조회·닫기·초점 복귀 | 결과 없음 | 검색 범위 넓히기 가능 | 빈 검색 후 제주 재검색 검사 | 통과 · 여정. 외부 지도 미호출 |
| 대행기관 독립 검색 | 지역별 목록 내보내기 | `agency-directory/index.html` | 지역이나 이름 | 입력 → 목록·CSV | 기존 북마크·링크 복사·초기화 | 손상된 과거 검색·공용기기 | 자유 입력을 URL과 영구 저장소에 자동 기록 | 구 링크를 읽고 검색어를 새 링크에서 제외, 최근 검색은 현재 화면에만 유지 | 통과 · 여정. CSV 내용 재확인 |
| 법무부지정 병원 | 기관 찾기 | `open-med-finder` | 지역 또는 기관명 | 입력 → 기관·지도 링크 | 제주 검색·닫기 | 일치 항목 없음 | 별도 전화 확인 필요 | 빈 결과 회복과 초점 확인 | 통과 · 여정. 기관 자격 재검토 미포함 |
| 직업신고 코드 찾기 | 분류 후보 확인 | `open-jobcode-modal` | 실제 하는 일 | 설명 → 직종·산업 후보 | 용접·전산·농업 표현 비교 | 부정어·요청 제한 | 해석 API 의존 구간 존재 | 기존 로컬 분기와 부정 표현 제외 검사 | 부분 · question-understanding, `/api/employment/interpret` 모의 |
| 체류 기한 계산·알림 | 개인 일정 관리 | `reminderSection` | 이용자 입력일 | 날짜 → D-day·ICS | 추가·수정·내보내기·삭제 | 과거 날짜·업무 혼선 | 법정기한과 혼동 가능 | 입력일 표시와 캘린더 내용 검사 | 통과 · ui-consistency, preparation-workspace. 외부 일정 등록 미실행 |
| 국적·귀화 안내 | 관련 경로와 자료 찾기 | `new-home.html` | 관심 업무 | 선택 → 절차·근거 | 유형 선택·준비도·자료 열기 | 적용 시점 오인 | 향후 시행 표시 존재 | 열기·닫기·구분 회귀 | 통과 · new-home |
| 귀화면접 학습 | 예상 문항 연습 | `nationality-interview-hub.html#interview` | 없음 | 검색·추첨 → 문항·설명 | 카드 펼치기 | 일치 항목 없음 | 학습용 예상 질문 | 필터 복구와 코치 링크 검사 | 부분 · 여정. 실제 코치 응답·영상 미검증 |
| 출입국 사범처리 예상 | 사실·근거 분리 | `enforcement.html` | 비식별 사실 | 예시 → 검토·기준 | 추출·확인·분석 | API 장애·잘못된 입력 | 서버가 필요함 | 브라우저에서 실패 후 입력 유지, API는 별도 검사 | 부분 · 여정, test:enforcement. 운영 예측·실사례 미검증 |
| Waymaker | 질문 정리 | `ai.html` | 상황 | 질문 → 근거와 추가 확인 | 초안·동의·질문 | 모델 장애·미확인 상태 | 답변과 기본 안내 구분 필요 | 동의와 요약 검증 검사 | 부분 · waymaker-quick-answer, waymaker-guide. 실제 제공자 미호출 |
| Waymaker 단계 안내 | 절차 준비 | `ai.html?nav=1` | 목적 | 답변 → 절차 묶음 | 정적 안내 후 선택 질문 | 근거 부족 | 공백 시 누락 가능 | 자료 한계·동의 검사 | 통과 · waymaker-navigator. AI 모의 |
| 법령·판례·리서치 | 법적 근거 탐색 | `ai.html#legalSourceSearchRoot` | 주제 | 용어 → 근거 결과 | 법령·판례 탭 전환 | 조회 불가·무결과 | 조회 장애와 빈 결과 구별 | 장애 후 입력 보존 검사 | 부분 · 여정, test:legal-search. 실제 법령 서버 미호출 |

## 범위와 증거

- 27개 기능 단위로 구분했다. 색인에서 대조하는 18개 진입점은 전체 도구 17개와 내 준비다. 개별 질문이나 보조 동작은 해당 기능 행에 포함했다. [검색어 없이 출발](../../../tests/e2e/easy-start.spec.mjs)과 [상위 코드·조건별 범위](../../../tests/e2e/status-scope.spec.mjs), [Waymaker 전송 계약](../../../tests/e2e/waymaker-guide.spec.mjs)을 추가로 검증했다.
- 첫 WebKit CI에서 내 준비 링크를 눌러도 결과에 머무는 실패가 있었다. 안내 자료를 보류해 위치 변화를 재현했다. 로딩 화면과 도구의 배치 변경 후 390px WebKit에서 내 준비, 병원, 자료 지연 중 위치와 키보드 이동을 각 3회 통과했다. 다른 실패는 키보드 검사에서 다음 결과에 특정 분류가 있으리라는 가정이었다. 실제 추가된 첫 코드로 초점이 이동하고 그 코드를 열 수 있는지 검증한다.

- 새 여정 검사 12건을 Chromium 360·390·430·768·1280px에서 직렬 실행해 60건 모두 통과했다. 이후 생활 경로 7건을 추가해 같은 5개 폭에서 최종 95건을 모두 확인했다. 초기 병렬 실행에서 데스크톱 브라우저 중단 1건과 430px 국가 추천 클릭 누락 1건이 있었다. 후자는 추천을 키보드로 골라 초점과 실제 선택값도 검증했다. 별도 430×932px 터치 에뮬레이션에서 스크롤이 멈춘 다음 추천 항목을 탭하고 결과까지 확인한 5회가 모두 통과했다. 기존 목적별 탐색 검사 5개도 390px에서 통과했다. 독일어·일본어·아랍어의 선택지 표시도 포함한다.
- [기존 촬영·서식 시나리오](form-documents.md)를 합성 자료로 다시 실행했다. Chromium 158.0.8127.0, 390×844에서 [잠긴 3쪽 PDF](../../../tests/fixtures/address-scan-locked.pdf)의 일괄 인식 후 3쪽 선택은 F01 연장·주소 변경, F08, F12로 보냈다. [HEIC](../../../tests/fixtures/address-scan.heic)는 F04·F06에 사용했다. 각 주소 끝에 A를 추가하고 확인 후 내려받은 PDF 6개를 PyMuPDF로 다시 열었다. 모두 1쪽, 595×841pt이며 각각 세종대로 209 또는 110과 수정한 A가 있었다. F06은 확인일 글자 크기 경고를 확인 후 진행했다. 실물 인쇄는 하지 않았다.
- 390px Chromium에서 기존 도구 검사 135개 중 133개 통과, 1개 데스크톱 전용 제외, 1개 실패. 제외 건은 1280px에서 new-home 3개 모두 통과했다. E-7 일곱 탭은 전환됐으나 jsDelivr Pretendard 스타일시트가 `net::ERR_EMPTY_RESPONSE`를 반환해 무오류 검사가 실패했다. 외부 스타일시트 의존성을 제거하고 같은 무오류 검사까지 통과했다. 변경 후 390px 통합 회귀 79건도 통과했다.
- 예약 결과의 목적 미상·등록증 있음 조합에서 Chromium의 허용된 테스트 클립보드를 직접 다시 읽어 미확인 문구가 그대로 있고 연장·내부값이 없음을 확인했다. 복사 거부는 별도 모의 검사다. 오프라인 검사에서 공개 캐시 154개, 원문 검색, 준비 인쇄, 삭제 및 복구를 확인했다.
- `content-studio.html`, `knowledge-studio.html`은 운영용 관리 화면이다. `prototype/`은 현재 Vite 사용자 진입점이 아니다. `agency-directory/qr.html`과 `poster.html`은 인쇄물이다. `preview.html`은 별도 공모전용 PreView MVP다. 기존 독립성 검사에서 공통 브랜드와 홈 링크 2개가 충돌한다. 별도 앱을 Visable의 행정 판단 경로로 연결하지 않았다.
- 실제 iPhone·안드로이드 기기, 이용자 관찰, 화면 읽기 소프트웨어, 운영 API 호출, 외부 관서 확인과 예약·신청·제출은 검증 범위 밖이다. 예약 도우미의 고유 안내 문구는 한국어·영어·중국어 외 언어에서 영어 대체 문구가 남는다.

### 재현

```bash
npx playwright test tests/e2e/tool-journeys.spec.mjs --project=mobile-360 --project=mobile-390 --project=mobile-430 --project=tablet-768 --project=desktop-1280 --workers=1
npx playwright test tests/e2e/{address-helper,application-form-wording,complex-status-guide,e7-guide,form-batch,form-documents,form-heic,form-helper,immigration-checklists,landing-utilities,manual-reader,multilingual-checklists,new-home,preparation-evidence,preparation-workspace,question-understanding,ui-consistency,waymaker-navigator,waymaker-quick-answer}.spec.mjs --project=mobile-390 --workers=2
npx playwright test tests/e2e/new-home.spec.mjs --project=desktop-1280
npx playwright test tests/e2e/landing-boot.spec.mjs --grep "purpose|mounted" --project=mobile-390
npm run test:hikorea-reservation-helper
npm run test:legal-search
npm run test:enforcement
CHECK_PREPARATION_PDF=1 node scripts/check_preparation_offline.mjs
```
