# Image Dashboard + Clef 사진정리

기존 R2 이미지와 Supabase 태그·주석을 한곳에서 찾고 정리하는 웹앱입니다. 새 사진을 여러 장 올리거나 기존 보관함을 불러와 Cloudflare Clef로 분류합니다.

- 이미지 대시보드: https://images.aws.shdkej.com/
- 사진정리: https://images.aws.shdkej.com/sort/
- 디자인: 웜화이트 바탕, 레몬 옐로 `#FCF9B7` 선택·강조, 올리브 본문 대비와 로컬 Pretendard 폰트를 사용합니다.

## 소스와 데이터 정본

| 구성 | 위치·역할 |
| --- | --- |
| 기존 대시보드 | `dist/index.html`: 목록·지도·주석·Clef 진입 |
| 사진정리 소스 | `sorter/`: React + TypeScript + Vite, 빌드 출력 `dist/sort/` |
| Lambda 코드·테스트·패키징 | 독립 [image-annotator-api](https://github.com/shdkej/image-annotator-api), 로컬 `/home/ubuntu/workspace/projects/image-annotator-api` |
| AWS 배포 선언 | `codex/clef-image-sorter` 브랜치의 `infra-aws-static-sites/{image_annotator.tf,image_sorter.tf,releases/image-annotator.json}` (기존 운영 인프라, 이번 프런트 변경에는 포함하지 않음) |
| 업로드 Worker | Space `codex/clef-image-sorter`의 `infra-cloudflare-images/worker/index.js` (기존 운영 버전) |
| 사진·태그·작업 | 기존 R2 `original/`, Supabase `image_topics`·`image_annotations`, DynamoDB `image-annotator-sorter` |

Space의 이전 `lambda/image_annotator.py`는 독립 서비스로 이전했습니다. 이후 서비스 코드를 그 레거시 경로에 추가하지 않습니다. 기존 `/api/images`, `/api/topics`, `/api/annotations`, `/api/classify` 계약을 유지합니다.

## 사용

1. 대시보드의 유일한 추가·분류 진입점인 **사진 추가·정리 · Clef**를 열고 파일·폴더를 선택하거나 끌어다 놓습니다. **보관함 불러오기**로 기존 이미지를 추가할 수도 있습니다. 동영상은 제외합니다.
2. **Clef로 분류**는 Clef로 주제·내용 태그를 판단합니다. 기존 분류 사진은 자동 덮어쓰기 없이 남기고 선택한 사진만 재분류합니다.
3. Clef에 두 가지를 묻습니다. **주제**(무엇이 찍혔나)는 하나만 고르고, **용도**(어디에 쓸까)는 용도마다 따로 판단해 여러 개가 붙거나 하나도 안 붙을 수 있습니다. 고른 주제의 확률이 설정한 기준 미만이면 **검토 필요**로 남고, 확인하기 전까지 주제·용도를 대시보드에 저장하지 않습니다. 사진을 열어 주제와 용도를 직접 저장할 수 있습니다. 기존 내용 태그·판단 태그·요약을 보존하며 태그 동시 수정은 조건부 저장 후 재병합합니다.
4. 태그 저장 실패는 AI를 다시 호출하지 않고 **태그 저장 재시도**로 처리합니다. 분류 상태는 새로고침 후에도 남습니다.
5. 폴더·파일명·태그로 찾고, 현재 폴더를 ZIP·CSV로 내보냅니다. 검색어는 내보내기 범위에 적용하지 않습니다.

기존 대시보드의 목록·지도·주석 편집·URL 복사·로컬 캐시는 유지합니다. 사진 추가·분류는 `/sort/`의 단일 흐름으로 모았습니다. `/browser-store`로 사진을 저장·등록한 뒤 사용자가 **Clef로 분류**를 누르면 `/api/sort/photos/:id/classify`를 호출합니다. 별도 Decisions 업로드 폼·재분류 버튼·호출 코드는 대시보드에서 제거했습니다. 기존 서버 호환 API `/browser-upload`·`/browser-reclassify`는 이번 화면 변경 범위 밖이며 다른 클라이언트를 위해 유지합니다. 브라우저 뒤로가기로 돌아와도 최신 목록·태그를 다시 읽습니다.

## 카테고리·삭제·모바일 · 2026-12-22

- **카테고리**: 대시보드의 카테고리 목록은 운영 `/api/sort/settings`를 읽습니다. 주제는 아래 8개이고, 용도는 `시각적 레퍼런스`, `제품 레퍼런스`, `복도식 구성 레퍼런스`, `언젠가 쓸 정보`, `바로 적용할 정보`, `영감을 준거`, `참고 사례`, `반례` 8개입니다. 용도는 `judgment_tags`에 저장하며 다른 판단 태그는 건드리지 않습니다. 인스타그램 캡처는 내용과 관계없이 `시각적 레퍼런스`로 보도록 설명에 적었습니다. 설정에 없는 옛 분류명은 `이전 분류`로 묶어 보여주고 바꾸지 않습니다. 사진을 두 번 누르면 열리는 **사진 정리** 창에서 한 장씩 카테고리와 용도를 바꿉니다. 새 이름과 설명은 `/sort/`의 설정에서 추가합니다.
- **검토 기준**: 주제 확률 50%입니다. 사진 181장의 이전 분류 결과를 8개 주제로 환산해 눈으로 붙인 정답과 비교했을 때 50% 이상은 122장 중 116장(95%), 미만은 59장 중 44장(75%)이 맞았습니다. 두 질문 방식으로 다시 분류한 뒤의 정확도와 용도 정확도는 아직 측정하지 않았습니다.
- **무료 한도**: Cloudflare Workers AI 하루 무료 한도를 다 쓰면 분류가 멈추고 안내가 나옵니다. 오전 9시(한국 시간)에 초기화됩니다.
- **삭제**: 사진 정리 창의 **사진 삭제**에서 확인합니다. 공개 페이지이므로 처음 한 번 삭제 코드(업로드 Worker의 `DELETE_TOKEN`)를 입력해야 하며, 확인된 코드는 그 브라우저의 localStorage에만 저장합니다. 원본은 R2 `deleted/`로 옮겨지고 태그·주석은 남습니다. 화면에는 복원 기능이 없습니다.
- **모바일**: 두 번 누르기 확대와 입력창 자동 확대를 막았습니다. 두 손가락 확대는 유지합니다.
- 목록은 커서를 따라 전체 사진을 읽습니다. 이전에는 처음 100장만 표시했습니다.

## 개인 분류 설정 · 2026-11-11

사용자 요청에 따라 운영 설정의 분류명을 아래 8개로 변경했습니다. 이번 범위는 **분류 설정만 변경**이며 기존 사진·태그·주석을 재분류하지 않습니다. 적용 정본은 운영 `/api/sort/settings`이고, 새 사진 또는 사용자가 선택해 재분류하는 사진부터 적용됩니다. 검토 기준은 기존 80%를 유지했습니다.

| 분류명 | 다시 찾을 자료 |
| --- | --- |
| 인사이트·문장 | 책의 문장, 개념 설명, 생각 메모, 다이어그램 |
| 공간·건축 | 서재·거실·카페·도서관의 구조, 가구 배치, 빛과 동선 |
| 제품·서비스 | 물건의 쓰임, 상품 구성, 앱 UI, 서비스·작업 흐름 |
| 디자인·브랜드 | 표지·패키지·포스터·로고·타이포그래피·시각 표현 |
| 예술·전시 | 회화·조각·설치·공연과 작품 감상 기록 |
| 여행·풍경 | 도시·자연·야경·여행지의 전체 장면 |
| 일상·경험 | 식사·사람·활동 등 생활 장면 |
| 아카이브·자료 | 티켓·안내문·표·문서·증빙·조회용 화면 |

다시 찾을 때의 구분: 전시실 **배치**는 공간, 전시 **작품**은 예술로 봅니다. 노트 **표지**는 디자인, 노트의 **생각**은 인사이트로 봅니다. 제품의 **사용 방식**은 제품·서비스, 제품의 **포장 표현**은 디자인으로 봅니다. 아카이브는 기타 폴더가 아닌 사실·자료를 다시 확인하는 용도입니다. 여행지 건물도 구조·공간 구성이 중심이면 공간, 도시 전체 장면이면 여행으로 봅니다.

이 설명은 수동 판단·운영 가이드입니다. 2026-12-22부터 `/sort/` 분류 설정에서 분류마다 설명(200자 이내, 선택)을 저장할 수 있고 Clef에는 `이름: 설명`으로 전달됩니다. 설명이 없으면 **분류명**만 전달됩니다. 설정은 자동으로 학습·갱신되지 않습니다. 촬영 의도나 사진 밖 맥락을 이해했다고 간주하지 않습니다. 기존 분류 폴더는 사진을 옮기지 않았으므로 함께 표시됩니다.

운영 화면의 설정 저장 200, 새로고침 후 8개 항목 유지, 변경 전후 70장의 작업 데이터·주제 태그·주석 일치, 모바일 설정창과 브라우저 오류 없음을 확인했습니다. 개인 데이터가 포함된 백업과 검증 기록은 gitignored `sorter/outputs/taxonomy-*`에 보관합니다. 복구는 `taxonomy-before-settings.json`의 categories·threshold를 설정 화면에서 다시 저장합니다. 앱 코드·인프라 배포는 변경하지 않았습니다.

## 개발·검증

```bash
cd infra-aws-static-sites/sites/image-annotator/sorter
npm ci
npm test
npm run build
npm run dev
```

Vite 개발 서버와 빌드 결과의 경로는 `/sort/`입니다. 로컬 Vite의 `/api`는 운영 API에 연결됩니다. 실제 업로드·분류·수정은 운영 데이터에 반영됩니다. Worker 테스트는 `codex/clef-image-sorter`의 별도 checkout 루트에서 `node --test infra-cloudflare-images/tests/browser-store.test.mjs`로 실행합니다(main에는 Worker 테스트가 없습니다). 서비스 테스트는 독립 저장소 README를 따릅니다.

## 배포·복구

이번 통합은 프런트만 변경합니다. 아래 1~3은 백엔드·인프라를 변경할 때만 적용하며, 화면 수정은 4~5만 수행합니다. 운영 인프라와 Worker 선언은 표에 적은 기존 브랜치에 남아 있으므로 main에서 Terraform을 적용하지 않습니다.

1. 서비스 테스트 후 source commit을 push하고 `scripts/package.py`로 SHA 기반 ZIP을 만듭니다. 비공개 S3 artifact 버킷에 덮어쓰기 없이 올립니다.
2. Space release JSON을 갱신하고 AWS Terraform plan의 변경 범위를 확인해 적용합니다. Clef 토큰·계정은 `image-annotator/cloudflare-clef` Secrets Manager에만 저장합니다. 기존 OpenAI secret과 Lambda 환경 설정은 유지합니다.
3. 업로드 Worker 변경은 `infra-cloudflare-images`의 기존 Terraform 원격 backend로 배포합니다.
4. 프런트 소스와 `dist/`는 Space `main`이 정본입니다. 첫 화면 `index.html`/`styles.css`만 변경할 때는 전용 수동 Action을 사용합니다. 이 Action은 기존 버킷·CloudFront alias와 `/sort/`·변환기 객체를 확인하고 두 객체만 덮어쓴 뒤 CDN 무효화·라이브 내용 일치를 검사합니다. 실패하면 실행 중 저장한 이전 두 객체의 복원을 시도합니다.

```bash
gh workflow run image-annotator-home-release.yml --repo shdkej/space --ref main
```

`app.js`를 포함한 `dist/` 변경을 main에 push하면 `static-site-aws-template.yml`이 자동 실행됩니다. 변환기 경로 `tools/image-converter/`는 이 배포에서 제외됩니다. 이 workflow는 S3에 `sync --delete`를 실행하므로 버킷의 다른 작성자 소유 객체·제외 필터·공유 concurrency를 먼저 대조해야 합니다. 새 첫 화면 링크만 게시하려고 전체 배포를 실행하지 않습니다. 변경된 사이트 자동 감지는 `sites/registry.json`의 실제 도메인을 사용합니다. 다른 사이트의 배포는 필요하지 않습니다.

5. `/api/health`, `/api/sort/health`의 revision, 업로드·분류·태그 재조회·새로고침·모바일/데스크톱 실제 렌더를 확인합니다. 검증 기록은 [DEPLOYMENT.md](DEPLOYMENT.md)에 남깁니다.

복구는 직전 release JSON/artifact, Worker commit, 정적 파일 snapshot을 재배포합니다. 첫 이전의 Lambda 코드·설정과 S3 파일 snapshot은 독립 서비스의 gitignored `outputs/`에 보관했습니다. 데이터는 코드 복구 과정에서 지우지 않습니다. AWS local Terraform state는 최신 적용 결과를 원래 Space 작업 공간에도 동기화하되, 동시 변경 여부를 먼저 확인합니다.

## 공개 범위와 한계

기존 개인 테스트 보관함과 같은 공개 공유 공간이며 로그인 없이 열람·업로드·분류할 수 있습니다. API 키·계정·Supabase service key는 브라우저로 보내지 않습니다.

1회 1,000장, 장당 20MB, 작업 공간 5,000장입니다. 기존 업로드 API 정책에 따라 최대 1600px WebP로 저장하며 저장 URL로 열람할 수 있습니다. JPEG/PNG/WebP를 지원합니다. 열린 탭이 분류를 진행하며 중단 후 저장된 결과를 이어서 사용할 수 있습니다. ZIP은 브라우저 메모리를 사용하므로 한 번에 128MiB까지입니다.

원격 업로드 응답이 유실되거나 다른 탭에서 같은 파일을 동시에 처음 올리는 경우 R2에 사본이 생길 수 있습니다. 저장 성공 응답 후 등록 실패는 같은 탭에서 재업로드 없이 복구하며, 목록은 hash로 중복을 제외합니다. 모델의 확신도는 정확도 보장이 아니므로 검토 화면과 수동 분류를 제공합니다.
