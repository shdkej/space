#!/usr/bin/env python3
"""Instagram·Threads 글의 작은 대표 이미지를 S3 data/ref-thumbs/<id>에 한 번만 저장한다.

원본 이미지 주소는 며칠 뒤 만료되므로 레퍼런스 화면이 쓸 사본을 둔다. YouTube는 주소가 고정이라 제외한다.
이미지를 못 받은 글은 화면에 제목으로 나오고, 다음 실행 때 다시 시도한다.
"""
import argparse
import concurrent.futures
import html
import json
import re
import subprocess
import tempfile
import urllib.request
from pathlib import Path

PREFIX = "data/ref-thumbs/"
MAX_BYTES = 3_000_000


def fetch(url: str, agent: str) -> tuple[bytes, str]:
    req = urllib.request.Request(url, headers={"User-Agent": agent})
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.read(MAX_BYTES + 1), resp.headers.get_content_type()


def thumb(item: dict) -> tuple[bytes, str] | None:
    base = str(item.get("canonical_url") or "").rstrip("/")
    if not re.match(r"https://(www\.)?(instagram\.com|threads\.(com|net))/", base):
        return None
    if item["platform"] == "instagram":
        try:
            body, kind = fetch(base.replace("/reel/", "/p/") + "/media/?size=m", "Mozilla/5.0")
            if kind.startswith("image/") and len(body) <= MAX_BYTES:
                return body, kind
        except OSError:
            pass
    try:
        page = fetch(base + "/", "facebookexternalhit/1.1")[0].decode("utf-8", "ignore")
        found = re.search(r'property="og:image"[^>]*content="(https://[^"]+)', page)
        # static.* 는 서비스 로고라서 대표 이미지가 아니다
        if not found or found.group(1).startswith("https://static."):
            return None
        body, kind = fetch(html.unescape(found.group(1)), "facebookexternalhit/1.1")
        return (body, kind) if kind.startswith("image/") and len(body) <= MAX_BYTES else None
    except OSError:
        return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--items", required=True)
    ap.add_argument("--bucket", default="static-sns-aws-shdkej-com")
    ap.add_argument("--aws", default="aws")
    args = ap.parse_args()
    items = [i for i in json.loads(Path(args.items).read_text())["items"] if i["platform"] != "youtube"]
    listed = subprocess.run(
        [args.aws, "s3api", "list-objects-v2", "--bucket", args.bucket, "--prefix", PREFIX, "--output", "json"],
        check=True, capture_output=True, text=True,
    ).stdout
    have = {o["Key"][len(PREFIX):] for o in (json.loads(listed or "{}").get("Contents") or [])}
    todo = [i for i in items if i["id"] not in have]

    def run(item: dict) -> bool:
        got = thumb(item)
        if not got:
            return False
        with tempfile.NamedTemporaryFile() as tmp:
            tmp.write(got[0])
            tmp.flush()
            subprocess.run(
                [args.aws, "s3", "cp", tmp.name, f"s3://{args.bucket}/{PREFIX}{item['id']}", "--only-show-errors",
                 "--content-type", got[1], "--cache-control", "public, max-age=2592000"],
                check=True,
            )
        return True

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        done = sum(pool.map(run, todo))
    print(f"[REF-THUMBS] stored {done}, no image {len(todo) - done}, already had {len(items) - len(todo)}")


if __name__ == "__main__":
    main()
