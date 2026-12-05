# Control Center CMS

## 목적

운영 상태와 콘텐츠 관리 화면을 제공하는 Next.js 앱입니다. 상태 구성·Surface Registry·원본 이미지·활동 기록을 관리합니다. System·Flow 요약은 공개 Status 대시보드에서 확인하며, 이 CMS에서는 원본 스냅샷 화면을 노출하지 않습니다. 탐색 메뉴의 `공개 Status 열기` 링크에서 `https://status.aws.shdkej.com`을 엽니다.

## 사용자 문제와 핵심 기능

- CMS에는 System·Flow 상세 탭을 두지 않습니다. 공개 Status 대시보드가 운영 레이어와 실행 흐름의 집계 상태만 보여 줍니다.
- CMS는 Status 구성, Surface Registry, 원본 이미지, 활동 기록을 관리합니다. 관리자용 [유저 탭](https://cms.oracle.shdkej.com/?tab=users)에서 서비스별 고객 기록을 최근 CRM 등록일 순으로 조회합니다.
- 공개 Status 상세 화면은 운영 레이어와 역할 관찰 수만 집계합니다. 원본 시스템 스냅샷, 프롬프트, 인텐트 내용, 개별 실행 로그는 CMS에서 공개 Status로 복사하지 않습니다.

Next.js App Router에서 데스크톱은 접을 수 있는 사이드바, 모바일과 태블릿은 상단 메뉴 버튼과 왼쪽 Sheet로 화면을 이동합니다. 유저 정보는 한 명씩 세로로 표시하며, 구성 항목의 작업 버튼에서 편집·순서 변경 등의 동작을 엽니다. 데스크톱에서는 유저 정보를 표로 비교할 수 있습니다.

화면 구조는 21st.dev의 [App Dashboard Layout](https://21st.dev/@shadcnstore/components/app-1)과 [Sidebar](https://21st.dev/@shadcn/components/sidebar)의 탐색·본문 분할을 적용했습니다. 목록은 [shadcn/ui Table](https://ui.shadcn.com/docs/components/table)을 사용하며 모바일 메뉴와 편집창은 Radix 기반 shadcn/ui Sheet를 공유합니다.

## 실행·개발

```bash
pnpm install
pnpm dev
```

기본 포트는 `3000`이며 `PORT` 환경변수로 변경할 수 있습니다.

## 데이터·외부 의존성

- Supabase `system_snapshots`, `system_actions`, `control_center_*` 테이블
- 로컬 수집기 `/home/ubuntu/workspace/system-dashboard/collector/`
- 기본 인증 미들웨어와 Supabase service key 환경변수

유저 탭을 열면 인증된 서버 경로 `GET /api/customers?page=1`이 서울 CRM의 `public.customers`를 50건씩 조회합니다. 서버는 Kubernetes Secret `control-center-cms-crm`의 `CRM_DATABASE_URL`로 연결합니다. 전용 로그인 `cms_customers_reader`에는 목록용 열(id, app_id, name, email, status, created_at) 조회 권한과 해당 역할 전용 SELECT 정책이 필요합니다. 접속 문자열에는 서울 프로젝트의 트랜잭션 풀러를 사용하며 TLS 인증서를 검증합니다.

## 테스트·배포

```bash
pnpm build
```

Space 저장소의 배포 선언(`deployment.yaml`, `service.yaml`, `ingress.yaml`)을 통해 배포합니다. 운영 요약 UI는 `infra-aws-static-sites/sites/status/dashboard/`에서 빌드해 정적 Status 사이트에 배포합니다.

## 알려진 한계

Status 공개 요약은 라이브 피드 갱신 주기만큼 지연될 수 있습니다. 세부 운영 데이터가 필요하면 권한이 있는 운영 경로에서 확인합니다.

## 노트 지도

인증된 `/?tab=notes`에서 여덟 카테고리의 노트와 사용 이력을 조회합니다. 서버의 `GET /api/notes`가 공개 shdkej/shdkej.github.io 저장소 master의 content 디렉터리를 sparse checkout하고 1분 캐시 후 요청 시 최신 커밋을 확인합니다. Git이 응답하지 않으면 이미 읽은 마지막 버전을 표시합니다. 데이터 갱신은 Git 원본에 푸시된 뒤 반영됩니다.

전체 지도에서 원문 헤더(`#`~`######`)가 64개를 넘으면 카드 테두리와 헤더 수를 표시합니다. 각 `##` 아래 하위 헤더가 8개를 넘으면 카드의 해당 점 묶음에 점선이 생기고, 카드를 열면 각 `##` 제목 옆에 하위 헤더 수와 기준(예: 3/8)이 표시됩니다. 9개부터 해당 제목에 강조선과 ‘초과’ 표시가 붙습니다. 메모 상태 필터를 바꿔도 두 수치는 원문 기준입니다.

CMS 서버는 기존 서비스 키를 사용해 Supabase Storage의 **비공개** `control-center-note-map` 버킷에 접근합니다. 운영 준비 시 application/json 업로드가 허용된 비공개 버킷을 생성합니다. 메모 ID별 체크와 문서 사용 이력은 개별 객체에 저장합니다. 체크는 멱등 갱신하고 문서 사용은 고유 이벤트 ID로 추가합니다. 브라우저는 CMS API만 사용하고 활성 화면은 5초마다 기록을 갱신합니다. 운영 확인은 CMS 로그인 후 탭 열기, 다른 세션에서 체크와 사용처 조회, 모바일 상세 닫기 순서로 합니다. 이전 Tailscale 로컬 서비스는 CMS 운영 검증 후 해제합니다.

[기록 모아보기](https://cms.oracle.shdkej.com/?tab=notes&view=records)는 꺼내 둔 메모와 사용한 메모만 원본 위치·최근 사용처와 함께 표시합니다. 기록을 펼치면 목록에서 체크를 해제하거나 사용처를 추가할 수 있습니다.

브라우저가 별도로 조회하는 루트의 Apple 터치 아이콘과 favicon은 인증 창을 띄우지 않습니다. 아이콘이 없으면 404를 반환하며, 페이지와 데이터 API에는 기존 Basic 인증을 적용합니다.

[그래프 보기](https://cms.oracle.shdkej.com/?tab=notes&view=graph)는 force-graph의 2D 캔버스로 노트와 메모를 그립니다. 여덟 카테고리를 색으로 구분하며 큰 점은 노트, 작은 점은 메모입니다. 흐린 가지는 노트와 소속 메모를 잇고 밝은 청색 선은 원문의 링크에서 대상 문단을 하나로 확인한 연결입니다. 상태 필터는 기록과 일치하는 메모를 보여줍니다.

점을 끌면 연결된 점들이 함께 움직입니다. 노트를 누르거나 선택 상자에서 고르면 해당 노트의 메모와 연결된 이웃으로 부드럽게 이동합니다. 메모를 열면 같은 캔버스 위에서 원문, 사용 기록, 연결된 문단을 확인하고 사용처를 남길 수 있습니다. 닫기를 누르거나 빈 곳을 누르면 본문을 닫습니다. 본문이 닫힌 상태에서 빈 곳이나 ‘전체로 돌아가기’를 누르면 처음 노트를 선택하기 직전의 위치와 배율로 돌아갑니다. 키보드로는 중심 노트와 메모 선택 상자를 사용하며 Escape로 본문을 닫거나 전체로 돌아갈 수 있습니다. 시스템의 동작 줄이기 설정을 켜면 카메라가 즉시 이동합니다.
