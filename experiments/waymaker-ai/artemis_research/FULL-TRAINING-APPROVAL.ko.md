# 본학습 승인 양식 (빈칸 템플릿)

이 문서는 승인 기록이 아니다. 모든 칸은 비어 있으며 어느 칸도 승인된 것처럼 채우지 않는다. 본학습은 소유자가 아래 양식을 직접 채우고 설정 파일에 기록한 뒤에만 검토할 수 있다. 이 양식을 준비한 것만으로 학습을 실행하지 않는다.

근거 코드는 `training/train_contract_lora.py`의 `load_config()`와 `gates()`이며 설정 파일은 `configs/artemis_contract_sft_training.json`이다. `artemis_research.readiness`는 진단 명령일 뿐 승인 장치가 아니다.

## 1. 설정 승인 기록

소유자가 승인할 때 `configs/artemis_contract_sft_training.json`의 `authorisation`에 아래 네 필드를 기록한다. 현재 값은 `owner_approved: false`, `approved_by: null`, `approved_on: null`, `approved_models: []`다.

| 필드 | 채울 값 | 코드가 검사하는 조건 |
|---|---|---|
| `owner_approved` | `____` (승인 시 `true`) | 불리언이어야 한다. `true`인데 아래 세 필드 중 하나라도 비면 `load_config()`가 거부한다 |
| `approved_by` | `____` | 비어 있지 않아야 한다 |
| `approved_on` | `____` (날짜) | 비어 있지 않아야 한다 |
| `approved_models` | `[____]` | 비어 있지 않아야 하며 실행할 모델 키가 포함돼야 한다. 포함되지 않은 모델은 `gates()`가 거부한다 |
| `paid_compute_authorised` | `false` 유지 | `false`가 아니면 `load_config()`가 거부한다. 유료 연산은 이 양식의 범위가 아니며 별도 결정과 코드 변경이 필요하다 |

기록 예시는 형태만 보여주는 빈칸이다.

```json
"authorisation": {
  "owner_approved": ____,
  "approved_by": "____",
  "approved_on": "____",
  "approved_models": ["____"],
  "paid_compute_authorised": false
}
```

주의할 점은 세 가지다.

- smoke 승인은 본학습 승인이 아니다. 기존 `smoke_approvals`는 무료 T4에서 최대 20단계의 공학 smoke까지만 다룬다.
- 실행 번호가 `smoke-`로 시작하지 않는 실행이 본학습 경로다. 별도 설정 파일을 써도 `authorisation`이 기본 설정과 다르면 거부된다.
- 승인 기록만으로 나머지 readiness finding이 해소되지 않는다. 아래 체크리스트를 함께 확인한다.

## 2. 승인 범위 기록 (코드가 강제하지 않는 칸)

아래 칸은 코드가 검사하지 않지만 승인 범위를 나중에 대조할 수 있게 소유자가 함께 적는다.

| 항목 | 기록 |
|---|---|
| 실행 번호(run id) | `____` |
| 모델 키 | `____` |
| 데이터셋 | `____` (격리 자료 418건을 쓰려면 아래 `target_reuse_unresolved` 해소 근거를 함께 적는다) |
| 단계 수 또는 에폭 | `____` |
| 연산 환경과 비용 상한 | `____` (무료 환경인지, 세션 중단 시 재개 경로 포함) |
| 평가 계획 | `____` (개발 평가와 독립 평가를 구분해 적는다) |
| 승인 유효 기간 | `____` |
| 중단 조건 | `____` |

## 3. readiness 잔여 조건 체크리스트

2026-12-23에 `python -m artemis_research.readiness`를 실행한 결과 finding은 7종이며 종료 코드는 2다. 본학습 승인 전에 각 항목의 상태를 확인하고 해소 증거를 적는다. 해소되지 않은 항목을 안고 가려면 그 결정을 명시적으로 기록한다.

- [ ] `full_training_refused` — 위 1절의 승인 기록이 설정에 들어갔다. 현재는 승인 없음.
- [ ] `target_reuse_unresolved` — 격리 자료 418건의 채널과 날짜 증빙 및 적용 약관에 대한 판단이 있다. 현재는 증빙이 없어 격리를 유지한다. 재작성이나 번역으로 우회하지 않는다.
- [ ] `repeat_runtime_mismatch` — 고정 런타임과 일치하는 환경의 외부 반복 export 기록이 있거나 같은 환경에서 로컬 사전검사가 일치한다. 현재 이 VM은 Python과 라이브러리 및 GPU가 고정값과 다르다.
- [ ] `archive_bytes_unverified` — 맥 보관 tar 4종의 크기와 SHA-256을 대조했다. 확인은 [check_mac_weights.py](check_mac_weights.py)를 맥에서 읽기 전용으로 실행해 결과 파일을 회신하는 방식으로 한다. 현재 Drive와 VM에는 실물이 없고 맥 접근도 불가해 미확인이다.
- [ ] `seed42_pair_missing` — M015 seed42와 M016 seed42 쌍의 검증된 반복 export가 있다. 격리 해소가 선행 조건이라 아직 실행할 수 없다.
- [ ] `grounding_decline` — seed13 근거 순변화는 -3이다. 현재 판정 근거는 동결된 seed13 쌍이며 검증된 seed42 반복이 확보되면 그 쌍으로 판정하는 사전 등록 규칙이 코드에 있다. 기준 자체는 바꾸지 않았고 seed13 기록도 지우지 않는다.
- [ ] `independent_evaluation_unverified` — 독립 작성자 문항과 봉인된 정답 및 격리 검증 기록이 있다. 현재는 작성자 키트만 준비됐고 작성자와 검수자 및 감사관 섭외가 남았다.

`critical_failure`는 현재 finding에 없다. 위 항목 중 어느 것도 이 양식 작성으로 해소되지 않는다.

## 4. 서명란

| 구분 | 기록 |
|---|---|
| 승인자 | `____` |
| 승인일 | `____` |
| 해소되지 않은 채 안고 가는 finding | `____` (없으면 "없음"이라고 적는다) |
| 비고 | `____` |
