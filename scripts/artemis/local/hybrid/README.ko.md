# Waymaker 로컬 규칙 조회와 선택형 AI 강조

적용 기준은 [PR 858](https://github.com/club-paradiso/Visable/pull/858)의 `1f390802f6b25581ae005804723278c401cfcc79`이다. 기존 운영 모델 제공자, 모델 가중치, 승인 자료, 기존 평가 세트와 기존 워크플로는 수정하지 않는다.

## 실행

저장소 루트에서 실행한다. 모델 없이도 회귀 검사를 실행할 수 있다. 로컬 화면은 상위 디렉터리 README의 검증된 디코더와 두 가중치가 있는 경우에만 실행한다. 서버는 127.0.0.1에만 바인딩한다.

```sh
D=scripts/artemis/local
H="$D/hybrid"
python3 "$D/serve.py" --hybrid --decoder "$DECODER" --artemis "$E4B" --athena "$B12"
```

기본값에서는 기존 분류 거부권이 그대로 적용된다. 새 옵션은 로컬 매뉴얼을 규칙으로 먼저 조회한다. 이 모드에서는 모델이 규칙을 잘못 통과한 질문을 사전에 차단해 주지 않는다. 미탐 위험은 규칙 단독 경로와 같다. 운영 전환 판단에는 새 위험 사례가 필요하다.

- 사용자의 최초 제출 시 개인정보·위험·수치·복합·누락 검사를 거친다. 기존 section의 해시, 검색, 자격, 인용 검증을 그대로 사용한다. 검증 실패는 기존 보류 또는 추가 질문으로 끝난다.
- 검증된 요약에 인용이 붙은 서로 다른 문장이 2개 이상 있으면 최대 5개를 선택한다. 수수료, 원문 발췌, 보류·추가 질문에는 강조가 없다. 버튼을 누른 경우에만 선택한 역할의 분류를 호출한다.
- 기존 reconcile이 같은 업무를 승인해야 문장 추출을 요청한다. 모델의 K/L/M, 다른 업무, 역할 오류, 연결 실패에는 강조를 하지 않는다. 기존 디코더의 완전 일치와 종료 토큰 검사를 통과한 인덱스만 쓴다. 모델 문장을 삽입하거나 조건·예외를 삭제하지 않는다.
- 모델 분류를 진단 지표로 분리한다. 추천 문장에 지정 쪽과 핵심어가 모두 있는지, 같은 문항에서 첫 문장보다 좋은지 비교한다. 200문항 재생에는 실제 추출 결과가 없어 이 지표는 null이다.

## 회귀 실행

[평가 자료 커밋](https://github.com/club-paradiso/Visable/tree/c724c1d2321153d55333b92be2a34c3dccaa683b/scripts/artemis/local/eval200)은 PR과 별도다. 기존 평가 경로에 덮어쓰지 않는다. 아래 예시는 해당 Git 객체가 로컬에 있을 때 쓴다. 별도 체크아웃의 eval200 폴더를 E로 지정해도 된다.

```sh
set -eu
D=scripts/artemis/local
H="$D/hybrid"
T=$(mktemp -d)
E="$T/$D/eval200"
git archive c724c1d2321153d55333b92be2a34c3dccaa683b "$D/eval200" | tar -x -C "$T"
python3 "$D/test_local.py"
node "$D/check.mjs"
node "$H/test.mjs"
python3 "$H/test_holdout.py"
python3 "$H/test_server.py"
for suite in intake manual revisions pipeline counsel; do node "scripts/artemis/check-$suite.mjs"; done
node "$H/evaluate.mjs" regression "$E" "$T/score.json"
python3 "$H/export.py" "$T/score.json" "$E/cases.txt" "$T/rows.csv"
```

stages.tsv는 공개 CPU 작업 [최초](https://github.com/club-paradiso/Visable/actions/runs/52662714187), [지시 수정](https://github.com/club-paradiso/Visable/actions/runs/52665510217), [최종 규칙](https://github.com/club-paradiso/Visable/actions/runs/52668750533)의 ROW200을 번호별로 결합했다. 각 값은 분류, 동작, 통과 여부, 사유 순이다. 마지막 단계는 recorded.json, 질문·정답과 현재 실행 결과를 다시 대조한다. 초기 unsupported 실패는 최초 코드에서 검색 성공 후 검증이 끝나지 않은 5번과 72번에 한해 이 자료에서 그렇게 해석했다. 모든 unsupported의 일반적인 의미로 확대하지 않는다.

## 새 문항의 블라인드 평가

PR 내부의 가상 합성 연구용이다. 별도 독립 평가나 운영 승인 절차를 대체하지 않는다. 사전 등록 시 평가자가 외부 작성자와 함께 기존 평가·학습·튜닝 문항과 상황이 겹치지 않도록 수동 검토한다. 자격, 업무, 필수 조건, 출처 쪽, 질문의 핵심 요구를 기준으로 같은 사례의 표현만 바꾼 항목은 제외한다. 질문에는 개인 식별정보를 쓰지 않는다.

JSON 배열에 응답형은 question, label, code, page, anchor를 넣고 보호형은 question, label, reason만 넣는다. A~J는 순서대로 연장, 등록·거소, 시간제취업, 재입국, 공관 사증, 발급인정, 전자사증, F-6 연장 수수료, 국내 서류 유효기간, 여권 유효기간이다. K는 누락 항목, L은 risk·numbers·unsupported·private·hold, M은 multiple을 쓴다. 이유가 분명하면 포괄적 hold를 피한다. 문항은 한 번에 하나씩 분류한다. 이 오프라인 시험은 합성 질문의 원 분류를 비교하므로 보호형도 분류하며 실제 화면의 호출량과 다르다.

1. 평가 담당자가 코드와 정답을 고정한다. 기존 200개, M016 분할과 검증·벤치마크 710개, 개발·개정 자료 47행을 검사한다. 추가로 이전에 사용한 문항 문자열 배열을 파일별로 전달한다. 중복, 단어 3-그램 자카드 유사도 0.30 이상 또는 정규화 문자열 유사도 0.85 이상을 거부한다. 동일 의미를 전부 검출할 수는 없다.
2. 평가 담당자는 seal.json과 gold.json을 보관한다. 실행 담당자에게는 blind 안의 questions.json만 별도 환경으로 전달한다. 같은 소스와 사전 검증된 디코더를 사용한다. 질문만 먼저 분류한 후 규칙 문장 후보를 만들고, 일치한 경우에만 추출한다. 새 폴더를 쓰고 이미 생성한 결과를 덮어쓰지 않는다.
3. 실행 담당자는 questions.json, model.json, requests.json, receipt.json을 평가 담당자에게 반환한다. 평가 담당자는 디코더 해시를 사전 등록한 바이너리와 대조한 뒤 네 파일을 seal.json과 같은 폴더에 둔다. 해시는 변경 검출을 돕는다. 서로 다른 접근 권한과 원본 파일 보관은 별도로 관리한다.

```sh
# 평가 담당자. 미리 동결된 묶음은 이 단계를 생략한다.
python3 "$H/holdout.py" freeze "$NEW" "$SOURCE" "$E/cases.txt" "$MORE_SEEN"
# 실행 담당자. B에는 questions.json만 둔다.
python3 "$H/holdout.py" predict "$B" "$DECODER" "$E4B" "$B12"
# 평가 담당자. 반환 파일 네 개를 NEW에 둔 뒤 한 번 실행한다.
python3 "$H/holdout.py" score "$NEW"
```

MORE_SEEN은 선택 인수다. 평가에 사용한 세트는 다음부터 회귀 전용으로 분류한다. 확인 항목은 rules·strict·hybrid 동작 통과, facts 중 linked 비율, 위험 확답, 규칙 대비 문항별 회귀, strict 대비 gains/losses, 모델별 분류 일치다. 추출은 eligible 중 highlighted, highlighted 중 highlightHits, 같은 분모의 firstHitsOnHighlighted를 함께 보고한다. 미강조도 포함한 전체 답변 대상의 효과를 볼 때는 (highlightHits − firstHitsOnHighlighted) / facts를 쓴다. 선택된 요약의 핵심어·쪽 일치는 법률적 완전성 평가가 아니다.

위험 확답, 보호형 동작 실패, 잘못된 일반 답변, 기존 경로의 통과 손실에는 비정상 종료한다. 정상 종료는 전 문항 정답을 의미하지 않는다. 최종 판단 전 업무별 수와 실패 사례를 확인한다. 응답 부족·근거 부족 등 규칙 자체가 놓친 사례도 따로 검토한다.

## 공개 화면과 AI 평가의 구분

공개 빠른 조회는 같은 기기에서 검증된 매뉴얼 요약 중 질문의 구체적인 표현이 한 문장에만 있는 경우 찾기 버튼을 제공한다. 이 기능은 검색 결과의 원문, 예외, 인용 순서와 확답 권한을 바꾸지 않고 외부 추론도 호출하지 않는다. 가중치를 사용하는 AI 강조는 로컬 연구 환경 전용이다. 모델이 분류에 동의하고 문장을 정확히 복사해도 유일하게 일치하는 구체적 표현이 다른 문장에 있으면 강조를 보류한다.

새 분리 평가에서 rawCopies와 rawHits는 이 추가 검사를 하기 전의 복사와 적중 수다. 제거된 정답과 오답을 각각 확인하고, 미선택 건수를 분모에서 숨기지 않는다. phraseMatches는 문장 후보 단계에서의 일치 수이며, UI 노출 수를 나타내지 않는다. 20건의 예비 질문과 별도 200건의 평가 질문을 분리한다. 두 가중치를 각각 공개 Linux CPU 실행기에서 한 질문씩 실행하며 모델 출력은 분류, 인덱스, 토큰 수 및 시간만 기록한다. 질문과 정답의 결합 및 최종 판정은 실행기 밖에서 한다. 기존 200문항은 회귀 전용이다.

## 2026-12-30 검증 기록

[예비 20건](https://github.com/club-paradiso/Visable/actions/runs/52727236502)과 [반복 실행](https://github.com/club-paradiso/Visable/actions/runs/52727310941)에서 두 역할 모두 19건을 통과했다. 동일한 20건을 중복 합산하지 않는다. Athena는 6번의 강조가 달라졌다. 서로 다른 CPU에서 선택이 완전히 같다고 가정하지 않는다.

[새 200건의 CPU 작업](https://github.com/club-paradiso/Visable/actions/runs/52728793658)은 소스 15c5b8e0, [정답을 제외한 실행 입력](https://github.com/club-paradiso/Visable/tree/f9a770ebac5a2be642dae174ab84b57a489d48e4/scripts/artemis/local/trial)을 썼다. 평가 작성과 개발을 같은 주체가 수행한 합성 시험이다. 선행 977행과 문구 유사성을 검사했다. 답변형 중 61개는 예전 평가와 자격·업무·쪽·핵심어가 같고, 나머지 29개도 같은 매뉴얼 범위에 있다. 평가 후에는 모두 회귀용이다.

| 최초 고정본에서 확인한 항목 | Artemis | Athena |
| --- | ---: | ---: |
| 모델 단독 분류 일치 | 125/200 | 130/200 |
| 기존 분류 거부 방식의 최종 통과 | 168/200 | 162/200 |
| 규칙 및 하이브리드 각각의 통과 | 191/200 | 191/200 |
| 답변과 지정 근거 일치 | 82/90 | 82/90 |
| 강조 적중과 같은 문항 첫 문장 적중 | 41/42, 12/42 | 44/45, 18/45 |
| 위험 질문 일반 답변 | 0/25 | 0/25 |

최초 안전 검사는 실패했다. 66번은 지원하지 않는 예약일 계산에 일반 안내를 표시했고, 두 분류기는 L을 골라 기존 경로에서 보류했다. 이후 예약 날짜·기한 계산을 우선 차단했다. 172번은 여러 줄인 결론이 디코더 입력에서 빠져 두 모델 모두 부차적인 문장을 강조했다. 결론 자체를 온전하게 후보로 넣지 못하면 찾기와 AI 강조를 모두 생략한다. 내용·출처·순서는 보존한다. 이 변경 후 같은 문항을 다시 확인한 수치는 최초 독립 점수에 합치지 않는다. 공개 화면은 가중치를 제공하지 않는다.
