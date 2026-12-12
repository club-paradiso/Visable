# 준비 목록의 근거와 검토 절차

체류기간 연장과 외국인등록의 비교 범위는 D-1, D-2와 D-2-1~8, E-7과 E-7-1~4, F-3과 F-3-1이다. 상위 자격 공통 목록을 보여주며 전환 가능성은 판단하지 않는다. 실제 대상과 추가·면제 서류는 관할 관서 확인이 필요하다. 체류지 변경은 등록외국인의 신고와 접수처별 서식을 확인하는 조건부 항목만 제공한다. 법령 본문 재검토가 남아 있으며 법정 기한을 계산하지 않는다. F-4는 일반 체류지 변경 목록을 적용하지 않는다.

체류 매뉴얼 PDF의 기준 판본은 2026-11-02, 판본 검토 기록은 2026-11-03이다. 매뉴얼 시행일은 미확인이다. 목록은 PDF 33–34, 43–45, 228, 230, 433쪽을 확인하고 기존 안내의 서류 식별자와 명칭을 가져온 편집 자료다. 판본 승인과 개별 요건 검토는 범위가 다르다. 영어 안내는 참고 번역이다. 2026-12-04 읽기용 원문은 검토 중이다. 해당 판본의 F-4 등록 문구 두 건은 확인 안내로만 노출한다. D-2 시간제취업 변경은 연장이나 등록에 반영하지 않는다.

## 운영 점검

저장소 루트에서 다음 명령을 실행한다.

```sh
python3 scripts/preparation_evidence.py
python3 scripts/check_source_updates.py --local-only --json > /tmp/local-source-check.json
python3 scripts/preparation_evidence.py --monitor /tmp/local-source-check.json
python3 scripts/preparation_evidence.py --candidate data/manual-corpus/stay_manual_2026_11_02_pdf.json
python3 -m unittest scripts.tests.test_preparation_evidence
node scripts/check_preparation_evidence.mjs
npx playwright test tests/e2e/preparation-evidence.spec.mjs
```

후보 파일은 공개 체류 매뉴얼 PDF의 쪽별 JSON 전체를 넣는다. 마지막 비교 예시는 동일 판본이므로 차이가 없다. 이전 쪽 번호와의 단순 대조인 만큼 페이지 이동 시 검토 범위가 넓어질 수 있다. 차이 보고서는 변경된 쪽마다 앞 60줄을 보여주며 잘린 여부와 영향 후보를 표시한다. 비교할 해시가 없는 파일은 별도로 표시한다. 이번 로컬 검사에서는 2026-10-19 HWP 텍스트 두 건에 기준 해시가 없었다. 원격 조회는 포함하지 않았다.

새 판본은 기존 승인 절차를 거쳐야 한다. 담당자가 원본, 변경 구간, 조건, 예외, 법령 근거를 검토한 뒤 공개 자료의 판본·체크섬과 scripts/preparation_evidence.py의 범위·쪽·조건을 함께 갱신한다. 그 뒤에만 --build 옵션으로 파생본을 재생성한다. 자료 감지·비교 명령은 배포 자료를 바꾸지 않는다. 개별 항목의 재확인은 안정된 식별자, 한국어 명칭·조건, 대체서류 및 적용 구분의 해시를 따른다. 판본 날짜나 번역만 바뀌면 기존 체크를 유지한다.

## 서버 성능

기준 2d3a10c, 변경 206fa4a. 저장소 루트에서 python3 experiments/preparation-packets/bench.py를 실행한다. Linux CPython의 동일한 4개 자격 묶음에 대해 모듈 캐시 초기화 8회, 재사용 100회를 측정했다. 원시값은 같은 폴더의 baseline.json과 indexed.json에 있다. 전체 중앙값은 초기화 31.25→30.45ms, 재사용 1.62→1.00ms였다. 첫 요청은 JSON 읽기가 대부분이었고, 반복 요청에서 자격별 조회와 문구 판별 비용을 줄였다. 직렬화 결과 SHA-256은 일치한다. DB·네트워크·모델 호출이 없는 경로이며 운영 지연 시간은 측정하지 않았다.
