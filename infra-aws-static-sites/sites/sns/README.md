# 소재 서랍 (`sns.aws.shdkej.com`)

Notion 데이터베이스 `소셜 미디어 콘텐츠`(`4342859c-e195-8170-ba9d-e6ff35589d77`)의 **Threads · Instagram** 소재를 **Cloudflare Clef (`@cf/cloudflare/clef`)** 로 분석하고, 한 화면에서 `채택 · 보류 · 패스`로 판별해 Notion에 즉시 반영하는 대시보드입니다.

## 화면 및 스택
- **프론트엔드 (`web/` → `dist/`)**: React 19 + Vite + Tailwind CSS + Radix UI / shadcn 기반 (집중 1열 / 2열 보드 전환, 상단 판별 큐 탭, 우측 사이드바, `⌘K` 검색, 확대 모달).
- **백엔드 (`/api/*`)**: 독립 서비스 `/home/sam/workspace/services/sns-triage-api/` (AWS Lambda Function URL, CloudFront `E2PEMYI82BH7HZ` `api_origins` 연결).
  - `GET /api/health` · `GET /api/items` (S3 최신 `data/items.json`, `no-store`)
  - `POST /api/auth/verify` · `POST /api/triage` · `POST /api/clef` (오너 PIN 검증, Notion `PATCH` + S3 반영, 기존 Secrets Manager `image-annotator/cloudflare-clef` 재사용)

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

- 수집 주제·계정 설정: `scripts/sources.json` (`미니멀라이프 · AI · 비즈니스`)
- GitHub Actions(`.github/workflows/static-site-aws-template.yml`)는 `sns.aws.shdkej.com` 정적 자산 배포 시 `data/items.json`을 제외해 라이브 판별·Clef 상태를 보존합니다.
