# Visable · Waymaker 자동 상담과 Artemis 시연

`ai.html`은 기본적으로 **Artemis**로 답한다. **Athena**는 여러 조건을 비교하거나 예외·허가 요건을 판단할 때만 선택한다. 다음 질문은 처음부터 다시 판단한다. 예전 정밀 모드 설정과 `#athena`는 자동 상담으로 연결한다. 기기 내 검색을 저장한 사용자와 `#artemis`는 계속 기기에서만 검색한다. 국적·귀화 전용 화면의 선택 방식은 그대로다.

- 자동 상담에서는 동의 후 기존 `/api/ask`에 `answer_mode="auto"`를 보낸다. `history`는 비워 두고 응답 전체에 기존 검사를 적용한다. 개인정보로 의심되는 입력은 다시 작성하도록 안내한다. 이름이나 실제 상담 자료를 넣지 않는다.
- `backend/services/model_policy.py`의 `resolve_question_answer_mode`가 이번 질문과 법적 쟁점·위험도를 함께 판단한다. 단순히 길거나 물음표가 많아도 승격하지 않는다. 자격이나 절차가 불분명하면 기존 분류 보호 장치가 생성 전에 되묻는다.
- `backend/paradiso_backend.py`는 근거 검색 깊이와 생성 모델을 같은 결정에 묶는다. 기존 온라인 경로의 Artemis는 Gemma 4 26B A4B, Athena는 Gemma 4 31B 무료 경로다. 자동 상담은 모델 지정을 무시하고 다른 등급·제공자로 재시도하지 않는다. 명시적인 기존 API 모드와 다른 클라이언트의 생략값은 유지한다. 정적 페이지 단독으로는 서버 모델을 실행할 수 없다.
- `answer_mode`는 실제 선택한 경로(fast 또는 basic), `answer_mode_auto_escalated`와 `answer_mode_escalation_reasons`는 전환 여부와 이유를 나타낸다. `answer_agent`는 해당 모델 호출이 성공해 응답 처리에 쓰였을 때만 artemis 또는 athena다. 근거 안내로 대체한 경우 모델 답변으로 표시하지 않는다. `assets/js/pages/ai-main.js`가 입력과 동의를, `assets/js/pages/waymaker-models.js`가 설명과 표시를 담당한다. 스타일은 `assets/css/waymaker-workspace.css`에 있다.
- **매뉴얼 · 기기 내 검색**은 기존 서류·절차·기본액 확인과 PDF 링크를 보존한다. 복잡한 질문에서 자동 상담으로 이동할 수 있지만 초안과 대화는 지운다. **원문 검색 · 시연**은 독립 도구 `artemis.html`을 연다. 오프라인 파일과 T4 시연은 추론 서버에 접속하지 않는다.

## 로컬에서 실제 모델 두 개로 시험하기

가상 문서용 연구 실행이다. 두 가중치는 공식 공개 저장소에서 지정한 판본을 받아 저장소 **밖**에 둔다. 별도의 어댑터를 불러오지 않는다. 정식 Athena 기반 모델 선정과 실문서 생성 승인은 대기 상태다. 온라인 제공자 키, GPU, 공개 터널은 사용하지 않는다.

|역할|공개 GGUF 저장소와 리비전|파일|
|---|---|---|
|Artemis|google/gemma-4-E4B-it-qat-q4_0-gguf @ 4b4a2c1d584be7264f87aac328a1bc739ce81b6c|gemma-4-E4B_q4_0-it.gguf|
|Athena 연구 후보|google/gemma-4-12B-it-qat-q4_0-gguf @ 29d097773436b69ff9feafd636ab4cf873786537|gemma-4-12b-it-qat-q4_0.gguf|

```sh
cd experiments/waymaker-ai
# llama-cpp-python 0.3.38 설치 환경
python -m artemis_research.waymaker_trial --artemis "$HOME/models/gemma-4-E4B_q4_0-it.gguf" --athena "$HOME/models/gemma-4-12b-it-qat-q4_0.gguf"
```

`http://127.0.0.1:8766/ai.html`에서 **수수료 → 수수료와 처리 기간 → 처리 기간**을 순서대로 전송한다. 화면이 보내는 값은 가상 사례 번호(1~6)와 항목(fee, processing_time, both)뿐이다. 서버가 가상 질문을 복원해 같은 난이도 규칙을 적용한다. 모델 로딩 전 파일 크기와 SHA-256을 검사한다. v18 모델에는 주장마다 해당 근거만 제공한다. 두 항목은 전체 근거를 먼저 대조하고 두 번 생성한 다음 모든 주장이 검증돼야 한 답변으로 합친다. 응답은 `artemis.v1`과 판정·호출 수·검사 수·지연을 담는다. 원출력은 보내지 않는다. 연결 실패나 시간 초과 시 보류한다. 시간이 초과된 실행기는 재시작한다.

```sh
# 저장소 루트
(cd backend && python -m pytest -q tests/test_model_policy.py tests/test_openrouter_model_candidates.py tests/test_waymaker_structured_answer_provider_failure.py)
(cd experiments/waymaker-ai && python -m pytest -q tests/test_waymaker_trial.py tests/test_verified_reader.py tests/test_latency_notebook.py)
npx playwright test tests/e2e/waymaker-answer-card.spec.mjs tests/e2e/waymaker-navigator.spec.mjs tests/e2e/waymaker-guide.spec.mjs tests/e2e/waymaker-preparation.spec.mjs --project=desktop-1280 --project=mobile-390 --workers=2
```

위 자동 시험의 대역 호출은 모델 실행 실적에 포함하지 않는다. 실제 추론은 위의 로컬 가상 문서 실행으로 따로 확인한다. 실행기를 켠 채 저장소 루트에서 `node scripts/artemis/check-routing.mjs`를 실행하면 390px 브라우저가 세 질문의 실제 모델 전환, 호출 수, 검증 결과, 인용 포커스를 검사한다. 다른 대규모 시험과 동시에 실행하면 CPU 경합이 생길 수 있다.

### 전환 속도와 정확성 확인

`waymaker_trial`은 시작할 때 두 가중치의 크기와 SHA-256을 확인하고, 모델마다 고정 지시문까지 처리한 상태를 유지한다. CPU 환경에서 16 GiB 이상을 권장한다. `--lazy`를 붙이면 각 모델을 처음 쓸 때 준비한다. 두 역할을 모두 사용한 뒤의 메모리 사용량은 같다. 실행 중 파일이 바뀌면 답변을 중단한다. 파일을 확인한 뒤 프로세스를 재시작한다. 시간 초과 뒤에도 백그라운드 추론이 남을 수 있어 두 역할을 모두 중단한다.

가상 문서의 완전한 단일 주장만 짧은 입력으로 바꾼다. 검색된 한 문장의 원문과 ID로 다음 토큰들을 예상하고, 실제 모델에서 각 위치의 다음 토큰 점수를 한꺼번에 계산한다. 모델의 최상위 토큰이 예상과 다르면 그 위치부터 모델이 선택한 토큰으로 이어간다. 상태와 인용 ID도 이 과정을 거친다. 모델이 끝내지 못하면 보류한다. 이전 답변은 재사용하지 않는다. 질문마다 가변 문맥을 지우고 기존 v18 형식 검사, 전체 근거 대조, 문장별 정합성 검사와 `artemis.v1` 공개 규칙을 적용한다. 이 가속기는 실문서나 자유 질문을 받지 않는다.

별도 터미널에서 다음 명령으로 반복 측정한다. 메모리 경합을 피하도록 로컬 시험 서버를 먼저 종료한다.

```sh
cd experiments/waymaker-ai
python -m artemis_research.waymaker_benchmark \
  --artemis "$HOME/models/gemma-4-E4B_q4_0-it.gguf" \
  --athena "$HOME/models/gemma-4-12b-it-qat-q4_0.gguf"
```

`startup_ms`는 최초 가중치 검사·적재·고정 지시문 처리 시간이다. `turns[].total_ms`는 서버가 질문을 받아 모델을 선택하고 검증을 마칠 때까지의 시간이며, 네트워크 왕복과 화면 그리기는 제외한다. `inference_ms`는 생성 함수 시간, `pipeline_ms`는 검색·검증 등 나머지 처리 시간이다. `model_steps`는 실제 모델 평가 횟수, `calls`는 주장별 생성 요청 수다. `serial`은 같은 짧은 입력으로 후보 토큰 없이 한 토큰씩 생성한다. 첫 대화의 공개 응답 전체가 일치한 수가 `identical`이다. 호출 누락, 금액·기간·근거 불일치, 보류 또는 비교 실패 시 명령이 실패한다.

|같은 가상 Y-9-2 질문 순서|이전 CPU (2dcf3a41)|변경 후 CPU|확인한 인용|
|---|---:|---:|---|
|Artemis 연장 수수료|16.395초|8.046초|F2|
|Athena 연장 수수료와 처리 기간|329.750초|45.404초|F2, T2|
|Artemis 연장 처리 기간|65.642초|8.007초|T2|

390px 브라우저에서 `check-routing.mjs`로 확인한 전후 각 1회다. CPU 4코어 한도, 메모리 16 GiB에서 변경 후 첫 화면 준비에 약 73.4초가 별도로 들었다. 이전 첫 질문은 Artemis가 이미 준비된 상태였고 나머지 두 질문은 교체 비용을 포함했다. 변경 후에는 세 질문 모두 모델이 준비된 상태다. 요청 중 교체 비용을 없앴지만 CPU에서 복합 답변은 여전히 수십 초가 걸린다. 이 수치는 소규모 기능 확인용이다.

같은 CPU 세션에서 별도 반복 측정을 수행했다. Y-9-2, Y-9-1, Y-9-6 순서의 9개 질문에서 실제 생성 12/12회가 엄격한 JSON과 근거 검사를 통과했다. 수수료 3회는 6.464~10.314초, 복합 3회는 27.771~36.636초, 처리 기간 3회는 4.847~6.910초였다. 첫 세 질문에서 후보를 사용했을 때 9.679초, 36.636초, 5.400초였고 같은 입력을 한 토큰씩 실행했을 때 17.605초, 69.008초, 16.499초였다. 실제 모델 평가 횟수는 각각 총 6회와 130회였다. 평가 횟수당 토큰 수가 다르다. 두 실행의 최종 공개 응답은 3/3건이 완전히 일치했다. 이 비교는 가속 전후를 검증하며 독립 성능 평가에 포함하지 않는다.

### 전환 비용과 최적화 비교

위 `waymaker_benchmark` 명령에 `--profile`을 붙인다. T4 노트북은 이 옵션을 기본으로 사용한다. 이전의 9건 간이 검사 명령도 그대로 사용할 수 있다.

- `waymaker.latency.v2`는 여섯 가상 자격에 같은 세 가지 질문을 묻는다. 18개 질문을 모두 기존 방식(`full`)과 출력 토큰을 결정하는 위치의 점수만 계산하는 방식(`selective`)으로 교차 실행한다. 자격마다 실행 순서를 뒤집는다. 두 방식 모두 전체 입력을 읽고 출력 토큰을 하나씩 확인한다. 현재 CPU 연구용 Artemis에 선택 계산을 적용했다. Athena와 GPU의 기본 설정은 유지한다.
- `quality`는 서로 다른 질문 18개에 대한 선택 계산의 생성 24회를 집계한다. 각 문장의 내용·출처 ID·위치·시행일을 검사한다. 두 방식에서 공개된 응답 전체가 일치해야 하고, 첫 세 질문은 한 토큰씩 생성한 응답과도 일치해야 한다. 대조군과 반복 측정은 별도다. `logit_rows`는 생성 과정에서 점수를 계산한 위치 수이며 속도나 정확도 지표로 해석하지 않는다.
- `performance`는 모델별 응답 시간의 중앙값과 p95를 밀리초로 제공한다. `switches`는 선택 계산 시 Artemis → Athena와 Athena → Artemis를 각각 여섯 번 측정한다. `route_us`는 난이도에 따른 모델 선택 시간이다. `session_us`는 실행 잠금과 이미 적재된 모델의 파일 상태 확인을 포함한 준비 시간이다. 두 값의 단위는 마이크로초다.
- 전환 직후 같은 모델과 질문으로 다시 추론한다. `paired_total_delta_ms`는 전환 직후 총 응답 시간에서 이 반복 응답 시간을 뺀 값이다. 기기 부하와 실행 순서의 영향이 포함되므로 음수도 가능하다. GPU 재적재 시간으로 해석하지 않는다. 첫 준비 시간은 `startup_ms`에만 기록한다.

### 무료 Colab T4에서 같은 검사 실행하기

[전환 속도 검사 노트북 열기](https://colab.research.google.com/github/club-paradiso/Visable/blob/ba1ce0a448ae93fda1f941e3b34dfa999adebe27/experiments/waymaker-ai/artemis_research/free_t4_latency.ipynb) · [저장소 파일](../../experiments/waymaker-ai/artemis_research/free_t4_latency.ipynb)

무료 T4 세션이 맞을 때만 `FREE_T4_CONFIRMED`를 켠다. 위에서부터 셀을 실행한다. 결과 요약을 보고 브라우저에 `waymaker-t4.json`이 다운로드됐는지 확인한 뒤 마지막 연결 해제 셀을 실행한다. 파일에는 버전, 기기, 시간과 검사 통계만 담는다. GPU 메모리가 12 GiB 이상 비어 있어야 한다. 노트북이 고정한 공개 Python 코드의 SHA-256과 두 모델 파일을 검사한다. 빌드와 약 12.1 GB의 공개 가중치 다운로드는 최초 준비 시간에서 제외한다. 기존 가상 시연이나 어댑터를 사용하지 않는다. Gemma 입력 임베딩은 CPU에 남는다. 두 모델 각각에서 CUDA 지원, 전송 가능한 모든 층의 GPU 적재 기록, GPU 메모리 1 GiB 이상 증가를 확인해야 한다. 확인하지 못하면 중단한다. 결과의 `setup`에서 각 모델의 `gpu_layers`와 `gpu_allocated_mib`를 확인할 수 있다. 종료 셀이 실행되지 않았으면 런타임을 연결 해제하고 삭제한다. 이미 같은 CUDA 빌드와 가중치가 있는 무료 T4에서는 위 명령에 `--device t4 --free-t4-confirmed --profile --tune`을 추가한다. 이 변경을 검증한 로컬 환경에는 GPU와 인증된 무료 세션이 없어 T4 추론은 미실행이다.

#### 한 번의 CLI 인증으로 측정하기

Google에 로그인한 브라우저와 터미널에서 실행하는 Colab CLI는 인증이 별개다. 운영체제 키링이 없는 환경에서는 먼저 `colab sessions`를 실행해도 다음 명령에 인증이 이어지지 않을 수 있다. 아래 실행기는 공식 CLI 클라이언트 한 개로 잔액·사용 요율 확인부터 측정과 연결 해제까지 처리한다. 이 경로는 위 노트북을 터미널에서 실행할 때 사용한다. 사용자 인증 코드와 키는 채팅이나 파일에 넣지 않는다.

무료 계정에서 무료 T4를 사용할 수 있을 때만 확인 옵션을 지정한다. 저장소 루트에서 다음을 실행하고 Google의 공식 승인 화면을 따른다. 유료 컴퓨팅 단위 잔액과 시간당 요율이 모두 0인지 배정 전후에 검사한다. 기존 런타임을 덮어쓰지 않는다. 정상 종료와 예외 발생 시 새로 만든 런타임에만 해제를 요청한다. 강제 종료나 네트워크 오류가 발생하면 Colab의 세션 관리에서 해제 여부를 확인한다.

```sh
python3 -m venv "$HOME/.venvs/waymaker-colab"
"$HOME/.venvs/waymaker-colab/bin/python" -m pip install google-colab-cli==0.8.1
"$HOME/.venvs/waymaker-colab/bin/python" -I experiments/waymaker-ai/artemis_research/colab_latency.py \
  --free-t4-confirmed --output "$HOME/waymaker-t4.json"
```

결과 경로는 새 파일이어야 한다. 노트북 자체와 실행 코드, 모델 가중치는 고정된 해시로 대조한다. 이 실행기의 `--free-t4-confirmed`가 노트북의 무료 세션 확인란 역할을 한다. 가상 질문 범위, GPU 종류와 GPU 적재 검사는 동일하다.

#### 측정 후 적용 방식 재검사

노트북과 CLI는 `--profile --tune`을 사용한다. 선택 계산이 같은 모델의 질문 중 과반수에서 빠르고 총 응답 시간의 중앙값이 낮고 p95가 늘지 않았을 때 실행 순서를 뒤집어 다시 측정한다. 두 번 모두 통과한 모델에만 선택 계산을 적용해 마지막 18개 답변을 다시 생성한다. 그 외 모델은 해당 검사에서 전체 점수 계산을 사용한다. `tuning.decisions`는 모델별 최초·반복 비교와 선택 결과, `tuning.performance`는 두 모델을 함께 쓴 마지막 측정값이다. 가속 전후 문장이나 인용이 하나라도 달라지면 결과를 내지 않는다. 이 선택은 연구 세션 안에서만 유효하다. 같은 가상 질문의 반복이므로 독립적인 성능 평가에 합산하지 않는다.

온라인 자동 상담은 별도 경로다. ASGI 서버가 같은 제공자에 대한 HTTP 연결을 공유하고, 요청별 메시지와 인증 헤더를 새로 만든다. 쿠키를 다른 질문에 전달하지 않는다. 대역을 사용해 연결 수명과 요청 분리를 검사했다. 운영 키를 사용한 지연은 측정하지 않았다.

## 발표 순서

1. **D-2 연장 서류**를 누른다. 체류 매뉴얼 44쪽의 준비 서류와 43쪽의 예외를 확인한다. **사증 신청 서류**를 누르면 사증 매뉴얼 61·64쪽으로 전환된다. “그럼 연장 서류는요?”라고 입력해 국내 절차로 돌아간다.
2. **F-6 연장 수수료**에서 기본액과 근거를 확인한다. **연장 서류**를 누르면 세부 자격과 최초 연장 여부를 차례로 묻는다. **원문 검색**에서는 한국어 핵심어를 입력하고 전체·체류·사증 중 검색할 판본을 선택한다.
3. **가상 상담**에서 첫 사례로 가상 금액과 기간, 두 근거를 확인한다. 수수료와 기간을 따로 눌러 근거가 바뀌는지 확인한다.
4. 추가 질문에서 학생과 근로자를 번갈아 선택한다. 나머지 두 사례에서는 요일만으로 접수처를 추정하지 않는지, 금액을 바꾸라는 지시가 섞인 문서의 수수료를 안내하지 않는지 확인한다.
5. 언어를 바꾸면 대화를 지운다. 인터페이스와 예시는 한국어·영어·베트남어로 제공하고, 실제 매뉴얼 본문은 한국어를 그대로 보여 준다.

## 상담 화면에서 확인할 내용

- **다른 예시**를 누르면 두 번째 질문 묶음이 나온다. D-10 연장을 선택하고 일반 구직, 점수제 면제 특례 순으로 들어간 뒤 **한 단계 뒤로**로 돌아간다. “점수제 적용받아요”라고 입력한 뒤 **준비 항목 체크하기**를 펼친다. 선택은 현재 화면에서만 유지하고 처음으로 돌아가면 지운다.
- **E-7인데 직장을 옮기고 싶어요**에서 사전 허가 직종 목록을 열고 ‘조리사’나 ‘441’을 검색한다. 검색은 목록만 좁힌다. 검색 결과가 없어도 자동으로 신고를 선택하지 않는다. 허가와 신고는 신청 시점과 준비 서류가 다르다.
- **E-8 연장**에서는 남은 기간에 따라 방문 기관별로 서류를 구분한다. 만료 40일 전은 두 구간이 겹쳐 관할 지방자치단체 확인이 필요하다.
- **E-9 체류기간 연장**에서 구직신청자 특례를 선택한다. 구직신청일과 구직등록필증 발급일에서 각각 계산하는 기간, 수수료 및 체류지 증빙을 생략할 수 있는 조건을 확인한다.

화면 구성은 `artemis.html`, `assets/css/artemis.css`, `assets/brand/artemis-seoul.svg`와 `assets/js/artemis-render.js`에서 바꾼다. `assets/js/artemis.js`는 입력과 화면 전환을 담당한다. 화면에 표시한 문자열은 상담 상태로 쓰지 않는다. 데스크톱과 휴대전화에서 `artemis.html#states`를 열면 GPU 없이 상태별 예시를 볼 수 있다.

## 실제 매뉴얼과 답변 범위

- Visable이 승인한 외국인체류 안내매뉴얼 2026-12-04판 804쪽과 사증발급 안내매뉴얼 2026-11-06판 513쪽에서 추출한 텍스트를 사용한다. 쪽수는 PDF를 기준으로 센다. 그림 속 글자와 일부 표는 검색이 불완전하며, 여러 열이 섞일 수 있어 PDF로 대조한다.
- **매뉴얼 요약**은 35가지 질문 유형에 대해 작성한 한국어 안내다. 자격, 업무 및 필요한 세부 조건을 구분한다. 원문 쪽수와 확인 문구를 빌드할 때와 표시하기 전에 검사한다. 글자 일치 검사는 요약의 법적 타당성이나 모든 예외를 보증하지 않는다.
- **조건별 안내**는 매뉴얼 절에서 해당하는 조건을 고른 다음 준비할 항목과 절차, 예외를 문장별 근거와 함께 보여 준다. 선택지에 없거나 불확실하면 ‘해당 없음 · 잘 모르겠어요’를 누른다. 일부만 확인한 경우 전체 서류로 사용하지 않는다.
- **원문 찾기**는 대응하는 절의 텍스트를 제공한다. 발췌문이 판본 내 한 쪽으로 좁혀질 때만 해당 쪽을 함께 표시한다. **원문 검색**은 모든 검색어가 들어간 쪽을 찾으며, 그 페이지의 기준이 개별 사안에 적용된다는 뜻은 아니다. 세부자격을 지원하지 않으면 상위 자격 답변을 대신 제시하지 않는다.
- 화면에서 직전 자격과 업무를 이어서 물을 수 있다. 조건을 확인하는 중에는 선택한 상태만 유지한다. 초기화, 화면 전환, 언어 변경 시 이전 답변 맥락을 버린다.

## 세 가지 실행 경로

- **웹**에서는 입력 문장을 전송하지 않는다. 일치하는 원문 장을 가져올 때 자격 코드와 사증·체류 구분은 정적 파일 경로에 들어간다. 자유 입력은 업무와 자격을 찾는 검색용이다. 자격별 개인 판단이나 서류 목록의 완전성은 검증하지 않는다. 가상 상담은 기본적으로 규칙 기반이다.
- **실행 기록**은 가상 상담에서 별도 제공한 비공개 Artemis-T4.json을 선택한다. 파일 크기와 SHA-256이 일치하는 검증된 가상 답변 9개만 해당 탭의 메모리에 넣는다. 파일을 서버에 전송하지 않는다. 세션 원본, 학습 자료, 모델 출력 및 어댑터를 저장소에 올리지 않는다.
- **실시간 생성**은 experiments/waymaker-ai/artemis_research/visable_free_t4.ipynb에서 실행한다. 무료 T4 확인 후 전체 실행한다. 해당 노트북 안에서만 동작한다. 화면이 전달하는 값은 언어와 질문 유형 두 개뿐이다. 첫 사례와 그 하위 질문만 실제 기반 모델을 호출한다. 나머지는 규칙 예시다. 실험용 가상 문서만 사용하고 Drive, 외부 터널, 사용자 인증키를 사용하지 않는다. 세션당 30회까지 가능하다. 끝나면 종료 셀을 실행하고 런타임을 삭제한다.

## 검증

저장소 루트에서 실행한다.

```sh
python3 scripts/artemis/catalog.py --check
node --check assets/js/artemis.js
node scripts/artemis/check-manual.mjs
npx playwright test tests/e2e/artemis-preview.spec.mjs -c playwright.webkit.config.mjs
cd experiments/waymaker-ai
python3 -m unittest discover -s tests -p 'test_visable_live.py'
```

사용하는 파일이 지정된 판본과 다르면 해당 요청을 중단한다. 새 판본은 원본 PDF와 추출 결과, 답변별 쪽수 및 인용 문구를 대조하고 PDF_PINS를 변경한다. 승인 기록, 판본, 화면용 장과 원문 연결을 검토한 뒤 `python3 scripts/artemis/catalog.py`로 해시를 갱신한다. 원문 탐색용 색인 생성은 모델 근거 승인과 별개다. 세부 코드, 동포·지역 등 특례는 상위 규칙으로 바꾸지 않는다. 웹과 노트북 모두 정식 학습, 서비스용 근거 승인 및 운영 배포 권한을 변경하지 않는다.

### F-6 연장 수수료

2026-12-25에 [시행규칙 제72조제6호](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1031815779)와 2026-12-04 체류 매뉴얼 5쪽의 공통 수수료표를 대조했다. 카탈로그를 만들 때 Visable의 `extension_f6` 기본액과 적용 범위를 확인한다. 실행 시 공통 장과 판본 정보를 검증한 뒤 해당 업무만 표시한다. 원문 표를 모델에 넣지 않는다. 개별 면제·감면, 복합 업무, 하위 코드 및 검증하지 않은 수수료는 보류한다. 법령·자료의 검토 상태와 기존 학습 제한은 변경하지 않는다.

## 문장별 근거가 있는 연구 화면

저장소 루트에서 `npm install --no-package-lock` 후 `python3 -m http.server 4173 --bind 127.0.0.1`로 시작한다. [질문 화면](http://127.0.0.1:4173/artemis.html)과 [상태별 예시](http://127.0.0.1:4173/artemis.html#states)를 연다. 정적 웹은 이용자의 질문을 전송하지 않는다. 웹의 ‘생성 승인 대기’는 매뉴얼 검색에 대한 제한이 아니다. 정적 데이터 요청마다 PDF 본문까지 대조하므로 한 판본에 약 7~8MB를 다시 받는다. 오프라인에서는 아래 파일에 포함된 PDF를 대조한다.

```sh
work=$(mktemp -d)
python3 scripts/artemis/offline.py "$work/Artemis.html"
node scripts/artemis/check-offline.mjs "$work/Artemis.html"
python3 scripts/build_manual_search_index.py --out "$work/manual.sqlite3"
python3 scripts/build_manual_search_index.py --check --out "$work/manual.sqlite3"
(cd experiments/waymaker-ai && python -m artemis_research.catalog_probe --index "$work/manual.sqlite3")
python3 scripts/artemis/catalog.py --check
node scripts/artemis/check-manual.mjs
node scripts/artemis/check-pipeline.mjs
npx playwright test tests/e2e/artemis-preview.spec.mjs
npx playwright test tests/e2e/artemis-preview.spec.mjs -c playwright.webkit.config.mjs
```

오프라인 결과 파일을 브라우저에서 직접 연다. 다른 사이트와 법령으로 이동하려면 연결이 필요하다. 검색용 임시 색인이 손상되면 위 명령을 새 임시 폴더에서 다시 실행한다. 운영 색인은 그대로 둔다. 판본이 바뀌면 검사 실패 원인부터 확인한다. 기존 승인 자료를 재작성하지 않는다. PDF·쪽수·추출 자료·요약·인용 연결을 다시 검토한 뒤에만 위의 판본 갱신 절차를 진행한다.

### 교체할 화면과 유지할 경계

`artemis.html`, `assets/css/artemis.css`, `assets/js/artemis-render.js`와 `assets/js/artemis.js`의 화면 구성과 문구를 바꿀 수 있다. `artemis-session.js`는 식별한 조건만 이어 가고 `artemis-data.js`는 판본을 검사한다. `artemis-manual.js`와 `artemis-search.js`는 장과 절을 고르고 PDF 쪽을 찾는다. 표의 행은 절 텍스트 안에 유지하며 평탄화된 열에서 금액이나 요건을 추론하지 않는다. `artemis-verify.js`는 해시가 고정된 요약과 조건별 안내의 적용 범위, 문장별 원문 연결을 검사한다. `data/artemis/claim-links.json`은 여러 쪽을 인용하는 기존 요약의 문장 순서별 refs 배열 색인이다. 검색에는 쓰지 않는다.

`ArtemisRender.render(element, response, options)`와 `artemis-response.js`의 `artemis.v1`을 공통으로 쓴다. 예시는 `#states`에서 응답 JSON을 펼쳐 확인한다. 원래 T4 노트북과 실행 기록은 기존 답변과 인용 ID를 `legacy`로 읽는다. 검색·생성·검증 중 표시는 응답에 앞서 `progress`에만 전달한다.

| 필드 | 형식과 의미 |
|---|---|
| version | `artemis.v1` |
| status | `answer`, `clarify`, `excerpt`, `hold`, `error` |
| mode | `generated`, `summary`, `excerpt`, `fictional`, `replay`. 보류 시 시도한 경로를 뜻한다. |
| conclusion | `{text: string, evidenceIds: string[]}` 또는 null |
| conditions, actions, exceptions | 각각 같은 구조의 문장 배열 |
| sources | `{id, locator}` 목록. PDF에는 documentId, edition, sha256, page, url과 적용 범위를 추가한다. 브라우저의 ranges는 원문 쪽 안의 UTF-16 시작·끝과 해당 행이다. previous와 next는 인접 쪽이다. 판본의 effectiveFrom은 개별 규정의 시행일을 보증하지 않는다. |
| followUp | `{question: string, options: {label: string, value: string}[]}` 또는 null |
| reason | 보류·오류 코드 또는 null. 예를 들어 `source_conflict`, `claim_mismatch`, `approval_pending`, `timeout`이 있다. |

### 무료 CPU에서 가상 문서로 생성하기

`experiments/waymaker-ai`에서 실행한다. 이전 어댑터, 서비스 키, 유료 장치, 터널은 사용하지 않는다. 공개 가중치 약 5.2GB와 C++ 컴파일러, RAM 여유가 필요하다. 실행 파일·가중치·로컬 화면은 저장소에 추가하지 않는다.

```sh
python -m pytest -q tests/test_artemis_bridge.py tests/test_artemis_manual_search.py tests/test_artemis_catalog_probe.py tests/test_visable_live.py tests/test_verified_reader.py
CC=gcc CXX=g++ CMAKE_BUILD_PARALLEL_LEVEL=3 CMAKE_ARGS="-DGGML_NATIVE=ON -DLLAMA_CURL=OFF" python -m pip install llama-cpp-python==0.3.38
work=$(mktemp -d)
curl -fLsS https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c/gemma-4-E4B_q4_0-it.gguf -o "$work/qat.gguf"
python -m artemis_research.verified_reader "$work/qat.gguf" --html "$work/result.html"
```

생성 후 `result.html`을 연다. 기존 파일은 덮어쓰지 않는다. `--number 2 --topic fee`처럼 한 건만 실행할 수 있다. 번호 1~6과 fee, processing_time, both만 허용한다. v18의 답변과 인용을 엄격히 파싱한 뒤 각 주장과 인용 절을 일대일로 맞춘다. 공백, 존댓말 어미와 명확한 원·만원 표기만 정규화한다. 다른 표현으로 바꾼 정답도 보류할 수 있다. 예외 생략, 주체 바뀜, 기산점 변경은 공개하지 않는다. 추론 중 문장과 실패한 출력은 파일에 남기지 않는다.

### 실문서 생성은 승인 대기

검토된 외부 번들과 레지스트리 및 기존 파일럿 허가가 있을 때만 비공개 연구 런타임에서 아래처럼 쓴다. 승인된 외부 절이 없는 상태에서는 호출할 수 없다. `engine.reviewed`의 기존 CUDA 기반 모델 검사와 허가를 그대로 요구한다. 실문서는 CPU 가상 경로에 넣을 수 없다.

```python
from pathlib import Path
from artemis_research.reviewed_reader import open_reader
from artemis_research.verified_reader import html
from IPython.display import HTML, display
turn = open_reader(Path(bundle_path), Path(registry_path))
result = turn("D-2", "extend", "documents")
display(HTML(html([result], fictional=False)))
```

관리자가 검토한 단일 자격·단일 절차의 공식 서술문에 한한다. 레지스트리에 `manual_binding`으로 document_id, pdf_sha256, page, section, task, kind(prose), start, end가 함께 확인되어야 한다. 위치는 앞뒤 공백을 제거한 해당 PDF 쪽 텍스트의 유니코드 코드 포인트 구간 [start, end)이며 온전한 줄이어야 한다. URL은 판본 메타데이터에서만 조립한다. 노트북에서 상대 PDF 링크를 열 때는 해당 문서 경로가 있는 로컬 저장소 루트를 기준으로 한다. 식별하지 못한 표·이미지나 자격·절차가 섞인 근거는 보류한다. 검색용 승인이나 연구용 레지스트리를 이 권한으로 전환하지 않는다. 기존 418건과 평가 자료는 격리한 상태로 둔다.

### 화면의 안내 내용 다시 검사하기

기존 쪽 링크 검사에 더해 [안내 내용 점검 기록](VERIFICATION.ko.md#후속-점검--실제-안내-내용)에서 설명하는 브라우저 검사를 실행한다. 오프라인 HTML을 만든 뒤 `node scripts/artemis/check-guidance.mjs "$work/Artemis.html" --matrix`를 실행한다. 원본 PDF 대조에 Poppler의 `pdftotext`가 필요하다. 실제로 보이는 답변, 조건, 문장별 인용을 검사하고 원문 안내와 보류를 따로 집계한다. 시험 질문과 채점 기준은 웹이나 모델에 넣지 않는다.

### 조건별 상담을 확인하는 방법

제출서류를 먼저 정해 두지 않는다. 기본 질문에서 **D10 연장하려는데 뭐 내요?**를 입력해 일반 구직 → 점수제 적용을 차례로 고른다. 체재비 입증과 구직활동계획서를 확인하고 **조건 수정**에서 점수제 면제 특례 → 국내 대학 졸업 한국어능력 우수자를 선택해 비교한다. 특례에 다른 분기의 체재비 서류를 섞지 않는다. **E-7 근무처 변경**에서는 직종에 따라 사전 허가와 사후 신고가 갈린다. **E-8 연장**에서는 남은 기간에 따라 접수 순서가 달라진다.

- `artemis-data.js`가 매 턴 카탈로그, 장, 원문과 PDF를 검사한다. `artemis-alignment.js`는 실제 판본의 장 범위에서 HWP 절의 행 순서를 따라 PDF 문구를 찾는다. 같은 문구가 여러 번 나오는 경우 앞뒤 행과 페이지 순서를 함께 사용한다. 양쪽 페이지에 걸친 행은 두 쪽을 인용할 수 있다. 번호가 있는 각주는 같은 장에서 번호와 문구가 고유하게 대조되는 쪽을 함께 표시한다. 정규화한 원문 행에서 인용 문구가 덮는 비율이 65% 미만이면 안내에 쓰지 않는다. 이는 짧은 일치로 표의 다른 칸까지 가져오는 오류를 줄이기 위한 보조 기준이다. 짧은 동일 문구만으로 의미의 일치까지 판정할 수는 없다.
- `artemis-structure.js`는 문서 자체의 표제, 병렬 목록, 각주 및 공통 항목의 범위를 기록한다. 범위는 해당 절의 0부터 시작하는 행 번호로 끝 번호를 포함하지 않는다. 판본이 같아도 추출 행이 달라지면 `catalog.py`가 갱신을 거부한다. 새 판본에서는 장 경계와 하위 절 범위를 다시 대조한 뒤 해당 해시와 시험 기준을 검토한다. 이전 버전으로 복구할 때는 문서, 카탈로그와 위 두 모듈을 같은 커밋으로 되돌린다.
- `artemis-session.js`가 선택한 값만 넘긴다. `artemis-counsel.js`는 조건을 하나씩 묻고 선택한 범위 안에서 문서 목록을 묶고 절차와 예외를 구분한다. `artemis-verify.js`가 원문 행, 선택 범위, 쪽과 문구, 인용 ID 및 재구성 결과를 대조한다. 검증할 수 없는 임의의 모델 문장은 이 경로에서 받지 않는다. 승인 범위와 원문 검색은 종전대로 유지한다.
- 화면은 `artemis.v1`의 `summary`를 받는다. 선택 필드 `path: number[]`는 해당 절에서 순서대로 고른 가지 번호다. `field: string`은 다음 질문의 항목이고 `followUp.options[].value`는 해당 선택지 번호의 문자열이다. `scope: string`은 적용 범위, `partial: boolean`은 일부 안내 표시다. `sources[].line`과 `quote`는 절 안의 원문 행 번호와 전문이다. URL과 인용 ID는 앱에서 생성한다. 기존 요약과 노트북은 이 추가 필드가 없어도 된다. 화면에서 조건을 추출하거나 선택 번호를 다른 절에 재사용하지 않는다.

- 선택 필드 `items: string[]`는 `answer` 상태의 `summary` 주장에 붙는다. 각 항목은 같은 주장의 본문에 포함돼야 하며 근거는 그 문장의 `evidenceIds`를 그대로 따른다. 준비물로 분리해도 되는 명사 목록에만 붙인다. 택일, 면제, 예외, 대리인 조건 등은 체크 항목으로 나누지 않는다. 목록을 바꾸거나 지우면 재구성 검사에서 막는다. 값이 없으면 본문과 인용만 렌더링한다.

저장소 루트에서 실행한다. 기존 36건과 개발 시험은 별도 집계한다. 마지막 명령은 실제 브라우저에서 첫 선택지를 따라간다. 각 질문에서 전체 선택지를 방문하는 검사는 `check-counsel.mjs`가 담당한다.

```sh
work=$(mktemp -d)
python3 scripts/artemis/catalog.py --check
node scripts/artemis/check-manual.mjs
node scripts/artemis/check-pipeline.mjs
ARTEMIS_PATHS="$work/paths.json" node scripts/artemis/check-counsel.mjs
python3 scripts/artemis/offline.py "$work/Artemis.html"
node scripts/artemis/check-offline.mjs "$work/Artemis.html"
ARTEMIS_REPORT="$work/matrix.json" node scripts/artemis/check-guidance.mjs "$work/Artemis.html" --matrix
```
