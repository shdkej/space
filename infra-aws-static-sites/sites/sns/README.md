# 소재 서랍 (`sns.aws.shdkej.com`)

Notion 데이터베이스 `소셜 미디어 콘텐츠`에 저장된 **Threads · Instagram** 링크를 한 화면에서 탐색하는 소재 찾기 정적 웹앱입니다.

## 화면 구조

- **좌측 메인 영역 (2열 카드 보드)**: 각 카드는 좌측 `컨텐츠`(공식 Meta oEmbed 위젯, 뷰포트 진입 시 지연 로드 + 비율 자동 보정)와 우측 메타 정보(`제목`, `내용`, `요약`, `특징`, `카테고리`)로 구성됩니다.
- **우측 사이드바 (`사이드바`)**: 키워드 검색(`/`), 플랫폼(Threads/Instagram), 카테고리, 형식(텍스트·카드뉴스·릴스), 찜한 소재·임베드 가능 필터, 찜 목록 마크다운 복사를 제공합니다.
- **확대 모달 & 브라우저 메모**: 카드 `확대`/`메모` 버튼으로 원본 크기의 임베드와 개인 메모(브라우저 `localStorage` 저장)를 편집할 수 있습니다.

## Notion 데이터 동기화

`~/.env` 또는 환경 변수에 `NOTION_PERSONAL_API_KEY`(또는 `NOTION_API_KEY`)가 있으면 최신 Notion DB에서 Threads/Instagram 항목을 가져오고 `/share/` 단축 링크를 정규 URL로 해석한 뒤 공식 무토큰 oEmbed HTML을 `dist/data/items.json`에 반영합니다.

```bash
cd /home/sam/workspace/space/infra-aws-static-sites/sites/sns
python3 scripts/sync-notion.py
```

- 수동 큐레이션 메타데이터(`제목`, `내용`, `요약`, `특징`, `카테고리`)는 `scripts/curated_meta.json`에 canonical URL 키로 보존됩니다.
- 새로 추가된 Notion 항목은 OG/Notion 속성으로 자동 기본값을 채웁니다.

## 로컬 미리보기

```bash
python3 -m http.server 4188 --bind 127.0.0.1 --directory dist
# http://127.0.0.1:4188
```

## 배포

- 정적 자산 위치: `infra-aws-static-sites/sites/sns/dist/`
- 레지스트리 등록: `infra-aws-static-sites/sites/registry.json` (`app: "sns"`, `domain_name: "sns.aws.shdkej.com"`)
- 최초 1회 AWS S3/CloudFront/ACM/Route53 프로비저닝(`infra-aws-static-sites` Terraform) 완료 후에는 `main`/`master` push 시 `.github/workflows/static-site-aws-template.yml`이 자동 배포합니다.
