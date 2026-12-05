# Minimal Collector

미니멀에 관심 있는 방문자가 운영자의 취향을 서랍 하나씩 열어 살펴보는 개인 랜딩페이지입니다. 도서관 목문을 클릭하거나 키보드로 열면 흰 스튜디오로 이동합니다. 오른쪽의 작은 목제 손잡이를 누르거나 수평으로 당기면 다섯 주제를 담은 앤티크 서랍이 개별적으로 열립니다. 기존 다섯 칸에 놓인 정물 또는 건축 모형 여덟 점씩은 터치나 클릭으로 확대할 수 있습니다. 감상 창에서는 방향키로 앞뒤 작품을 보고 바깥 배경을 누르거나 Escape로 돌아옵니다. 세로 스크롤로 마지막 칸까지 이동합니다.

## 실행과 편집

이 디렉터리에서 `python3 -m http.server 8000 --directory dist`를 실행하고 브라우저로 localhost의 8000번 포트를 엽니다. 정적 파일을 그대로 제공합니다. 입구·서랍의 공통 마크업은 `room-template.html`에 있으며, 편집 후 `python3 build_reels.py`로 공개 HTML을 갱신합니다. 공개용 이름과 설명은 `dist/studio.js`의 배열에 있습니다. 노트 원문을 배포하지 않습니다.

## 이미지

입구의 [Biblioteca medicea laurenziana, vestibolo e scala di Michelangelo, 03](https://commons.wikimedia.org/wiki/File:Biblioteca_medicea_laurenziana,_vestibolo_e_scala_di_michelangelo,_03.jpg)는 Francesco Bini(Sailko)의 사진입니다. 화면 비율에 맞춰 크롭하고 WebP로 변환했습니다. 사진 및 목문을 겹친 편집 장면은 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)으로 제공합니다. 목문 레이어와 목재 표면은 생성 이미지입니다. `dist/exhibits/`의 WebP 40개는 기존 수집 주제를 해석한 AI 정물·모형 이미지입니다. 작품 감상 창에 이미지 성격을 표기합니다. 첨부된 가구 사진은 디자인 참조로만 사용했습니다.

## 배포와 확인

`shdkej/space`의 main에 이 앱의 dist 변경을 푸시하면 정적 사이트 워크플로가 서울 리전의 전용 비공개 S3 버킷 `static-minimalcollector-com`을 동기화하고 CloudFront `E21JW8J4ZVYGY5`를 무효화합니다. Cloudflare의 루트 레코드가 전용 배포를 가리킵니다. 레지스트리의 `dedicated-cloudfront`는 공유 Terraform이 이 리소스를 생성하거나 갱신하는 것을 방지합니다.

배포 후 https://minimalcollector.com/ 에서 스크롤 없는 첫 화면, 문 안쪽의 빛이 일렁이며 확대되는 전환, 뒤로 가기, 마지막 서랍까지의 세로 탐색, 각 서랍의 개별 가로 탐색을 데스크톱과 모바일 너비에서 확인합니다. 동작 줄이기 설정에서는 문 애니메이션을 건너뜁니다. 스튜디오의 조작에는 자바스크립트가 필요합니다.

## 미니멀 모으기

문을 열면 스튜디오에서 ‘서랍’과 ‘미니멀 모으기’를 선택할 수 있습니다. ‘미니멀 모으기’는 [Vitsœ 606의 서랍 캐비닛](https://www.vitsoe.com/gb/606/components)을 참고한 독립 메뉴입니다. 회차 번호순으로 1~3편, 4~6편처럼 세 칸씩 묶고 다음 모듈은 오른쪽 레일에 겁니다. 모듈이 둘 이상이면 가로로 넘기거나 화살표로 이동할 수 있고, 회차 번호를 입력하면 해당 서랍에 초점이 갑니다. 서랍을 누르거나 손잡이에서 아래로 당기면 같은 화면에 해당 영상과 설명이 열립니다. 감상 창은 화면 크기에 맞춰 일정한 크기를 유지하며 설명 영역만 스크롤합니다. 창 바깥을 누르거나 Escape로 닫으면 영상이 멈추고 해당 회차로 초점이 돌아옵니다. 목록과 회차 공유 주소도 같은 메뉴를 엽니다.

공개 회차는 운영자가 지정합니다. 미공개 영상·설명·포스터는 이 공개 저장소에 넣지 않습니다. 새 공개 회차는 `episodes.json`에 고유 번호, 분류, 수집 대상, 제목, 설명 문단을 추가합니다. 영상이 있으면 공개용 MP4와 포스터를 `dist/reels/`에 넣고 파일명과 필요한 출처·라이선스를 입력합니다. 이 디렉터리에서 `python3 build_reels.py`를 실행해 목록과 상세 HTML을 함께 갱신한 뒤, 로컬에서 메뉴 이동·재생·설명을 확인하고 생성 파일까지 커밋합니다.
