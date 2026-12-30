# SPACE

어떤 클라우드이든지 상관 없이 인프라와 배포 선언을 관리합니다. **Space는 배포 저장소입니다.** 정적 사이트를 제외한 서비스 코드는 Space에 두지 않습니다.

## 배포 유형과 소유 경계

| 유형 | 구현·소스 저장소 | Space가 소유하는 것 | 배포 경로 |
| --- | --- | --- | --- |
| 정적 사이트 | `space/infra-aws-static-sites/sites/<app>/` | S3·CloudFront·Route53 Terraform, 사이트 레지스트리, `dist/` 업로드 | `sites/<app>/dist/` → GitHub Actions → S3/CloudFront |
| Lambda | `/home/ubuntu/workspace/projects/<project-id>/`의 독립 Git 저장소 | IAM, Lambda/API Gateway/Function URL, CloudFront 연결 Terraform | 서비스 저장소에서 테스트·패키징 → Space Terraform이 버전된 artifact를 배포 |
| Next.js | `/home/ubuntu/workspace/projects/<project-id>/`의 독립 Git 저장소 | 이미지 참조, Kubernetes Deployment/Service/Ingress, Argo CD 선언 | 앱 저장소에서 이미지 build/push → Space GitOps 변경 → Argo CD sync |

`space/infra-aws-static-sites/lambda/`, `space/apps/`에 남아 있는 코드와 앱은 레거시 배치입니다. 새 Lambda·Next.js를 추가하거나 기존 항목을 실질적으로 수정할 때는 코드·테스트·패키지 잠금·Dockerfile·서비스 README를 독립 저장소로 먼저 구성하고, Space에는 배포 선언만 남깁니다. 이 분리와 이전 준비는 배포 작업을 맡은 SAM의 완료 책임입니다. 서비스 README에는 목적, 로컬 실행·빌드·테스트·배포 계약과 표준 실행 명령을 남깁니다.

## 1. 정적 사이트 — Space 안에서 완료

정적 사이트의 정본은 [`infra-aws-static-sites/README.md`](infra-aws-static-sites/README.md)입니다. 기본 흐름은 다음과 같습니다.

1. `infra-aws-static-sites/sites/registry.json`에 앱·도메인·SPA 여부를 등록합니다.
2. `infra-aws-static-sites/`에서 `terraform init` → `terraform plan` → 승인된 `terraform apply`로 S3/CloudFront/Route53을 만듭니다.
3. `infra-aws-static-sites/sites/<app>/dist/`에 배포할 정적 파일을 둡니다.
4. `main`/`master` push로 GitHub Actions가 변경된 `dist/`를 S3에 동기화하고 CloudFront를 무효화합니다. 수동 배포가 필요하면 정본 README의 `aws s3 sync`와 invalidation 절차를 따릅니다.

기존 Space 서비스의 승인된 범위 안에서 안전한 배포 방법을 고르고 실행하는 책임은 실행 오너에게 위임됩니다. 공유 버킷에서는 전체 `sync --delete`보다 변경 객체만 게시할 수 있는 경로를 우선하고, 다른 작성자의 경로·데이터·API·타 사이트 보존을 확인합니다. 이 위임은 비용·권한 변경, 금지된 삭제나 새 서비스 공개를 포함하지 않습니다.

Status 웹은 독립 [Status 대시보드 저장소](https://github.com/shdkej/status-dashboard)에서 빌드합니다. Space가 `sites/status/release.json`에 고정된 버전을 배포합니다. [정적 사이트 README](infra-aws-static-sites/README.md)에서 릴리스 승격과 롤백 방법을 확인할 수 있습니다.

Tripclip은 테일넷 전용 정적 웹앱이다. 정본과 배포 스크립트는 [infra-tailnet/sites/tripclip](infra-tailnet/sites/tripclip/README.md)에 있으며, 검증된 Space main 리비전을 기존 Tailscale Serve 경로에 배포한다.

개인 노트 지도는 독립 비공개 저장소의 위키와 카탈로그에서 빌드해 이 호스트의 별도 Tailscale Serve HTTPS 포트로 제공한다. 릴리스와 복구 도구는 비공개 소스 저장소의 `web/release.py`에 있다. 소유자 인증, 원격 main 리비전, HTTPS에서 받은 파일과 배포본의 일치를 검사한다. 공개 AWS 정적 사이트 워크플로에는 등록하지 않는다. 노트·검색 데이터·소유자 식별자는 비공개 경로에서만 관리한다.

## 2. Lambda — 독립 서비스 코드, Space는 인프라 배포

새 Lambda의 시작 위치는 `/home/ubuntu/workspace/projects/<project-id>/`입니다. 서비스 저장소에는 handler, 의존성 정의, 테스트, artifact 생성 명령, README를 둡니다. 빌드 결과는 immutable version/S3 object 같은 배포 가능한 artifact로 만들고, Space Terraform은 그 artifact의 버전을 입력으로 받아 IAM과 Lambda endpoint를 갱신합니다.

간단한 순서는 `서비스 저장소에서 test/package` → `artifact publish` → `Space에서 terraform plan` → 승인된 `terraform apply` → Function URL/API Gateway와 CloudFront 경로의 실제 호출 검증입니다. 서비스 코드나 비밀값을 `infra-aws-static-sites/`에 복사하거나 Terraform 상태에 넣지 않습니다.

## 3. Next.js — 독립 앱 코드, Space는 GitOps 배포

새 Next.js 앱의 시작 위치는 `/home/ubuntu/workspace/projects/<project-id>/`입니다. 앱 저장소는 `package.json`, lockfile, `next.config.*`, Dockerfile, 테스트, health endpoint, README를 소유합니다. 이미지 태그는 immutable하게 만들고 레지스트리에 push합니다.

그 다음 Space에는 앱 이미지 태그를 참조하는 `Deployment`, `Service`, `Ingress`와 Argo CD 애플리케이션 선언만 추가합니다. 흐름은 `앱 저장소에서 test/build/image push` → `Space manifest의 image tag 변경` → `main` push → Argo CD sync → health endpoint와 실제 URL 확인입니다. 클러스터가 Space 저장소를 clone해 앱을 빌드하는 방식은 새 앱에 사용하지 않습니다.

## 배포 공통 완료 기준

- 구현 저장소와 Space 저장소에서 변경을 각각 commit/push하고 원격 반영을 확인합니다.
- 비밀값은 코드·Terraform·문서에 넣지 않고 대상 플랫폼의 secret store를 통해 주입합니다.
- 배포 전 plan/build/test, 배포 후 health/URL 검증, 실패 시 직전 artifact/image 태그로의 롤백 경로를 남깁니다.

## Terraform 입력값(`terraform.tfvars`) 관리

원격 백엔드는 state만 보관하고 `terraform.tfvars`는 옮겨 주지 않습니다. 이 파일은 커밋하지 않고, 아래 위치의 값을 원본으로 씁니다.

| 폴더 | 원본 | 비고 |
| --- | --- | --- |
| `infra-aws-static-sites` | AWS SSM `/space/infra-aws-static-sites/tfvars` | |
| `infra-cloudflare-images` | AWS SSM `/space/infra-cloudflare-images/tfvars` | `terraform init`에 필요한 `backend.hcl`의 원본은 `/space/infra-cloudflare-images/backend`입니다. |
| `infra-oracle` | GitHub Actions 비밀값 `TERRAFORM_TFVARS` | 워크플로가 실행할 때 파일을 만듭니다. 저장한 값은 GitHub에서 다시 읽을 수 없습니다. |

SSM 항목은 서울 리전(`ap-northeast-2`)의 `SecureString`입니다. Terraform을 직접 실행할 PC에서만 내려받습니다. AWS에 로그인한 뒤 저장소 루트에서 실행하며, 기존 `terraform.tfvars`와 `backend.hcl`은 덮어씁니다.

```bash
while read -r name file; do
  t=$(mktemp) && aws ssm get-parameter --region ap-northeast-2 \
    --name "/space/$name" --with-decryption \
    --query Parameter.Value --output text < /dev/null > "$t" \
    && mv "$t" "$file" || rm -f "$t"
done <<'EOF'
infra-aws-static-sites/tfvars infra-aws-static-sites/terraform.tfvars
infra-cloudflare-images/tfvars infra-cloudflare-images/terraform.tfvars
infra-cloudflare-images/backend infra-cloudflare-images/backend.hcl
EOF
```

값을 바꿀 때는 먼저 최신 원본을 내려받아 고치고, SSM에 다시 올린 다음 `terraform plan`과 승인된 `terraform apply`로 적용합니다. 자동으로 맞춰지지 않으므로 올리지 않으면 다른 PC가 옛 값을 받습니다.

```bash
d=infra-cloudflare-images   # 바꾼 폴더
aws ssm put-parameter --region ap-northeast-2 \
  --name "/space/$d/tfvars" --type SecureString --overwrite \
  --value "file://$d/terraform.tfvars"
```

## Monitoring — Space는 기반과 GitOps 연결, Monitoring 저장소는 설정 정본

`modules/k3s-apps/monitoring.tf`는 `kube-prometheus-stack` 기반의 Prometheus, Grafana,
Prometheus Operator와 Grafana dashboard sidecar를 제공합니다. `argocd/apps/monitoring-config.yaml`은
`monitoring-personal` 저장소를 Argo CD 애플리케이션 `monitoring-config`에 연결하고 자동 sync,
prune, self-heal을 적용합니다.

exporter, `ServiceMonitor`, alert/rule, Grafana datasource/dashboard ConfigMap의 소스 정본은
`monitoring-personal`입니다. 변경 흐름은 `monitoring-personal`에서 Kustomize·테스트 검증과
commit/push → Argo CD의 새 revision `Synced/Healthy` → Kubernetes 리소스와 Prometheus 쿼리 →
Grafana sidecar reload 및 실제 패널 확인입니다. Docker/Compose는 이 운영 경로에 사용하지 않습니다.

시스템 레이어의 OpenClaw 에러 로그 수는 Monitoring 저장소의 기존 dispatcher exporter가
`oracle-arm-2`의 `/home/ubuntu/.openclaw/logs`를 읽기 전용으로 집계합니다. 최근 24시간
ERROR·FATAL 건수만 Prometheus로 수집하며, 원문을 전송하지 않습니다. 소스·배포·검증·복구 계약은
[Monitoring DEPLOYMENT.md](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#openclaw-에러-로그-수)가 소유합니다.


## cloud
- digitalocean
- ~~aws free tier (expired)~~
- cloudflare (dns)
- oracle

## service
use exist component. for more configuration. add in specific directory.
- monitoring
- logging
- vault (secret)
- wiki (every resource come to here)
- chaos
- istio
- argocd

## 기존 Kubernetes 사용법
first deploy
```
cp base <service>
vi <service>/values.yml
git add .
git commit -am "feat: add service"
git push
```
default deployment is canary.
when you want to deploy directly, comment `skip`

automatically sync with repository

## Node 설정

### oracle-amd-1
- taint: `workload=lightweight:NoSchedule`
- 가벼운 앱만 명시적으로 배포
- 배포 시 아래 설정 추가:
```yaml
tolerations:
  - key: "workload"
    operator: "Equal"
    value: "lightweight"
    effect: "NoSchedule"
nodeSelector:
  kubernetes.io/hostname: oracle-amd-1
```

### oracle-arm-1, oracle-arm-2
- 기본 워크로드 노드 (별도 taint 없음)
- oracle-arm-2: control-plane

### K3s 토큰 교체

마지막 교체: 2026-12-30. 서버와 노드가 같은 토큰을 쓰며, 자동 배포는 이미 실행 중인 노드의 토큰을 갱신하지 않는다.
토큰 값은 명령 인자·화면·로그·커밋에 남기지 않는다.

1. 서버의 `/var/lib/rancher/k3s/server`에서 DB(`sqlite3 .backup`)·`token`·`cred`·`tls`를 root 전용 폴더에 백업한다.
2. 서버에서 기존 토큰을 `K3S_TOKEN` 환경변수로 주고 `k3s token rotate`를 실행한다.
3. 각 노드의 `/etc/systemd/system/k3s-agent.service.env`에 있는 `K3S_TOKEN`을 새 값으로 바꾼다.
4. 서버의 `k3s`를 재시작한다. 노드용 인증에는 이때 새 토큰이 반영된다.
5. 노드에서 새 토큰으로 `/v1-k3s/config` 응답이 200인지 확인한 뒤 `k3s-agent`를 한 대씩 재시작한다.
6. 노드 Ready, Pod와 Argo CD 상태, 옛 토큰의 401 거부를 확인한다.

SSH가 안 되는 노드는 연결이 살아 있는 동안 `hostPID`·privileged 임시 Pod와 `nsenter`로 작업하고, 끝나면 Pod를 지운다.
교체 전에 만든 DB 백업을 복원하려면 그 시점의 토큰이 필요하다.

## TODO
- [ ] apply terraform when *.tf file change
- [ ] sync kubernetes configuration when *.yml file change
- [ ] canary deployment
- [ ] skip deployment
- [ ] sync another repository

### 서울 S3 사용량 및 OpenClaw 에러 내용

Monitoring의 전용 수집기 `yace-s3`가 서울(`ap-northeast-2`)의 S3 일간 저장량과 객체 수를
12시간마다 조회합니다. Grafana는 저장량·객체 수·관측 버킷 수를 표시하며, 기존 예상 요금 카드는
종료했습니다. 공용 YACE는 Lambda의 호출·오류·스로틀과 DynamoDB·RUM 지표를 5분마다 조회합니다.
배포·검증·복구 절차는 [서울 S3 저장량 운영 문서](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#서울-s3-저장량)에 있습니다.

OpenClaw 상세는 기존 exporter의 내부 JSON API를 Grafana Infinity 4.1.8 플러그인으로 읽습니다.
플러그인 선언은 `modules/k3s-apps/monitoring.tf`이며 수집·패널·복구 정본은
[Monitoring DEPLOYMENT.md](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md)입니다.
현재 운영의 다른 Helm 설정을 바꾸지 않도록 Grafana ConfigMap `plugins`에 해당 플러그인만
추가했습니다. 운영 중인 Grafana에는 관리자 플러그인 설치 API로 즉시 로드하고 datasource를
reload해 재시작 없이 반영했습니다. 이후 재시작과 Helm apply도 위 선언으로 동일 플러그인을 유지합니다.

### 시장 검색 추이

비즈니스 레이어의 ARPPU 패널은 네이버 데이터랩의 5개 주제별 최근 완료 52주 검색 추이로
교체했습니다. 소스는 Monitoring의 `posthog-exporter/market-trends.js`이며 기존 exporter와
Infinity 내부 datasource를 재사용합니다. 인증은 `monitoring/market-trends-naver` Secret으로
주입합니다. 새 대시보드·외부 엔드포인트·플러그인은 만들지 않습니다. Kustomize·테스트 →
Argo CD revision·exporter rollout → JSON/Grafana 실제 차트 순으로 검증합니다. 수집 주기·
누락값·복구·2027-06-30 레거시 API 종료 대응은
[Monitoring 운영 계약](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#시장-검색-추이)이 정본입니다.

네이버 인증정보의 수집·표시 경계, 실제 누출 대조 범위와 남은 공통 보안 설정은
[Monitoring 인증정보 보호 계약](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#인증정보-보호와-점검-범위)을 따릅니다.

### 시계열 보관·기간 집계

현재 Space의 `modules/k3s-apps/monitoring.tf`와 live Prometheus는 보관 3일·emptyDir입니다.
장기 주간·월간 추이 보관을 제공하지 않으며 Pod 교체 전에 기존 기록 보존을 확인해야 합니다.
PostHog의 완료 일간 7개·주간 4개·월간 2개는 과거 원천을 다시 조회한 집계이며, Prometheus에
그 기간 전체가 보관됐다는 뜻은 아닙니다. 현재 패널의 집계 기간·미연결 항목·실제 검증 방법은
[Monitoring 기간 수집 계약](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#시계열-보관과-기간-집계)이 정본입니다.
2026-11-27 점검에서는 보관·스토리지·수집·대시보드 설정을 변경하지 않았습니다.

### 노드 헬스체크 표시

시스템 레이어의 기존 6번 패널은 노드별 수집 상태 타일을 표시합니다. Monitoring의
`layer-system.json`이 정본이며 기존 `monitoring-config` Argo CD와 Grafana sidecar로 반영합니다.
노드 이름·정상/실패/미수집 판정과 데스크톱·모바일 검증 기준은
[Monitoring 노드 헬스체크 계약](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#노드-헬스체크-표시)을 따릅니다.
Prometheus의 AMD 이전과 스토리지 확장은 사용자 요청으로 보류했습니다. 이 표시 변경은
Helm·수집기·노드 배치·보관 기간을 바꾸지 않습니다.


### 유입·PMF 검증 지표와 앱 계측

기존 비즈니스 대시보드의 북극성은 이번 주 신규 활성 브라우저입니다. 첫 완료·7일 재사용을
비율과 표본 수로 함께 표시하고, 갱신된 동의를 받은 Policycock·Virtue 브라우저에만 30일
익명 ID를 유지합니다. 앱 소스·정적 게시·철회·검증 경로는 각 사이트 README를 따릅니다.
Grafana/collector의 소유 저장소는 Monitoring이며
[PMF 계측 계약](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#pmf-계측과-코호트)을 따릅니다.
새 대시보드는 만들지 않고 Prometheus 보관·AMD 이전 보류를 유지합니다.

### Threads 계정 조회·반응

고객 레이어의 기존 유입 패널에 `minimal_collector`·`_archivenoh`의 최근 7개 완료 일간 구간
프로필 조회·좋아요·답글·재게시·인용을 표시하도록 준비했습니다. 수집 코드는 Monitoring의
`posthog-exporter/threads.js`, 계정별 인증은 optional `monitoring/analytics-threads-api` Secret이며
기존 exporter·ServiceMonitor·Grafana 패널을 재사용합니다. 현재 수집기에는 두 계정의 Threads
토큰이 없어 실제 수치는 미수집입니다. 사용자가 이미 연결한 Meta 앱의 인증을 재사용하며,
Instagram 토큰으로 대체하지 않습니다.
연결 권한·토큰 주입·실응답 검증·장애/누락 처리·복구와 실제 표시 규칙은
[Monitoring Threads 운영 계약](https://github.com/shdkej/monitoring-personal/blob/master/docs/DEPLOYMENT.md#threads-조회와-반응)이 정본입니다.
Kustomize/테스트 → 기본 브랜치 push → Argo revision/rollout → 인증 상태 → 실제 Grafana 렌더
순으로 확인하고, Threads 계정 로그인 후 다섯 지표를 원천과 대조해야 연결 완료입니다.
Space Terraform·Prometheus 보관·OpenClaw 게시 크론은 변경하지 않습니다.
