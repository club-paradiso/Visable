# 공통 디자인 시스템 (Consistency & Trust)

기존 종이·잉크 정체성과 기본 테마(Visable Blue)를 계승한다. 새 토큰은 기존 테마 변수의 별칭이라 다크 테마가 함께 동작한다. 정의 위치: `assets/css/ui-consistency.css`.

## 토큰
- 간격: `--vs-space-1..6` = 4·8·12·16·24·32px, 페이지 좌우 여백 `--vs-page-gutter` 16px
- 터치: `--vs-touch-min` 44px, 주요 컨트롤 `--vs-control-min` 48px
- 입력 글자: `--vs-input-font` 16px (미만이면 iOS Safari 자동확대)
- 반경: 10·14·18px, 테두리/표면/텍스트/강조는 기존 `--bd2/--bg1/--bg2/--t1/--t2/--ac` 별칭
- 포커스: `--vs-focus-ring` 2px accent, offset 2px

## 컴포넌트 개념 매핑 (현재 아키텍처 기준)
| 개념 | 현재 구현 |
|---|---|
| ToolShell / ToolHeader | 모달 `.modal-box/.modal-header`, 독립 페이지는 공유 워드마크 헤더 |
| ToolDialog | `.modal-overlay` + 44×44 원형 닫기(전 도구 통일) |
| ToolSearch | 검색 입력 52px·16px, 초기화 버튼, 결과 수 aria-live |
| ToolStepper | 직종·업종 01/02, 주소 01/02 단계 표기 |
| ToolInput / ToolSelect | 48px 이상, 16px 글자 |
| ToolResultList / ToolResultCard | 자동 높이 행(`flex:none`), `.vs-tool-result-card` |
| ToolNotice | 전화 확인 경고 등 필수 주의는 접지 않고 표시 |
| ToolSource | `.vs-tool-source` 출처·기준일 한 줄 |
| ToolEmptyState / ToolErrorState / ToolLoadingState | finder 모달의 empty/error/loading + 재시도 |
| ToolActionBar | 주요 행동 하나만 강조(48px) |
| ToolDisclosure | `.vs-tool-disclosure` 요약+상세보기(E-2 안내 적용) |

## 규칙
- 고정 높이로 텍스트를 자르지 않는다. `overflow:hidden`으로 겹침을 숨기지 않는다.
- 전역 `!important` 덮어쓰기를 새로 추가하지 않는다(기존 레거시 규칙은 영향 범위 검증 후 단계적으로 정리).
- 결과 카드는 콘텐츠 높이를 따른다. 긴 직종명·번역문도 잘리지 않는다.
- 검색이 첫 화면에 온다. 긴 제도 안내는 요약+상세보기로, 단 필수 주의사항 제목·핵심은 항상 보인다.
