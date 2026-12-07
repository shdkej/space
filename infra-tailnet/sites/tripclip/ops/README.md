# Tripclip 비공개 배포

Space의 `infra-tailnet/sites/tripclip`은 기존 Tailscale Serve 전용 정적 앱이다. AWS 정적 사이트 폴더의 `dist` 변경은 CloudFront 배포 워크플로를 트리거하므로 이 앱은 별도 경로에 둔다.

Windows Tailscale의 기존 HTTPS 8443 루트가 WSL의 `127.0.0.1:19246`으로 연결되어야 한다. 배포 도구가 현재 serve 설정에서 주소와 Funnel 비활성 상태를 확인한다. 다른 Tailscale 경로 설정은 읽기만 한다. WSL에 Python 3.12 이상, Git, Node, systemd 사용자 세션, Windows Tailscale과 curl이 필요하다. WSL의 사용자 서비스 매니저가 시작될 때 앱도 시작된다.

Space 저장소 루트에서 게시할 전체 SHA를 확인하고 실행한다.

```bash
revision=$(git rev-parse HEAD)
python3 infra-tailnet/sites/tripclip/ops/release.py "$revision" --check
python3 infra-tailnet/sites/tripclip/ops/release.py "$revision"
```

`--check`는 임시 디렉터리에 커밋을 내보내 확장 패키지와 JS를 검증한다. 실제 배포는 Space 원격 main의 현재 SHA를 대조하고 잠금을 잡는다. 해당 SHA의 앱 파일만 버전 폴더로 추출하고 실제 비공개 주소에 맞춰 확장을 만든다. 사용자 서비스의 `current` 심볼릭 링크를 원자적으로 전환한 뒤 WSL 내부와 Windows Tailscale HTTPS 양쪽의 HTML·JS·확장 파일·배포 SHA를 대조한다. 검증이 실패하면 직전 서비스로 복구한다. 서비스 HTTP 요청 로그는 보관하지 않는다.

두 번째 배포부터 이전 검증 버전으로 되돌릴 수 있다.

```bash
python3 infra-tailnet/sites/tripclip/ops/release.py previous
systemctl --user status tripclip.service
```

배포 폴더는 `~/.local/share/tripclip/releases/`에 보존하고, 사용자 단위 파일은 `~/.config/systemd/user/tripclip.service`에 설치한다. 로컬 저장 장소는 브라우저에 남으며 릴리스 번들로 복사되지 않는다.
