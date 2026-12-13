# 개편 전의 Visable

2026년 12월 13일에 [저장소](https://github.com/club-paradiso/Visable)와 [운영 홈](https://visable-mu.vercel.app/)을 확인했다. 기준은 [6a372d80](https://github.com/club-paradiso/Visable/commit/6a372d8004995c2e0840de1b13fdb2a4716f940f)이다. 다른 기능의 변경과 구분하려고 기준 코드를 별도의 Git 작업 트리에 두고 같은 브라우저와 빌드 도구를 사용했다. 운영 서버에 변경을 적용하지 않았다.

## 확인한 경계

- 운영 홈의 응답은 HTTP 200이었다. 받은 HTML과 기준 커밋의 Vite 빌드 `dist/index.html`의 SHA-256은 모두 `f1090db629cdae286a93e0cdd34affa84ca0fd5f883ca0ae5e6aa0840fdcb29c`였다. 운영 홈과 D-2 결과를 너비 390, 1440에서 캡처했다. 증거 묶음 `live/`에서 볼 수 있다. 이 일치는 홈 HTML에 한정한다. 서버 설정과 모든 운영 API가 같은 버전이라고 가정하지 않는다.
- [README](../../README.md), [CLAUDE.md](../../CLAUDE.md), [구조 문서](../ARCHITECTURE.md), [재구축 상태](../rebuild/STATUS.md), [기존 결과](../rebuild/FINAL-REPORT.md), [기존 모바일 기능 조사](../rebuild/preparation/mobile-inventory.md), 최근 검색 시작 화면과 내 준비 변경, Vite 진입점, 생성 스크립트, 테스트를 확인했다. 트리에 별도 AGENTS.md는 없었다. 오래된 문서의 명칭보다 실제 배포 경로와 코드를 우선했다.
- 공개 화면은 메인 검색과 하위 모달, Waymaker와 법령 검색, 서식·주소·E-7·체크리스트·원문·준비 화면, 국적과 면접 학습, 사범처리, 대행기관 상세 목록과 안내물이다. `knowledge-studio.html`과 `content-studio.html`은 운영자용이다. `prototype/`, 실험 검토 화면과 독립 서비스 PreView는 공개 도구 목록에 넣지 않는다.
- 운영 확인은 읽기와 검색에 한정했다. 오류 주입, 양식 작성, 저장과 삭제, API 확인은 격리된 로컬 환경의 합성 입력을 썼다. 실제 예약, 신고, 심사, 유료 모델 호출, 회원가입은 실행하지 않았다.

## 홍보 영상

기준 커밋의 파일과 1,523개 커밋에 연결된 과거 경로, 확인 가능한 원격 브랜치, 로고 자산, HTML과 스크립트의 영상 사용처를 조사했다. 학습 자료와 별개로 Visable 홍보 페이지의 원본 영상, 공식 포스터 또는 재생 구간을 특정할 수 없었다. 홈은 [기존 워드마크](../../assets/brand/logos/visable-wordmark-blue.svg)를 정적으로 표시한다. 재생 버튼과 동영상 내려받기는 없다. 영상 탑재는 원본 확인 전까지 **BLOCKED**다. 자산이 공개 저장소 밖에 있을 가능성이 남는다.

```sh
git rev-list --count 6a372d80
git rev-list --objects 6a372d80 | grep -Ei '\.(mp4|webm|mov|mkv|m4v|av1|avi|ogv|3gp)$'
git ls-tree -r --name-only 6a372d80 | grep -Ei '(^|/)(pr|promo|brand|video|film|trailer)([./_-]|$)'
```

## 기준 테스트

`logs/`와 `before/`는 별도 검증 묶음의 상대경로다. 프로젝트별로 같은 검사를 여러 번 실행한 횟수를 합쳤다. 건너뛴 검사와 하위 검사는 통과 합계에 더하지 않았다.

| 범위 | 통과 | 실패 | 건너뜀 | 기록 |
| --- | ---: | ---: | ---: | --- |
| `bash scripts/check_repo.sh` | 전체 명령 성공 | 0 | — | `base-check`, Waymaker 오프라인 평가 69/69 포함 |
| Playwright Chromium 6개 프로젝트 | 2,636 | 0 | 208 | `base-e2e` 390px, `base-chromium-other` 나머지 5개 |
| WebKit 설정 대상 | 528 | 0 | 38 | `base-wk-real` |
| Golden 동작 계약 | 130 | 0 | 6 | `base-golden` |
| `python -m pytest backend/tests` | 2,460 | 0 | 1 | `base-python`, 하위 검사 3,918개 통과, 경고 21건 |
| `npm run test:preview` | 144 | 2 | 0 | `base-preview`, 독립 서비스 |
| `node scripts/check_i18n_quality.mjs` | — | 실행 중단 | — | `base-i18n-quality`, 테스트의 축소 DOM에 `hasAttribute` 없음 |
| `node scripts/check_checklist_release_fallback.mjs` | — | 초기 화면 개수 검증 실패 | — | `base-ck-fallback`, 빈 공개판 응답 시 표시에 필요한 공통 모듈 누락 |

기존 PreView 실패는 HTML 내 Visable 참조와 `index.html`로 이어지는 링크에 대한 격리 검사다. 독립 프로젝트의 제품 정책을 바꾸거나 검사를 제외하지 않았다. 별도로 다국어 테스트에서 빠진 DOM 메서드를 보완하고 동일한 7개 검사를 실행했다. 체크리스트 대체 자료 검사에서는 실제 스크립트 순서를 맞추고 잘못된 판본과 검토 중인 자료의 혼입을 포함해 총 12가지 상황을 검증했다.

## 우선순위의 근거

1. 홈, 도구, 결과, 후속 절차가 한 화면에 겹치고 사용자가 내용을 읽기 전에 긴 목록과 전문 용어를 먼저 보았다. 기본 코드를 아는 경우와 목적만 아는 경우의 경로를 나눴다.
2. 검색 결과에서 업무를 결정하기 전에 세부 내용이 길었다. 자격·목적·서류·도구·원문을 고른 뒤에 세부 서류와 근거를 읽도록 바꿨다. 확인되지 않은 기존 자료를 지우거나 일괄 승격하지 않는다.
3. 새 탭, 뒤로 가기, 늦은 번역과 늦게 도착한 데이터가 서로 영향을 줬다. 저장에 동의한 상태와 현재 탭의 작업을 구분하고 검색·대화·체크리스트의 복원 조건을 따로 검사했다.
4. 질문과 법적 사실을 입력하는 화면에서 자료 확인과 선택적 외부 처리가 섞였다. 근거, 사용자의 확인, 선택적 전송과 실패 시 경로를 구분했다.
5. 시작 화면의 네트워크 비용, 결과의 첫 렌더링, 긴 번역과 작은 기기의 조작 범위를 계측했다. `before/baseline.jsonl` 두 회는 초기 탐색용이다. 최종 비교에는 별도의 교차 측정을 사용한다.
