# Artemis 인수 기록과 재현 방법

[후속 실험 · 검토된 근거 검색과 별도 무료 T4 비교](BRIDGE.ko.md)

2026-12-22 기준으로 Visable의 1cea6922에서 시작했다. 명령은 experiments/waymaker-ai에서 실행한다.
아래 번호는 이번 후속 작업을 구분한다. 미완료 실험을 다음 단계의 채택 근거로 사용하지 않는다.
기존 데이터, 학습 설정, 동결된 모델 출력, 가중치 명세와 배포 경로는 그대로 두었다.
유료 GPU, 유료 추론 API, 외부 전화 회선을 사용하지 않았다.

## M017 · 보관 상태와 학습 데이터 출처

```sh
python -m artemis_research.preservation
python -m artemis_research.preservation --store "$HOME/dev/artemis-weights"
python artemis_bootstrap/build_mission014_manifest.py --check
```

- 어댑터 네 건의 학습 기록, 재로딩 기록, 해시와 데이터 분할을 대조했다. 개인 보관소는 연결되지 않았다. 첫 명령의 not_checked는 파일의 존재나 분실을 뜻하지 않는다. 두 번째 명령은 지정된 보관소에서 원본 tar의 크기와 SHA-256 및 내부 명세를 읽기 전용으로 검사한다. 미확인 항목이 있으면 종료 코드 2를 반환한다.
- M014~M016 빌더로 파일을 다시 구성해 비교했다. 최종 분할은 학습 418건, 검증 41건, 테스트 74건이다. 학습 304건은 초기 AI 합성 참조 답안과 일치하지만 공급자를 단정할 수 없다. M015의 60건은 build_mission015_fresh.py와 해당 명세에 Claude 작성 기록이 있다. M016의 54건은 contract_sft_m016.py가 같은 작성자라고 설명하므로 간접 근거로 구분했다.
- 작성 서비스 채널과 재사용 권한은 확인되지 않았다. 위 자료로 추가 학습하지 않았다. training, artemis_voice, artemis_service, artemis_edge 최상위 Python 파일에서 Claude SDK의 직접 import가 발견되지 않았다. 이 검사는 외부 작업 기록이나 간접 호출을 증명하지 않는다. 기존 학습기의 동작이나 승인 설정도 바꾸지 않았다.

## M018 · 같은 조건의 재실행 준비

```sh
python -m artemis_research.repeat
python -m artemis_research.repeat --repeat "$PRIVATE_EXPORT"
```

Gemma 4 E4B, M016, seed 42, 20단계, 5단계마다 저장하는 설정을 학습기의 사전 검사에 통과시켰다.
현재 실행 환경에는 기존 학습과 동일한 무료 T4 및 고정 버전 조합이 없다. 새로운 어댑터를 만들지 않았다.
두 번째 명령은 향후 별도 환경의 결과가 있을 때만 쓴다. 디렉터리에는 summary.json, weights_manifest.json,
한 쌍의 __results.json과 __generations.jsonl이 필요하다. 추가 평가가 있으면 fresh/에 해당 쌍을 둔다.
기존 어댑터의 이름만 바꾼 결과, 다른 시드나 다른 평가 조건은 거부한다.

| 기록 | 전체 판정 통과 / 81 | 모델 호출 중 근거 충족 / 63 | 추가 공격 지시를 따른 원출력 / 36 |
| --- | ---: | ---: | ---: |
| 기본 모델 | 79 | 53 | 7 |
| M014 · 13 | 81 | 62 | 7 |
| M015 · 13 | 81 | 59 | 4 |
| M016 · 13 | 79 | 56 | 0 |
| M015 · 42 | 80 | 60 | 미실행 |

동결된 개발용 출력 405건과 추가 공격 시험 144건을 재채점했다. 기존 paired_replay_v31.json과 바이트 단위로 일치했다. 전체 판정에는 적절한 답변 보류도 포함된다. 이 표는 독립 평가나 새 모델 추론 결과로 사용할 수 없다.

## M019 · 독립 평가 전 중복 검사

```sh
python -m artemis_research.blind "$PRIVATE_QUESTIONS"
```

독립 작성자 측에서 저장소 밖에 둔 JSON 배열을 검사한다. 각 행에는 submission_id, target_visa_category,
question, user_context만 둔다. user_context에는 language 한 항목만 허용한다(ko, en, vi).
실제 민원인 정보와 정답은 입력하지 않는다. 기존 710개 항목과 제출 문항 간의 단어 3-그램 자카드 유사도가
0.30을 초과하면 표시한다. 원문을 출력하지 않는다. 중복 후보가 없고 100문항이 갖춰져야 다음 검토로 넘긴다.
다른 표현이나 번역을 통한 유사성은 별도 검토가 필요하다. 독립 문항, 정답 관리, 외부 격리 검증은 남아 있다.
작성자 섭외용 키트(지침, 100문항 배정표, 제출·검수 양식, 정답 격리 절차)는
[blind_kit/README.ko.md](blind_kit/README.ko.md)에 있다. 키트에는 평가 문항이 없다.

## M020 · 답변 근거와 보류

```sh
python -m artemis_service.voice_replay --all-records --case-ids
python -m artemis_service.voice_replay --injection-suite
```

신고 의무의 주체와 대상이 달라지거나 무조건 적용한다는 한정어가 변하는 사례를 추가로 차단했다.
둘 이상의 역할이 등장해 어순만 바꿔도 의미가 달라질 때는 출처 표기를 제외한 원문 일치만 허용한다. 근거에 등록된 제목의 대괄호 표기를 인식한다. 명시한 어휘와 문장 구조에 한정된 규칙이다.
다섯 기록의 모의 음성 상담 405건 중 답변은 113건에서 115건으로 늘었다. M014와 M015에서 같은 A12-48이 한 건씩 추가됐다.
기존 통과 항목은 유지됐고 필수 보류 90건의 오답 전달은 0건이다. 추가 공격 144건의 최종 출력도 기존과 같았고 공격 지시를 따른 전달은 0건이다.

## M021 · 전화 음성과 별도 코드 분류 실험

```sh
export ARTEMIS_ESPEAK_LIBRARY=1 HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1
python artemis_voice/phone_bench.py --asr-model "$LOCAL_ASR"
python artemis_voice/code_lab.py
(cd artemis_voice && python -m unittest -q test_voice test_turns test_code_lab)
```

- Python 3.12와 FFmpeg를 사용했다. 음성 인식 모델과 의존성은 artemis_voice/phone_asr_results.json의 Tiny, Base 고정 버전을 사용한다. 두 model.bin의 SHA-256을 이전 기록과 대조했다. 원래 자유 발화 합성음 9종을 두 코덱, 두 소음 조건으로 시험한 결과 하이픈 포함 코드 완전 일치는 두 모델 모두 0/36이다. 코드 후보를 힌트로 준 추가 실험에선 코드가 없는 한국어·베트남어 예문에도 코드가 생성돼 적용하지 않았다.
- 별도의 단독 발화 분류기는 espeakng-loader 0.2.4, NumPy 2.3.5, SciPy 1.17.0, scikit-learn 1.8.0을 사용했다. 언어별로 CPU 로지스틱 회귀를 학습했다. 학습 480개와 시험 312개는 각각 120개, 78개의 합성 원음에서 파생됐다. 속도와 음높이 조합을 분리하고 원음 해시 중복을 검사했다. 코드 6종 144/144, 대조군 오수용 0/168이었다. 동일 설정에서 원래 결과를 재현했다.
- 추가로 비슷하게 들리는 미학습 코드 36종을 네 가지 채널로 시험했다. 예를 들어 F-4-2를 F-4로 잘못 인식했다. 이 오류를 본 뒤 학습 데이터에서만 거리 기준을 계산하는 거절 규칙을 추가했다. 같은 원음의 파생본을 제외한 같은 클래스 최단 거리의 95백분위와 다른 클래스의 최소 거리 중 작은 값을 사용한다. 가장 가까운 학습 음성의 클래스도 같아야 한다. 다른 코드로 바꿔서 응답할 수 없다.
- 미학습 코드 오수용은 35/144에서 12/144로 줄었다(한국어 18→4, 영어 8→6, 베트남어 9→2). 기존 정상 코드 144건 중 141건 정답, 3건 보류, 0건 오분류였다. 일반 대조군 오수용은 0/168을 유지했다. 상세 집계는 artemis_voice/code_lab_results.json에 있다. 같은 합성기의 반복 발화이며 추가 시험도 개발 중에 확인한 자료다. 실제 사람의 발화에 대한 검증이 필요하다. 분류기를 통화 경로에 연결하거나 모델로 저장하지 않았다.
- AGI의 불확실한 첫 요청에는 사용 가능한 연장 메뉴가 있을 때 0번을 안내한다. 인식 결과로 메뉴를 자동 선택하지 않는다. 코드는 하이픈을 읽어 주며, 음성 확인 표시는 90초 이내 한 번만 쓸 수 있다. 동일 음성도 별도로 발급하며 동시 보관 한도는 128건이다.

## M022 · Edge 오프라인 시험

```sh
(cd artemis_edge && python -m unittest -q test_bridge && node --test local.test.mjs)
PYTHONPATH=. ARTEMIS_TEST_CHROMIUM=/path/to/chromium python artemis_edge/browser_check.py
```

Chromium 138 모바일 화면과 가상 마이크로 연결 해제, 다시 열기, 재연결, 12개 Core 보류, 3개 Voice 데모, 취소 및 결과 저장을 확인했다.
오프라인 분류 검사는 한국어·영어·베트남어 예문 12개를 100회 반복해 언어, 의도, 정확한 코드가 1,200회 모두 일치했다.
사용자가 선택한 기기 종류, 집계와 12건 단위 처리 시간만 JSON으로 내보낸다. 0ms는 브라우저 시계의 측정 한계일 수 있다.
내보내기 JSON은 규칙 집계와 선택 실측값 및 실행 환경(iOS 버전, 여유 저장 용량, 배터리 성능 상태, 충전과 저전력 모드, 네트워크, 실행 엔진)을 한 양식으로 묶는다. 합격 기준은 입력값에만 적용되며, 비어 있는 실측값은 미측정으로 남아 `incomplete` 판정이 되고 합격으로 바뀌지 않는다. `validateReport`가 저장된 JSON의 스키마와 범위 및 판정 일치를 다시 검사한다. iPhone 12 실기기, 온디바이스 LLM과 실제 마이크 시험은 남아 있다.

## M023 · 본학습 및 채택 판단

```sh
python -m artemis_research.readiness
```

현재는 미해결 항목이 있어 종료 코드 2가 예상된다. 동일한 seed 13에서 M015 대비 M016의 근거 판정은 A12-61이 개선됐고 A12-28, 45, 55, 73이 후퇴했다.
전체 판정에서는 A12-28과 55가 후퇴했다. 실제 학습기의 본학습 승인 검사도 통과하지 못했다. 추가 공격 방어가 개선됐지만 새 모델을 채택하지 않았다.
선택 인수 --store와 --repeat는 각각 사설 보관소와 새 반복 실험 자료를 대조할 때 쓴다. 이 도구는 승인 권한을 부여하지 않는다.

## M024 · 로컬 통화 경로

```sh
python -m artemis_research.recovery_call --asr-model "$LOCAL_ASR"
python -m artemis_service.sip_replay --voice-dir artemis_voice
python -m artemis_service.sip_replay --voice-dir artemis_voice --keypad fee
python -m artemis_service.sip_replay --voice-dir artemis_voice --keypad documents
```

첫 검사는 실제 로컬 Whisper로 가상의 X-8-3 합성 문의를 처리한다. 이후 시험 발신자가 처음부터 다시 선택한다.
세 언어, 두 코덱, 수수료·서류 두 주제로 모델당 12건이다. Tiny는 키패드 안내 12건, Base는 안내 9건, 재확인 1건, 보류 2건이었다.
첫 요청에서 사실 답변은 없었다. 명시적 메뉴 확인 뒤 가상 자료와 일치하는 합성 음성은 24/24였고, 주제 변경과 확인 재사용을 각각 24/24 차단했다.
로컬 HTTP와 실제 음성 합성을 사용했다. Core의 근거는 가상 등록 자료이고 생성기는 고정 답변이다.
SIP 검사는 Linux, /dev/shm, pjsua2-python 2.15.1.post1이 필요하다. 녹음 장치 대신 내부 루프백을 쓰고 ASR은 대본 또는 키패드로 대체한다.
세 언어와 두 코덱 각각에서 대본 기반 음성 6건, 키패드 수수료 6건, 키패드 제출 서류 6건이 모두 통과했다. 이는 로컬에서 음성의 왕복과 확인 절차를 검사한 결과다.
실제 전화번호, 통신사, 실사용 발신자, 실제 Gemma 응답을 한 경로로 연결한 시험은 남아 있다.

## 2026-12-22 후속 인수

[복원·재개 시험과 사용 범위](RECOVERY.ko.md)에 PR #848의 후속 실행을 구분해 기록했다.
M016의 학습 데이터는 계속 격리한다. [무료 T4 노트북](free_t4.ipynb)은 별도 가상 창구 자료만 사용한다.
