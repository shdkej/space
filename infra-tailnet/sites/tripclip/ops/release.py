"""Publish a Space revision to the existing private Tripclip Tailscale Serve origin."""
import argparse
import fcntl
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import tempfile
import time
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

APP = "infra-tailnet/sites/tripclip"
STATE = Path.home() / ".local/share/tripclip"
UNIT = Path.home() / ".config/systemd/user/tripclip.service"
PREVIEW = "tripclip-tailnet-preview.service"
PORT = "19246"
LOCAL = "http://127.0.0.1:" + PORT
TAILSCALE = "/mnt/c/Program Files/Tailscale/tailscale.exe"
WIN_CURL = "/mnt/c/Windows/System32/curl.exe"
GIT_URLS = {"https://github.com/shdkej/space.git", "git@github.com:shdkej/space.git"}


def run(*args, **kwargs):
    return subprocess.check_output(args, **kwargs)


def ctl(*args):
    return run("systemctl", "--user", *args).decode().strip()


def active(unit):
    return subprocess.run(["systemctl", "--user", "is-active", "--quiet", unit]).returncode == 0


def origin():
    config = json.loads(run(TAILSCALE, "serve", "status", "--json"))
    for host, web in config.get("Web", {}).items():
        if host.endswith(".ts.net:8443") and web.get("Handlers") == {"/": {"Proxy": LOCAL}}:
            if config.get("AllowFunnel", {}).get(host) or not config.get("TCP", {}).get("8443", {}).get("HTTPS"):
                break
            return "https://" + host
    raise ValueError("Expected an existing HTTPS tailnet-only root route on port 8443.")


def atomic_link(path, target):
    temporary = path.with_suffix(".next")
    temporary.unlink(missing_ok=True)
    temporary.symlink_to(target)
    temporary.replace(path)


def stage(repo, sha, url, stage_root):
    stage_root.mkdir(parents=True, exist_ok=True)
    release = stage_root / sha
    with tempfile.TemporaryDirectory(dir=stage_root) as tmp:
        dest = Path(tmp)
        archive = run("git", "-C", repo, "archive", sha + ":" + APP)
        with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
            for entry in tar:
                path = Path(entry.name)
                if path.is_absolute() or ".." in path.parts or not (entry.isdir() or entry.isfile()):
                    raise ValueError("Unexpected path or type in the source archive.")
                tar.extract(entry, dest, filter="data")
        run(sys.executable, dest / "package-extension.py", url)
        package = dest / "dist/tripclip-chrome.zip"
        with ZipFile(package) as bundle:
            members = {name: bundle.read(name) for name in sorted(bundle.namelist())}
        with ZipFile(package, "w") as bundle:
            for name, content in members.items():
                bundle.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED)
        for script in ["app.js", "import.js", "spatial.js"]:
            run("node", "--check", dest / "dist" / script)
        (dest / "dist/release.txt").write_text(sha + "\n")
        for required in ["dist/index.html", "dist/tripclip-chrome.zip", "ops/tripclip.service"]:
            if not (dest / required).stat().st_size:
                raise ValueError("Missing release file: " + required)
        if release.exists():
            if tree_hashes(dest) != tree_hashes(release):
                raise ValueError("Existing release does not match the immutable source.")
        else:
            dest.rename(release)
    return release


def tree_hashes(root):
    return {p.relative_to(root): hashlib.sha256(p.read_bytes()).digest()
            for p in root.rglob("*") if p.is_file()}


def verify(release, url):
    checks = ["release.txt", "index.html", "app.js", "import.js", "style.css", "spatial.js", "tripclip-chrome.zip"]
    if (release / "dist/assets/travel-map.json").is_file():
        checks.append("assets/travel-map.json")
    last_error = None
    for _ in range(8):
        try:
            if origin() != url or not active("tripclip.service"):
                raise ValueError("Private route or production service is unavailable.")
            for name in checks:
                expected = (release / "dist" / name).read_bytes()
                with urlopen(LOCAL + "/" + name, timeout=4) as response:
                    if response.read() != expected:
                        raise ValueError("Local origin mismatch: " + name)
                if run(WIN_CURL, "-fsS", "--max-time", "5", url + "/" + name) != expected:
                    raise ValueError("Tailnet response mismatch: " + name)
            return
        except (ValueError, OSError, subprocess.SubprocessError) as error:
            last_error = error
            time.sleep(.5)
    raise RuntimeError("Release verification failed") from last_error


def preview_args():
    pid = ctl("show", PREVIEW, "--property=MainPID", "--value")
    args = Path("/proc", pid, "cmdline").read_bytes().decode().rstrip("\0").split("\0")
    if args[:-1] != ["/usr/bin/python3", "-m", "http.server", PORT, "--bind", "127.0.0.1", "--directory"] or not Path(args[-1], "index.html").is_file():
        raise ValueError("Unknown preview process; keeping it in place.")
    return args


def deploy(release, url):
    current = STATE / "current"
    old = current.resolve(strict=True) if current.is_symlink() else None
    template = (release / "ops/tripclip.service").read_bytes()
    if UNIT.exists() and UNIT.read_bytes() != template:
        raise ValueError("Existing user unit differs from this release's template.")
    if old and active("tripclip.service") and old == release:
        verify(release, url)
        return
    legacy = preview_args() if active(PREVIEW) else None
    if not old and not legacy:
        raise ValueError("Cannot verify original service or restore it after failure.")
    if old and legacy:
        raise ValueError("Both release and preview exist; check the active origin.")
    UNIT.parent.mkdir(parents=True, exist_ok=True)
    had_unit = UNIT.exists()
    if not had_unit:
        UNIT.write_bytes(template)
    try:
        ctl("daemon-reload")
        atomic_link(current, release)
        if legacy:
            ctl("stop", PREVIEW)
        ctl("enable", "--now", "tripclip.service")
        verify(release, url)
        if old:
            atomic_link(STATE / "previous", old)
    except BaseException:
        if old:
            atomic_link(current, old)
            ctl("restart", "tripclip.service")
            verify(old, url)
        else:
            ctl("disable", "--now", "tripclip.service")
            current.unlink(missing_ok=True)
            if not had_unit:
                UNIT.unlink(missing_ok=True)
                ctl("daemon-reload")
            if legacy and not active(PREVIEW):
                run("systemd-run", "--user", "--unit", PREVIEW, "--property", "Restart=on-failure", *legacy)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision", help="Space origin/main full SHA, or 'previous' for rollback")
    parser.add_argument("--check", action="store_true", help="Export, package and validate without changing production.")
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    repo = Path(run("git", "-C", args.repo, "rev-parse", "--show-toplevel").decode().strip())
    url = origin()
    if args.revision == "previous" and args.check:
        parser.error("Use an explicit SHA to check the release.")
    if args.revision != "previous":
        if not re.fullmatch(r"[0-9a-f]{40}", args.revision):
            parser.error("Pass a full commit SHA.")
        if args.check:
            with tempfile.TemporaryDirectory() as tmp:
                stage(repo, args.revision, url, Path(tmp))
            print("Checked committed source, scripts and extension.")
            return
        remote = run("git", "-C", repo, "remote", "get-url", "origin").decode().strip()
        if remote not in GIT_URLS or run("git", "-C", repo, "ls-remote", "origin", "refs/heads/main").decode().split()[0] != args.revision:
            raise ValueError("Expected current Space origin/main SHA.")
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (STATE / "release.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        release = (STATE / "previous").resolve(strict=True) if args.revision == "previous" else stage(repo, args.revision, url, STATE / "releases")
        if release.parent != STATE / "releases":
            raise ValueError("Invalid release location.")
        deploy(release, url)
        print("Verified production revision", release.name, "at", url)


if __name__ == "__main__":
    main()
