# Status 배포 연결

웹 소스, 테스트, 디자인 문서는 [Status 대시보드 저장소](https://github.com/shdkej/status-dashboard)에 있습니다. Space는 `release.json`에 고정한 웹 릴리스를 `status.aws.shdkej.com`에 배포합니다. 릴리스 승격·재배포·롤백은 [정적 사이트 배포 문서](../../README.md)를 따릅니다.

`status.json`은 이 저장소의 사이트 레지스트리에서 생성합니다. 기존 `system-dashboard` 수집기 서브모듈은 자체 런타임 게시 경로를 사용합니다. `scripts/`에는 PostHog·GA4 수동 점검용 `collect-analytics.py`와 공용 모듈만 남아 있습니다. `@every.policy` 지표를 전달하던 SAM-PC 예약 작업 `Status Metrics Analytics Refresh`는 2026-12-24 사용자 요청으로 전용 스크립트(`refresh-analytics.py` 등)와 함께 삭제했습니다.

### KL 반영 맵 피드(`promotion-index.json`) — 2026-12-14

Status `/#knowledge` 화면은 archived된 `shdkej/infinity`의 `data/promotion-index.json` 대신, 호스트 10분 수집기(`system-dashboard-collector.timer`)가 Knowledge Lab의 `source/openclaw-system/scripts/knowledge/build_promotion_index.mjs`를 실행해 `s3://static-status-aws-shdkej-com/promotion-index.json`으로 게시하는 `/promotion-index.json`을 읽습니다. 정적 배포 워크플로(`.github/workflows/static-site-aws-template.yml`)는 `promotion-index.json`을 보존 예외에 포함합니다. 검증은 `collector` 단위 테스트(`test_promotion_index_publish.py`), `collector.py --publish-public-only`, 그리고 `https://status.aws.shdkej.com/promotion-index.json`과 `/#knowledge` 화면의 최신 문서 수·갱신 시각 확인입니다.

### 4지표·지연 게이트·PDCA 수집 종료 — 2026-12-24

`patches/retire-quality-gate-ledgers.patch`는 입력 원장이 삭제돼 늘 0만 게시하던 `layer_checks`·`pdca`·`effectiveness` 수집과 공개 `agents-live.json`의 `system.pdca`를 제거합니다. L1은 데일리 리뷰 상태만으로 판정합니다. 호스트 수집기에 적용했고 unittest 196개와 다음 회차의 공개 피드(오류 0건, `system.pdca` 없음)를 확인했습니다. 기존 증분 패치를 모두 적용한 뒤 마지막에 적용하며, 롤백은 수집기 저장소에서 `git apply -R`입니다. 수집기 서브모듈의 GitHub 원격 `shdkej/system-dashboard`는 2026-12-24 현재 조회되지 않아 이 패치가 원격 보존본입니다.

### L2 건수 이력 — 2026-12-12 (서버 적용 대기)

Status System의 L2 그래프는 `metrics-history.json`의 `system.l2.counts`(Notion 전체·플랫폼 미지정, Linear 백로그, KL source 추가 24시간·7일, 단위 건)를 그립니다. `patches/l2-count-history.patch`는 기존 수집기 복구 패치 이후에 적용하는 증분으로, 기존 10분 `record_timeseries`가 같은 회차의 `work_counts`·`knowledge_source` 관측값을 함께 기록하게 합니다. 새 타이머·API 호출·공개 파일은 없습니다. 조회 실패나 잘못된 값은 0이 아닌 빈 점으로 남기고 31일 보존 규칙을 따릅니다. 과거 값은 소급하지 않으므로 그래프는 적용 후 첫 회차부터 채워집니다.

호스트 checkout에서 `git apply --check patches/l2-count-history.patch` 후 적용하고, collector 전체 unittest(신규 `tests/test_l2_count_history.py` 포함)를 실행합니다. 다음 10분 회차 뒤 공개 `metrics-history.json`에 `system.l2.counts` 다섯 계열이 생겼는지와 Status L2 그래프를 확인합니다. 롤백은 `git apply -R`이며, 이미 기록된 계열은 다음 회차에 허용 목록에서 빠져 제거됩니다. 패치는 호스트 원본 저장소가 없어 이 증분 직전 상태를 패치열에서 재구성한 함수로 적용·테스트를 검증했으므로, 호스트에서 `--check`를 먼저 실행합니다.

### 공개 분석 피드 경로 제거 — 2026-12-12

Status와 Metrics 모두 공개 분석 피드를 쓰지 않아 사용자 요청으로 아래를 제거했습니다. Space `Publish k3s analytics feeds` 워크플로와 `publish-public.py`, Argo CD 앱 `public-analytics`, `monitoring` 네임스페이스의 CronJob `public-analytics`와 피드 서버(Deployment·Service·Ingress `public-analytics-feeds`, PVC, ConfigMap), `metrics.oracle.shdkej.com/public-analytics/` 경로, S3 `static-status-aws-shdkej-com`의 `analytics-{posthog,ga4,instagram}.json`이 대상입니다. 정적 배포의 해당 파일 보존 예외도 뺐습니다. 복구 자료는 운영 호스트의 `~/.local/state/space-backups/public-analytics-20261212/`(S3·피드 JSON, k8s 리소스 YAML)와 제거 커밋 revert입니다. Grafana exporter의 GA4 직접 조회와 고객 문의 exporter는 이 경로와 별개라 유지합니다. 수집기 복구 자료는 `patches/`에 있습니다.

### Office 전략 카드: 미니멀모음 핵심 가치

`patches/lcml-office-brand-values.patch`는 기존 Office 수집기 복구 패치 이후에 적용하는 manifest 전용 증분입니다. 공개 Prompt Archive `BRAND.md`의 현재 핵심 가치 네 가지에 표시 문구와 출처 검증을 맞춥니다. 원문 검증이나 지표 최신성 판정을 약화하지 않습니다.

호스트 수집기에서 먼저 `git apply --check`로 적용 대상을 검증하세요. 적용 여부를 확인할 때는 게시 없이 전략 수집 결과가 8건(전략 2·가치 4·가설 2), `failedSources=0`인지 확인합니다. 운영 적용은 별도이며 롤백은 이 증분만 역적용합니다. 기존 타이머와 게시 설정은 변경하지 않습니다.

### 정적 오피스와 상태 수집 종료 — 2026-12-08

Agents 메뉴(`/#agents`)와 기존 `/#office`, `/agents`, `/office` 계열 주소는 네 층의 오피스를 연다. 캐릭터와 공간 배치는 웹 릴리스에 포함된다. 이 화면과 상위 Status는 Agents 메뉴에서 실시간 상태 피드를 요청하지 않는다. 2026-12-24부터 오피스는 오늘의 원씽 한 줄을 표시하기 위해 공개 데일리 노트만 읽는다. 홈이나 System으로 돌아가면 해당 화면의 조회를 재개한다.

사용자가 Office 관련 상태 수집과 크론 제거를 요청해 아래 서버 변경을 적용했다. 정적 오피스와 현재 웹 릴리스는 유지한다.

- `office-activity.timer`를 disable/stop하고 설치된 timer/service 두 파일을 제거했다. 설치기의 재등록 코드도 제거했다.
- 기존 10분 수집기는 유지하되 `collector/manifest.yaml`의 `office: null`로 Office 수집·게시·원격 snapshot 조회를 종료했다. 같은 설정에 의존하던 System 일별 아웃풋 집계도 미수집이 된다. System/Loop/크론 현황 등 나머지 피드는 유지한다.
- 비활성 레거시 OpenClaw `Status dashboard collector` 예약(`6caccac0-f59f-480a-af71-45ec71ee53fd`)을 삭제했다. 통합 운영 감사는 Office probe를 제거하고 종료 상태를 복구 대상으로 삼지 않도록 지시문·정본을 수정했다. 중지한 팀 일과 예약은 재개하지 않는다.

소스·복구 정본은 기존 수집기와 이 디렉터리의 `patches/retire-office-activity.patch`다. 운영 checkout에 적용하기 전 `git apply --check`로 확인하고, 이미 종료 패치의 설치기 부분만 적용했다면 manifest 부분만 적용한다. `bash -n collector/install.sh`, YAML 파싱, Office 수집·게시 경로 미호출, 제거한 unit의 `not-found/inactive`, 공용 타이머의 정상 실행과 Office 파일 시각 고정을 검증한다. 과거 설치·10분 Office 유지 절차보다 이 종료 기준을 우선한다.

복구 사본은 호스트의 `~/.local/state/openclaw/backups/retire-office-20261208T093616Z/`에 있다. 재활성화는 새 사용자 요청이 있을 때만 manifest·unit·설치기를 복원하고 daemon-reload/enable한다. 이전 공개 JSON은 마지막 관측 기록으로 보존하며 다시 최신 시각으로 게시하지 않는다. 원격 Hermes의 이벤트 훅과 전용 SSH 키 자체는 별도 원격 설치물이므로 서버의 조회 중단과 구분한다. 현재 범위와 검증 경계는 Knowledge Lab의 `LCML_REMOTE_ACTIVITY.md`가 소유한다.

운영 검증: 2026-12-08 09:40 UTC 공용 타이머 자동 실행은 exit 0·section error 0이고 공개 agents 피드가 갱신됐다. 두 Office 파일은 종료 전 관측 시각으로 고정됐다. 감사 회귀 21개와 나머지 다섯 실제 probe도 통과했다.
