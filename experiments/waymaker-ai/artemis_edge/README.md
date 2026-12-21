# Artemis Edge · iPhone 12 실험실

전용 Wi-Fi 연구 단말과 기존 컴퓨터에서 쓰는 실험 도구다. 공개 민원 서비스로 설치하지 않는다. 테스트 문장 외의 개인정보를 읽거나 입력하지 않는다. [실험 기록과 미측정 항목](RESULTS.md) · [내선 7000 및 iPhone 설치](SETUP.md)

빠른 시작은 [설치 안내](SETUP.md)를 따른다. 기존 컴퓨터의 Edge 디렉터리에서 `python3 lab.py`를 실행하면 로컬 분류와 음성 데모를 시험할 수 있다. Core를 포함하려면 같은 안내의 `--core-root` 예제를 사용한다.

## 구성과 선택

- **Core** main의 `artemis_service`([#841](https://github.com/club-paradiso/Visable/pull/841))가 근거, 공개 여부와 언어를 결정한다. Gemma 4 E4B, 학습 승인, 기존 평가셋과 게이트는 그대로다. 미승인 어댑터를 사용하지 않는다. 검토된 근거와 승인 없는 기본 모드에서는 실질 답변을 기대하지 않는다.
- **Voice** [#839](https://github.com/club-paradiso/Visable/pull/839)의 기존 AGI와 Voice 서버가 SIP, 음성인식, 자격 코드 확인과 TTS를 맡는다. 실제 모델 경로는 기존 승인과 로컬 자원이 모두 있어야 한다. 데모는 고정 문장만 들려준다.
- **Edge**는 독립 실행하는 로컬 웹 앱과 선택형 iOS 측정 코드다. `bridge.py`는 전용 루프백 포트만 연다. 웹 자산과 데이터는 Visable 운영 빌드에 등록하지 않는다. iPhone에서 SIP는 Linphone으로 연결한다. 브라우저 녹음은 한 차례씩 WAV를 주고받는다. SIP 등록, WebRTC 미디어 서버, 상시 백그라운드 실행은 구현 범위 밖이다.

| 모드 | 단말에서 하는 일 | 기기 밖 데이터와 실패 처리 | 지연과 정확도에 미치는 요인 |
| --- | --- | --- | --- |
| Local · 기본 | 언어 추정, 민감 패턴, 자격 코드와 의도 분류, 도움말 | 입력은 전송하지 않는다. 설치 후 오프라인 사용 가능. 법률 질문은 보류 | 규칙 실행 시간만 필요. 철자·혼합 언어·이름 탐지 한계 |
| Hybrid · 우선 연구 | 문장과 시나리오 일치 검사 후 ID 전송 | 언어와 예문 ID만 전송. 서버가 고정 질문을 복원. 근거·공개 경로 불일치나 단절 시 보류 | 원음 업로드 없이 Core 왕복과 검증 필요. 자유발화 연동은 미검증 |
| Server · 전화 비교 | 웹 녹음·재생, 또는 별도 SIP 앱 | 원음이 개인망 호스트로 전달된다. 오류 시 중단 후 직접 재시도 | 서버 ASR·Core·TTS 및 통신 비용이 지연에 포함. 8 kHz 코드 오인식 가능 |

세 경로 모두 추가 유료 서비스가 필요 없다. 기존 전력·인터넷과 장비 자원은 사용한다. 성능 우위를 실측한 것은 아니다. 먼저 Local로 단말을 확인하고, 개인정보 표면이 작은 Hybrid를 연구 기본 경로로 삼는다. 전화 품질은 Server와 실제 SIP에서 따로 비교한다. 새 GPU 구매나 클라우드 임대를 전제하지 않는다.

### 경계와 데이터 처리

1. 전용 HTTPS 출처의 역방향 프록시만 Edge 8780에 접근한다. 모바일에는 단말 전용 임시 키만 입력한다. Core 8770, Voice 8765와 각각의 토큰은 호스트에 둔다. API는 Bearer 인증, 고정 경로, 입력 크기, 동시 요청 수, 타임아웃을 검사한다. 브라우저 키는 탭 이탈 시 지운다. 개인 브라우징, 자동 입력·암호 저장 및 클라우드 키보드 기능 끄기를 권장한다.
2. Hybrid `POST /ask` 예시는 `{"lang":"ko","id":"extension"}`이다. 자유 입력과 추가 필드는 거부한다. Core에는 `POST /v1/ask`로 선택 언어와 저장소의 합성 질문만 전달한다. `route=artemis`, 언어, answered/partial, 출처, 기준일 및 고지를 확인한다. 검증된 답변과 제한 고지를 자르지 않는다. 재질문·복합 질의·장애는 보류한다. 자체 규칙만으로 자격 유효성, 법률 정확도 또는 비식별화를 보증하지 않는다.
3. Server의 `POST /turn/{ko,en,vi}`는 모노 8 kHz PCM16 WAV를 최대 15초 보낸다. 녹음 시작 전 예문과 전송 안내를 읽는다. 전송 전 중단은 폐기, 전송 후 중단은 이후 응답만 취소한다. Voice의 확인 요청이 있으면 같은 WAV와 X-Confirm을 명시적 확인 후 다시 보낸다. 85초 또는 중단 시 기기 사본을 놓는다. 이미 받은 서버 처리는 완료될 수 있다. 브라우저에서 여러 턴의 주제를 잇지 않는다.
4. 애플리케이션은 녹음·원문·전사·키를 파일이나 로그에 보관하지 않는다. 재생 중인 답변은 중단 또는 화면 이탈 때 해제한다. 메모리 물리 소거는 보장하지 않는다. 서비스 워커에는 정적 파일 7개만 허용한다. 정적 파일이 바뀌면 sw.js 캐시 버전도 올린다. 기기 저장공간 정책으로 캐시가 지워질 수 있다. iOS 앱은 합성 표본을 사용하며 측정 로그만 사용자가 직접 공유할 수 있다. PBX와 프록시 로그는 별도로 제한한다.
5. 실제 전화망 연결, 상시 운영, 사용자 음성 수집은 승인된 기능이 아니다. 추가 언어는 단말의 음성·오프라인 인식 지원을 확인하고 별도 평가·검토를 거친 뒤에만 Core와 Voice의 지원 범위를 바꾼다. 미지원 시 영어로 자동 전환하지 않는다.

## 기술 적합성

대상은 [A14 Bionic iPhone 12](https://support.apple.com/ko-kr/111876)다. [iOS 26 호환 목록](https://support.apple.com/ko-kr/guide/iphone/-iphe3fa5df43/ios)에 들어 있지만 현재 설치 버전·여유 공간·배터리 상태는 모른다. 아래 버전은 조사한 소스의 하한이며 이 단말에서 실행했다는 뜻이 아니다.

| 후보 | 확인한 근거 | 판단 |
| --- | --- | --- |
| llama.cpp · GGUF · Metal | [Apple 빌드 스크립트](https://github.com/ggml-org/llama.cpp/blob/ca717f3052fc52acb9c0849df901ced6dab34150/build-xcframework.sh) iOS 16.4, Metal 활성화. [Apple GPU 표](https://developer.apple.com/metal/Metal-Feature-Set-Tables.pdf) A14는 Apple7 | 짧은 컨텍스트, 단일 실행, 선택적 측정만 지원. Metal 오프로딩 요청과 실제 GPU 사용률은 다르다. |
| Gemma 4 E4B | [Google QAT Q4_0](https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/tree/main) 텍스트 GGUF 5.15 GB, 별도 mmproj 992 MB | 파일 크기는 RSS가 아니다. 캐시와 앱 메모리까지 필요한 만큼 전체 모델 적재를 시도하지 않는다. |
| 경량 후보 | [Qwen2.5 0.5B Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) Q4_K_M 약 491 MB | 선택적 속도 대조군. 600 MB 파일 상한, 256 토큰 문맥, 최대 32개 출력. 모델 문장을 표시·저장·전달하지 않는다. 한국어와 베트남어 품질 미확인. |
| [Core ML](https://developer.apple.com/documentation/coreml) | 기기 내 실행, 모델·연산에 따라 CPU, GPU, Neural Engine 활용 | GGUF를 그대로 불러오는 경로가 아니다. 호환 모델과 변환 검증이 필요하다. |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp/blob/c331e9ca30b539cb5104150cabd654b6d6cd011c/build-xcframework.sh) | 확인한 XCFramework 스크립트 iOS 16.4. [Core ML 인코더](https://github.com/ggml-org/whisper.cpp#core-ml-support) 선택 가능 | Apple STT 미지원 시 multilingual tiny, 다음으로 base를 비교한다. 영어 전용 .en 제외. 별도 설치 전에는 미지원 상태로 둔다. |
| [WhisperKit](https://github.com/argmaxinc/argmax-oss-swift/blob/65e902c3126d23ee1c0bfe1bbecea5216b108a68/Package.swift) | 조사한 패키지 iOS 16, Swift 도구 5.10 | Swift/Core ML 대안. 사전 확보한 로컬 모델만 쓰는 구성과 A14 지연은 미검증이다. |
| [Apple Speech](https://developer.apple.com/documentation/speech/sfspeechrecognitionrequest/requiresondevicerecognition) | 지원 여부와 인식기 상태 확인 후 requiresOnDeviceRecognition 지정 | 권한 거절, 리소스 미설치, 언어 미지원 시 실패 처리한다. 온라인 인식기로 대체하지 않는다. Safari의 받아쓰기나 Web Speech는 이 보장을 대체하지 않는다. |
| [AVSpeechSynthesizer](https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer/write%28_%3Atobuffercallback%3A%29) | 설치된 언어별 음성으로 버퍼 생성. [고품질 음성 다운로드](https://support.apple.com/en-ca/111798)가 필요할 수 있다. | 단말 청취와 합성 시간 비교용이다. 전화 오디오로 주입하는 경로가 없다. 서버는 eSpeak NG를 유지한다. |
