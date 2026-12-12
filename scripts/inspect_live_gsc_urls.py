#!/usr/bin/env python3
"""Post-deploy live HTTP & Google Search Console URL Inspection verification gate."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_URL = "https://riseuprac.com"
DEFAULT_SECRET = Path(
    r"a:\ZEESHAN\projekts\projekts-seo-intellegence\credentials\google-cred\client_secret_519101130966-un0ppucih1216meu97voajjcu7h7duhp.apps.googleusercontent.com.json"
)
CREDS_DB_CANDIDATES = [
    Path(r"a:\ZEESHAN\projekts\projekts-seo-intellegence\storage\app.db"),
]


def check_live_http(url: str) -> tuple[int, str | None]:
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "RiseUp-SEO-Gate/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, resp.headers.get("X-Robots-Tag")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.headers.get("X-Robots-Tag") if exc.headers else None


def inspect_gsc_url(url: str, access_token: str) -> dict:
    payload = json.dumps({"inspectionUrl": url, "siteUrl": f"{BASE_URL}/", "languageCode": "en-US"}).encode()
    req = urllib.request.Request(
        "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
        data=payload,
        method="POST",
        headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("paths", nargs="+", help="Route paths like /services/tile-roof-underlayment-replacement")
    p.add_argument("--token", help="Optional OAuth access token for Search Console URL Inspection API")
    args = p.parse_args(argv)

    failed = False
    for route in args.paths:
        url = route if route.startswith("http") else f"{BASE_URL}/{route.lstrip('/')}"
        status, x_robots = check_live_http(url)
        robots_bad = x_robots and ("noindex" in x_robots.lower() or "none" in x_robots.lower())
        print(f"HTTP {status} x-robots={x_robots!r} {url}")
        if status != 200 or robots_bad:
            failed = True
        if args.token:
            data = inspect_gsc_url(url, args.token)
            idx = data.get("inspectionResult", {}).get("indexStatusResult", {})
            state = idx.get("indexingState")
            robots_state = idx.get("robotsTxtState")
            fetch_state = idx.get("pageFetchState")
            g_canon = idx.get("googleCanonical")
            u_canon = idx.get("userCanonical")
            print(f"  GSC robots={robots_state} indexing={state} fetch={fetch_state} canon_match={g_canon == u_canon}")
            if robots_state != "ALLOWED" or state != "INDEXING_ALLOWED" or fetch_state != "SUCCESSFUL":
                failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
