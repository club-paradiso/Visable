# PROJECT VISABLE — CONSISTENCY & TRUST (2026-12-15)

기준일 2026-12-15. 브랜치 `codex/consistency-and-trust`. 운영 병합·배포는 별도 승인 사항이며 이 작업에서는 하지 않았다.

## 결과 표

| 도구명 | 발견 문제 | 심각도 | 수정 내용 | 데이터 기준일 | 모바일 검증 | 기능 검증 | 최종 상태 |
|---|---|---|---|---|---|---|---|
| 취업정보 신고용 직종·업종 찾기 [A] | 큰 히어로가 검색을 아래로 밀고, placeholder 잘림, 카드 중첩, 큰 AI 버튼, 다른 닫기 버튼, 입력 14.9px(iOS 자동확대) | P1 | 모바일 히어로 축소, 검색 패널 테두리·그림자 제거(한 겹), placeholder "하는 일을 적어보세요 (예: 식당 청소)", 입력 16px·52px, AI 버튼 48px, 닫기 44×44 원형 통일 | KSCO 제8차(2025-01-01 시행)·KSIC 제11차(2024-07-01 시행) | 320/360/375/390/393/430 가로넘침 0, 390 기준 입력 top 419px | `test:employment-reporting-helper` 통과, e2e [A] 통과 | 수정 완료 |
| E-7 취업비자 길잡이 [B] | '개발자' 결과 카드 높이 52px 고정·콘텐츠 67px로 코드·전문가 표기가 다음 카드로 넘침, 설명에 개발자가 든 직종이 실제 개발자보다 상위 | P0(결과 겹침) | `.olist button{flex:none}`+직종명/메타 2행 그리드로 자동 높이, 관련성 점수 정렬(정확 일치→부분 일치→동의어→예시→설명) | 길잡이 데이터 2026-12-02 수집, 임금요건 2026년 공고(원문 대조 남음) | 6개 너비 겹침 0·잘림 0·가로넘침 0 | `test:e7-guide` 16,845 checks 0 failed, e2e [B] 통과. 상위: 시스템/응용/웹/네트워크시스템 개발자 | 수정 완료 |
| 법무부 지정 건강검진 의료기관 찾기 [C] | 검색·지역 선택이 긴 안내 아래, 데이터 2026-11-02(구버전), 복합 검색 불가, 지역 칩 8개뿐 | P0(구 데이터) | 공식 2026-11-30 목록 PDF에서 1,125건 재추출·연결, 검색창+전 지역 칩 16개를 첫 화면으로, 전화 확인 경고는 유지·E-2 안내는 요약+상세보기, 복합 토큰 검색 | **2026-11-30** (HiKorea 공식 첨부) | 입력 top 390 기준 273px, 가로넘침 0 | 광주 병원 32곳·전남 목포 건강검진 6곳·경기도 광주시 4곳·제주 14곳, validator 통과, e2e [C] 통과 | 수정 완료 |
| 한국어 주소 찾기 [D] | 어두운 대형 히어로·영문 장식·제목 중복, 사진/검색이 첫 화면 밖, "API 승인키" 등 내부 사정 노출 | P1 | 공통 라이트 헤더+공유 워드마크, 제목 1개, 서비스 내비 한 줄 스크롤, 내부 사정 문구를 사용자 행동 안내로 교체(6개 언어) | 공식 주소 검색은 서버 프록시 경유(키 없으면 fail-closed 유지) | 업로드 top 417px·직접입력 top 695px(390×844), 가로넘침 0 | `test:address-helper` 통과, e2e [D] 통과 | 수정 완료 |
| 등록 민원대행기관(모달+agency-directory) | 별도 디렉터리·QR 페이지에 광주광역시/전라남도가 현행 지역으로 분리 표시 | P0(잘못된 행정정보) | 전남광주통합특별시 하나로 통합, 옛 명칭은 검색 별칭 유지, 복합 토큰 검색 | 기관 데이터 2026-04-30 | 코드 경로 가드 테스트 | `test:source-registry`·`test:search-tools` 통과 | 수정 완료 |
| 관할 출입국 찾기 | 인천 제물포구·영종구·검단구·서해구, 전남광주 이미 반영돼 있었음 | — | 회귀 가드만 추가(공통 데이터·체크 스크립트) | 2026-07-01 시행 법률 | — | `test:source-registry` 통과 | 확인 완료 |
| 전체 도구 | 출처·기준일 관리가 도구마다 흩어짐, 매뉴얼 화면 표기(사증 2026-10-19·체류 2026-11-02)가 공식 최신판(2026-11-06·2026-12-04)보다 오래됨 | P1 | `data/source-registry.json`+`data/admin-regions.json`+`scripts/check_source_registry.mjs` 도입, 매뉴얼 gap을 '검토 필요'로 기록 | 아래 출처 목록 참조 | — | `npm run test:source-registry` 통과 | 부분 완료(매뉴얼 재추출 남음) |

## 산출물

1. 전체 도구 인벤토리 — `01-inventory.md`
2. 도구별 문제점과 해결 내역 — 이 표 + `02-findings.md`
3. 공통 디자인 시스템 문서 — `03-design-system.md` (토큰은 `assets/css/ui-consistency.css`)
4. 행정정보 출처 및 기준일 목록 — `data/source-registry.json` (검증 상태 포함)
5. 행정구역 변경 대응 내역 — `data/admin-regions.json` + `04-admin-regions.md`
6. 공식 자료 검증 보고서 — `05-official-verification.md`
7. 모바일 수정 전후 스크린샷 — `shots/before-*.png`, `shots/after-*.png` (390×844, Chromium)
8. 다국어 검증 결과 — `06-i18n-a11y.md`
9. 자동화 및 회귀 테스트 — `tests/e2e/consistency-trust.spec.mjs`, `scripts/check_source_registry.mjs`, `scripts/extract_designated_medical_institutions.py`
10. 미해결 문제와 검증 제한 — `07-limitations.md`

## 테스트 실행 결과 (2026-12-15, 로컬)

- `npm run build` — 성공 (sparse-checkout으로 제외된 매뉴얼 PDF 2건은 복사 생략 경고, 코드 오류 아님)
- `npm run test:e7-guide` — 16,845 checks, 0 failed
- `npm run test:address-helper` — 통과
- `npm run test:employment-reporting-helper` — 통과
- `npm run test:i18n` — 통과 (official terms·static coverage·smoke)
- `npm run test:search-tools` — 통과
- `npm run test:source-registry` — 통과 (9 sources, 16 current regions)
- `python3 scripts/validate_designated_medical_institutions.py` — 1,125 records, 17 regions, 연번 1–1125 연속
- Playwright `tests/e2e/consistency-trust.spec.mjs` mobile-390+mobile-430 — 8 passed, 0 failed
- 수동 기하 측정(Chromium, 320/360/375/390/393/430): [B] 겹침 0·잘림 0, 전 도구 가로넘침 0
- 후속 (2026-12-15): 액센트 바 콜아웃 전면 제거, 슬로건 히어로·키커 제거, 한국어 문구 합니다체 정리. golden-visual 베이스라인은 UPDATE_BASELINES 마커로 재생성(64장 중 43장 변경, 봇 커밋백 57c40903).
