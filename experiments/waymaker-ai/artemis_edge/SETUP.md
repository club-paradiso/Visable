# iPhone 12 실험 순서

SIM, 공중전화번호, 유료 개발자 가입이 필요 없다. 기기의 iOS 버전, 여유 저장 용량, 배터리 성능 상태를 먼저 적는다. 실험 데이터에는 일련번호·Apple 계정·IP·연락처를 남기지 않는다. 기존 Mac 또는 Linux 호스트와 별도 실험용 Wi-Fi를 사용한다.

## 1. Safari와 로컬 데모

컴퓨터에 Python 3.11 이상, FFmpeg, eSpeak NG를 준비한다. Mac에 이미 Homebrew가 있다면 `brew install ffmpeg espeak-ng`로 준비할 수 있다. eSpeak NG 실행 파일 대신 별도 가상환경에 `python3 -m pip install espeakng-loader==0.2.4`를 설치하고 `export ARTEMIS_ESPEAK_LIBRARY=1`을 설정해도 된다. 저장소를 새 위치에 받아 기존 작업 트리를 그대로 둔다.

```sh
git clone --depth 1 --branch research/artemis-edge-iphone12 https://github.com/club-paradiso/Visable.git visable-edge
cd visable-edge
git fetch --depth 1 origin research/artemis-core-replay-service
git worktree add --detach ../visable-core FETCH_HEAD
cd experiments/waymaker-ai/artemis_edge
python3 lab.py --core-root ../../../../visable-core/experiments/waymaker-ai
```

1. 개인 터미널에 표시된 주소를 **같은 컴퓨터**에서 연다. Local은 키가 필요 없다. Hybrid와 Server에서는 화면의 연구 단말 키에 그 터미널의 임시 실험 세션 키를 넣는다. 프로세스 종료 시 무효화되며 요청마다 소진되는 키는 아니다. 명령 기록이나 스크린샷에 남기지 않는다. Core 작업 트리가 없으면 `python3 lab.py`로 Local과 Voice 데모만 쓸 수 있다.
2. iPhone의 localhost는 컴퓨터가 아니다. 해당 호스트의 **사설 인터페이스에만** 전용 HTTPS 역방향 프록시를 열고 방화벽에서 iPhone만 허용한다. 기존에 신뢰한 개인 인증서가 있으면 아래 Caddy 예시의 이름·주소·인증서 경로를 실제 값으로 바꾼다. 기본 사이트와 포트를 공유하지 않는다. DNS 또는 mDNS로 호스트 이름을 확인한다. 접근 로그·본문 기록·라우터 포트 포워딩을 끈다.
3. Safari에서 개인 HTTPS 주소를 열고 ‘홈 화면에 추가’를 선택한다. 설치된 앱을 한 번 온라인으로 열어 ‘오프라인 준비됨’을 확인한다. 비행기 모드에서 Wi-Fi까지 끈 뒤 재실행하고 도움말과 분류 검사를 실행한다. 다시 Wi-Fi를 연결하고 Hybrid 예문을 확인한다. Server는 녹음 시작, 예문 낭독, 끝내고 전송 순이다. 마이크 권한은 이때만 필요하다. 재생이 차단되면 오디오 컨트롤을 누른다.

```caddyfile
{
    auto_https disable_redirects
}
https://artemis.local:8443 {
    bind 192.168.1.20
    tls /private/lab/server.crt /private/lab/server.key
    request_body {
        max_size 241KB
    }
    reverse_proxy 127.0.0.1:8780
}
```

무료 사설 인증서가 필요하면 본인이 관리하는 격리된 [Caddy 로컬 CA](https://caddyserver.com/docs/automatic-https#local-https)를 쓸 수 있다. 위 tls 행을 `tls internal`로 바꿔 개인 호스트에서 실행한다. CA 개인키는 복사하지 않는다. 지문을 별도로 확인한 본인의 로컬 루트 공개 인증서만 설치하고 [Apple 신뢰 설정](https://support.apple.com/ko-kr/102390)을 따른다. 신뢰 범위가 넓으므로 실험 후 프로파일을 제거한다. 인증서 경고를 무시하지 않는다. 안전한 HTTPS 연결이 어려우면 컴퓨터의 루프백과 아래 SIP 또는 독립형 앱만 시험한다.

## 2. 무료 SIP · 내선 7000

**7000은 해당 실험용 PBX 안에서만 쓰는 내선이다.** 휴대전화 기본 전화 앱으로 걸지 않는다. 통신사 회선·트렁크·외부 발신 경로는 만들지 않는다.

1. 기존 컴퓨터의 분리된 Linux 환경에 지원 중인 Asterisk와 PJSIP/AGI, FFmpeg, eSpeak NG 및 Python을 준비한다. 공식 [빌드 및 설치 안내](https://docs.asterisk.org/Getting-Started/Installing-Asterisk/)를 따른다. 설치 전부터 외부 SIP/RTP 유입을 차단한다. 내부망에서도 전용 인증 Wi-Fi나 암호화된 개인 VPN에서만 시험한다. 일반 무선망에서 평문 SIP/RTP를 쓰지 않는다.
2. [Voice 구성 안내](../artemis_voice/README.md)의 tmpfs와 실행 계정을 구성한다. `/run/artemis-voice`를 asterisk 소유 0700으로 만들고 `agi.py`를 실제 AGI 디렉터리의 `artemis_voice.py`에 실행 가능하게 설치한다. `ARTEMIS_VOICE_TOKEN`은 호스트에서 `python3 -c 'import secrets; print(secrets.token_hex(32))'`로 생성하고 Asterisk 서비스와 Voice 프로세스에만 같은 값을 제공한다. 환경 파일은 관리자 전용으로 둔다. 셸 기록·저장소·전화 앱에는 넣지 않는다. 프록시 환경에서는 `NO_PROXY=127.0.0.1,localhost`를 지정한다.
3. [pjsip.conf.example](../artemis_voice/pjsip.conf.example)의 로컬 계정 부분만 포함한다. SIP 비밀번호는 별도 난수로 교체한다. [extensions.conf.example](../artemis_voice/extensions.conf.example)을 해당 PBX에만 포함한다. 인증된 단말에만 `artemis-voice-inbound` 문맥을 부여한다. 기존 전송 설정이 없으면 아래처럼 VPN 사설 주소에 바인딩한다. RTP는 rtp.conf의 실제 범위만 피어에 허용하고 다른 인터페이스에서 차단한다. 녹음, CDR/CEL, SIP 디버그와 앱 통화 이력 동기화를 끈다.

```ini
[edge-vpn]
type=transport
protocol=udp
bind=10.8.0.1:5060
```

4. `lab.py`는 SIP용 서버를 열지 않는다. 별도 터미널에서 `cd ../artemis_voice` 후 `python3 voice.py --mode demo`를 실행한다. Asterisk 재시작 후 관리자 콘솔에서 `pjsip show endpoint artemis-local-test`, `dialplan show 7000@artemis-voice-inbound`를 확인한다. 웹과 함께 고정 포트를 쓰려면 동일 호스트에서 세 개의 서로 다른 토큰을 지정하고 데모 실행기 대신 `python3 bridge.py`와 [Core](https://github.com/club-paradiso/Visable/pull/838)의 `python3 -m artemis_service.server`를 별도 실행한다.
5. iPhone에 무료 [Linphone](https://apps.apple.com/kr/app/linphone/id360065638)을 설치한다. 확인한 한국 스토어 최소 버전은 iOS 15다. 타사 SIP 계정 추가에서 사용자와 인증 ID를 `artemis-local-test`, 도메인과 프록시를 개인 PBX 주소, 비밀번호를 SIP 전용 값으로 설정한다. 전송 방식은 서버와 맞춘다. 외부 STUN·TURN·푸시·연락처 동기화를 사용하지 않는다. PCMU/PCMA 및 RTP 이벤트 DTMF(RFC 4733)를 선택한다. 마이크와 로컬 네트워크 접근을 허용하고 앱을 전면에 유지한다.
6. `pjsip show contacts`에서 등록을 확인한 뒤 `sip:7000@10.8.0.1`의 주소를 실제 사설 IP로 바꿔 건다. 1 한국어, 2 영어, 3 베트남어. 예문만 말하고 #으로 제출한다. 답변 중 #은 건너뛰기, 9는 재생, *는 종료다. 검토 모드에서 자격 코드 확인이 나오면 1은 확인, 2는 폐기다. 데모는 실제 인식이나 자격 판정을 하지 않는다.
7. 3개 언어 × 2개 코덱을 각 3회 시험한다. 연결 후 한 번은 Wi-Fi를 끊고 복귀해 재등록·재발신한다. 실패한 시도도 분모에 넣는다. 종료 후 단말 계정을 삭제하고 개인 테스트 리스너와 임시 키를 폐기한다. 웹에서 WebRTC 전화로 확장하려면 별도 인증 WSS와 DTLS-SRTP를 갖춘 [Asterisk WebRTC 구성](https://docs.asterisk.org/Configuration/WebRTC/Configuring-Asterisk-for-WebRTC-Clients/)이 필요하다. 현재 WAV 경로와 호환된다고 가정하지 않는다.

## 3. 선택형 iOS 계측 앱

무료 [Personal Team](https://developer.apple.com/help/account/basics/about-your-developer-account/)은 App ID 최대 10개, 플랫폼별 기기 최대 3대, 설치 프로비저닝 프로파일 유효기간 7일 제한이 있다. 만료 시 다시 빌드·설치해야 한다. 장기 실행 경로로 쓰지 않는다. Xcode가 현재 기기 OS를 지원하는지 [호환 표](https://developer.apple.com/support/xcode/)에서 확인한다.

1. Mac Xcode에서 iOS App을 SwiftUI와 Swift 5 언어 모드, iOS 16.4 이상으로 생성한다. 기본 App 진입점은 유지하고 기존 ContentView.swift를 [EdgeLab.swift](ios/EdgeLab.swift)로 교체한다. Target Info에 `NSSpeechRecognitionUsageDescription`을 ‘합성 예문의 기기 내 인식 성능 측정’으로 설정한다. 네이티브 앱은 실제 마이크를 열지 않는다.
2. 위 Edge 폴더에서 `python3 make_clips.py ~/ArtemisSynthetic`를 실행한다. 새 폴더의 WAV 9개와 [profile.json](web/profile.json)을 앱 타깃 Copy Bundle Resources에 개별 추가한다. 선택적으로 Info의 문자열 `EdgeLabOrigin`에 본인의 `https://artemis.local:8443`처럼 경로 없는 전용 .local 출처를 지정한다. Hybrid 인식은 D-2 예문 끝의 구두점과 대소문자를 제외하고 문장이 일치할 때만 브라우저 링크를 표시한다. 링크는 언어와 예문 종류만 선택한다. 내용을 다시 보고 키를 넣은 뒤 직접 요청한다.
3. 개인 Apple 계정과 Personal Team을 선택해 고유 번들 ID 및 자동 서명을 설정한다. 보유 중인 케이블로 연결하고 신뢰·개발자 모드를 정상 절차로 승인한 후 실기기를 선택해 Run한다. 기기에서 언어별 음성을 먼저 준비하고 권한을 확인한다. 기기 내 인식 불가 시 미지원으로 기록한다. 비행기 모드 및 Wi-Fi 꺼짐을 직접 확인한 경우에만 앱 토글을 켠다. 토글은 무선 기능을 제어하지 않는다.
4. 먼저 언어별 1회, 이후 5회와 최대 20회 반복을 비교한다. 로그의 simulator와 physical-device를 분리한다. 음성 이름과 OS 버전, 충전 여부, 저전력 모드, 여유 용량과 시작 조건을 함께 기록한다. 저장은 공유 버튼으로 명시적으로만 한다.
5. **선택 GGUF 시험**은 충분한 여유 공간과 배터리가 확인된 뒤에만 한다. [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/ca717f3052fc52acb9c0849df901ced6dab34150) 해당 커밋에서 `./build-xcframework.sh ios-device`로 빌드한다. 생성된 llama.xcframework를 앱에 연결하고 Probe.c와 Probe.h를 추가한다. Objective-C Bridging Header를 Probe.h 경로로, Active Compilation Conditions를 기존 값에 EDGE_LLAMA 추가로 설정한다. 리뷰한 소형 Q4_K_M 파일 하나만 체크섬·모델명과 함께 별도로 기록하고 edge.gguf라는 이름으로 번들에 넣는다. 가중치와 빌드 산출물을 커밋하지 않는다. 메모리 경고·발열·종료 시 즉시 중단한다. GGUF 옵션 없이도 다른 시험을 실행할 수 있다.
