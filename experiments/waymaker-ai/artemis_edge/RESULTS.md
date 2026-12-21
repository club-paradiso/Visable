# Artemis Edge · 실험 기록 · 2026-12-21

기준은 [Voice d16fe210](https://github.com/club-paradiso/Visable/commit/d16fe21063292df13a6567a8f50ae6d751ae5868), 별도 [Core ddf02574](https://github.com/club-paradiso/Visable/commit/ddf02574ba6a5b1064428e9cdeaf66e4b0dc14a9)다. Linux x86-64, Python 3.12, Node 24, FFmpeg, espeakng-loader 0.2.4, pjsua2-python 2.15.1.post1을 사용했다. 실제 민원인 데이터, GPU 추론, 유료 API·전화번호를 사용하지 않았다.

## 직접 실행한 검사

| 범위 | 결과 | 해석 |
| --- | --- | --- |
| Edge | Python 7/7, Node 6/6 | 인증 분리, 임의 질문·변형 WAV 차단, 답변 보류, 코드 검출과 3개 언어 예문 |
| Voice | 23/23 | 별도 기존 테스트. 전화 통화 성공률과 다르다. |
| Core | 41/41 | test_artemis_service.py 및 test_manual_references.py. 분리한 작업 트리에서 누락된 기존 검증 파일과 weights_store 모듈을 복원한 뒤 통과 |
| 브라우저 | Chromium 158, Playwright WebKit 26.5 모두 통과 | 390×844, 320·390·844px 가로 넘침 검사, 오프라인 재로딩, 복구, 원문 없는 예문 선택, 취소, 정적 캐시 7개만 확인 |
| Local | 브라우저별 1,200/1,200 | 고정 12개 문장의 언어와 의도를 100회 반복. 새로운 1,200문항이나 독립 정확도 평가가 아니다. |
| Hybrid | 브라우저별 12/12 보류 | 실제 Core 기본 엔진과 HTTP 통신. 근거가 없으므로 공개된 실질 답변 0건이 정상이다. 승인 모드의 정답률은 미측정 |
| Server | 브라우저별 3/3 재생 가능, 취소된 녹음 전송 0건 | 가상 마이크 또는 합성 톤 → AudioWorklet → 무음이 아닌 8 kHz WAV → Voice 고정 데모. 인식 모델은 호출하지 않았다. |
| PJSIP | 6/6 연결 및 DTMF·양방향 음성 검사 | 한 호스트의 두 통화 채널과 널 사운드 장치. Asterisk·Linphone·실제 Wi-Fi·PSTN은 경유하지 않았다. |
| G.711 | 36/36 WAV 생성·검증 | 3개 언어 × 3문장 × μ-law/A-law × 무잡음/15 dB 조건. 인식률은 미측정 |
| GGUF | Probe.c 객체 컴파일 통과 | 고정 llama.cpp 헤더로 Linux GCC -Wall -Wextra -Werror 검사. Apple 링크·실행·모델 적재는 미검증 |

WebKit의 Playwright 오프라인 플래그는 새로고침 시 내부 오류를 냈다. 따라서 양쪽에서 HTTP 서버가 응답을 전혀 주지 않도록 연결을 끊었고 Chromium에서만 오프라인 플래그도 적용했다. WebKit WPE에는 MediaRecorder가 없어 포맷 의존성을 없애고 PCM 경로를 두 엔진에서 확인했다. 두 브라우저 모두 iOS 시뮬레이터나 실제 Safari 결과가 아니다.

### 표본별 기록

| 언어 | Chromium 수신 ms | WebKit 수신 ms | eSpeak NG + FFmpeg ms | SIP 입력 상관계수 PCMU / PCMA | 응답 상관계수 |
| --- | ---: | ---: | ---: | --- | --- |
| 한국어 | 171 | 133 | 148.2 | 0.942 / 0.942 | 1.000 / 1.000 |
| 영어 | 155 | 204 | 145.5 | 0.925 / 0.925 | 1.000 / 1.000 |
| 베트남어 | 124 | 157 | 130.8 | 0.930 / 0.931 | 1.000 / 1.000 |

각 칸은 1회 표본이다. 수신 시간은 웹 요청 시작부터 본문 수신까지로, 발화 종료부터 검증된 답변 첫 음성까지의 시간이 아니다. 합성 시간은 별도 make_clips.py의 언어별 첫 문장 1건으로 데모 답변과 문장이 다르다. 이 수치를 더하거나 엔진 우열로 해석하지 않는다. eSpeak NG 원본과 PCMU·PCMA 왕복 변환 파일 9개를 생성하고 검증했다. 합성물은 저장소에 포함하지 않는다.

## 재현

[설치 안내](SETUP.md)의 디렉터리 배치와 가상환경을 사용한다. 브라우저 검사는 Playwright와 해당 브라우저 설치가 필요하다. SIP 검사는 별도 Linux 환경에서 위 PJSIP 바인딩과 NumPy를 준비하고 쓰기 가능한 개인 tmpfs를 사용한다.

```sh
python3 -m unittest -v test_bridge
node --test local.test.mjs
export ARTEMIS_ESPEAK_LIBRARY=1
export PYTHONPATH="$PWD/../../../../visable-core/experiments/waymaker-ai"
python3 browser_check.py
ARTEMIS_WEBKIT=1 python3 browser_check.py
(cd "$PYTHONPATH" && python3 -m pytest -q tests/test_artemis_service.py tests/test_manual_references.py)
(cd ../artemis_voice && python3 -m unittest test_voice test_turns)
(cd ../artemis_voice && python3 phone_bench.py)
(cd ../artemis_voice && python3 sip_loopback.py)
```

기본 Chromium 대신 기존 실행 파일을 지정하려면 ARTEMIS_TEST_CHROMIUM을 설정한다. 기본 eSpeak NG CLI를 쓸 때는 ARTEMIS_ESPEAK_LIBRARY를 설정하지 않는다. 실행 전후로 호스트 부하, 버전과 실패 횟수를 함께 기록한다.

## iPhone 실측 대기표

| 측정 | 방법 | 현재값 |
| --- | --- | --- |
| GGUF 적재·TTFT·생성률 | 모델 읽기부터 컨텍스트 준비까지 loadMs, 준비 후 토큰화부터 첫 비종료 토큰까지 firstMs. 이후 (출력 수−1)/(마지막−첫 토큰 초). 토큰 2개 미만이면 생성률 제외 | 미측정 |
| 메모리·열·지속 동작 | getrusage의 프로세스 생애 최대 RSS 바이트. 개별 모델 점유량과 구별한다. 매 조건 앱을 재시작한다. thermal 0/1/2/3은 정상/약간 높음/심각/위험. 새 반복 전 2 이상이면 중지 | 미측정 |
| 배터리 | 충전 해제, 밝기 고정, 동일 작업의 반복 시간과 시작·종료 잔량 차이(%p) 기록. 짧은 0 변화로 무소모를 주장하지 않는다. | 미측정 |
| TTS·STT | 첫 버퍼와 전체 PCM 생성 시간, 기기 내 인식 시작부터 최종 결과까지 별도 기록. 동일 문장으로 Apple과 eSpeak를 들어 명료도·자연스러움·코드 구별을 각각 1~5점으로 평가한다. Apple은 원래 샘플레이트, eSpeak는 8 kHz이므로 채널 차이를 기록한다. | 미측정 |
| 코드 및 오프라인 | 문장 일치와 D-2 표기 검출을 분리한다. 표기 존재만으로 정답을 판정하지 않는다. 다운로드 전후와 비행기 모드 재시작, 로컬 STT 미지원 시 차단을 따로 검사한다. | 미측정 |
| 통화와 복구 | 연결/시도, 송수신·DTMF·중단·재발신 성공 수, 발화 종료부터 첫 응답까지 시간, Wi-Fi 복귀부터 재등록까지 시간. 언어·코덱별로 구분한다. | 미측정 |
| Visable 모바일 QA | 390px 세로와 가로, 키보드 열기, Dynamic Type, VoiceOver, 권한 거절, 잠금·백그라운드 복귀 및 캐시 제거를 확인한다. 기존 서비스 QA는 별도 개발 환경에서 합성 문장만 사용한다. | 미측정 |

기기에서 전송할 자료는 OS·엔진·언어·조건과 집계값뿐이다. 실패한 언어를 0ms로 기입하지 않는다. 소수의 반복 결과로 24시간 운영 안정성, 법적 정확성, Core 교체 가능성을 결론 내리지 않는다.
