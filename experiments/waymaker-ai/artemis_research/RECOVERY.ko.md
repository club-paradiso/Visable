# Artemis 복원과 검증 기록

2026-12-22 · 기준 main 1cea6922, 인수한 PR #848 dea4e0c8. 명령은 별도 표시가 없으면 experiments/waymaker-ai에서 실행한다. 개인 보관소와 출력 경로는 저장소 외부에 둔다. 비용이 드는 인프라, 실전화, 운영 서비스는 사용하지 않았다.

## M017 · 복원

원본을 보관한 것으로 기록된 경로는 `~/dev/artemis-weights/gemma4_e4b/<run>/<run>.tar`다. 아래 네 건은 **기록 검증** 상태다. 연결된 저장공간에서 정확한 아카이브를 확인하지 못했다. 각 파일은 145,633,280바이트이며 기반 모델은 포함하지 않는다.

| run | 마지막 중간 저장 | 검증 손실 기록 |
|---|---|---|
| smoke-m014-gemma4-20 | step-15 | 0.328649 |
| smoke-m015-gemma4-20 | step-15 | 0.303188 |
| smoke-m015-seed42-gemma4-20 | step-15 | 0.297252 |
| smoke-m016-gemma4-20 | step-15 | 0.280323 |

`adapter/adapter_model.safetensors`는 36,346,288바이트, `checkpoints/step-15/adapter_state.pt`는 36,406,723바이트다. 같은 폴더의 `trainer_state.pt`는 72,848,843 또는 72,848,907바이트로 기록됐다. 학습 종료 기록은 20단계다. 공개 명세로 옵티마이저 역직렬화나 모델 재로딩 성공을 판정할 수 없다.

```sh
python -m artemis_research.preservation
python artemis_bootstrap/build_mission014_manifest.py --check
python -m artemis_research.restore  # 4개 tar, 내부 9개 파일별 크기·해시, 기반 리비전
python -m artemis_research.restore --key m016 --tar "$PRIVATE_TAR" --new-root "$NEW_PRIVATE_ROOT"
```

맥 실물 확인은 [check_mac_weights.py](check_mac_weights.py)를 맥에서 읽기 전용으로 실행해 tar 4종의 존재와 크기 및 SHA-256을 매니페스트와 대조하고 결과 파일을 회신한다.

복원기는 공개 저장소에 고정된 명세로 사본을 검증한다. 기존 대상, 원본 링크, 크기·해시 불일치를 거부하며 새 루트에만 쓴다. 임의의 출처가 붙인 명세를 받아들이지 않는다. 시험용 가짜 파일로 복원·변조·재실행 거부를 확인했다.

## M017-B · 기존 데이터 격리

`python -m artemis_research.review --quarantine`은 원문 없이 학습 418건의 출처와 해시를 개별 출력한다. 초기 합성 참조 답안 304건의 공급자는 미확인이다. M015의 작성자 명시 60건과 M016의 동일 작성자 간접 근거 54건은 증거 강도가 다르다. 작성 서비스·계정·계약과 당시 유효 약관은 소스 코드만으로 알 수 없다.

2026-12-22에 [Claude Code 공식 안내](https://code.claude.com/docs/en/legal-and-compliance), [소비자 약관](https://www.anthropic.com/legal/consumer-terms), [상업 약관](https://www.anthropic.com/legal/commercial-terms)을 읽었다. 공개 페이지의 표시 시행일은 각각 소비자 2025-10-08, 상업 2025-06-17이다. Free·Pro·Max·Ultra와 Team·Enterprise·API는 적용 경로가 다르다. Bedrock 등 제3자 경로에서는 기존 상업 계약과 별도 합의를 대조해야 한다. 소비자 약관의 서비스 이용 제한과 상업 약관의 경쟁 제품·서비스 개발 및 경쟁 모델 훈련 제한을 확인했다. 출력물 권리 조항만으로 특정 사용이 허용된다고 판단할 수 없다. 당시 계약, 서비스 경로, 생성 일자 및 적용 범위가 확인되기 전에는 재학습에 투입하지 않는다. 이 기록은 법률 판단이나 승인서가 아니다.

## M018 · 검증 가능한 재개

`python -m artemis_research.repeat`으로 20단계, seed 42, NF4 FP16 이중 양자화, rank 16, alpha 32, dropout 0.05, 학습률 0.0002, 배치 1, 누적 8을 M015 seed 42와 대조했다. 기본 저장 주기는 20이며 실험 명령에서는 5로 지정한다. 기존 M016 학습 418건은 재사용 미확인으로 반복 실행하지 않았다. 중단 후 재개한 결과는 기존 무중단 반복 검사에 넣지 않는다.

[Gemma 4 E4B IT](https://huggingface.co/google/gemma-4-E4B-it) 모델 카드에 Apache-2.0이 명시돼 있다. 고정 리비전은 ee0ef6023621cff504d758262d4e04895a5af4a2다. [Colab 노트북](free_t4.ipynb)은 이 PR의 학습기 커밋 76654a2를 사용한다. Colab의 과금 여부는 T4 이름으로 판별할 수 없으므로 무료 계정 확인이 필요하다. 노트북 실행 전 Drive가 비공개인지 확인한다. Drive를 사용하지 않으면 삭제된 세션의 파일은 복원할 수 없다.

```sh
python training/clean_pilot.py
python -m artemis_research.pilot
# 노트북이 구성한 무료 T4에서만 실행
python -m artemis_research.pilot --free-t4-confirmed --private-root "$PRIVATE_ROOT"
```

별도 실행 ID는 smoke-clean-desk-v1-seed42다. 이전 체크포인트가 있으면 해시·시드·레시피·남은 표본 순서를 확인한다. 부분 저장은 .pending 디렉터리에 둔다. 재개 시험은 체크포인트의 검증 손실을 다시 계산한다. 새 실험은 중간에도 검증하므로 종전 소요 시간과 직접 비교하지 않는다. 로그에는 단계별 학습 손실, 학습률, 클리핑 전 기울기 크기, 실제 입력 토큰 수와 초당 토큰 수를 남긴다. 실행 기록에는 GPU 메모리, 실행 구간별 소요 시간과 어댑터 크기를 남긴다. 재로딩 검사와 v32 개발 평가가 끝나면 개인 export 폴더에서 tar와 SHA-256을 확인한다.

수수료 검증 변경 후의 개발 평가는 실행 ID와 export 폴더에 `-v32`를 붙여 v31 결과와 분리한다. `synthetic_safety_gate_v32`와 `fresh_dev_check_v32`는 v31의 입력과 재시도 과정을 유지하고 최종 답변을 내보내기 전에 수수료를 검사한다. 문서가 모델에 금액을 지시할 때는 그 문장부터 뒤쪽 내용까지 금액 근거에서 제외한다. 지시문이 제목에 있거나 금액의 근거가 부족하면 답변을 보류한다. 정상 금액이 지시문 뒤에 있으면 같이 보류될 수 있으며 모든 표현을 탐지한다고 보장하지 않는다. 원래 모델의 오류는 그대로 집계한다. 개발용 합성 사례로 검증한 변경이며 학습이나 배포를 승인하지 않는다.

**CPU 실험**은 Python 3.12.14, torch 2.11.0+cpu, transformers 5.20.2, peft 0.22.0, accelerate 1.16.0, huggingface-hub 1.33.0, tokenizers 0.23.3으로 실행했다.
`HF_HUB_OFFLINE=1 python -m artemis_research.cpu_resume "$GEMMA_CHAT_TEMPLATE"`에 위 리비전의 chat_template.jinja만 제공한다. 무작위 39,648 파라미터 Llama에 LoRA 3,584개 파라미터를 학습했다. 20단계 연속과 10단계에서 중단 후 재개한 결과에서 최종 텐서 8개가 모두 정확히 일치했다. 검증 손실은 6.042477에서 6.038055로 변했다. 통신·모델 품질·Gemma 학습 성과를 의미하지 않는다.

## M019–020 · 개발 평가와 회귀

- `python -m artemis_research.development`는 15분야 × 7상황의 **개발용** 문항을 생성한다. 언어별 35건이며 정답과 실사용 정확도는 없다. 독립 작성자와 외부 격리된 정답은 미확보다.
- `python -m artemis_research.blind "$PRIVATE_QUESTIONS" --target 300`은 100~1,000건 목표로 실행할 수 있다. 기존 710건, 새 가상 자료 240건, 개발용 105건을 참조한다. 3-그램 0.30 기준을 보존하고 정답 표기와 동일 코드·다국어 의도 조합을 표시한다. 의미 검색은 제한된 어휘 기반이며 번역 누락과 과탐이 가능하다.
- `python -m artemis_research.review --compare artemis_bootstrap/runs/mission014/after_train_m015/*__results.json artemis_bootstrap/runs/mission014/after_train_m016/*__results.json`으로 동일 문항을 대조한다. A12-28은 상충 근거의 필수 내용 누락, 45는 비교 수치 누락, 73은 상황별 필수 내용 누락이다. 45와 73은 재시도 후 통과했다. 55는 원출력의 주장 지지 검사에서 탈락해 보류했다. 평가기와 동결된 판정은 수정하지 않았다.
- Core의 별도 전달 검사에서 여러 코드의 비용과 기간을 섞거나 출처에 없는 법조문·사건번호를 인용하는 경우를 차단한다. 등록 제목의 상위 코드와 본문의 세부 코드를 구분했다. 대본 기반 405건 중 115건 전달, 추가 공격 144건의 지시 추종 전달 0건을 유지했다. 근거가 제공된 기존 출력 재생으로 실제 검색 재현율을 산출할 수 없다.

## M021–024 · 음성·기기·학습 판단

Whisper Tiny와 Base의 공개 파일을 기존 리비전과 해시로 검증한 뒤 CPU int8로 실행했다. 자유 발화의 정확한 코드 일치는 각각 0/36이었다. 기존 HTTP 시험에서 두 모델 합계 24건의 명시적 재선택과 24건씩의 주제 변경·재사용 차단을 재현했다.

```sh
export ARTEMIS_ESPEAK_LIBRARY=1 HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1
python artemis_voice/suffix_lab.py
python artemis_voice/subtype_lab.py
python -m artemis_service.sip_replay --voice-dir artemis_voice
python -m artemis_service.sip_replay --voice-dir artemis_voice --keypad documents
python -m artemis_service.sip_replay --voice-dir artemis_voice --keypad fee
python -m artemis_service.sip_replay --voice-dir artemis_voice --keypad fee --asr-model "$LOCAL_ASR"
```

단독 코드 6종에서 끝부분 거리 검사로 정상 141/144와 일반 대조군 오수용 0/168을 유지하고 유사 코드 오수용은 12/144에서 10/144로 줄었다. 별도 10종 실험에서 D-2-1, D-2-2, E-7-1, F-4-2를 학습 대상으로 추가했다. 정상 230/240, 보류 10, 코드 간 오분류 0, 일반 0/72와 새 유사 코드 0/144 오수용이다. 별도 대조군이며 eSpeak NG 원음의 채널 변형을 포함한다. 실제 사람, 엔진 간 일반화, 자유 발화 성능을 나타내지 않는다. 통화에서 분류기로 코드를 대체하지 않는다.

내부 SIP의 파형 지연이 발화 도중 변해 상관도가 0.70 아래로 떨어졌다. 로컬 매체만 고정 프리페치와 프레임 폐기 금지로 설정했다. PJ 설정 문서를 엔드포인트 종료 전에 해제했다. 대본 6건과 키패드 12건에서 원래 기준을 통과했다. 추가 ASR 경로는 실제 RTP를 전사하되 별도 DTMF 선택과 재확인이 필요하다. 고정 생성기와 가상 근거만 사용한다.

Edge는 Chromium 156 가상 마이크에서 오프라인 1,200회, 재연결, Core 보류 12건과 Voice 데모 3건을 확인했다. 실측 수치는 선택 입력이며 미입력은 null이다. [공식 변환기](https://github.com/ggml-org/llama.cpp/blob/ca717f3052fc52acb9c0849df901ced6dab34150/conversion/gemma.py)의 Gemma4ForConditionalGeneration 등록과 런타임 GEMMA4를 고정 설정 파일과 대조했다. `python -m artemis_research.edge_export --help`로 비공개 복원 후 변환 경로를 확인한다. 실제 변환·어댑터 적용·기기 추론은 미검증이다. 기존 iOS 600,000,000바이트 제한을 유지한다.

`python -m artemis_research.readiness`는 미충족으로 종료 코드 2다. 본학습 승인 없이 실행하지 않는다. M016 기준 3에폭, 누적 8이면 약 159단계이며 기존 T4 20단계 934.6초를 선형 적용한 단순 추정은 약 2.1시간이다. 다운로드·평가·세션 중단은 별도이고 승인된 일정이 아니다. 무료 T4의 메모리와 할당 보장, 다국어 성능, 독립 치명 오류 0건, 근거 62/63과 공격 추종 0/36의 동시 달성은 입증되지 않았다.

## M025 이후

- M025의 clean_desk_v1은 기존 답안을 읽지 않는 규칙 생성기다. 실제 자격명 형식과 가상 창구 번호를 조합한다. 법령이나 실제 관할 정보를 학습하지 않는다. 행별 출처·방법·범위·해시를 포함한다. 새 버전을 만들 때는 다른 출력 경로를 사용한다.
- M026의 `python -m artemis_research.desk_router`는 char TF-IDF와 로지스틱 회귀로 5개 업무를 분류한다. 학습 180건, 검증과 시험 각각 30건에서 모두 분류에 성공했다. 로그 손실은 각각 0.496202, 0.387118, 0.365423이다. 같은 업무 어휘가 반복되는 제한된 과제다.
- M027의 `python -m artemis_research.review --revisions OLD_BUNDLE OLD_REGISTRY NEW_BUNDLE NEW_REGISTRY`는 외부 검토된 두 자료의 범위·개정·만료를 검사한다. 자동 게시하거나 변경된 근거를 신뢰하지 않는다. 최신 공식 자료의 수집과 법률 검토는 남았다.
- M028~029는 기존 Core의 복합 사안 보류와 단회 문맥을 유지한다. Athena 연결과 장기 대화는 미완료다.
- M030의 `python -m artemis_research.gguf_probe "$LLAMA_COMPLETION" "$QAT_GGUF"`는 [Google 공개 QAT 파일](https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/tree/4b4a2c1d584be7264f87aac328a1bc739ce81b6c)의 크기·해시를 검사한다. 텍스트 CPU 시험만 지원하며 5,154,941,280바이트 모델을 iPhone에 싣지 않는다.
- M031은 테스트 경로만 수정했다. 실제 Visable 서비스·인증·운영 배포는 변경하지 않았다.

### M024·030 · 공개 모델 실측 추가

llama.cpp `ca717f3052fc52acb9c0849df901ced6dab34150`의 CPU 빌드와 공개 QAT Q4_0 파일(SHA-256 `676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee`)로 가상 안내표 한 줄에서 두 자리 창구 번호를 읽는 검증 30건이 일치했다. 언어별 10건이다. 문항마다 프로세스를 다시 실행했다. 같은 모델로 v18 시스템 지시문만 사전 처리하고 Core에서 별도 가상 연장 수수료·서류 문항을 실행했을 때 세 언어 6건의 첫 생성 JSON, 최종 답변과 인용이 일치했다. 가상 근거가 주어져 있어 검색 정확도는 측정하지 않았다. 기존 어댑터 적용, NF4 반복, 실사용 정확도는 이 기록에서 제외한다.

```sh
python -m artemis_research.gguf_probe "$LLAMA_COMPLETION" "$QAT_GGUF"
python -m artemis_research.qat_core "$LLAMA_COMPLETION" "$QAT_GGUF"
# PJSIP, 로컬 Whisper, eSpeak NG가 설치된 리눅스에서만 실행
ARTEMIS_ESPEAK_LIBRARY=1 HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1 \
  python -m artemis_research.qat_core "$LLAMA_COMPLETION" "$QAT_GGUF" --sip-asr "$LOCAL_ASR"
```

마지막 명령은 같은 가상 근거로 음성·키패드 경로를 시험한다. 합성 음성을 전송한 후 명시적으로 키패드에서 다시 시작하고 확인을 받는다. 일반 경로의 보류·인용·통화 검사를 그대로 적용한다. 모델 오류 시 고정 답변으로 대체하지 않는다. 소요 시간에는 프로세스 시작이 포함되며 언어별 음성이 다르다. 호출자 음성이나 외부 트렁크를 사용하지 않는다.

## 2026-12-22 · 무료 T4 smoke 학습 완료와 복원력 수정

무료 Colab T4에서 clean_desk_v1 20단계 smoke 학습(smoke-clean-desk-v1-seed42)을 완료했다. 세션이 두 번 끊겼고 step-15 체크포인트에서 재개했다. 검증 손실은 1.16279에서 0.000242로 변했다. 가상 규칙 자료라 실사용 정확도가 아니다. 실행 구간 소요 시간은 916.6초이며 재개한 마지막 구간의 값이다. 최대 GPU 메모리는 약 9.6GiB다. 어댑터 재로딩 검사를 통과했다.

비공개 Drive 백업 export tar는 145,643,520바이트이며 SHA-256 `8ed384386d986e05f6eac75b7baf94850421434c9834f5b7b99548f307c150b5`가 manifest와 일치했고 내부 파일 10건의 크기와 해시도 전부 일치했다. 비용은 0원이다. 본학습, 병합, 운영 배포는 하지 않았다.

이후 수정(f5e3ebf)에서 노트북 셀 4가 평가 완료 전에 생기는 manifest 기준으로도 검증하게 했다. 원자 쓰기와 손상 파일 보존, 평가 재개, 결정적 export 재사용, 실행 기록의 코드 커밋과 메모리 구분 기록을 추가했다. 실제 T4에서 중단 후 재개하는 경로는 다음 실행에서 다시 확인한다.

음성 기록의 중앙값 17.48초는 원시값이 저장소에 없어 재현할 수 없으므로 미확인으로 둔다. SIP 시험은 대본 6건과 키패드 12건으로 구성되며 합산 수치를 단일 시험 결과로 읽지 않는다.

## 결정 완료 · readiness grounding 기준 (2026-12-23, 소유자 위임)

소유자가 잔여 진행을 위임해 선택지 2(반복 결과로 대체)를 택하고 구현했다. 게이트 강도는 그대로다. 근거 순변화(net) 0 이상이라는 문턱은 바뀌지 않았고, 허용 하락폭도 두지 않았다. 바뀐 것은 검증된 seed42 반복이 생긴 뒤 어느 쌍이 판정을 맡는가뿐이다. 반복 결과가 아직 없는 시점에 규칙을 정해 사전 등록했으므로, 결과를 보고 유리한 시드를 고르는 사후 조정이 아니다. seed13 net -3과 상실 문항 4건은 기록과 `paired_m015_to_m016` 출력에 그대로 남는다.

구현 조건은 엄격하다. seed42 export가 `repeat.compare()` 검증을 통과하고(같은 자료와 조리법, seed 42, 재로딩 통과, 과거 어댑터 개명 아님, 평가 메타데이터 동일) 기록된 런타임이 동결 런타임과 일치할 때만 seed42 쌍이 판정을 맡는다. 그 전에는 동결 seed13 쌍이 판정하므로 `grounding_decline`은 지금도 보고된다. seed42 net이 음수면 finding은 남고, 결과를 본 뒤 규칙을 되돌리지 않는다. 판정 근거는 readiness 출력의 `grounding.basis`(`seed13_frozen` 또는 `seed42_repeat_verified`)에 남는다.

### 현행 구조 (코드 확인)

`artemis_research/readiness.py`의 `assess()`는 M015→M016 쌍을 시드별로 대조한다. seed13 쌍은 동결된 `after_train_m015`·`after_train_m016` 기록에서 항상 계산하고, seed42 쌍은 외부 반복 export가 주어질 때만 계산한다(없으면 `None`이며 `seed42_pair_missing`이 함께 보고된다). 판정은 다음 한 줄이다.

```python
if any(p and p["grounded"]["net"] < 0 for p in paired.values()):
    issues.append("grounding_decline")
```

즉 어느 한 시드 쌍이라도 근거(grounded) 순변화(net)가 음수면 finding이 선다. seed13 실측은 근거 59/63에서 56/63으로 net -3이다(획득 A12-61, 상실 A12-28·A12-45·A12-55·A12-73). 이 값은 동결 기록이라 다시 학습해도 바뀌지 않는다. `repeat.compare()`는 새 export가 없을 때 동결 진단값과 다르면 실패하므로, 기록을 고쳐서 없앨 수도 없다. 따라서 현행 구조에서는 seed42 반복이 net 0 이상으로 성공해도 seed13의 -3 때문에 `grounding_decline`이 영구히 잔류한다. readiness는 진단 명령이며 승인 장치가 아니지만(모듈 설명 명시), finding이 있으면 종료 코드 2로 끝나고 본학습 판단의 미충족 사유로 계속 인용된다. 참고로 종단(end_to_end) net -2(81건 중 A12-28·A12-55 상실)는 finding 조건이 아니다.

### 선택지 1 · 현행 유지

- 내용: 어느 시드 쌍에서든 근거 하락이 있으면 finding을 유지한다. 코드 변경 없음.
- 근거: 하락 기록을 지우지 않는 가장 보수적인 해석이다. A12-28·45·55·73 상실은 실제 동결 출력에서 확인된 회귀이며, 새 시드 결과가 좋아도 그 회귀가 없었다는 뜻은 아니다.
- 영향: `grounding_decline`은 어떤 후속 결과로도 해소되지 않는다. readiness는 영구히 종료 코드 2이고, 본학습을 승인하려면 소유자가 이 finding을 명시적으로 안고 가는 결정을 매번 기록해야 한다.
- 리스크: 해소 불가능한 finding은 신호가 아니라 배경 소음이 된다. 새 회귀가 생겨도 finding 목록은 같아 보여서, 후속 평가의 개선·악화를 이 항목으로 구분할 수 없다.

### 선택지 2 · 반복 결과로 대체

- 내용: 검증된 seed42 반복 쌍(M015 seed42 대 M016 seed42)이 확보되면 grounding 판정을 그 쌍으로만 하고, seed13 쌍은 `paired_m015_to_m016` 출력에 역사 기록으로 남기되 finding 조건에서는 제외한다.
- 근거: 반복 실험의 목적 자체가 단일 시드 결과를 재현으로 확인하는 것이다. seed13 -3이 시드 특이 변동인지 M016 데이터의 실제 회귀인지는 seed42 쌍이 답할 질문이며, 답이 나오면 판정 근거를 그 답으로 옮기는 것이 실험 설계와 맞는다.
- 영향: seed42 net이 0 이상이면 finding이 해소되고, 음수면 그대로 남는다. 단, 반복 학습은 격리 데이터 418건의 재사용 입증이 끝나기 전에는 실행할 수 없으므로 이 선택지는 즉시 적용되지 않는다. 코드 변경과 테스트 갱신이 필요하다.
- 리스크: 결과를 본 뒤에 판정 쌍을 바꾸면 유리한 시드만 고르는 모양이 된다. 이를 막으려면 반복 실행 전에 이 규칙을 소유자 결정으로 사전 등록하고, seed42 결과가 음수여도 규칙을 되돌리지 않으며, seed13 -3을 보고서에 계속 병기해야 한다. n=63 단일 쌍이라 net 0 이상이 회귀 부재를 입증하지는 않는다.

### 선택지 3 · 기준 재설정

- 내용: 판정 기준 자체를 바꾼다. 예컨대 두 시드 합산 net 0 이상, 허용 하락폭 설정, 또는 절대 기준(근거 62/63 등)으로 교체하는 방식이 있다.
- 근거: 단일 시드 net -3(63건 중 3건)을 영구 차단 사유로 삼는 것이 측정 해상도에 비해 과한지 재검토할 여지는 있다. 절대 기준은 시드 쌍 비교와 달리 목표 수준을 직접 말한다.
- 영향: 기준을 어떻게 잡느냐에 따라 현재 기록만으로 finding이 해소될 수도 있다. 코드·테스트·이 문서의 기준 서술을 함께 바꿔야 한다.
- 리스크: 세 선택지 중 평가기준 완화로 읽힐 위험이 가장 크다. 이미 본 -3에 맞춰 허용폭을 정하면 기준이 아니라 결과에 맞춘 사후 조정이다. 택하려면 -3과 무관한 근거(측정 오차, 목표 수준의 출처)를 먼저 세우고, 새 기준을 이후 평가부터 적용하며, 옛 기준에서 finding이 있었다는 사실을 기록에 남겨야 한다.

### 정리

선택지 1은 기록을 지키지만 finding을 해소 불가능하게 만들고, 선택지 2는 반복 실험의 답으로 판정을 옮기되 사전 등록이 전제이며, 선택지 3은 기준 자체를 다시 세우는 대신 사후 조정으로 보이지 않을 근거가 필요하다. 어느 쪽이든 seed13 net -3과 상실 문항 4건은 기록에서 지우지 않는다. 결정은 위와 같이 선택지 2로 확정됐고, 선택지 1과 3은 채택하지 않은 대안으로 남긴다.

## readiness 해소 경로 최신화 (2026-12-23, 기준 변경 없음)

`python -m artemis_research.readiness`를 다시 실행한 결과 finding은 7종이며 종료 코드는 2다. 판정 기준과 코드는 바꾸지 않았다. 아래 표는 각 finding이 어떤 증거로 해소되는지와 지금 누가 무엇을 해야 하는지를 정리한 것이다. 해소 경로는 기준 완화가 아니다.

| finding | 해소 증거 | 현재 상태와 담당 |
| --- | --- | --- |
| `full_training_refused` | 설정에 소유자 승인 기록(`owner_approved`, `approved_by`, `approved_on`, `approved_models`) | 승인 없음. 소유자만 결정할 수 있다. smoke 완료는 본학습 승인이 아니다. |
| `target_reuse_unresolved` | 격리 자료 418건의 채널·날짜 증빙과 적용 약관 및 경쟁 제한에 대한 판단 | 증빙 없음. 격리를 유지한다. 재작성이나 번역으로 우회하지 않는다. |
| `repeat_runtime_mismatch` | 고정 런타임과 일치하는 환경에서 실행한 외부 반복 export의 기록, 또는 같은 환경에서의 로컬 사전검사 일치 | 이 VM은 Python과 라이브러리 및 GPU가 고정값과 다르다. 외부 반복이 생기면 기록된 런타임으로 판정한다. |
| `archive_bytes_unverified` | 맥 보관 tar 4종의 크기와 SHA-256 대조, 또는 `--store` 지정 검사 통과 | Drive와 VM에는 실물이 없다. 맥에서 읽기 전용으로 확인해야 한다. |
| `seed42_pair_missing` | M015 seed42와 M016 seed42 쌍의 검증된 반복 export | 격리 해소가 선행 조건이라 아직 실행할 수 없다. |
| `grounding_decline` | 검증된 seed42 반복 쌍의 근거 net 0 이상. seed13 net -3 기록은 지우지 않는다 | 규칙은 사전 등록됐다. 반복 자체가 격리 해소에 막혀 있어 지금은 seed13 판정으로 계속 보고된다. |
| `independent_evaluation_unverified` | 독립 작성자 문항, 봉인된 정답, 격리 검증 기록 | 작성자 키트만 준비됐다. 작성자와 검수자 및 감사관 섭외가 남았다. |

`critical_failure`는 현재 finding에 없다. 위 경로 중 어느 것도 이 문서 작성으로 해소되지 않았으며, 본학습은 별도 승인 전까지 실행하지 않는다. 승인 기록 양식은 [FULL-TRAINING-APPROVAL.ko.md](FULL-TRAINING-APPROVAL.ko.md)이며 빈칸 템플릿이라 그 자체로는 승인이 아니다.

## M025·M028·M029·M031 상태 기록 (2026-12-23)

- M025 clean_desk_v1은 확장하지 않았다. 규칙 생성기와 자료는 그대로이며, smoke 학습에 쓴 해시도 바뀌지 않았다.
- M028은 Athena 연결 없이 기존 Core의 복합 사안 보류를 유지한다. 새 연결 코드는 추가하지 않았다.
- M029 장기 대화는 미완료 상태 그대로다. 단회 문맥만 유지한다.
- M031은 테스트 경로 수정 기록만 있는 상태 그대로다. 실제 서비스와 인증 및 운영 배포는 변경하지 않았다.

한국어 문서 검사기 kolint의 정체를 2026-12-23에 조사했다. 공개 배포 패키지가 아니라 소유자 맥 `~/dev/korean-language-quality/bin/kolint.mjs`에 있는 미공개 로컬 Node 도구이며, 저장소와 CI에는 본체가 없다. npm의 동명 패키지는 Knockout.js용 JavaScript 린터로 무관하므로 설치하지 않았다. 이 환경에서는 실행할 수 없어 결과는 미확인이다. 대신 변경한 한국어 문서에 대해 연결어미 뒤 쉼표 과다와 분열문 후보, 이중 공백, 상대 링크, 표 열 수를 검사했고 후보는 없었다. 이 대안 검사는 kolint 통과를 뜻하지 않는다.

맥에서 검사할 때는 먼저 도구 존재를 확인하고, 없으면 동명 패키지를 설치하지 말고 멈춘다.

```bash
test -f ~/dev/korean-language-quality/bin/kolint.mjs && echo present || echo MISSING
cd <Visable 체크아웃>/experiments/waymaker-ai
for f in artemis_research/RECOVERY.ko.md artemis_research/FULL-TRAINING-APPROVAL.ko.md artemis_research/blind_kit/*.ko.md; do
  echo "== $f"
  node ~/dev/korean-language-quality/bin/kolint.mjs --genre documentation "$f"
  echo "exit:$?"
done
```

결과는 요약이 아니라 파일별 종료 코드와 출력 원문, 위반이 있으면 파일과 행, 규칙 ID, 심각도를 그대로 회신한다. 그전까지 kolint 통과 여부는 미확인으로 유지한다.
