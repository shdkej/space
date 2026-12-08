# Status 배포 연결

웹 소스, 테스트, 디자인 문서는 [Status 대시보드 저장소](https://github.com/shdkej/status-dashboard)에 있습니다. Space는 `release.json`에 고정한 웹 릴리스를 `status.aws.shdkej.com`에 배포합니다. 릴리스 승격·재배포·롤백은 [정적 사이트 배포 문서](../../README.md)를 따릅니다.

`status.json`은 이 저장소의 사이트 레지스트리에서 생성합니다. 기존 `system-dashboard` 수집기 서브모듈과 `scripts/`의 분석 피드·Argo CD 연결은 각 런타임 게시 경로를 사용합니다. 수집기 복구 자료는 `patches/`에 있습니다.

### Office 전략 카드: 미니멀모음 핵심 가치

`patches/lcml-office-brand-values.patch`는 기존 Office 수집기 복구 패치 이후에 적용하는 manifest 전용 증분입니다. 공개 Prompt Archive `BRAND.md`의 현재 핵심 가치 네 가지에 표시 문구와 출처 검증을 맞춥니다. 원문 검증이나 지표 최신성 판정을 약화하지 않습니다.

호스트 수집기에서 먼저 `git apply --check`로 적용 대상을 검증하세요. 적용 여부를 확인할 때는 게시 없이 전략 수집 결과가 8건(전략 2·가치 4·가설 2), `failedSources=0`인지 확인합니다. 운영 적용은 별도이며 롤백은 이 증분만 역적용합니다. 기존 타이머와 게시 설정은 변경하지 않습니다.

### 정적 오피스와 활동 수집기

Agents 메뉴(`/#agents`)와 기존 `/#office`, `/agents`, `/office` 계열 주소는 네 층의 오피스를 연다. 캐릭터와 공간 배치는 웹 릴리스에 포함된다. 이 화면과 상위 Status는 Agents 메뉴에서 실시간 상태 피드를 요청하지 않는다. 홈이나 System으로 돌아가면 해당 화면의 조회를 재개한다.

아래 절차는 별도의 서버 반영을 위한 준비다. 이번 웹 배포에서는 운영 서버의 타이머를 변경하지 않는다.

수집기 복구 시 기존 패치 다음에 `patches/retire-office-activity.patch`를 적용한다. 이 패치는 설치기가 30초 활동 타이머를 다시 설치하거나 활성화하는 코드를 제거한다. 운영 호스트에서는 다음 순서로 전환한다.

1. Knowledge Lab의 팀 점검 입력 변경(`2d2ed9d`)을 반영한다. 로컬 `office-live.json`에서 Hermes 원천의 성공과 720초 이내 관측, 원격 세션 필드를 확인한다. 중지한 팀 일과 예약은 그대로 둔다.
2. 실제 수집기 checkout에서 패치 적용 여부를 확인한다. 미적용이면 `git apply --check` 후 적용하고 `bash -n collector/install.sh`로 검증한다.
3. 수집기 소유 사용자로 `systemctl --user disable --now office-activity.timer`를 실행한다. 진행 중인 수집 한 회가 끝난 후 비활성·비실행 및 다음 실행 없음, 연속 90초 이상 활동 피드 시각 고정을 확인한다. 10분 타이머의 다음 실행과 실제 `office-live.json` 갱신도 확인한다. 원격 스냅샷과 기존 감사·아웃풋 집계는 계속 사용한다.
4. 웹 롤백은 이전 릴리스 pin으로 한다. 30초 수집까지 복구해야 할 때만 종료 패치를 역적용하고 기존 전용 타이머를 다시 활성화한다.
