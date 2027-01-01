# Waymaker 로컬 모델 실험

한국어 질문을 한 건씩 입력한다. Artemis는 Gemma 4 E4B, Athena는 12B 연구 후보를 사용한다. 두 모델은 기존 연구에서 고정한 Google QAT Q4_0 GGUF다. 이 도구는 127.0.0.1에만 열리며 모델과 질문을 외부로 전송하지 않는다. 운영 자동 상담용 26B A4B와 31B의 성능을 이 결과로 추정할 수 없다. 운영 설정, 학습 자료와 검토 상태는 변경하지 않는다.

## Linux CPU 실행

Python 3.11 이상, g++, CMake, Ninja, Git, curl이 필요하다. 로컬에서만 쓰는 별도 경로에 약 12.2 GB의 모델 파일과 컴파일 공간을 준비한다. 모델을 한 번에 하나만 메모리에 올린다. 모델 교체 시 이전 프로세스를 종료하고 다음 모델을 적재한다. 아래는 저장소 루트에서 실행한다. 내려받기 전에 Google의 Gemma 이용 조건을 확인한다.

```sh
set -e
d=$(mktemp -d)
git clone --filter=blob:none https://github.com/ggml-org/llama.cpp.git "$d/llama.cpp"
git -C "$d/llama.cpp" checkout --detach ca717f3052fc52acb9c0849df901ced6dab34150
sh scripts/artemis/local/build.sh "$d/llama.cpp"
curl -fL -o "$d/E4B.gguf" https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c/gemma-4-E4B_q4_0-it.gguf
curl -fL -o "$d/12B.gguf" https://huggingface.co/google/gemma-4-12B-it-qat-q4_0-gguf/resolve/29d097773436b69ff9feafd636ab4cf873786537/gemma-4-12b-it-qat-q4_0.gguf
python3 scripts/artemis/local/serve.py --decoder "$d/llama.cpp/build/bin/waymaker-decoder" --artemis "$d/E4B.gguf" --athena "$d/12B.gguf"
```

실행 후 같은 컴퓨터에서 [상담 화면](http://127.0.0.1:8767/artemis.html)을 연다. 양쪽 탭 모두 새로운 질문은 자격과 업무를 함께 적는다. 민감한 정보는 입력하지 않는다. 원문과 요약을 구별한다. 로컬 PDF 쪽 링크는 이 서버에서 열리며 별도 외부 사이트 링크는 사용자가 선택한 경우에만 열린다. 공개 정적 화면과 오프라인 파일은 이 서버를 자동 탐색하지 않는다.

## 판정과 한계

- 파일 크기와 SHA-256을 시작 시 검사하고 교체를 감지한다. 시작 실패, 잘못된 역할, 모델 응답 손상, 동시 요청, 판본 변경에는 답변을 허용하지 않는다.
- 각 모델이 13가지 업무·대응 유형에 해당하는 토큰의 점수를 낸다. 완성된 업무의 규칙 분류와 모델 선택이 일치해야 근거 확인 단계로 넘어간다. 지원 외 업무는 보류한다. 개인정보, 적발, 복합 질문과 정보 부족은 기존 보호 절차가 우선한다. 조건 선택 버튼과 원문 검색은 모델 추론을 하지 않는다.
- 답변 본문은 기존 검증 절차를 통과한 매뉴얼 요약이다. 인용된 짧은 문장이 두 개 이상인 경우 ‘모델로 핵심 문장 찾기’를 눌러 최대 다섯 문장 중 한 문장을 생성하도록 요청할 수 있다. 최대 64토큰으로 종료 토큰까지 생성하고 완전히 같은 문장이 있어야 기존 문장에 표시한다. 일치 여부로 내용의 정확성이나 법적 판단을 보장할 수 없다. 생성 실패 시 검증된 요약은 유지한다.
- 추론 없이 확인할 때는 저장소 루트에서 아래 검사를 실행한다.

```sh
python3 scripts/artemis/local/test_local.py
node scripts/artemis/local/check.mjs
for suite in intake manual revisions pipeline counsel; do node "scripts/artemis/check-$suite.mjs" || exit 1; done
```

운영 확인용 `python3 scripts/artemis/local/online_check.py`는 별도 명령이다. 고정된 가상 질문 두 건을 운영 자동 상담에 전송한다. 실제 역할과 지정된 무료 모델, 대체·교정 여부를 확인할 수 없으면 실패로 보고한다. HTTP 성공과 모델 성공을 구분한다. 공개 응답에서 진단 필드를 생략하는 환경에서도 모델 성공을 추정하지 않는다.

## 규칙 우선 모드와 회귀 확인

위 실행 명령에 `--hybrid`를 추가하면 로컬 매뉴얼의 규칙 판정을 먼저 표시한다. 옵션이 없으면 기존 연구용 분류 일치 조건을 유지한다. 규칙이 놓친 위험을 모델이 추가로 막아 주지는 않는다. 공개 상담 설정은 변경하지 않는다.

강조 버튼을 누르면 같은 업무와 자격에 대해 검증한 요약만 사용한다. 모델 분류가 다르거나 통신이 실패하면 강조를 건너뛴다. 대기 중 조건, 예외, 인용 또는 문장이 바뀌어도 표시하지 않는다. 복사된 응답 객체도 다시 검증해야 한다. 줄바꿈이 있는 입력은 규칙 조회만 한다.

저장소 루트에서 `node scripts/artemis/local/hybrid/test-router.mjs`를 실행한다. 별도 문항과 모의 모델로 업무별 인용, 보류, 조건 누락, 응답 혼입, 변경된 출처를 확인한다. Python Playwright와 Chromium이 있는 환경에서는 `python3 scripts/artemis/local/hybrid/test_router_ui.py`로 화면과 로컬 서버를 함께 확인한다. 두 검사 모두 모델 정확도를 측정하지 않는다.

## CPU 실험의 재현 기준 (#858)

[두 모델의 초기 실험](https://github.com/club-paradiso/Visable/pull/858)에서 기록한 163/200과 162/200은 분류 불일치 시 보류하는 엄격 모드의 회귀 결과다. [문항별 기록](https://github.com/club-paradiso/Visable/blob/c724c1d2321153d55333b92be2a34c3dccaa683b/scripts/artemis/local/eval200/RESULTS.ko.md)과 대조할 때는 규칙 우선 경로와 구별한다. #859에서 추가한 규칙 우선 처리, 로컬 서버의 모드 구분과 인용 검증은 그대로 유지한다.
