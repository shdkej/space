# 소재 서랍 (`sns.aws.shdkej.com`)

Notion 데이터베이스 `소셜 미디어 콘텐츠`(`4342859c-e195-8170-ba9d-e6ff35589d77`)의 **Threads · Instagram** 소재를 **Cloudflare Clef (`@cf/cloudflare/clef`)** 로 분석하고, 한 화면에서 `채택 · 보류 · 패스`로 판별해 Notion에 즉시 반영하는 대시보드입니다.

## 화면 및 스택
- **프론트엔드 (`web/` → `dist/`)**: React 19 + Vite + Tailwind CSS + Radix UI / shadcn 기반 (집중 1열 / 2열 보드 전환, 상단 판별 큐 탭, 우측 사이드바, `⌘K` 검색, 확대 모달).
- **모바일 (1024px 미만)**: 소재 탐색의 영상·근거·저장 버튼은 카드를 누르면 하단 모달로 열리고, 이전/다음 이동과 휴대폰 뒤로 가기 닫기를 지원합니다. Instagram/YouTube는 탭으로 나누고 목록은 20건씩 더 불러옵니다. 공통 동작은 `web/src/lib/mobile.ts`에 있습니다.
- **모바일 소재함은 `목록 · 1건 · 1열 · 2열`을 한 메뉴에서 고릅니다**(기본 `1건`, `web/src/components/ViewMenu.tsx`). 메뉴 줄은 한 번만 렌더해 보기를 바꿔도 폭과 위치가 같고, 보던 소재도 유지합니다. `1건`(`MobileDeck.tsx`)은 판별 버튼을 화면 아래에 고정하고 누르면 다음 소재로 넘어갑니다. `1열`·`목록`·`2열`은 `MobileCard.tsx`에 있습니다. `1건`과 `1열`은 PC 카드의 정보를 모두 보여 주며(`ItemDetails.tsx`), `목록`과 `2열`은 소재를 누르면 `1건`으로 열립니다. 네 보기 모두 `되돌리기`를 지원합니다. 소재함은 기본으로 용도가 `소재`인 글만 보여 주며, `레퍼런스`나 `나중에`로 바꾸면 바로 목록에서 빠집니다(필터의 `용도`에서 다시 볼 수 있습니다). 채택한 소재에는 `사용 여부`(`사용 전`·`사용함`, 이 소재로 콘텐츠를 만들었는지)를 표시하고, 채택 탭의 필터에서 골라 볼 수 있습니다(`web/src/components/UsageToggle.tsx`). 값은 Notion `사용 여부`에 저장하며, 채택을 풀면 버튼만 숨기고 값은 남깁니다. 사파리 주소창에 가리지 않도록 높이를 `vh`로 계산하지 않고 화면 아래에 고정합니다. 저장 API가 `items.json` 전체를 다시 쓰므로 판별은 한 건씩 순서대로 보냅니다.
- **메뉴는 본문 위에 떠 있습니다**: 바탕은 밝은 색 하나로 두고, 앱 메뉴·탐색 검색창·모바일 판별 버튼 줄만 `.float-panel`(`web/src/index.css`, 반투명·흐림·그림자)로 띄웁니다. 본문은 스크롤하면 메뉴 밑으로 지나갑니다. 메뉴 바깥 높이(56px, 모바일 소재함 108px)는 스크롤 기준값과 맞물려 있어 함께 바꿔야 합니다. 모바일 소재 탐색의 `탐색 옵션`은 검색창 아래에 겹쳐 열리므로 검색창과 본문이 밀리지 않습니다. 옵션을 접어도 유료 수집량은 버튼에 표시합니다.
- **상단 4탭 (`소재함 · 소재 탐색 · 레퍼런스 · 나중에`)**:
  - **레퍼런스 탭 (`web/src/components/ReferenceBoard.tsx`, `mode="reference"`)**: 저장한 SNS 글과 올린 사진을 5개 디자인 대상(`웹·앱 · 카드뉴스·영상 · 공간 · 제품·굿즈 · 그래픽·브랜드`)과 극성(`참고 사례 · 반례`, 기본 `참고 사례`)으로 한 화면에 보여 줍니다. 그리드 카드에서는 `참고 사례`는 배지를 숨기고 `반례`만 좌상단에 Butter(`#ECDBA6`) 배지로 표시합니다.
  - **나중에 탭 (`mode="later"`)**: 디자인 레퍼런스 외에 다시 볼 항목을 3개 구분(`보류 정보 · 영감 · 아카이브`)으로 모읍니다. 기존 `기록` 사진은 자동으로 `나중에 > 아카이브`로 읽히며, `전체` 보기에서만 좌상단에 하위 구분 칩을 표시합니다. 썸네일이 없는 SNS 글은 플랫폼 배지·제목·요약 타이포 카드로 표시합니다.
  - 공통 상세 모달에서 1차 용도(`레퍼런스 | 나중에`, SNS 글은 `소재 | 레퍼런스 | 나중에`)와 극성·하위 분류를 모달을 닫지 않고 제자리에서 바꿀 수 있습니다. SNS 글의 용도를 바꾸면 Notion과 `items.json`도 함께 동기화합니다.
  - 사진은 두 탭 모두에서 올리고, 메모를 달고, 지울 수 있습니다(올린 탭의 분류를 초기값으로 저장). 올리기 전에 브라우저가 긴 변 1600px JPEG로 줄입니다. 원본은 Cloudflare R2(`https://img.shdkej.com`)에 있고 목록은 `https://upload.shdkej.com/list`에서 읽습니다. 지우려면 사진 저장소의 삭제 코드가 필요하며, 처음 한 번 입력하면 그 브라우저에만 저장합니다.
  - SNS 글은 `레퍼런스` 탭에서 `entry.use === "레퍼런스"` 또는 `용도 === "레퍼런스"`, `나중에` 탭에서 `entry.use === "나중에"` 또는 `용도 === "나중에"`인 항목이 보입니다. 용도가 `레퍼런스`인 글을 `삭제`하면 소재함과 Notion 원본(휴지통으로 이동)에서도 지워집니다. 용도가 `소재`·`나중에`인 글은 `분류에서 빼기`로 분류만 지우고 소재함에는 남깁니다.
  - `Clef로 분류`는 미분류 항목을 한 번에 20개까지 8개 후보(레퍼런스 5대상 + 나중에 3구분; SNS 글의 용도가 이미 `레퍼런스`면 5대상, `나중에`면 3구분으로 범위 제한)로 분류합니다. `반례`는 자동으로 붙이지 않으며 확률이 50% 이상일 때만 저장하고 수동 분류는 덮어쓰지 않습니다.
  - 분류·메모와 이미지 아카이브에서 옮긴 옛 주제·태그(검색용)는 S3 `data/references.json`에만 저장합니다(분류 `sns:<글 ID>`·`img:<사진 key>`, 사진 정보 `photos.<사진 key>`). 매일 다시 만드는 `items.json`이나 Notion은 바꾸지 않습니다. 분류 이름은 `sns-triage-api`의 `REFERENCE_CATEGORIES`·`REFERENCE_POLARITIES`·`LATER_KINDS`가 정본입니다.
  - Instagram·Threads 그림 주소는 만료되므로 `scripts/sync-ref-thumbs.py`가 작은 사본을 `data/ref-thumbs/`에 둡니다. 매일 동기화 끝에 새 글만 받고, 받지 못한 글은 타이포 카드로 보여 줍니다.
- **백엔드 (`/api/*`)**: 독립 서비스 `/home/sam/workspace/services/sns-triage-api/` (AWS Lambda Function URL, CloudFront `E2PEMYI82BH7HZ` `api_origins` 연결).
  - `GET /api/health` · `GET /api/items` (S3 최신 `data/items.json`, `no-store`)
  - `GET /api/references` · `POST /api/references` (레퍼런스 분류 조회·저장), `POST /api/references/{photo,note,delete,suggest}` (사진 올리기·메모·사진과 글 삭제·Clef 분류). 저장은 모두 오너 로그인 필요
  - `POST /api/auth/verify` · `POST /api/triage` · `POST /api/clef` (오너 로그인 확인, Notion `PATCH` + S3 반영, 기존 Secrets Manager `image-annotator/cloudflare-clef` 재사용)

## 로그인
- 저장·수집·Clef 판정은 오너의 **구글 로그인**이나 예비용 **오너 PIN**이 있어야 합니다. 목록 보기는 로그인 없이 열려 있습니다.
- 구글이 준 토큰을 Supabase Auth(`customer-management-seoul`) 세션으로 바꾸고(`web/src/lib/auth.ts`, `web/src/components/GoogleLogin.tsx`), `sns-triage-api`가 요청마다 오너 계정인지 확인합니다. 다른 계정은 저장할 수 없습니다.
- 클라이언트 ID와 Supabase publishable key는 공개되는 값입니다. 클라이언트 시크릿과 `service_role` 키는 쓰지 않습니다.
- 주소를 추가하면 Google Cloud OAuth 클라이언트의 승인된 JavaScript 원본에도 넣어야 합니다. 동의 화면이 `테스트` 상태면 등록한 테스트 사용자만 로그인됩니다.

## 개발 및 빌드
```bash
cd /home/sam/workspace/space/infra-aws-static-sites/sites/sns/web
npm install
npm run build   # ../dist 로 빌드
```

## Notion · Clef 배치 동기화
```bash
cd /home/sam/workspace/space/infra-aws-static-sites/sites/sns
python3 scripts/sync-notion.py --run-clef --write-notion
aws s3 cp dist/data/items.json s3://static-sns-aws-shdkej-com/data/items.json --cache-control "no-cache, max-age=0"
```

## 후킹 사례 모음 (후킹 검사기 재료)
`scripts/hook-cases.py`가 매일 수집 뒤에 실행되어 **팔로워 대비 조회수**로 잘 터진 첫 줄과 안 터진 첫 줄을 모읍니다. 수집한 글에 점수를 매기지 않고 화면에도 표시하지 않습니다. 내 문구 검사는 요청할 때 `prompt-archive/skills/custom/hooking-point-check` 스킬이 이 사례로 합니다.

- 재료: 그날 발견한 후보 전체(`last-candidates.json`, Clef가 뺀 것 포함), 저장된 유튜브 소재, 탐색 보드 영상. 유튜브 지표는 매일 새로 읽습니다.
- 결과: `~/.local/state/sns-daily-collect/hook-cases.json`. 비정상 값은 `excluded`에 이유와 함께 남깁니다. 기준은 스크립트의 `RULES`에서 바꿉니다.
- Threads는 조회수가 없어 빠지고, Instagram은 추적 계정 릴스만 팔로워 수가 있어 들어갑니다.
- 소재함에 저장된 Instagram 글은 대부분 조회수·팔로워 수가 비어 있어 매일 수집만으로는 사례가 되지 않습니다. 공개 프로필의 릴스 탭(`instagram.com/<계정>/reels/`)에서는 로그인 없이 조회수와 팔로워 수를 볼 수 있습니다.
- 따로 찾아 원본과 대조한 릴스는 `scripts/import-hook-cases.py reels.jsonl`로 넣습니다. 표지에 글자가 있으면 그 글자를, 없으면 캡션 첫 줄을 후킹으로 씁니다. 매일 실행해도 표지 글자는 지워지지 않습니다.
- 실패해도 게시는 계속되고 로그에 `[HOOK-CASES ERROR]`가 남습니다.

## 일일 자동 수집 · Clef 판정 · S3 동기화 (매일 09:10 KST)
```bash
# 드라이런 (Notion 미기록)
python3 scripts/collect-daily.py --dry-run --limit 6

# 전체 파이프라인 실행 (수집 -> Clef 사전 필터 -> Notion 적재 -> S3 items.json 갱신)
bash scripts/daily-sync.sh
```

- 수집 대상 설정: `scripts/sources.json` (`미니멀라이프 · AI · 비즈니스` 키워드/해시태그 + 추적 Threads/Instagram 계정 로테이션, 기본 일일 상한 10건)
- 크론 등록: 매일 `09:10` KST `scripts/daily-sync.sh` 실행(Cloudflare 무료 한도가 09:00 KST에 초기화된 직후), 로그 `~/.local/state/sns-daily-collect/cron.log`, 최근 실행 영수증 `~/.local/state/sns-daily-collect/last-collect.json`
- Clef 오류는 로그에 `[CLEF ERROR]`로 남습니다. 후보가 있는데 판정이 0건이면 노션·S3 동기화까지 마친 뒤 `FAILED`와 종료 코드 1로 끝나고, 영수증의 `clef_scored`·`clef_failed`로 건수를 확인합니다.
- GitHub Actions(`.github/workflows/static-site-aws-template.yml`)는 `sns.aws.shdkej.com` 정적 자산 배포 시 `data/items.json`을 제외해 라이브 판별·Clef 상태를 보존합니다.
