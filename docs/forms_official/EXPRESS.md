# Visable Express 운영 전 점검

공개 예정 경로는 /express.html이다. 기존 Form Helper와 별개이며 한 QR에서 시작한다. 현재 현장 사용 승인을 의미하지 않는다.

## 기기 내 작성

등록증 앞면·뒷면·여권 인적사항면의 기계판독영역(TD3)은 각각 생략할 수 있다. 등록증의 인쇄 상태와 언어에 따라 이름·국적이 인식되지 않을 수 있다. 사용자가 확인한 항목만 서식으로 전달한다. 거소 이전이나 체류지 변경 때 기존 주소를 사용하지 않는다. 수기로 작성한 경우에도 PDF의 성명과 날짜, 주소, 글자 잘림을 확인한다. 촬영 허용 장소에서만 사용한다. 실제 신분증으로 개발 테스트를 하지 않는다.

## 현장 출력

Print-cess 동반 변경이 먼저 필요하다. 실제 프린터의 일회용 QR을 읽은 뒤 전용 화면의 지문 검증과 사용자 확인을 거쳐 PDF를 전달한다. 메시지는 운영 도메인끼리만 허용한다. 다른 스테이징 주소는 허용 목록에 임의로 추가하지 않는다. 인쇄 확인과 민원 접수는 별도다. 전송한 문서와 저장한 PDF는 이 탭의 초기화로 회수할 수 없다.

## 팩스 운영 게이트

기본값은 발송 불가다. 운영 전에 제주청의 지정 수신번호와 발송·수령 절차, 개인정보 및 고유식별정보 처리 근거, 위탁·국외 처리 여부, 수신 문서 방치, 전송 기록 및 백업 삭제, 요금과 한도, 팝빌 발신번호 등록과 IP 허용 설정을 검토한다. 신청서가 Visable 서버와 팝빌을 거친다. 로그·오류 수집기에서 본문과 인증 헤더를 수집하지 않도록 확인한다. 실물 인쇄·수신 테스트는 승인된 시험 환경에서 가상 서류만 사용한다.

서버 환경에 POPBILL_LINK_ID, POPBILL_SECRET, POPBILL_CORP, POPBILL_USER, POPBILL_SENDER 및 전용 Upstash FAX_REDIS_URL, FAX_REDIS_TOKEN이 필요하다. FAX_NOTICE_KO, FAX_NOTICE_EN에는 승인된 고지문을 설정한다. 민원인이 내용을 확인한 뒤 제출하게 한다. 운영 승인 후에만 VISABLE_FAX_APPROVAL을 JEJU-0647415497-APPROVED로 지정한다. 비활성화하려면 승인값을 제거하고 재배포한다. 비밀값은 브라우저, 공개 저장소, 빌드 산출물에 넣지 않는다.

신뢰된 운영 단말에서 node scripts/forms/issue-fax-ticket.mjs 로 3분짜리 일회용 코드를 한 건씩 발급한다. 같은 코드를 포스터에 인쇄하지 않는다. 1쪽 A4 PDF만 접수하며, 수신처는 064-741-5497로 고정한다. Redis에는 코드 해시와 요청 식별자만 저장한다. 접수 여부가 불명확할 때 재발송하지 말고 전송 결과를 조회한다. 상태 조회 기한은 15분이다. 제공업체 보관정책은 별도로 확인한다.

## 점검 명령

- node scripts/forms/check-express.mjs
- node scripts/forms/check-card-scan.cjs
- node scripts/forms/check-session-cleanup.cjs
- npx playwright test tests/e2e/express.spec.mjs
