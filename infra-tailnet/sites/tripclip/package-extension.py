"""Package the browser extension for exactly the supplied Tripclip origin."""
import json
import sys
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parent
site = urlsplit(sys.argv[1])
if site.path not in ("", "/") or site.query or site.fragment or site.username or site.password or not site.hostname:
    raise SystemExit("사이트의 origin만 입력하세요.")
if site.scheme != "https" and not (site.scheme == "http" and site.hostname == "localhost"):
    raise SystemExit("배포 주소는 HTTPS를 사용하세요.")
origin = f"{site.scheme}://{site.netloc}"
extension = root / "browser-extension"
manifest = json.loads((extension / "manifest.json").read_text())
manifest["content_scripts"][0]["matches"] = [f"{site.scheme}://{site.hostname}/*"]
with zipfile.ZipFile(root / "dist/tripclip-chrome.zip", "w", zipfile.ZIP_DEFLATED) as bundle:
    bundle.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False))
    for name in ("popup.html", "bridge.js", "popup.js"):
        bundle.writestr(name, (extension / name).read_text().replace("__TRIPCLIP_ORIGIN__", origin))
