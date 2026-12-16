# Visable Express 발신 회선 연결

수신처는 제주출입국·외국인청 민원인용 팩스 064-741-5497로 고정돼 있습니다. 발송을 담당할 별도 회선과 전용 Linux 호스트가 필요합니다. 아래는 Debian/Ubuntu의 systemd 환경에서 기존 HylaFAX를 사용하는 설치 예시입니다. 현장 장비가 확인되지 않았다면 새 계정·클라우드 서버·유료 회선을 만들 필요가 없습니다.

## 1. 장비 확인

- 발신에 사용할 일반 전화선 또는 팩스 호환 인터넷전화의 아날로그 포트
- 전화선에 연결할 팩스 송신 지원 모뎀과 이를 연결할 Linux 호스트
- 호스트를 관리할 권한 및 승인된 HTTPS 연결 경로

별도의 SIP 트렁크가 있는 경우에는 해당 회선의 팩스 전송 지원 여부와 T.38 또는 G.711 호환성을 운영자에게 확인하고, 해당 방식에 맞는 게이트웨이를 별도로 구성합니다. 아래 설치 예시는 직접 연결한 모뎀을 전제로 합니다.

## 2. 발신 호스트 준비

배포 전 기존 [운영 전 점검 문서](../../../docs/forms_official/EXPRESS.md)의 회선·정보보호·폐기 항목을 확인합니다. 기존 공용 팩스 서버의 설정이나 대기열을 변경하지 마세요.

전용 호스트에서 관리자 권한으로 다음 패키지를 설치합니다.

```sh
sudo apt-get install hylafax-server hylafax-client poppler-utils gunicorn python3
sudo faxsetup
sudo faxaddmodem
faxstat
```

모뎀 설정은 실제 기기와 회선을 확인하여 선택합니다. faxstat에 모뎀이 나타나도록 배포판의 모뎀 서비스 및 큐 관리 서비스를 시작합니다. HylaFAX 서버 포트(4559)는 외부에 공개하지 않고 전용 로컬 서비스 계정에만 필요한 권한을 부여합니다. 팩스 수신 및 다른 수신번호로의 발송은 회선/서버에서 제한합니다.

## 3. 릴레이 설치

Visable 저장소의 루트에서 관리자 권한으로 실행합니다.

```sh
id visable-fax >/dev/null 2>&1 || sudo useradd --system --user-group --create-home --home-dir /var/lib/visable-fax --shell /usr/sbin/nologin visable-fax
sudo install -d -m 0755 /opt/visable-fax
sudo install -m 0644 ops/fax/relay.py ops/fax/preflight.py /opt/visable-fax/
sudo install -d -m 0700 /etc/visable-fax
sudo install -m 0644 ops/fax/deploy/visable-fax.service /etc/systemd/system/
```

전용 계정의 /var/lib/visable-fax/.hylarc에 다음을 설정하고 소유권을 visable-fax 계정으로, 접근 권한을 0600으로 제한합니다.

```text
JobFmt: "%j|%a|%v"
```

/etc/visable-fax/relay.env 파일을 관리자만 읽을 수 있는 0600 권한으로 생성합니다. 비밀값을 저장소나 채팅에 복사하지 마세요. 아래 명령은 파일이 이미 있으면 변경하지 않습니다.

```sh
sudo python3 - <<'PY'
import os, secrets
fd = os.open("/etc/visable-fax/relay.env", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "w") as f:
    f.write("FAX_RELAY_SECRET=" + secrets.token_hex(32) + "\n")
PY
```

공개 TLS 연결을 만들기 전에 다음 점검을 완료합니다.

- /run/visable-fax 와 HylaFAX의 문서·대기열 임시 보존 정책, 스왑·백업·장애 시 삭제를 확인합니다.
- 운영 전용 서버의 전송 완료 문서는 지체 없이 폐기하고 전송 결과 확인에 필요한 최소 메타데이터만 남기도록 설정합니다. 공유 큐에는 일괄 삭제 명령을 실행하지 않습니다.
- 기관의 사용 승인, 출력물 수령 방법 및 고유식별정보의 처리 근거와 고지 내용을 확인합니다.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now visable-fax.service
sudo systemctl is-active visable-fax.service
sudo journalctl -u visable-fax.service -n 30 --no-pager
```

서비스의 시작 전 점검은 모뎀 탐지, 실행 파일, 전용 임시 디렉터리 및 비밀값의 유무만 검사합니다. 문서를 보내지 않으며 비밀값을 출력하지 않습니다.

## 4. Vercel 연결

승인된 TLS 프록시에서 127.0.0.1:9162 로 /ready, /verify, /send, /status POST만 전달합니다. 4,000,000바이트로 본문을 제한하고 요청 본문·인증 헤더의 저장 및 디스크 버퍼링을 금지하고 속도 제한을 적용합니다. 호스트의 외부 접근은 HTTPS로 한정합니다.

외부에서 접근 가능한 HTTPS origin 및 같은 비밀값을 준비한 다음에만 Vercel visable 프로젝트의 Production 변수 FAX_RELAY_ORIGIN, FAX_RELAY_SECRET, FAX_NOTICE_KO, FAX_NOTICE_EN을 설정합니다. FAX_RELAY_SECRET은 비밀 환경변수로 지정합니다. 배포 후 GET /api/express-fax의 상태가 available, provider가 hylafax인지 확인합니다. 발신 장비가 부재하거나 연결되지 않은 상태에서는 임의의 주소나 인증값을 등록하지 않습니다.

승인된 관리 단말에서 FAX_RELAY_SECRET을 비밀 환경변수로 설정한 후, 다음 명령에 실제 HTTPS origin을 전달하면 문서를 전송하지 않고 서명된 연결 상태를 확인할 수 있습니다.

```sh
python3 ops/fax/preflight.py --url https://fax-gateway.example.org
```

## 5. 최초 현장 확인

연결 확인만으로 전화망 전송 성공은 입증되지 않습니다. 담당자가 수신기 앞에서 대기하는 시간에 실제 개인정보 없는 가상 문서 1쪽으로 승인된 시험을 진행합니다. 전용 서버에서 3분짜리 일회용 코드를 발급합니다.

```sh
sudo -u visable-fax python3 /opt/visable-fax/relay.py issue
```

수신·출력 및 발송 서버 문서 폐기를 확인한 다음 실제 민원 문서 사용을 시작합니다. 실패나 결과 미확인 시 중복 발송을 하지 않습니다.
