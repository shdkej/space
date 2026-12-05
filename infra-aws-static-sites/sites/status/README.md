# Status 배포 연결

웹 소스, 테스트, 디자인 문서는 [Status 대시보드 저장소](https://github.com/shdkej/status-dashboard)에 있습니다. Space는 `release.json`에 고정한 웹 릴리스를 `status.aws.shdkej.com`에 배포합니다. 릴리스 승격·재배포·롤백은 [정적 사이트 배포 문서](../../README.md)를 따릅니다.

`status.json`은 이 저장소의 사이트 레지스트리에서 생성합니다. 기존 `system-dashboard` 수집기 서브모듈과 `scripts/`의 분석 피드·Argo CD 연결은 각 런타임 게시 경로를 사용합니다. 수집기 복구 자료는 `patches/`에 있습니다.
