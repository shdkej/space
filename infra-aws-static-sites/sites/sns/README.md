# 소재 서랍 (`sns.aws.shdkej.com`)

Notion 데이터베이스 `소셜 미디어 콘텐츠`(`4342859c-e195-8170-ba9d-e6ff35589d77`)의 **Threads · Instagram** 소재를 **Cloudflare Clef (`@cf/cloudflare/clef`)** 로 분석하고, 한 화면에서 `채택 · 보류 · 패스`로 판별해 Notion에 즉시 반영하는 대시보드입니다.

## 화면 및 스택
- **프론트엔드 (`web/` → `dist/`)**: React 19 + Vite + Tailwind CSS + Radix UI / shadcn 기반 (집중 1열 / 2열 보드 전환, 상단 판별 큐 탭, 우측 사이드바, `⌘K` 검색, 확대 모달).
- **모바일 (1024px 미만)**: 소재 탐색의 영상·근거·저장 버튼은 카드를 누르면 하단 모달로 열리고, 이전/다음 이동과 휴대폰 뒤로 가기 닫기를 지원합니다. Instagram/YouTube는 탭으로 나누고 목록은 20건씩 더 불러옵니다. 소재함 카드는 핵심만 먼저 보이고 판별 버튼은 확대 모달 아래에 고정됩니다. 공통 동작은 `web/src/lib/mobile.ts`에 있습니다.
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

## 첫 줄 점검 (후킹 검사기)
`scripts/score-hooks.py`가 새 소재의 **원문 첫 줄**을 `prompt-archive/skills/custom/hook-check` 채점표로 점검해 `items.json`의 `hook_check`에 붙입니다. `daily-sync.sh`가 매일 실행하며 구독형 Codex CLI를 써서 Clef 한도를 쓰지 않습니다. 점수는 다듬기용이고 조회수 예측이 아니므로 정렬·채택에 쓰지 않습니다. 카드에는 채점 항목 이름 대신 `web/src/components/HookCheckNote.tsx`의 쉬운 말(좋은 점·아쉬운 점·따라 쓸 때)로 보여 줍니다. 결과는 `~/.local/state/sns-daily-collect/hook-cache.json`에 보관해 다시 채점하지 않고, 실패해도 게시는 계속됩니다(로그 `[HOOK ERROR]`).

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
