# 국산 어디있어 (korea.minimalcollector.com)

쓰레드 [@issueha2 “국산 어디있어”](https://www.threads.com/@issueha2/post/DelbQP4kwSZ) 글(2026-10-16)에 국내 제조 가게들이 직접 남긴 소개 댓글을 품목별로 모은 주소 모음 사이트입니다. 흰 바탕에 유리 카드 보드를 띄우고, 배경은 흰색으로 고정하고, 좌상단(빨강)과 우하단(파랑) 모서리에 왼쪽 아래→오른쪽 위로 흐르는 은은한 오로라를 WebGL 셰이더(외부 라이브러리 없음, 절반 해상도)로 그립니다. WebGL을 쓸 수 없으면 같은 방향의 정지 그라데이션으로 대체하고, 동작 줄이기 설정에서는 한 프레임만 그립니다. 하단 검색창을 눌러도 페이지 스크롤 위치는 그대로 두고 필터만 엽니다.

## 화면

- 상단 메뉴: 가게 모음 · 하이라이트 · 소개 · 광고문의
- 품목 기둥을 가로로 넘기고, 각 기둥 안에서는 세로로 스크롤합니다. 맨 위 카드는 품목별로 공감이 가장 많은 가게를 하이라이트로 고정합니다.
- 하단 중앙 검색창을 누르면 필터(품목, 사진 있는 가게만, 공감순/최근순)가 열립니다.
- 카드를 누르면 상세 모달이 열립니다. 데스크톱은 왼쪽에 한 줄 소개와 항목(지역·판매처·특징·반응·올린 날)·가게 소개·링크, 오른쪽에 큰 사진(이전/다음, 썸네일, 좌우 방향키)을 둡니다. 760px 이하에서는 사진이 위로 갑니다. 항목은 댓글 본문에서 지역명·판매 채널·특징 키워드를 규칙으로 뽑은 것이라 가게가 밝힌 범위를 넘지 않습니다. 모달 뒤 장면은 어둡게(38%)·흐리게 하고 모달 면은 흰색 86%로 띄워 배경과 구분합니다.
- 기본 정렬 ‘오늘의 순서’는 한국 날짜를 씨앗으로 품목 순서와 각 품목의 가게 순서를 섞습니다. 하루 동안은 같고 다음 날 바뀝니다. 하이라이트는 품목 맨 위에 고정합니다.

## 데이터 갱신

원본은 2026-12-10에 ego-browser로 수집한 댓글 467건(Notion DB와 같은 데이터)입니다. `/home/sam/workspace/outputs/managed/2026-12-10/local-threads-issueha2-replies-notion/`에 원본 JSON과 사진이 있습니다.

1. `python3 tools/classify.py -v` — 가게 소개 댓글만 고르고 품목을 나눕니다. 규칙으로 맞지 않는 항목은 `tools/overrides.json`에 `keep`/`skip`/`cat`으로 보정합니다.
2. `node tools/build-data.mjs` — 같은 계정 댓글을 합치고 사진을 카드용 480px·상세용 900px WebP(가게당 최대 4장)로 줄여 `dist/data/stores.json`, `dist/img/`를 만듭니다. sharp가 필요하며, 스크립트의 입력·출력 경로를 현재 환경에 맞춥니다.

광고문의는 sam@minimalcollector.com을 표시하고, 양식은 공용 피드백 람다 `app-feedback`(Function URL)에 `appId: korea`로 보냅니다. 람다가 S3 `feedback/korea/`에 저장하고 설정된 수신자에게 SES 메일을 보냅니다. 2026-12-10에 라이브 람다의 `ALLOWED_ORIGINS`와 Function URL CORS에 `https://korea.minimalcollector.com`을 추가했고, `variables.tf` 기본값에도 반영했습니다. 서버의 tfvars가 이 목록을 덮어쓰면 다음 적용 전에 같은 출처를 넣어야 합니다.

## 배포

전용 리소스(공유 Terraform 밖, 레지스트리 `hosting: dedicated-cloudfront`):

- S3 `static-korea-minimalcollector-com` (서울, 퍼블릭 차단, CloudFront OAC `E1LTRGMFKVWWTI`만 읽기 허용)
- CloudFront `ENA7K5Q3Y0Q99` (`dqntdaua4b3qw.cloudfront.net`, 캐시 정책 CachingOptimized, PriceClass_200)
- ACM(us-east-1) `korea.minimalcollector.com` 인증서, Cloudflare DNS 전용 CNAME으로 검증
- Cloudflare `korea` CNAME → `dqntdaua4b3qw.cloudfront.net` (DNS 전용)

Space `main`에 `dist/` 변경을 푸시하면 정적 사이트 워크플로가 S3 동기화(`--delete`)와 CloudFront 무효화를 수행합니다. 복구는 직전 검증된 `dist/`로 되돌리는 새 커밋을 푸시합니다.
