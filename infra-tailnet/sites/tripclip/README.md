# Tripclip

공개 여행 글의 링크에서 가고 싶은 장소와 방문 팁을 찾아 도시별 지도에 보관한다. 내 장소와 예시 지도는 분리되어 있다. 브라우저의 지도 영역을 옮기면 목록도 바뀐다.

## 실행과 데이터

이 폴더에서 `python3 package-extension.py http://localhost:19235` 후 `python3 -m http.server 19235 --bind 127.0.0.1 --directory dist`로 로컬에서 확인한다. 방문 기록과 Instagram 내보내기 파일은 기기에서 읽고, 선택한 공개 링크만 Jina Reader에 넘긴다. 네이버 공개 글은 SmartEditor 본문과 지도 카드, 본문에 명시적으로 연결한 동일 작성자의 장소 상세 글을 확인한다. 일반 글은 장소 이름, 문맥과 좌표를 대조한다. 자동으로 위치를 확정할 수 없는 후보는 검토 목록에 남긴다.

저장소는 브라우저 localStorage이며 사이트 주소와 브라우저 프로필별로 분리된다. 원문 읽기가 차단되거나 외부 읽기·위치 검색 서비스가 응답하지 않을 때는 본문 입력 또는 위치 확인이 필요하다. Google 지도에서 선택한 좌표를 열 수 있다. Instagram 파일 가져오기와 Chrome 확장을 통한 방문 기록 선택을 지원한다.

## 디자인과 검수

`design/render-atlas.py`가 종이 지도, 실제 사진 프린트, 철제 클립과 핀의 형상을 Blender 5.3에서 만들고 조명과 접지 그림자를 렌더한다. 다섯 시점의 투명 WebP가 `dist/assets/atlas-*.webp`에 들어 있다. 포인터 위치에 따라 카메라 시점이 바뀌며, 동작 줄이기를 사용하면 한 장면을 유지한다. 지도 객체를 선택하면 예시 상세가 같은 위치 위에 열린다. 지명 검색, 원문·상세 글 연결, 핀과 목록의 일치, 좁은 화면의 입력과 모달 닫기를 실제 브라우저에서 점검한다.

Leaflet은 동봉한 BSD 라이선스를 따른다. 지도 타일은 Esri, 위치 검색은 Photon, 도시 사진은 Unsplash에서 공급한다. 예시의 일부 썸네일과 여행지 가이드는 Japan Guide 원문으로 연결된다.

## Space 배포와 복구

운영 소스는 `shdkej/space`의 `infra-tailnet/sites/tripclip/`이다. GitHub Actions의 공개 AWS 정적 사이트 경로와 분리했다. Space main의 전체 SHA를 지정하여 기존 Tailscale Serve HTTPS 주소에 배포한다. 사용자 systemd 서비스는 loopback에서 해당 리비전의 정적 파일만 제공한다. 배포 스크립트가 기존 전용 경로, Funnel 상태, 원격 SHA와 내용을 점검하고 실패 시 이전 상태를 복구한다. 운영 명령과 롤백은 [배포 절차](ops/README.md)를 따른다. 기존 GPT Sites나 이전 로컬 미리보기는 배포 입력으로 쓰지 않는다.
