# 국산 어디있어 (korea.minimalcollector.com)

쓰레드 [@issueha2 “국산 어디있어”](https://www.threads.com/@issueha2/post/DelbQP4kwSZ) 글(2026-10-16)에 국내 제조 가게들이 직접 남긴 소개 댓글을 품목별로 모은 주소 모음 사이트입니다. 흰 바탕에 유리 카드 보드를 띄우고, 배경은 흰색으로 고정하고, 좌상단(빨강)과 우하단(파랑) 모서리에 왼쪽 아래→오른쪽 위로 흐르는 은은한 오로라를 WebGL 셰이더(외부 라이브러리 없음, 절반 해상도)로 그립니다. WebGL을 쓸 수 없으면 같은 방향의 정지 그라데이션으로 대체하고, 동작 줄이기 설정에서는 한 프레임만 그립니다. 하단 검색창을 눌러도 페이지 스크롤 위치는 그대로 두고 필터만 엽니다.

## 화면

- 상단 메뉴: 가게 모음 · 하이라이트 · 소개 · 문의
- 품목 기둥을 가로로 넘기고, 각 기둥 안에서는 세로로 스크롤합니다. 맨 위 카드는 품목별로 공감이 가장 많은 가게를 하이라이트로 고정합니다.
- 하단 중앙 검색창을 누르면 필터(품목, 사진 있는 가게만, 공감순/최근순)가 열립니다.
- 카드를 누르면 상세 모달이 열립니다. 데스크톱은 왼쪽에 한 줄 소개와 항목(지역·판매처·특징·반응·올린 날)·가게 소개·링크, 오른쪽에 큰 사진(이전/다음, 썸네일, 좌우 방향키)을 둡니다. 760px 이하에서는 사진이 위로 갑니다. 항목은 댓글 본문에서 지역명·판매 채널·특징 키워드를 규칙으로 뽑은 것이라 가게가 밝힌 범위를 넘지 않습니다. 모달 뒤 장면은 어둡게(38%)·흐리게 하고 모달 면은 흰색 86%로 띄워 배경과 구분합니다.
- 기본 정렬 ‘오늘의 순서’는 한국 날짜를 씨앗으로 품목 순서와 각 품목의 가게 순서를 섞습니다. 하루 동안은 같고 다음 날 바뀝니다. 하이라이트는 품목 맨 위에 고정합니다.

## 데이터 갱신

원본은 2026-12-10에 ego-browser로 수집한 댓글 467건(Notion DB와 같은 데이터)입니다. `/home/sam/workspace/outputs/managed/2026-12-10/local-threads-issueha2-replies-notion/`에 원본 JSON과 사진이 있습니다.

1. `python3 tools/classify.py -v` — 가게 소개 댓글만 고르고 품목을 나눕니다. 규칙으로 맞지 않는 항목은 `tools/overrides.json`에 `keep`/`skip`/`cat`으로 보정합니다.
2. `node tools/build-data.mjs` — 같은 계정 댓글을 합치고 사진을 카드용 480px·상세용 900px WebP(가게당 최대 4장)로 줄여 `dist/data/stores.json`, `dist/img/`를 만듭니다. sharp가 필요하며, 스크립트의 입력·출력 경로를 현재 환경에 맞춥니다.

문의(2026-12-10에 ‘광고문의’에서 이름 변경, 문의 종류는 라디오 선택)는 sam@minimalcollector.com을 표시하고, 양식은 공용 피드백 람다 `app-feedback`(Function URL)에 `appId: korea`로 보냅니다. 람다가 S3 `feedback/korea/`에 저장하고 설정된 수신자에게 SES 메일을 보냅니다. 2026-12-10에 라이브 람다의 `ALLOWED_ORIGINS`와 Function URL CORS에 `https://korea.minimalcollector.com`을 추가했고, `variables.tf` 기본값에도 반영했습니다. 서버의 tfvars가 이 목록을 덮어쓰면 다음 적용 전에 같은 출처를 넣어야 합니다.

## 배포

전용 리소스(공유 Terraform 밖, 레지스트리 `hosting: dedicated-cloudfront`):

- S3 `static-korea-minimalcollector-com` (서울, 퍼블릭 차단, CloudFront OAC `E1LTRGMFKVWWTI`만 읽기 허용)
- CloudFront `ENA7K5Q3Y0Q99` (`dqntdaua4b3qw.cloudfront.net`, 캐시 정책 CachingOptimized, PriceClass_200)
- ACM(us-east-1) `korea.minimalcollector.com` 인증서, Cloudflare DNS 전용 CNAME으로 검증
- Cloudflare `korea` CNAME → `dqntdaua4b3qw.cloudfront.net` (DNS 전용)

Space `main`에 `dist/` 변경을 푸시하면 정적 사이트 워크플로가 S3 동기화(`--delete`)와 CloudFront 무효화를 수행합니다. 복구는 직전 검증된 `dist/`로 되돌리는 새 커밋을 푸시합니다.

## 방문 분석(PostHog)과 SEO (2026-12-10)

- 방문 분석: `dist/assets/analytics.js`. 하단 동의 바에서 ‘좋아요’를 고른 브라우저에서만 공용 미니앱 PostHog 프로젝트(us.i.posthog.com)로 SDK·쿠키 없이 이벤트를 보낸다. 모든 이벤트에 `app_id: korea`, `$process_person_profile: false`, `$geoip_disable: true`.
  - 이벤트: `$pageview`(Grafana 방문자·페이지뷰 집계 기준, 검색어 등 쿼리 문자열 없이 경로만), `store_opened`(store, cat, pinned, via), `outbound_clicked`(store, kind=threads_profile|threads_post|site), `search_used`(q_len, results — 검색어 원문은 보내지 않음), `filter_changed`, `inquiry_opened`, `ad_inquiry_sent`(type, ok).
  - 첫 방문·재사용(`assets/first-visit.js`, policycock·Virtue와 같은 프로토콜): `$pageview`에서 `first_session_started`, `store_opened`에서 `first_session_activated`·`pmf_core_completed`를 보낸다. 30일 익명 ID는 동의(`korea.analytics.v3`) 후에만 저장하고 철회 시 지운다. Grafana 레이어 1(PMF)·2(첫 방문)가 이 이벤트를 쓴다.
  - `?qa=1`로 연 탭은 `traffic_kind: synthetic`으로 표시된다.
  - 키: 저장소의 `dist/analytics-config.js`는 빈 키(수집 꺼짐)다. 배포 워크플로의 “Configure Korea analytics” 단계가 `POSTHOG_MINIAPP_PROJECT_TOKEN` 시크릿으로 덮어쓴다.
- SEO: `node tools/build-seo.mjs`가 `dist/data/stores.json`을 기준으로 다음을 다시 만든다(여러 번 실행해도 같음).
  - 카테고리별 정적 페이지 `dist/c/<cat>.html`(6개 품목, 제목·설명·canonical·OG·`CollectionPage`/`ItemList`/`BreadcrumbList` JSON-LD)
  - 실측 검색량 기반 품목 키워드 정적 페이지 `dist/k/<slug>.html`(18개 국산 품목, 실제 입점 가게 매칭, `CollectionPage`/`ItemList`/`BreadcrumbList` JSON-LD)
  - 가게별 정적 페이지 `dist/s/<id>.html`(매칭 품목 키워드 포함 제목·설명·canonical·OG·`Store`/`BreadcrumbList` JSON-LD, 같은 품목 가게 6곳 링크)
  - 홈 보드·품목 키워드 탐색 링크 미리 그리기(검색엔진과 JS 미실행 환경용), 하단 검색 필터 패널 인기 국산 키워드 칩, 홈 JSON-LD(`WebSite` `alternateName` 포함, `CollectionPage`/`ItemList`)
  - `sitemap.xml`(홈·카테고리·키워드·가게·개인정보 전체), `robots.txt`, `privacy.html`
  - 공용 스타일 `dist/assets/site.css` 끝에 `tools/site-extra.css`를 붙인다. 홈의 카드는 `/s/<id>.html` 링크이며 일반 클릭은 모달, 새 탭 열기는 가게 페이지로 간다.
  - 공유 이미지 `dist/og/home.jpg`(1200×630)는 홈 화면 캡처다.
- 데이터를 다시 만들면 `build-data.mjs` 다음에 `build-seo.mjs`를 실행한다.
- Microsoft Clarity: 프로젝트 `zqumzfnecl`(“국산 어디있어”, clarity.microsoft.com). `assets/analytics.js`가 동의(`korea.analytics.v3`) 후에만 태그를 불러오고 `clarity("consent")`를 보낸다. 동의 철회 시 `clarity("consent", false)`. `?qa=1` 탭에서는 불러오지 않는다. 문의 양식은 `data-clarity-mask`.
- Grafana: `monitoring-personal`의 posthog-exporter가 공유 프로젝트 424014에서 `app_id=korea`를 발견해 개인 Grafana에 `korea`로 표시한다(공개 상태 피드에는 넣지 않음). 핵심 작업은 `store_opened`.
