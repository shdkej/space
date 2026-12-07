# Status 배포 연결

웹 소스, 테스트, 디자인 문서는 [Status 대시보드 저장소](https://github.com/shdkej/status-dashboard)에 있습니다. Space는 `release.json`에 고정한 웹 릴리스를 `status.aws.shdkej.com`에 배포합니다. 릴리스 승격·재배포·롤백은 [정적 사이트 배포 문서](../../README.md)를 따릅니다.

`status.json`은 이 저장소의 사이트 레지스트리에서 생성합니다. 기존 `system-dashboard` 수집기 서브모듈과 `scripts/`의 분석 피드·Argo CD 연결은 각 런타임 게시 경로를 사용합니다. 수집기 복구 자료는 `patches/`에 있습니다.

### Office 전략 카드: 미니멀모음 핵심 가치

`patches/lcml-office-brand-values.patch`는 기존 Office 수집기 복구 패치 이후에 적용하는 manifest 전용 증분입니다. 공개 Prompt Archive `BRAND.md`의 현재 핵심 가치 네 가지에 표시 문구와 출처 검증을 맞춥니다. 원문 검증이나 지표 최신성 판정을 약화하지 않습니다.

호스트 수집기에서 먼저 `git apply --check`로 적용 대상을 검증하세요. 적용 여부를 확인할 때는 게시 없이 전략 수집 결과가 8건(전략 2·가치 4·가설 2), `failedSources=0`인지 확인합니다. 운영 적용은 별도이며 롤백은 이 증분만 역적용합니다. 기존 타이머와 게시 설정은 변경하지 않습니다.
