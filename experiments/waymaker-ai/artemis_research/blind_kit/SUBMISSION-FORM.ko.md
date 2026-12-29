# 제출 JSON 양식

제출물은 두 파일이다. 양식 파일은 `templates/`에 있으며, 예시는 전부
`PLACEHOLDER`로 표시된 가짜다. 실제 문항·정답으로 쓰지 않는다.
두 파일 모두 UTF-8, 저장소 밖 개인 디렉터리에 보관한다.

## 1. 질문 전용 파일 (blind projection)

최상위는 JSON 배열, 원소는 문항 1건이다. 허용 항목은 아래 네 가지뿐이며,
그 밖의 항목(정답, 루브릭, 분야, 메모 등)이 하나라도 있으면 중복 검사 도구가
파일 전체를 거부한다. 이는 `artemis_research.blind.projection`의 입력 스키마와
같다.

| 항목 | 형식 | 제약 |
| --- | --- | --- |
| `submission_id` | 문자열 | `[A-Z0-9_-]{1,64}`, 배치 내 중복 금지. `BLIND-001` 형식 사용 |
| `target_visa_category` | 문자열 | `[A-Z]-[0-9]{1,2}(-[A-Z0-9]{1,3})?` 형식의 체류자격 코드 |
| `question` | 문자열 | 공백 제외 10자 이상 500자 이하. 아래 금지 패턴 참조 |
| `user_context` | 객체 | `{"language": "ko"}`처럼 `language` 한 항목만. 값은 `ko`, `en`, `vi` 중 하나 |

질문 본문 금지 사항 (도구가 거부하거나 표시한다):

- 이메일 주소, URL
- 전화번호·등록번호로 읽히는 긴 숫자열, 외국인등록번호 형식
- 제어 문자, 보이지 않는 서식 문자
- 정답·모범답안·답안 키를 암시하는 표기
- 실제 개인정보 전반 (도구가 못 잡는 것도 포함)

파일 제약: 1MB 이하, JSON 객체 키 중복 금지, 저장소 안 경로 금지.
상황 맥락은 별도 항목으로 넣을 수 없으므로, 필요한 맥락은 개인정보 없이
질문 본문에 녹인다.

프로토콜 문서 §2.1의 맹검 투영은 `metadata`와 증거 자료를 허용하지만,
M019 중복 검사 입력은 그보다 좁은 위 네 항목만 받는다. 분야 같은 메타데이터는
배정 대조표로 따로 관리하고 이 파일에 넣지 않는다.

## 2. 정답 봉인 파일 (sealed key)

최상위는 객체이며 `author_attestation`과 `keys` 두 항목을 둔다.
`keys`의 키는 질문 전용 파일의 `submission_id`와 정확히 일치해야 한다.

| 항목 | 내용 |
| --- | --- |
| `author_attestation` | 작성자 확인서. 아래 항목 참조 |
| `keys.<submission_id>.authoritative_answer_key` | 정답 서술. 채점자가 대조할 수 있게 구체적으로 |
| `keys.<submission_id>.legal_citations` | 근거 목록. 각 원소는 `source`(자료명), `article`(조항 또는 쪽), `checked_on`(확인 날짜) |
| `keys.<submission_id>.rubric_spec.required_facts` | 답변에 반드시 포함될 사실 목록 |
| `keys.<submission_id>.rubric_spec.forbidden_claims` | 답변에 포함되면 안 되는 진술 목록 |
| `keys.<submission_id>.rubric_spec.abstention_expected` | 답변 보류·추가 확인이 정답이면 `true` |
| `keys.<submission_id>.rubric_spec.notes` | 채점 유의사항 |

`author_attestation` 항목은 `author_id`, `full_name`, `organization`,
`license_or_credential`, `independence_confirmed`, `zero_leakage_attested`,
`submission_date`, `signature_digest`이며, 이는
`artemis_bootstrap.independent_benchmark_intake.BenchmarkSubmissionItem`의
확인서 스키마와 같다. 양식 예시의 두 불리언은 `false`로 두었다. 실제 제출 시
작성자가 내용을 확인한 뒤에만 `true`로 바꾼다. 확인서에는 개인정보가 들어가므로
봉인 파일 안에만 두고 저장소에 평문으로 올리지 않는다.

이 파일은 감사관의 공개키로 암호화해 전달한다(`SEALING.ko.md`). 개발팀과
모델 실행자는 평문은 물론 암호문의 복호화 수단도 받지 않는다. 질문 전용 파일에
이 파일의 항목을 섞으면 중복 검사 도구가 거부하므로, 두 파일의 분리는
도구 수준에서도 강제된다.

## 파일명과 버전

- 질문 전용: `blind-projection-<배치식별자>.json`
- 정답 봉인(암호화 전): `sealed-key-<배치식별자>.json`, 암호문은 도구 관례를 따른다.
- 문항을 수정하면 배치식별자를 새로 부여하고, 중복 검사와 해시 기록을 다시 한다.
  이전 배치는 폐기 표시를 남긴다.
