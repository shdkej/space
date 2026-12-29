# Reel Room 운영

소스·테스트·Dockerfile은 독립 저장소 `/home/ubuntu/workspace/video-automation` (`shdkej/video-automation`, 기본 master)가 소유합니다. 이 폴더는 Kubernetes 배포 선언만 소유합니다. 운영 주소는 `https://reel.oracle.shdkej.com/`, 기존 Basic Auth를 유지합니다.

2026-11-13 통합 스튜디오는 사람 대본 → 키워드/후킹 → 첨부·추천 소재/AI 이미지 후보 → 장면·직접 녹음/AI 음성 → MP4/JPG/SRT 흐름입니다. Instagram Maker의 타이틀·스타일 편집을 스튜디오로 옮기며 기존 자동 컷은 `?mode=cut`로 유지합니다. UI·기능·API 상세는 소스 README와 `docs/STUDIO.md`를 따릅니다.

## 준비와 반영 경계

소스 master push는 GHCR 이미지 빌드입니다. Argo CD는 이 폴더의 `deployment.yaml`, `service.yaml`, `ingress.yaml` 세 파일만 읽습니다. 사용자는 2026-11-13 “ㅇㅇ ㄱㄱ”로 통합 운영 배포·두 기존 주소 전환·실제 AI 검증(이미지 2장·음성 1개·추천 1회)을 승인했습니다. 적용한 배포 선언과 정적 진입 파일이 정본입니다. 준비 패치는 적용 후 제거했으며 Git 이력에서 확인할 수 있습니다.

운영 배포 승인 후:

1. 소스의 pytest·UI build·브라우저/실제 MP4 증거 및 GHCR `:<source SHA>` 빌드 성공을 확인합니다.
2. 현재 배포 image tag/revision을 복구 기록으로 남깁니다.
3. `deployment.yaml`은 source SHA `02cf36a27d590b5a47b732f757604efd84397d9e`를 지정합니다. 해당 이미지 빌드 성공과 manifest diff를 확인합니다. 호스트 경로 `/var/lib/reel-room/studio`를 `/app/web/studio-data`에 마운트합니다. 기존 jobs emptyDir와 음악 hostPath를 유지합니다.
4. 변경 diff·Kubernetes server dry-run을 확인한 뒤 승인 범위에서 Space main commit/push합니다. 정상 Argo CD 동기화는 기존 단일 Pod를 Recreate로 교체합니다. 아래의 현재 동기화 제약이 남아 있으면 원격에 게시한 동일 `deployment.yaml`만 `/usr/local/bin/kubectl --kubeconfig /etc/rancher/k3s/k3s.yaml apply -f apps/reel-room/deployment.yaml`로 적용하고 rollout/imageID를 검증합니다.
5. 인증된 운영 주소의 스튜디오·업로드·저장/재열기·실제 릴스·기존 `?mode=cut`를 확인합니다. 프로젝트가 Pod 재시작 뒤에도 남는지 확인합니다.

## 데이터·비밀·복구

`OPENAI_API_KEY`는 기존 `reel-room-env` Secret을 재사용합니다. 키를 코드·브라우저·Terraform에 저장하지 않습니다. 모델 환경변수와 검색 API 설정은 소스 README를 따릅니다. 같은 Secret의 `NAVER_SEARCH_ACCESS_LICENSE`, `NAVER_SEARCH_SECRET_KEY`, `NAVER_SEARCH_CUSTOMER_ID`, `GOG_YOUTUBE_API_KEY`는 사용자의 title-and-naming 스킬과 같은 계정 설정을 재사용합니다. 네이버 검색과 YouTube는 AI 호출 없이 동작합니다. 서버 키 값은 파일·Git·브라우저에 넣지 않습니다. Commons 검색에는 키가 없습니다.

운영 이미지 모델은 `VIDAUTO_STUDIO_IMAGE_MODEL=gpt-image-1.5`로 명시합니다. 초기 구현의 기본값 gpt-image-1은 종료된 모델이므로 사용하지 않습니다. 계정 모델 목록과 OpenAI 공식 Image API에서 1.5의 지원 및 기존 low·1024×1536·복수 후보 인자를 확인했습니다.

프로젝트/소재/생성 후보/완성 출력은 영구 hostPath에 보존합니다. 자동 삭제하지 않으므로 용량·백업을 관리합니다. 작업자는 oracle-arm-1에 고정되며 노드 이전 시 이 디렉터리도 이전해야 합니다. 기존 영상 작업과 새 렌더는 동시 작업 세마포어를 공유합니다.

문제 시 직전 검증 이미지 SHA로 되돌리고 영구 볼륨은 보존합니다. 구 버전이 스튜디오 데이터를 읽지 않아도 삭제하지 않습니다. `VIDAUTO_UI=legacy`는 이전 정적 화면 복구용이며 통합 스튜디오 운영 진입이 아닙니다.

## 2026-11-13 최초 통합 운영 확인

- 복구 기준: 배포 revision 71, 실제 이미지 `ghcr.io/shdkej/video-automation@sha256:b14727a531e797063e8677883ba09c4e10e528275f9177edb74681ec81cde44c`. 문제가 생기면 이 digest로 Deployment의 image를 되돌리고 영구 studio 볼륨을 보존합니다.
- Argo CD는 2026-11-06부터 Space의 다른 비공개 서브모듈 `system-dashboard`를 인증하지 못해 `ComparisonError`입니다. Reel Room은 그 서브모듈을 사용하지 않습니다. 이번 배포는 같은 Git manifest의 대상 Deployment만 직접 적용하며 전역 Argo 설정·권한은 바꾸지 않습니다. Git 자동 동기화 복구는 별도 운영 과제입니다.
- 운영 키를 사용한 OpenAI 추천·이미지·내레이션 검증은 모두 HTTP 429(사용 한도/요청 빈도)로 실패했습니다. 성공 생성물은 없으며 계정 한도 확인 전 추가 유료 검증을 반복하지 않습니다.
- 사용자 요청으로 유료 AI 실호출 검증을 보류했습니다. 추가 생성 호출 없이 운영 배포·수동 제작·무료 참고 검색·파일 보존 검증을 마무리합니다.
- 첫 이미지의 httpx 직접 의존성 누락은 소스 b5d8b42에서 수정했습니다. OpenAI 2.44.0/httpx 0.28.1을 명시하고 Docker import 검증을 추가했습니다. 최종 이미지 빌드 성공: https://github.com/shdkej/video-automation/actions/runs/43421516272 .
- 최초 통합 최종 배포 revision **73**, ready 1. 이미지 digest `sha256:7cce8be049cbda86880ca48940f8839b82b9d361ac8e02074439d92830c5c2b8`, source `b5d8b42e49280ff68fc45c078ada23916c8b5efa`. 임시 패키지 설치 없이 새 이미지에서 SDK·HTTP 라이브러리와 모델 설정을 확인했습니다.
- Pod 교체 후 기존 프로젝트 JSON과 소재·출력 파일 7개의 SHA256이 동일했습니다. 새 이미지에서도 이미지 2개·녹음 6초·장면 자막을 합성해 1080×1920 MP4 영상/음성 스트림을 확인했습니다. 무료 Commons 검색은 이미지·영상 10건, 운영 브라우저 375/768/1440px 및 기존 자동 컷 화면을 확인했습니다.
- 실행 증거와 유료 AI 보류 상태의 정본: Infinity `reel-room-studio-20261113`. Argo 자동 동기화 오류는 위의 별도 운영 제약으로 남아 있습니다.

## 키워드 실측·참고 검색·브라우저 AI 키 배포

source `f8d5edef7c2d1563c6edbc65ad24adbf5af04a18`는 네이버 연관 키워드와 검색량 직접 조회, 키워드 바로 참고 검색, 출처 필터·이미지/영상 미리보기, 탭에서 입력하는 OpenAI 키를 추가합니다. UI 입력 키는 AI 요청별로만 전달하며 Secret이나 서버 환경을 변경하지 않습니다. 새로고침하면 탭 키는 사라집니다.

Python 212개와 UI 빌드/실제 검색·브라우저를 확인했습니다. server dry-run 통과. 기존 승인된 배포 범위이며 유료 AI 검증 보류는 유지합니다. 이미지 빌드 https://github.com/shdkej/video-automation/actions/runs/43429546562 성공 후 원격 manifest commit `35d738f7a0fcf183e5150b72e62d9740cdc654de`와 동일한 Deployment를 적용했습니다. 직전 복구 기준은 source b5d8b42·revision73·digest `sha256:7cce8be049cbda86880ca48940f8839b82b9d361ac8e02074439d92830c5c2b8`입니다. 영구 프로젝트 볼륨은 보존합니다.

revision **74**, ready 1, 이미지 digest `sha256:bbdcb5cdc12434be4cdd955c823d8cbb7c83258346cca3d4a3c97b61a483165e`. 서버에서 Naver·YouTube capability가 활성화됐고, 실제 브라우저 검색은 Naver 후보 45개(872개 중), YouTube 영상 6개, Commons 이미지 8개를 반환했습니다. 375/768/1440px에서 선택·저장·새로고침 복원과 탭 키의 AI 요청 한정 전달을 검증했습니다(키는 테스트용 가짜 값, AI 경로는 가로채기; 유료 호출 0회). 기존 샘플 프로젝트의 전체 파일 14개 SHA256이 교체 전후 동일했고 외부 Basic Auth 401도 유지됩니다. 실행 증거: Infinity work/keyword-deployment.json, keyword-browser-production.json.

## 참고영상 파일 연결 수정

source `02cf36a27d590b5a47b732f757604efd84397d9e`는 4번 소재 선택에서 보관한 참고영상이 빠지는 문제를 수정합니다. 파일이 없는 참고 자료도 3·4번에서 표시하고, 원본 파일을 연결하면 해당 장면에 바로 지정합니다. 실제 파일과 reference_id를 저장하며 잘못된 종류·너무 짧은 영상은 추가를 되돌립니다.

전체 215 tests, UI build/lint, 375/768/1440px 실제 브라우저, 파일 연결·재열기·1080×1920 MP4 출력을 확인했습니다. 테스트 영상은 합성 패턴입니다. YouTube URL을 직접 내려받아 출력했다는 검증은 아닙니다. 운영 서버에서 해당 YouTube 영상은 로그인/봇 확인으로 거부되어, 현재 사용자가 원본 파일을 연결해야 합니다. 유료 AI 호출은 수행하지 않았습니다.

배포 이미지 빌드: https://github.com/shdkej/video-automation/actions/runs/43433124746 . 직전 복구 기준은 source `f8d5edef7c2d1563c6edbc65ad24adbf5af04a18`, revision **74**, digest `sha256:bbdcb5cdc12434be4cdd955c823d8cbb7c83258346cca3d4a3c97b61a483165e`입니다. 배포 시 영구 studio 볼륨과 기존 프로젝트를 보존합니다. 최종 배포 증거는 Infinity work/reference-material-*에 기록합니다.

현재 운영 revision **75**, ready 1, digest `sha256:03a20c583216b0badbdbfcd70244c78a04ffb3b32d804a5a4078739bff7452df`. 원격 manifest `00fd6d6cd5f99dbf48257a7ec4e04236f57e57c1`과 동일한 Deployment를 적용했습니다. 기존 프로젝트 파일 17개 SHA256이 모두 동일하며, 운영 브라우저에서도 참고영상 선택→원본 파일 연결→장면 지정→재열기→2초 1080×1920 MP4 출력을 확인했습니다. 375/768/1440px 화면과 Basic Auth 401, Naver·YouTube 검색 capability를 확인했고 유료 AI 호출은 하지 않았습니다.

브라우저가 별도로 조회하는 루트의 Apple 터치 아이콘과 favicon은 인증 창을 띄우지 않습니다. 아이콘이 없으면 404를 반환하며, 페이지와 데이터 API에는 기존 Basic 인증을 적용합니다.

## 웹에서 내 PC로 제작 요청

어드민의 대본 화면에서 로컬 제작을 선택하면 PC가 HTTPS로 작업을 가져온다. ChatGPT 로그인과 성호 Voicebox 프로필은 PC에 두고 완성 MP4와 WAV를 같은 웹 프로젝트로 돌려준다. PC가 꺼져 있으면 요청은 프로젝트 대기열에 남는다.

웹과 결과 파일에는 기존 Basic Auth를 적용한다. `/api/studio/local-worker` 아래는 전용 인증값으로 확인한 PC만 접근하며, 작업별 소재와 결과 업로드에는 해당 작업의 임대 토큰도 필요하다. 운영 Secret은 `reel-room-codex-worker`이고 PC의 환경 파일은 사용자만 읽을 수 있게 둔다. 이 호스트의 연결 상태는 `systemctl --user status reel-room-worker`에서 확인한다.

## 오늘 만들 영상 고르기

소스 `185d8a2581930f050c40c6e952e46053c03eddf1`의 `/?mode=today`에서 최근 90일 YouTube 참고 영상과 첫 30초 공개 자막을 가져와 Clef로 비교하고 날짜별 한 편을 선택합니다. 선택 결과는 기존 studio 볼륨에 저장되며 기존 프로젝트 편집기로 이어집니다. YouTube는 기존 reel-room-env의 검색 키를 사용합니다. 사용자가 연결을 허용한 사진정리 서비스의 Cloudflare 계정과 토큰은 별도 Kubernetes Secret `reel-room-clef`에 보관하고 Deployment는 필드만 참조합니다. 토큰 교체 시 양쪽 서비스의 연결을 갱신해야 합니다.

배포 및 복구는 위의 이미지 SHA 고정·서버 dry-run·rollout 검증을 따릅니다. 이번 교체 직전 replica는 1개, revision은 82, 이전 소스는 `905e027a475a72b554e207f923ea44e3fe56878a`, 이미지 digest는 `sha256:3b67a15864746610199289a8d9b2ece70ef11ed5911a9c625cffdb1a0418735b`입니다. 복구할 때 기존 studio 저장 볼륨을 유지합니다.

### 최대 100편 시청자 적합도 분류

소스 `deae54edef15dcf7089c648cbf976f94727b23cb`는 주제·대상 시청자 한 번 제출로 최대 100편을 조회하고 제목·공개 설명을 Clef에서 묶음 처리합니다. 25편 단위로 완료 결과를 기존 날짜 보드에 저장합니다. 브라우저를 닫아도 서버에서 이어지며 서버 교체로 중단되면 화면의 남은 영상 분류로 복구합니다. 인스턴스는 단일 프로세스·단일 replica이고 저장소는 기존 영구 볼륨입니다. 이전 보드와 프로젝트를 계속 읽습니다. 배포 직전 복구 기준은 소스 `185d8a2581930f050c40c6e952e46053c03eddf1`, revision 85, digest `sha256:95b44150836664153d48be2d309fdea09a1d529cdf6c2c59e0b6b84f3a8cd85f`입니다. 같은 manifest의 이미지 SHA만 이전 소스로 되돌릴 수 있습니다.

### 오늘의 영상 썸네일 대시보드

소스 `6b0e6e6f68ef490e990139a699bbdd0711a1d125`에서 기존 `/?mode=today`가 저장된 보드를 상단 지표·왼쪽 영상 모음·오른쪽 선택 영상 분석·분포로 표시합니다. 데이터 이전과 모델 재호출 없이 확인할 수 있습니다. 배포 전후 날짜 보드의 내용 해시와 프로젝트 목록을 대조합니다. 직전 복구 기준은 소스 `deae54edef15dcf7089c648cbf976f94727b23cb`, revision 88, digest `sha256:96b20bdbafc9f38bb5f1bbc89a7896f63747aab2591b2999398f5c83a5822e35`입니다.

### 페이지별 수집과 Clef 동시 처리

소스 `bd724020c3cd3bf601103a9dac8cb4c53627677c`는 첫 YouTube 페이지를 표시한 직후 다음 페이지 조회와 앞선 영상 판정을 병렬 실행합니다. 페이지 단위로 저장된 영상 ID와 다음 페이지 토큰을 함께 기록해 중단 뒤 이어갑니다. 기존 날짜 보드는 그대로 열 수 있습니다. 정상 배포 직전 복구 기준은 소스 `6b0e6e6f68ef490e990139a699bbdd0711a1d125`, revision 91, digest `sha256:b728b1b2195ff64b9631c256722b66488d5725533333edcb090dfbf0fc66db6d`입니다. 영구 볼륨을 보존하고 기존 SHA 복구 절차를 따릅니다.

### 제작 선택 반영 (Clef 피드백)

소스 `a7d521c1b7204564c031dfac821a24c8104191e0`(Red 통과)는 같은 검증된 Clef 계정·토큰 조합이 이전 60일 동안 **제작**으로 고른 영상과 비슷한 후보를 같은 적합도 그룹 안에서만 조금 앞에 둡니다. 기록은 기존 studio 볼륨의 `feedback-picks/<계정+토큰 해시>/`에 남고 추가 Clef 호출은 없습니다. 운영 전제는 Basic Auth 단일 사용자입니다(인증 항목 1개 확인). 사람 단위 인증이나 토큰 폐기 즉시 차단은 제공하지 않으므로, Basic Auth를 여러 사람이 쓰게 되면 배포 판단을 다시 해야 합니다.

배포 직전 복구 기준은 소스 `bd724020c3cd3bf601103a9dac8cb4c53627677c`, revision 94, digest `sha256:df8d6a15da7ccd3330b4ef8352fb4ea1ce1c1747bae3f7d5adb51ce2d88a87e0`입니다. 되돌릴 때는 `kubectl set image deploy/reel-room app=ghcr.io/shdkej/video-automation@sha256:df8d6a15da7ccd3330b4ef8352fb4ea1ce1c1747bae3f7d5adb51ce2d88a87e0`로 digest를 고정하고, 이 manifest의 image도 같은 소스로 되돌려 커밋합니다. 영구 볼륨과 `feedback-picks/`는 지우지 않습니다(이전 버전은 읽지 않음).

토큰 폐기 대응: Cloudflare에서 토큰을 먼저 폐기한 뒤, 사용자가 자기 PC에서 `sha256("reel-room/clef/" + 계정ID 소문자 + "\n" + 토큰)`을 계산해 해시만 전달하면 해당 `feedback-picks/<해시>/verified.json`을 지워(또는 폴더를 격리해) 그 조합의 기록 읽기·쓰기를 끕니다. 순서가 바뀌면 살아 있는 토큰이 다음 Clef 호출에서 표시를 다시 만듭니다. 토큰 원문을 모르면 모든 `verified.json`을 지우는 것 외에는 특정할 수 없습니다. 노드 파일 삭제는 별도 승인 후 진행합니다. 쓰기 실패는 화면에 표시되지 않고 Pod 로그의 `Could not record Clef feedback` 경고로만 보입니다.

2026-12-11 배포 결과: Space `16dbcf7`을 Argo CD가 동기화(Synced/Healthy)해 revision **95**, ready 1/1, 재시작 0, 노드 oracle-arm-1. 실제 이미지 `ghcr.io/shdkej/video-automation@sha256:931b25ac13e72cc4a07e5540095d3611f30fe0849be425f0b7e56b4b230408a0`(a7d521c 태그 digest와 일치). 배포 전후 studio 볼륨 파일 40개 SHA256 동일, 표식 파일로 같은 hostPath 유지 확인 후 삭제. 가짜 계정·토큰 조합의 합성 기록으로 조회 반영(기록 1건, 후보 3개 앞당김)과 `verified.json` 삭제 즉시 무효화를 확인하고 합성 데이터를 지웠습니다. ingress·앱 로그에 가짜 토큰 문자열 0건, 경고 로그는 Pod stderr로 출력됨, 외부 Basic Auth 401 유지. 실제 Clef 분류·검토로 검증 표시가 생기는 과정은 유료 호출이라 미검증입니다. 이번에는 Argo가 정상이라 수동 kubectl apply를 쓰지 않았습니다.

## 템플릿 허브 (`/templates/`)

소스 `bfe4e0eede86715113b8a450cc06409fab953b77`(이미지 빌드 https://github.com/shdkej/video-automation/actions/runs/49919278257)는 스튜디오 상단 **템플릿 허브** 링크와 `/templates/` 정적 경로를 추가합니다. 자막 프리셋 4종(`presets.json`), 릴스 템플릿 3종(`layout.json`), 카드뉴스 템플릿 4종의 OpenPencil 원본(`minimal-template-hub.fig`)과 렌더 PNG 9장을 기존 Basic Auth 보호 아래 제공합니다. 영구 studio 볼륨과 기존 API·인증 설정은 그대로 유지합니다.

배포 직전 복구 기준은 소스 `a7d521c1b7204564c031dfac821a24c8104191e0`, revision **95**, digest `sha256:931b25ac13e72cc4a07e5540095d3611f30fe0849be425f0b7e56b4b230408a0`입니다. 되돌릴 때는 `deployment.yaml`의 이미지 태그를 이전 SHA로 복원해 커밋·동기화합니다.

## 릴스 글꼴 4종과 사진 목록 주소 변경

소스 `3ae2adf61def7fad73ed87bcf6e0171f99c893ea`(이미지 빌드 https://github.com/shdkej/video-automation/actions/runs/51913307912)는 썸네일 타이틀·스튜디오 자막·템플릿 분위기에 조선일보명조, 우아한세리프, 히피체, 감다살체를 추가합니다. 템플릿 사진 목록은 `images.aws.shdkej.com/api/images` 대신 `upload.shdkej.com/list`에서 읽습니다. 영구 studio 볼륨과 인증 설정은 그대로 유지합니다.

배포 직전 복구 기준은 소스 `bfe4e0eede86715113b8a450cc06409fab953b77`, revision **96**, digest `sha256:08c0e5119f85e9d0c8023ced14b7f1d0727c7cbbb3bc2a4aaca255a60897db1a`입니다. 되돌릴 때는 `deployment.yaml`의 이미지 태그를 이전 SHA로 복원해 커밋·동기화합니다. 이전 버전은 `images.aws.shdkej.com` 목록 API를 쓰므로, 그 API를 없앤 뒤에 되돌리면 템플릿 사진 목록이 열리지 않습니다.

2026-12-26 배포 결과: Space `a2400ab`를 Argo CD가 동기화(Synced/Healthy)해 revision **97**, ready 1/1, 재시작 0. 실제 이미지 `ghcr.io/shdkej/video-automation@sha256:b69c468bced2976c08ac17bad7ad94b682fb5db974d38fb93b35bf74c8112edd`. Pod 안에서 글꼴 파일 응답, 화면 번들의 새 글꼴 항목, 글꼴 4종 타이틀 렌더, 새 주소의 사진 목록 24건을 확인했고 외부 Basic Auth 401을 유지합니다. 이미지(약 2.4GB)를 받는 3분 22초 동안 Recreate 방식 때문에 서비스가 멈췄습니다. 로그인한 외부 화면에서의 MP4 출력은 확인하지 않았습니다.

## 릴스 글꼴에 질주체 추가

소스 `679098e9b81a3f7bb7f74a2d489d79290cc54555`(이미지 빌드 https://github.com/shdkej/video-automation/actions/runs/52184637240)는 썸네일 타이틀·스튜디오 자막·템플릿 분위기에 질주체(SIL OFL 1.1)를 추가합니다. 재배포가 금지되어 쓰지 못한 군함이말문트였체를 대신합니다. 영구 studio 볼륨과 인증 설정은 그대로 유지합니다.

배포 직전 복구 기준은 소스 `3ae2adf61def7fad73ed87bcf6e0171f99c893ea`, revision **97**, digest `sha256:b69c468bced2976c08ac17bad7ad94b682fb5db974d38fb93b35bf74c8112edd`입니다. 되돌릴 때는 `deployment.yaml`의 이미지 태그를 이전 SHA로 복원해 커밋·동기화합니다. 이전 버전은 글꼴 `jilju`와 분위기 `speedy`를 모르므로, 이 값을 쓴 프로젝트는 되돌리기 전에 다른 글꼴로 바꿉니다.

2026-12-28 배포 결과: Space `faa96c7`을 Argo CD가 동기화(Synced/Healthy)해 revision **98**, ready 1/1, 재시작 0. 실제 이미지 `ghcr.io/shdkej/video-automation@sha256:1d8ac1f968ebaf68b3736bb901f19038d11c8fbc442166cb0e3028482ed1c446`. Pod 안에서 글꼴 파일 응답, 화면 번들의 질주체 항목, 질주체 타이틀 렌더를 확인했습니다. studio 볼륨 파일 43개 중 42개의 SHA256이 배포 전과 같고, 작업 대기열 DB `local-jobs.sqlite3`만 달라졌습니다. 외부 Basic Auth 401을 유지합니다. 로그인한 외부 화면은 확인하지 않았습니다.

## 릴스 글꼴 교체: HS봄바람체·태나다체

소스 `baf4cac35e374586471983f26f0439149eb933d4`(이미지 빌드 https://github.com/shdkej/video-automation/actions/runs/52189804589)는 히피체를 HS봄바람체 3.0(무료 사용·수정·재배포 가능)으로, 질주체를 태나다체(SIL OFL 1.1)로 바꿉니다. 분위기는 `cute` 대신 `breezy`, `speedy` 대신 `sturdy`입니다. 배포 전 studio 볼륨에 없어지는 글꼴이나 분위기를 쓴 프로젝트는 없었습니다. 영구 studio 볼륨과 인증 설정은 그대로 유지합니다.

배포 직전 복구 기준은 소스 `679098e9b81a3f7bb7f74a2d489d79290cc54555`, revision **98**, digest `sha256:1d8ac1f968ebaf68b3736bb901f19038d11c8fbc442166cb0e3028482ed1c446`입니다. 되돌릴 때는 `deployment.yaml`의 이미지 태그를 이전 SHA로 복원해 커밋·동기화합니다. 이전 버전은 `bombaram`·`tenada`·`breezy`·`sturdy`를 모르므로, 이 값을 쓴 프로젝트는 되돌리기 전에 다른 글꼴로 바꿉니다.

라이브 확인: revision **99**, digest `sha256:3e6c643b92e5bee6874fa9e7f3a1d77525075b27a576d5d0c3a01735d1686c4f`, 재시작 0회, Argo CD Synced·Healthy입니다. 새 글꼴 두 파일은 200, 히피체·질주체 파일은 404이고 화면 번들에도 두 이름이 없습니다. studio 볼륨 43개 파일 중 `local-jobs.sqlite3`만 배포 전과 다르고, 외부 주소는 인증 요구(401)로 응답합니다.

## 릴스 글꼴 정리: HS봄바람체·태나다체 제거

소스 `eae85a677f55edb3cf1d9bacc53cd4d6e90e8614`(이미지 빌드 https://github.com/shdkej/video-automation/actions/runs/52411989943)는 최종 글꼴 세팅에 없는 HS봄바람체와 태나다체를 파일·선택 버튼·분위기(`breezy`, `sturdy`)에서 뺍니다. 배포 전 studio 볼륨에 이 글꼴이나 분위기를 쓴 프로젝트는 없었습니다. 영구 studio 볼륨과 인증 설정은 그대로 유지합니다.

배포 직전 복구 기준은 소스 `baf4cac35e374586471983f26f0439149eb933d4`, revision **99**, digest `sha256:3e6c643b92e5bee6874fa9e7f3a1d77525075b27a576d5d0c3a01735d1686c4f`입니다. 되돌릴 때는 `deployment.yaml`의 이미지 태그를 이전 SHA로 복원해 커밋·동기화합니다.

라이브 확인: revision **100**, digest `sha256:76ff4593fbbd1577bba7d5844c21166287060d57018e85d2ceb97710c360f1ee`, 재시작 0회, Argo CD Synced·Healthy입니다. 뺀 글꼴 두 파일은 404, 감다살체·우아한세리프는 200이고 화면 번들에도 두 이름이 없습니다. studio 볼륨 43개 파일 중 `local-jobs.sqlite3`만 배포 전과 다르고, 외부 주소는 인증 요구(401)로 응답합니다.
