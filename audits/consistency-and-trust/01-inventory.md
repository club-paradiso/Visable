# 전체 도구 인벤토리 (2026-12-15)

홈 전체 도구 보기(17개)를 출발점으로, 개별 페이지와 별도 디렉터리까지 포함했다.
상태 표기: 이번 작업에서 직접 실행·수정한 것 / 기존 감사(2026-12-07) 기준 확인 / 미검증.

| 도구 | 진입 경로 | 구현 | 데이터 출처·기준일 | 상태 |
|---|---|---|---|---|
| 신청서 작성 | form-helper.html | assets/js/pages + form-helper.css | 공식 서식 | 기존 감사 확인, 이번엔 공통 토큰만 |
| 주소 도우미 [D] | address-helper.html | assets/js/address-helper.js, address-ocr-core.js | 공식 주소 검색 프록시, OCR 기기 내 처리 | **수정·검증 완료** |
| E-7 취업비자 길잡이 [B] | e7-guide.html | assets/js/e7-guide.js | 법무부 길잡이 2026-12-02 수집 | **수정·검증 완료** |
| 내게 필요한 서류 | immigration-checklists.html | 페이지 스크립트 | 매뉴얼 기반(버전 gap 기록) | 기존 감사 확인 |
| 목적별로 둘러보기 | index #visaManualSection | src/ | 매뉴얼 기반 | 기존 감사 확인 |
| 단기입국 경로 | 모달 open-short-stay | src/features | 사증 안내 | 기존 감사 확인 |
| 방문예약 안내 | 모달 open-hikorea-guide | src/features | HiKorea 민원안내 | 공식 확인(05 문서) |
| 매뉴얼 원문 읽기 | manual.html | manual-reader | 사증 2026-10-19·체류 2026-11-02 표기 | **최신판 gap 기록** |
| 관할 출입국 찾기 | 모달 open-jurisdiction-modal | src/features/jurisdiction-data.js | 2026-07-01 개편 반영 확인 | 확인 완료 |
| 등록 민원대행기관 | 모달 open-agent-finder + agency-directory/ | src/features/finders.js, agency-directory/app.js | 2026-04-30 기관 데이터 | **전남광주 통합 수정** |
| 법무부지정 병원 [C] | 모달 open-med-finder | src/features/finders.js | **2026-11-30 공식 목록 1,125건** | **수정·검증 완료** |
| 직업신고 코드 찾기 [A] | 모달 open-jobcode-modal | src/features/jobcode.js | KSCO8·KSIC11 | **수정·검증 완료** |
| 생활 경로 | index #pathwaySection | src/ | — | 기존 감사 확인 |
| 체류 기한 계산·알림 | #reminderDialog | src/ | — | 기존 감사 확인 |
| 국적·귀화 안내 | new-home.html | 페이지 스크립트 | — | 기존 감사 확인 |
| 출입국 사범처리 예상 | enforcement.html | 페이지 스크립트 | 법령 기준 | 기존 감사 확인 |
| Waymaker | ai.html | waymaker-* | 매뉴얼·법령 근거, 판례 링크 수정(#803) 보존 | 기존 작업 보존 |
| 내 준비 | prepare.html | 페이지 스크립트 | — | 인벤토리 추가 확인 |
| 국적 면접 허브 | nationality-interview-hub.html | 페이지 스크립트 | — | 인벤토리 추가 확인 |
| content-studio / knowledge-studio / preview | 각 html | 내부·미리보기 성격 | — | 공개 도구 아님으로 구분, 공통 CSS 버전만 갱신 |
| agency-directory 포스터·QR | agency-directory/poster.html, qr.html | app.js 공유 | 기관 데이터 | 전남광주 통합이 함께 적용됨 |

개인정보: 주소 도우미 사진은 기기 내 OCR, 검색어만 공식 주소 검색으로 전송. E-7 계산은 브라우저 내 처리 표기 유지. 실제 민원 신청·예약 제출 경로는 없다.
