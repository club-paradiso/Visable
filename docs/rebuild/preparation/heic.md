# HEIC 사진에서 주소 읽기

F08에서 **사진 선택 → HEIC 열기 → 한국어 주소 읽기 → 원본과 대조·수정 → 확인 → 서식에 반영** 순으로 진행한다. 색이나 투명도가 있는 자료는 흰 배경에서 글자를 읽는 사본으로 표시한다. 원본 다운로드는 선택한 바이트를 그대로 반환한다. 기기의 사진 선택기가 먼저 JPEG로 바꾼 경우에는 전달된 JPEG가 원본이다.

## 범위와 실패 처리

- 한 파일당 8 MiB, 16,000,000화소, 한 변 8,192px 이하인 HEVC 정지 사진 한 장을 지원한다. `ftyp` 주요 브랜드가 heic, heix 또는 mif1이며 heic/heix가 명시된 파일이 대상이다. 표시 크기와 대표 이미지 여부를 검사한 뒤 해독하며, 렌더링 결과의 채널·크기·행 길이도 다시 검사한다. 사진 묶음, 동영상·시퀀스, AVIF, 다른 HEIF 코덱은 지원 범위 밖이다.
- 파일을 고른 뒤에만 [전용 워커](../../../assets/js/form-heic-worker.mjs)에서 WASM을 실행한다. 파일 버퍼 사본의 소유권을 넘겨 긴 변 최대 2,000px의 미리보기를 [화면](../../../assets/js/form-heic.mjs)에 돌려준다. 원본 파일은 분리되지 않는다. 화면과 워커는 URL이나 로그에 파일명·내용을 넣지 않는다.
- 성공, 오류, 취소, 30초 시간 초과 시 작업 워커를 종료한다. 디코더 내부 힙의 최대 사용량을 보장하지 않는다. 큰 사진, 메모리 부족, 모듈 다운로드 실패, 미지원 브라우저에서는 JPEG·PNG로 저장해서 다시 시도하거나 직접 입력한다. 실제 iPhone 카메라, 다중 노출 사진, HDR 색 정확도는 검증하지 않았다.

## 재현과 검증

```sh
npm install
npm run typecheck
npx playwright test tests/e2e/form-heic.spec.mjs --project=mobile-390
```

Linux에서 Chromium·Firefox·WebKit의 390×844 뷰포트로 각 3건을 통과했다. Vite 빌드 사본으로 Chromium 320px와 1,280px에서도 각 3건을 통과했다. 실기기 검증은 포함하지 않는다. [검사](../../../tests/e2e/form-heic.spec.mjs)는 잘못된 헤더·MIME·잘린 데이터·용량 초과, 지연된 디코더를 취소한 뒤 재시도, 워커 종료를 다룬다. 실제 한글 OCR로 공개 주소를 읽고 원본 바이트 일치, 확인 전 미반영, 확인 후 F08 반영, 네트워크 요청·Web Storage·콘솔에 원문이 없는지도 검사한다.

[합성 사진](../../../tests/fixtures/address-scan.heic)은 저장소 루트에서 Pillow 13.0.0과 pillow-heif 1.9.0으로 생성했다. 파일 생성용 의존성은 앱에 포함하지 않는다.

```python
from PIL import Image, ImageDraw, ImageFont
import pillow_heif

pillow_heif.register_heif_opener()
photo = Image.new("RGB", (1350, 300), "white")
font = ImageFont.truetype("assets/forms/fonts/NanumGothic-Regular.ttf", 56)
ImageDraw.Draw(photo).text((72, 162), "서울특별시 중구 세종대로 110",
                           font=font, fill="black", anchor="ls")
photo.save("tests/fixtures/address-scan.heic", quality=90)
```

별도 실행에서 같은 방식으로 흰색 바탕 중앙 1/3에 검은 직사각형만 그린 합성 HEIC(품질 60)를 사용했다. Linux Chromium 158.0.8127.0의 390×844 뷰포트, 로컬 HTTP, 빌드 복사 단계와 같은 자산으로 4,032×3,024 → 2,000×1,500 변환을 확인했다. 모듈 요청부터 캔버스 생성까지 첫 호출 534ms, 같은 탭 반복 512ms와 366ms였다. 1,284×2,778 → 924×2,000도 확인했다. 4,000×4,002, 8,200×40, 128×128 두 장 묶음은 거절했다. 작은 표본으로 기기 성능을 일반화하지 않는다.

## 배포 전 확인

[복사 스크립트](../../../scripts/forms/copy-ocr.mjs)가 npm의 [libheif-js](https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212) 1.23.7에서 수정 없이 분리한 `libheif-bundle.mjs`(2,035,181바이트), 라이선스 두 개와 NOTICE.txt를 `assets/forms/ocr/`에 넣는다. [libheif](https://github.com/strukturag/libheif/tree/v1.23.7) 및 [libde265](https://github.com/strukturag/libde265/tree/v1.0.15)를 포함한다. 같은 인터페이스와 판본을 제공하는 빌드로 파일을 교체할 수 있다. 앱에 네이티브 바이너리·스레드 설정은 필요하지 않다.

공개 배포 전에 LGPL에 따른 해당 바이너리의 대응 소스·빌드 절차 제공과 HEVC 특허 적용 여부를 확인한다. [Access Advance의 HEVC 소프트웨어 안내](https://accessadvance.com/faq/)를 참고하되 이 구현은 특정 서비스에 대한 허가나 비용 여부를 판단하지 않는다.
