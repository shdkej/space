#!/usr/bin/env python3
import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen


def load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def bucket_for_domain(domain):
    return "static-" + domain.replace(".", "-")


def url_for_check(url, site):
    health_path = site.get("health_path")
    if not health_path:
        return url
    return url.rstrip("/") + "/" + health_path.lstrip("/")


def state_outputs(root):
    try:
        raw = subprocess.check_output(
            ["terraform", "-chdir=" + str(root), "output", "-json", "app_sites"],
            text=True,
            stderr=subprocess.DEVNULL,
        )
    except (subprocess.CalledProcessError, FileNotFoundError):
        return {}
    return json.loads(raw)


def cloudfront_distribution_for_domain(domain):
    query = (
        "DistributionList.Items[?Aliases.Items && "
        f"contains(Aliases.Items, '{domain}')].Id | [0]"
    )
    try:
        distribution_id = subprocess.check_output(
            [
                "aws",
                "cloudfront",
                "list-distributions",
                "--query",
                query,
                "--output",
                "text",
            ],
            text=True,
            stderr=subprocess.DEVNULL,
        ).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return ""
    return "" if distribution_id in {"", "None"} else distribution_id


def check_url(url, timeout, ok_statuses=()):
    start = time.perf_counter()
    request = Request(url, method="HEAD")
    try:
        with urlopen(request, timeout=timeout) as response:
            status = response.status
    except HTTPError as error:
        status = error.code
    except URLError:
        return "warn", 0

    latency_ms = int((time.perf_counter() - start) * 1000)
    healthy = 200 <= status < 400 or status in ok_statuses
    return ("ok" if healthy else "warn"), latency_ms


def title_case_app(app):
    return " ".join(part.capitalize() for part in app.split("-"))


def content_works(root):
    """Reels and card news come from the files that publish them."""
    sites = Path(root) / "sites"
    works = [
        {
            "category": "릴스",
            "parent": "Minimal Collector",
            "name": episode["title"],
            "summary": episode["subject"],
            "url": f"https://minimalcollector.com/reels/{episode['number']:02d}.html",
        }
        for episode in reversed(load_json(sites / "minimalcollector" / "episodes.json"))
    ]
    page = (sites / "library" / "dist" / "index.html").read_text(encoding="utf-8")
    marker = "const LIBRARY = "
    library, _ = json.JSONDecoder().raw_decode(page[page.index(marker) + len(marker):])
    works.extend(
        {
            "category": "카드뉴스",
            "parent": "Card News Library",
            "name": item["title"],
            "summary": item["date"],
            "url": "https://library.aws.shdkej.com/#" + quote(item["id"]),
        }
        for item in library["items"]
        if item["status"] == "published"
    )
    return works


def build_works(registry, root):
    sites = [
        {
            "category": site["category"],
            "name": site["name"],
            "summary": site["summary"],
            "url": "https://" + site.get("public_domain", site["domain_name"]),
        }
        for site in registry["sites"]
    ]
    return sites + registry["works"] + content_works(root)


def build_status(registry, outputs, resolve_aws=False, check=False, timeout=5):
    checks = []
    deployments = []
    apps = []

    for site in registry["sites"]:
        app = site["app"]
        domain = site["domain_name"]
        url = "https://" + site.get("public_domain", domain)
        output = outputs.get(app, {})
        hosting = site.get("hosting", "s3 cloudfront")
        static_hosting = hosting == "s3 cloudfront"

        distribution_id = output.get("cloudfront_distribution_id", "")
        if resolve_aws and not distribution_id:
            distribution_id = cloudfront_distribution_for_domain(domain)

        state = "ok"
        latency_ms = 0
        if check:
            # basic auth 뒤의 표면은 401도 "살아있음" 신호다 — registry의 ok_status로 선언
            ok_statuses = tuple(site.get("ok_status", ()))
            state, latency_ms = check_url(url_for_check(url, site), timeout, ok_statuses)

        checks.append(
            {
                "name": site.get("name", title_case_app(app)),
                "url": url,
                "state": state,
                "latencyMs": latency_ms,
                "detail": site.get("detail", ""),
            }
        )
        deployments.append(
            {
                "name": site.get("deployment_name", site.get("name", app).lower()),
                "url": url,
                "bucket": output.get("bucket_name", bucket_for_domain(domain) if static_hosting else ""),
                "distribution": distribution_id or (site.get("distribution", "") if not static_hosting else "unresolved"),
                "hosting": hosting,
                "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
                "state": state,
            }
        )
        apps.append(
            {
                "name": site.get("name", title_case_app(app)),
                "url": url,
                "kind": site.get("kind", "static"),
            }
        )

    all_ok = all(item["state"] == "ok" for item in checks)
    names = [site.get("name", title_case_app(site["app"])) for site in registry["sites"]]
    label = ", ".join(names[:-1]) + (", and " + names[-1] if len(names) > 1 else names[0])

    return {
        "generatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "overall": {
            "state": "ok" if all_ok else "warn",
            "label": f"{label} are the active surfaces",
        },
        "checks": checks,
        "deployments": deployments,
        "agents": registry.get("agents", []),
        "apps": apps,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=Path(__file__).resolve().parents[1])
    parser.add_argument("--registry", default=None)
    parser.add_argument("--out", default=None)
    parser.add_argument("--resolve-aws", action="store_true")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--timeout", type=int, default=5)
    args = parser.parse_args()

    root = Path(args.root)
    registry_path = Path(args.registry) if args.registry else root / "sites" / "registry.json"
    out_path = Path(args.out) if args.out else root / "sites" / "status" / "dist" / "status.json"

    registry = load_json(registry_path)
    outputs = state_outputs(root)
    status = build_status(
        registry,
        outputs,
        resolve_aws=args.resolve_aws,
        check=args.check,
        timeout=args.timeout,
    )

    status["works"] = build_works(registry, root)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(status, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out_path}")


if __name__ == "__main__":
    sys.exit(main())
