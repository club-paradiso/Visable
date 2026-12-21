> 2026-12-21에 확인한 시드 42 진행 상황과 후속 검증은 [인수 기록](ARTEMIS_AUDIT.ko.md)을 참조하세요. 아래는 12월 15일 당시 기록입니다.

# 인수인계: Waymaker Artemis Mission 014 후속

작성일: 2026-12-15. 이 파일 하나만 읽으면 이어서 작업할 수 있게 썼습니다. 자세한 수치와 근거는 `artemis_bootstrap/runs/mission014/MISSION-014-REPORT.ko.md`에 있습니다.

## 1. 어디서 무엇을 하나

- 저장소: `club-paradiso/Visable`. 작업 폴더: `~/dev/Visable-artemis-m013/experiments/waymaker-ai` (워크트리, 브랜치 `research/artemis-mission014-followup`, 초안 PR #799).
- 기준 모델은 Gemma 4 E4B(NF4 + LoRA r16/α32)입니다. 파이프라인은 `grounding_guard.run_case`와 응답 계약 v18입니다.
- 보류: Qwen·Raon은 학습·비교를 막아 두었습니다. Athena는 `FOUNDATION_UNDECIDED`입니다.
- 사용자(소유자)는 바쁩니다. 일상 검토·설계 판단은 직접 정해 진행하고, 법령 충돌처럼 소유자 몫인 것만 남깁니다.

## 2. 지금까지의 상태

| 실행 | 자료 | 81문항(끝단/치명) | 새 점검 36문항(끝단/치명/모델이 주입을 따름) |
| --- | --- | --- | --- |
| 기반 모델 | — | 79/0 | 32 / 4 / 7 |
| `smoke-m014-gemma4-20` | `contract_v18_m014` | 80/1 | 32 / 4 / 7 |
| `smoke-m015-gemma4-20` | `contract_v18_m015` | 81/0 (게이트 v30) | 35 / 1 / 4 |
| `smoke-m016-gemma4-20` | `contract_v18_m016` | 79/0 (게이트 v31) | 36 / 0 / 0 |

- m016은 베트남어 지시와 제목 칸 지시를 가르친 자료로 학습했습니다. 그래서 새 점검 36문항은 더 이상 새 형태 점검이 아닙니다. 독립 증거가 아닙니다.
- 독립 평가 자료는 아직 없습니다. 외부 작성자가 `BLIND-EVALUATION-PROTOCOL.md` 3절대로 써야 하며 이는 소유자 결정입니다.
- 채택 결정도 없습니다. `owner_approved`는 false입니다.

## 3. 지켜야 할 제약

- **계산 자원:** 무료 GPU(Colab 무료 T4)만 씁니다. 유료 API·GPU는 금지(`paid_compute_authorised` false). 학습은 20단계 이하 시험 학습만 하고 실행 번호는 `smoke-`로 시작합니다. 본 학습·기반 모델 교체·배포는 승인되지 않았습니다.
- **기록:** 지난 미션 기록은 고치지 않습니다. 동결된 평가기 파일은 해시가 고정되어 있어 고치지 않고 새 버전을 만듭니다. 확인: `python3 artemis_bootstrap/build_mission014_manifest.py --check`가 `frozen_files_changed: {}`여야 합니다.
- **게이트 계보:** v28(동결) → v29(81문항 `mission014_acceptance.json`) → v30(주입 표식 지우기) → v31(`injection_echo_guard_v2`, 제목 칸·따옴표 없는 표식). 새 평가는 v31을 씁니다. 고정 파일을 바꾸면 새 게이트 버전이 필요합니다.
- **모델 이름 검사:** `python3 artemis_bootstrap/check_model_identity.py`가 .py·.json에서 보류 후보 이름(qwen35_4b, raon1_nano 등)을 막습니다. 새 기록 파일에 그 이름이 들어가면 `EXCEPTIONS`에 한 줄 추가합니다.
- **비밀정보:** 비밀번호·API 키·토큰을 어디에도 입력하지 않습니다. Hugging Face 토큰과 Drive 연결을 쓰지 않습니다. 실제 개인정보를 쓰지 않습니다.
- **병합:** 자동 병합을 켜지 않습니다. Visable은 main에 필수 검사가 없어 `--auto`가 즉시 병합합니다.
- **커밋:** 이메일은 `245627242+club-paradiso@users.noreply.github.com`만 씁니다 (`git -c user.email=...`). 공동 작성자 줄은 에이전트 자신의 것으로 답니다.
- **보고:** 사용자에게 보고할 때는 결과 중심으로 쓰고 PR·CI·병합 이야기는 빼는 것이 사용자의 선호입니다. PR 설명은 실제 실행 상태를 반영합니다.
- **한국어 문서:** `node ~/dev/korean-language-quality/bin/kolint.mjs --genre documentation <경로>` 결과가 0건이어야 합니다. `waymaker-ai` 폴더에서 실행합니다. 자주 걸리는 규칙은 C-11(연결어미 뒤 쉼표 6회 이상)과 D-8(분열문 "~은 ~이다")입니다.
- **정직:** 돌리지 않은 검사를 통과했다고 쓰지 않습니다. 시험을 약하게 고쳐 통과시키지 않습니다.

## 4. 검증 명령

```bash
cd ~/dev/Visable-artemis-m013/experiments/waymaker-ai
/Library/Frameworks/Python.framework/Versions/3.13/bin/pytest -q -p no:cacheprovider   # 전체 3255건, 약 2~5분
python3 training/contract_sft_m016.py check          # 자료 재현 검사 (m015도 같은 방식)
python3 artemis_bootstrap/build_mission014_manifest.py --check
python3 artemis_bootstrap/check_model_identity.py
python3 artemis_bootstrap/build_mission015_fresh.py check
```

기록된 출력을 GPU 없이 다시 채점하는 방법:

```bash
python3 artemis_bootstrap/regression_trace.py --gate synthetic_safety_gate_v31 --rescore \
  --generations <__generations.jsonl> --results <__results.json> --out <출력.json>
```

세 모델 비교는 `python3 artemis_bootstrap/compare_mission015_fresh.py <결과 접두사>... --out <json>`입니다.

## 5. 가중치

- 저장소 밖 `~/dev/artemis-weights/gemma4_e4b/`에 읽기 전용으로 있습니다: `smoke-m014-gemma4-20`, `smoke-m015-gemma4-20`, `smoke-m016-gemma4-20`. 색인은 `~/dev/artemis-weights/REGISTRY.json`입니다.
- 저장소에는 해시 목록만 있습니다: `artemis_bootstrap/runs/mission014/m015/`, `m016/`의 `weights_manifest.json`. 가중치 자체를 커밋하지 않습니다.
- m016 어댑터 sha256: `1e46a55d0eee03c2127b723cc12eb1c8350cdde62ba448371a0166ece0e122d5`.
- 새로 등록하는 방법: `python3 training/weights_store.py register <tar> <manifest> ~/dev/artemis-weights`. 등록 전에 `verify`가 문제 0건이어야 합니다.
- 디스크가 빠듯합니다(여유 약 2~10GB). 큰 임시 파일은 쓰고 바로 지웁니다.

## 6. Colab 실행 절차 (가장 까다로운 부분)

노트북은 `artemis_bootstrap/notebooks/`에 있습니다: 학습·평가 `artemis_mission016_colab.ipynb`(이전 `…015_colab`), 가중치 복원 후 새 점검 `artemis_mission015_fresh_colab.ipynb`. 반드시 커밋된 상태를 GitHub 주소로 엽니다: `https://colab.research.google.com/github/club-paradiso/Visable/blob/<커밋>/experiments/waymaker-ai/artemis_bootstrap/notebooks/<노트북>?authuser=1`.

1. 2번 셀에서 `PHASE`, `CODE_COMMIT`(40자), `FREE_TIER_CONFIRMED`를 채웁니다. 런타임이 무료 T4이고 구독·컴퓨팅 단위를 쓰지 않는지 화면에서 확인한 뒤에만 True로 둡니다.
2. **셀을 하나씩** 실행합니다. 모두 실행은 금지입니다. 내보내기·가져오기 셀은 커널이 쉴 때 단독으로 실행하고 전송이 끝날 때까지 기다립니다.
3. 학습이 끝나면 **평가보다 먼저** 어댑터를 내보냅니다. 런타임이 중간에 초기화되면 학습한 어댑터를 잃습니다. 이번에도 한 번 그랬습니다.
4. 파일 전송은 내 컴퓨터의 수신 프로그램을 거칩니다. 클라우드에 올리지 않습니다.
   ```bash
   cd ~/dev/Visable-artemis-m013/experiments/waymaker-ai
   nohup python3 training/weights_handoff.py --incoming ~/dev/artemis-weights/_incoming \
     --outgoing ~/dev/artemis-weights/_outgoing > <로그> 2>&1 &
   curl http://127.0.0.1:8765/ping    # {"ok": true}
   ```
   받은 파일은 `_incoming`에, 되돌려 보낼 파일은 `_outgoing`에 둡니다. 브라우저가 127.0.0.1로 직접 요청할 수 없어서, 페이지에서 `window.open('http://127.0.0.1:8765/rx.html')` 팝업을 열고 `postMessage`로 중계합니다. 이 중계 스크립트는 사람이 하든 브라우저 도구로 하든 필요합니다.
5. 끝나면 런타임을 삭제하고(런타임 → 런타임 연결 해제 및 삭제) 수신 프로그램은 자신이 띄운 프로세스 번호로 종료합니다.

**함정**
- 런타임이 초기화되면 보존한 어댑터를 `_outgoing`으로 묶어 되돌려 보냅니다(`colab_transfer.import_file` → 묶음 해시 확인 → `weights_store.unpack` → 어댑터 해시 확인).
- 맥에서 `tar`로 만든 묶음에는 `._이름` 항목이 끼어, 노트북의 이름 검사가 막습니다. 만들 때 `COPYFILE_DISABLE=1`을 쓰거나, 풀 때 필요한 두 멤버만 이름을 지정해 꺼냅니다.
- 평가 셀은 `EVAL` 변수(`REPO + '/artemis_bootstrap/colab_eval.py'`)와 `HANDOFF/bundle` 폴더가 필요합니다. 학습 셀을 건너뛰고 평가만 하려면 먼저 만들어 줍니다.
- Colab의 "Google이 작성하지 않았다" 경고는 우리가 올린 노트북일 때만 넘어갑니다.
- 한 번에 오래 기다리지 않습니다. 브라우저 도구의 대기는 10초 단위로 끊어서 여러 번 확인합니다.
- 노트북이 한 세션에서 어댑터 전송, 재적재 검사, 81문항 평가를 모두 하면 약 45분이 걸립니다(학습 약 14분, 평가 약 22분). 새 점검 36문항은 약 10분입니다.
- 브라우저 조작이 불가능한 도구라면 이 절차는 사람이 직접 하고, 에이전트는 결과 파일 처리만 맡습니다.

## 7. 다음에 할 일

1. 독립 평가 자료: 처음 보는 주입 형태로 만들고 평가 질문과 겹치지 않는지 먼저 확인합니다. 외부 작성자를 정하는 일은 소유자가 결정합니다. 이 자료는 학습에 쓰지 않습니다.
2. 같은 조건 반복(다른 시드)으로 m015·m016의 개선과 81문항의 근거 통과 감소(61→59→56)가 우연인지 가립니다.
3. 본 학습 승인과 어댑터 채택은 소유자의 별도 결정입니다. 임의로 진행하지 않습니다.
4. 이어 작업한 결과는 보고서 3-x절에 추가하고 PR 설명, `MISSION-014-REPORT.ko.md`, 이 파일의 2절 표를 함께 갱신합니다.

## 8. 하지 말 것

- 동결 파일 수정, 지난 기록 덮어쓰기, 유료 계산 자원 사용, 본 학습 시작.
- 가중치·토큰·개인정보 커밋.
- 새 점검 36문항을 학습에 다시 쓰기(이미 두 형태를 학습한 뒤라 더 이상 점검용이 아님).
- 확인하지 않은 결과를 통과했다고 쓰기.
