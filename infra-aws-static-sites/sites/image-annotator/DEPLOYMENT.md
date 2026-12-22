# Clef 사진정리 배포 검증 · 2026-11-11

운영 주소: https://images.aws.shdkej.com/sort/ . 기존 https://images.aws.shdkej.com/ 에서 `사진 정리 · Clef` 링크로 진입합니다. 사용자 요청에 따라 Space의 기존 S3·CloudFront·Lambda·R2·Supabase 경로에 통합했습니다.

## 배포 식별자

| 대상 | 확인된 값 |
| --- | --- |
| Lambda source / main | `a5e0da8d154c26e141e6be70ac61bc73d5953420` · `shdkej/image-annotator-api` |
| Lambda 코드 SHA256 (Base64) | `ZssgX0ataFskeoZbq5GTA3xWOhmJ4K1aI034988WVkw=` |
| Space 화면·인프라 source | `23ba51d0e6fecd63d6b15fcb8e0eae551bbec99d` · `codex/clef-image-sorter` |
| 프런트 배포 | [GitHub Actions 43101811549 성공](https://github.com/shdkej/space/actions/runs/43101811549) |
| Worker | `cloudflare_workers_script.uploader` 코드 1개 업데이트 완료 |
| AWS | 초기 7개 리소스 추가, 기존 Lambda 1개 업데이트. 삭제 0개 |

기존 대시보드 커밋이 main에 없으므로 이번 source branch에서 배포했습니다. 무관한 기존 branch 변경을 main에 병합하지 않았습니다. 후속 문서 commit은 운영 코드 revision을 바꾸지 않습니다.

## 확인한 동작

- 서버 회귀 29개, 프런트 14개, Worker 2개 통과. TypeScript 검사·Vite build, Python compile, 양쪽 Terraform validate, git diff 검사 통과.
- 목록 페이지 분할·빈 페이지 이어 읽기·중복 등록 복구·동시 분류 lease·동시 태그 수정 재병합·낮은 확신도 검토·저장만 재시도는 자동 테스트로 확인했습니다.
- 기존 보관함 71개 항목 중 정지 이미지 70장을 가져왔고 동영상 1개를 제외했습니다. 다시 가져오기에서는 0장을 추가했습니다. 기존 분류를 보존합니다.
- 실제 기존 사진 1장을 브라우저에서 선택해 Clef로 재분류했습니다. `@cf/cloudflare/clef`, `done`, `문서·화면`, 확신도 `0.8476`으로 저장되었으며 기존 내용 태그·판단 태그·요약 보존을 API 재조회로 확인했습니다.
- 합성 PNG 두 개(동일 내용)를 한 번에 선택해 원격 업로드가 정확히 1회 발생하고 등록이 201로 완료되는 것을 확인했습니다.
- 그 사진의 ZIP은 WebP 1개가 `미분류/` 폴더에 들어갔고 CSV는 헤더+사진 1행을 포함했습니다. 수동 분류는 기존 `/api/topics`에서 재조회했으며 새로고침 후 `manual` 상태가 유지됐습니다.
- 테스트 사진은 기존 soft-delete API로 `deleted/`에 이동하고 테스트용 태그·작업 상태·hash를 정리했습니다. 기존 사진은 삭제하지 않았고 최종 작업 사진 수는 70장입니다.
- 데스크톱·모바일 실제 렌더, 기존 대시보드 링크, 설정창, 새로고침을 확인했습니다. 브라우저 런타임 오류는 없었습니다.
- 운영 HTML과 로컬 빌드 파일이 일치합니다. `/api/health`, `/api/sort/health`, 사진 목록은 200이며 실제 Lambda 코드 해시·SOURCE_REVISION은 release JSON과 일치합니다. Lambda 상태 `Active / Successful`입니다.
- 서비스 및 Space source의 로컬·원격 SHA 일치를 표준 `verify-completion.sh`로 확인했습니다. AWS local state는 원본 Space state가 변경되지 않았음을 확인한 뒤 동기화했습니다.

## 증거와 남은 범위

로컬 브라우저 검증 JSON·스크린샷·ZIP·CSV는 `sorter/outputs/`에 있으며 Git에서 제외합니다. 이미지·파일명·개인 데이터가 포함된 원본 증거를 공개 저장소에 올리지 않습니다. 이전 Lambda 설정(비밀 포함)·ZIP과 정적 파일 복구 snapshot은 독립 서비스 `outputs/`에 보관합니다.

1,000장 실부하·5,000장 전체 보관함의 성능 시험은 하지 않았습니다. 한도·페이지 분할·경쟁 상황은 자동 테스트로 검증했고 라이브 검증은 기존 70장과 합성 업로드로 제한했습니다. 분류 실행은 열린 브라우저 탭이 담당하며 ZIP 128MiB 한도와 원격 업로드 응답 유실 시 중복 가능성은 [README](README.md)에 설명했습니다.

이전 Sites/Vinext·D1 앱은 운영에서 사용하지 않습니다. 운영 코드·배포·복구 경로의 정본은 이 디렉터리 README와 독립 서비스 README입니다. Knowledge Lab 서비스 레지스트리에는 사용자 변경 요청과 최종 정본 연결을 로컬 반영했습니다.


## Clef 진입 통합 · 2026-11-13

사용자 요청: 이미지 대시보드의 사진정리-clef와 보관함에 추가를 Clef 기준으로 통합하고 화면을 정리한다.

- 설계: 대시보드는 보관함 검색·목록·지도·주석을 유지하고 `사진 추가·정리 · Clef` 한 곳에서 `/sort/`로 연결한다. 기존 Decisions 폼·이벤트·네트워크 호출을 제거한다. Clef의 업로드 → 분류 흐름과 기존 태그 보존·수동 검토는 유지한다.
- 대안 판단: 기존 업로드 폼에도 Clef를 연결하면 사진 추가·분류 UI가 두 곳에 남는다. 기존 sorter를 재사용하는 단일 진입점을 선택했다(에이전트 구현 판단).
- 실행 계획: ① 중복 UI·JS·CSS 제거와 상단 위계 정리 ② Clef 복귀 링크·업로드 후 분류 안내·대시보드 로컬 폰트 적용 ③ 회귀 테스트·빌드·모바일/데스크톱 렌더·배포 확인.
- 범위: 이전 운영 브랜치에서 image-annotator 프런트 경로만 main으로 가져온다. Lambda·Worker·인프라 리소스와 기존 사진·태그는 변경하지 않는다. 자동 배포는 registry의 실제 도메인을 읽도록 수정한다.
- 근거: KL `SERVICE_REGISTRY.md`, Context Pack `/tmp/image-dashboard-clef-context.json` (product, 2026-11-13, zg hybrid+FTS), 실제 dashboard/`sorter/lib/archive-upload.ts` 호출 경로. 선택된 위키의 Marketing 「결과 직후 30초」, Collection 「수집물은 보관 상태가 아니라 다음 행동 상태로 나뉜다」를 참고해 저장 성공과 분류 완료 문구를 구분했다. Teamwork·Infra·Future locator도 읽었으며 제품별 구현 근거는 운영 소스에서 확인했다.
- 성공 기준: 대시보드 추가·분류 진입점 1개, 브라우저 Decisions 요청 0회, 업로드→등록→Clef 분류→보관함 복귀 동작, 320/375/414/768/1440px 가로 넘침·겹침 없음. 새 기능 확장은 이번 중복 제거 목표에 필요하지 않아 제외한다.
- 검증 상태: 프런트 14개 테스트, TypeScript/Vite build, dashboard JS 문법 검사, 배포 도메인 자동 선택 3사례 통과. 독립 리뷰의 README 테스트 경로 지적을 수정했다. 브라우저 검증에서 발견한 분류 중 완료 표시를 `Clef 분류 중`으로 수정했다. 320/375/414/768/1440px에서 검색·목록/지도·주석 열기·사진 저장→등록→Clef 분류→보관함 복귀를 확인했고 Decisions 요청·브라우저 오류·가로 넘침은 0건이었다. API/업로드는 로컬 fixture로 대체했으며 실제 기존 사진을 변경하거나 AI를 호출하지 않았다. 증거는 `/tmp/image-clef-review/`에 있다. 배포 후 실제 결과와 revision을 아래에 기록한다.


### 운영 반영 확인

- 화면 source: Space main `bf3cdd11c084e8d71daece73711734c4d9581f6a`.
- [자동 배포 43408071760](https://github.com/shdkej/space/actions/runs/43408071760): 성공. image-annotator 한 사이트만 S3 동기화·`/sort/` 게시·CloudFront 무효화했다.
- 운영 HTML 2개·dashboard JS/CSS·sorter JS/CSS 총 6개 파일의 SHA-256이 로컬 검증 산출물과 일치했다.
- 운영 화면의 320/375/414/768/1440px 렌더·기존 사진 조회·Clef 연결 상태·단일 진입점·보관함 복귀를 확인했다. 브라우저 오류 0, 가로 넘침 0. 이 확인은 GET만 사용했고 기존 사진·태그를 변경하지 않았다.
- `/api/sort/health`는 200, 모델 `@cf/cloudflare/clef`, source revision `a5e0da8d154c26e141e6be70ac61bc73d5953420`으로 기존 백엔드 유지 확인. `/api/health`도 200이다.
- main 원격·로컬 SHA 일치를 대상 경로 검증 스크립트로 확인했다. 기존 무관한 system-dashboard 변경·office-live.json은 보존했다.
- 남은 검증 경계: 이번 변경에서 실제 새 사진 업로드·유료 AI 재호출은 하지 않았다. 저장→분류 요청 경로는 브라우저 fixture로 검증했고 운영 API는 읽기만 확인했다. 기존 API 동작은 2026-11-11 검증 기록을 참조한다.
- 복구: 화면만 되돌릴 때 `23ba51d`의 `sites/image-annotator/dist/`를 별도 worktree에서 가져와 main의 같은 경로에 복원·재배포한다. Lambda·Worker·사진 데이터는 건드리지 않는다.

## 첫 화면 변환기 링크 운영 반영 · 2026-11-23

- 사용자 위임에 따라 기존 `/sort/` 진입을 유지하면서 `이미지 크기·형식 바꾸기` 링크를 첫 화면에 게시했다. 소스 링크 커밋 `d5aad0004a772a4c5edb01f500edd945a2ad6216`; 최신 배포 소스 `02b94a7004671e2cfdce3dfe10f9425560e1cc7e`.
- 기존 전체 이미지 사이트 workflow의 `s3 sync --delete`는 다른 작성자 소유 객체를 삭제할 위험이 있어 실행하지 않았다. 대신 `image-annotator-home-release.yml`이 CloudFront alias·원본, 기존 `/sort/`·변환기 객체와 공개 루트의 현재 내용을 확인한 뒤 `index.html`·`styles.css` 두 객체만 업로드한다. 기존 두 객체를 실행 중 보관하고 오류 시 복원·재조회·무효화를 시도하며, 공유 concurrency `images-image-converter-release`를 사용한다.
- 전용 [Action 45139835636](https://github.com/shdkej/space/actions/runs/45139835636)은 성공했고 CloudFront 무효화가 끝난 뒤 운영 HTML/CSS가 소스와 byte 단위로 일치했다. `/`, `/sort/`, `/tools/image-converter/` 모두 HTTP 200. 실제 ego lite 브라우저의 900px·390px 첫 화면에서 두 링크가 표시되고 가로 넘침 없이 각각 클릭해 대상 화면의 URL·제목을 확인했다.
- 새로운 방문자 수·사용자 전환율은 측정하지 않았다. 두 차례 사전 검증 Action은 쓰기 전에 각각 요약 API의 루트 객체 정보 부재와 기존 역할의 `GetDistributionConfig` 권한 부재로 멈췄으며 권한을 확대하지 않았다. 롤백 경로는 코드 검토만 했고 실제 장애 복구 실행은 시험하지 않았다.

## 사진 삭제·카테고리·모바일 확대 · 2026-12-22

- 화면 source: Space main `03de4c7ca43806ddeb3f38a8076f07db798e6e04`, [자동 배포 50942657422](https://github.com/shdkej/space/actions/runs/50942657422) 성공. 운영 `index.html`·`app.js`·`styles.css`가 소스와 byte 단위로 일치했고 `/sort/`·`/tools/image-converter/`는 200이다.
- Lambda source: `image-annotator-api` `da2dbed2b5290d081229b59ba9de66238fd7810f`. Terraform state가 이 PC에 없어 AWS CLI로 코드만 교체했다. 환경 변수·IAM은 바꾸지 않았고 release JSON은 `codex/clef-image-sorter` `809ecd2`에 반영했다. `/api/sort/health`의 revision은 이제 ZIP 안의 `REVISION`을 읽는다. 환경 변수 `SOURCE_REVISION`은 이전 값으로 남아 있다.
- 검증: 서비스 테스트 36개 통과. 390px 터치 화면에서 두 번 누르기·카테고리 필터·카테고리 저장·삭제·틀린 코드를 확인했다. 저장과 삭제 성공 경로는 쓰기를 가로챈 로컬 서버에서만 실행했다. 운영에서는 틀린 코드가 401로 거절되는 것까지 확인했다.
- 남은 확인: 실제 삭제 코드로 운영 사진을 지우는 것과 실제 iPhone 확인은 하지 않았다.
- 복구: Lambda는 artifact `image-annotator/a5e0da8d154c26e141e6be70ac61bc73d5953420.zip`으로, 화면은 `06fab75`의 `dist/`로 되돌린다. 되돌린 Lambda는 `status=deleted` 작업을 숨기지 않는다.

## 카테고리별 설명 · 2026-12-22

- 화면 source: Space main `c4faabc4016e18ad1d63f25e25d8290478adc449`, [자동 배포 50945036821](https://github.com/shdkej/space/actions/runs/50945036821) 성공. 운영 `/sort/` HTML·JS·CSS가 소스와 byte 단위로 일치했다.
- Lambda source: `image-annotator-api` `e788a2ba51637722787c38d7e97c0217207142d7`. AWS CLI로 코드만 교체했고 환경 변수·IAM은 바꾸지 않았다. release JSON은 `codex/clef-image-sorter` `c03e94a`에 반영했다.
- 검증: 서비스 테스트 39개, 화면 테스트 14개 통과. 설명 입력·저장·재조회는 쓰기를 가로챈 로컬 서버에서 390px 화면으로 확인했다. 운영에서는 15개 설명 칸 표시와 값을 바꾸지 않은 저장을 확인했고 분류명·검토 기준은 그대로다.
- 남은 확인: 설명을 넣은 실제 Clef 분류는 유료 호출이라 실행하지 않았다. 설명이 분류 정확도를 높이는지는 아직 측정하지 않았다.
- 복구: Lambda는 artifact `image-annotator/da2dbed2b5290d081229b59ba9de66238fd7810f.zip`으로, 화면은 `867e7c9`의 `dist/`로 되돌린다. 되돌린 Lambda에서 설정을 저장하면 설명이 지워진다.

## 주제·용도 분리와 검토 기준 · 2026-12-22

- 화면 source: Space main `3bb76e02361f29132aa4dd7bc1e32a319a6ab719`, [자동 배포 50949153758](https://github.com/shdkej/space/actions/runs/50949153758) 성공. 운영 HTML 2개·JS·CSS가 소스와 byte 단위로 일치했고 `/tools/image-converter/`는 200이다.
- Lambda source: `image-annotator-api` `a7d2bbcbd36b0593058f943b339170b481d77c02`. AWS CLI로 코드만 교체했고 환경 변수·IAM은 바꾸지 않았다. release JSON은 `codex/clef-image-sorter` `c966338`에 반영했다.
- 운영 설정: 주제 8개, 용도 8개, 설명 16개, 검토 기준 50%. 이전 설정은 주제 16개, 용도 없음이었다.
- 검증: 서비스 테스트 46개, 화면 테스트 15개 통과. 용도 표시·필터·저장과 설정 저장은 쓰기를 가로챈 로컬 서버에서 390px 화면으로 확인했다. 운영에서는 직접 분류한 인스타그램 캡처 3장에 `시각적 레퍼런스` 용도를 저장했다. 그중 2장은 분류명이 `시각적 레퍼런스`였으므로 주제를 `인사이트·문장`, `일상·경험`으로 바꿨다.
- 남은 확인: Cloudflare 하루 무료 한도를 다 써서 새 질문으로 분류에 성공한 사진이 아직 없다. 나머지 181장의 재분류, 인스타그램 캡처 인식률, 용도별 정확도는 한도가 초기화된 뒤 측정해야 한다. 재분류 시도 중 3장이 `error` 상태가 됐고 다시 분류하면 된다.
- 복구: Lambda는 artifact `image-annotator/e788a2ba51637722787c38d7e97c0217207142d7.zip`으로, 화면은 `c4faabc`의 `dist/`로 되돌린다. 설정의 용도 8개는 분류 목록에 다시 넣어야 한다.
