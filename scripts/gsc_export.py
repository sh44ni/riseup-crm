#!/usr/bin/env python3
"""Standalone Google Search Console full-site exporter + URL Inspection tool.

Requires:
    pip install google-auth-oauthlib google-api-python-client

Usage:
    python scripts/gsc_export.py
    python scripts/gsc_export.py --out search_console_reports/10-dec-2026 --skip-inspection
"""
from __future__ import annotations

import argparse
import calendar
import csv
import json
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

SCOPES = ["https://www.googleapis.com/auth/webmasters.readonly"]
DEFAULT_SECRET = Path(
    r"a:\ZEESHAN\projekts\projekts-seo-intellegence\credentials\google-cred\client_secret_519101130966-un0ppucih1216meu97voajjcu7h7duhp.apps.googleusercontent.com.json"
)
DEFAULT_TOKEN = Path.home() / ".config" / "riseup" / "gsc_token.json"
REPO_ROOT = Path(__file__).resolve().parents[1]
PREFERRED_SITES = ("https://riseuprac.com/", "sc-domain:riseuprac.com")
SITEMAP_URL = "https://riseuprac.com/sitemap.xml"


def subtract_months(d: date, months: int) -> date:
    total = d.year * 12 + (d.month - 1) - months
    year, month = divmod(total, 12)
    month += 1
    day = min(d.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def get_credentials(secret_path: Path, token_path: Path) -> Credentials:
    creds: Credentials | None = None
    if token_path.exists():
        creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)
    if creds and creds.valid:
        return creds
    if creds and creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except Exception:
            creds = None
    if not creds or not creds.valid:
        if not secret_path.exists():
            raise FileNotFoundError(f"OAuth client secret not found: {secret_path}")
        flow = InstalledAppFlow.from_client_secrets_file(str(secret_path), SCOPES)
        creds = flow.run_local_server(port=0, open_browser=True)
    token_path.parent.mkdir(parents=True, exist_ok=True)
    token_path.write_text(creds.to_json(), encoding="utf-8")
    return creds


def pick_site(service, override: str | None) -> str:
    resp = service.sites().list().execute()
    entries = resp.get("siteEntry", [])
    print("Accessible Search Console properties:")
    for e in entries:
        print(f"  - {e.get('siteUrl')} [{e.get('permissionLevel')}]")
    if override:
        return override
    urls = {e.get("siteUrl") for e in entries}
    for candidate in PREFERRED_SITES:
        if candidate in urls:
            return candidate
    raise RuntimeError(
        f"Neither {PREFERRED_SITES[0]} nor {PREFERRED_SITES[1]} found in accessible sites: {sorted(u for u in urls if u)}"
    )


def query_analytics(service, site: str, dims: list[str], start: str, end: str) -> list[dict]:
    rows: list[dict] = []
    start_row = 0
    row_limit = 25000
    while True:
        body: dict = {
            "startDate": start,
            "endDate": end,
            "rowLimit": row_limit,
            "startRow": start_row,
            "dataState": "all",
            "type": "web",
        }
        if dims:
            body["dimensions"] = dims
        resp = service.searchanalytics().query(siteUrl=site, body=body).execute()
        batch = resp.get("rows", [])
        rows.extend(batch)
        if len(batch) < row_limit:
            break
        start_row += len(batch)
    return rows


def write_analytics_csv(path: Path, dims: list[str], rows: list[dict]) -> int:
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([*dims, "clicks", "impressions", "ctr", "position"])
        for r in rows:
            keys = r.get("keys", [])
            writer.writerow([
                *keys,
                int(round(r.get("clicks", 0))),
                int(round(r.get("impressions", 0))),
                round(float(r.get("ctr", 0.0)), 6),
                round(float(r.get("position", 0.0)), 2),
            ])
    return len(rows)


def fetch_sitemap_urls(sitemap_url: str, seen: set[str] | None = None) -> list[str]:
    if seen is None:
        seen = set()
    if sitemap_url in seen:
        return []
    seen.add(sitemap_url)
    req = urllib.request.Request(sitemap_url, headers={"User-Agent": "RiseUp-GSC-Export/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        xml_bytes = resp.read()
    root = ET.fromstring(xml_bytes)
    tag = root.tag.lower()
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls: list[str] = []
    if tag.endswith("sitemapindex"):
        locs = root.findall("sm:sitemap/sm:loc", ns) or root.findall("sitemap/loc")
        for loc in locs:
            if loc.text:
                urls.extend(fetch_sitemap_urls(loc.text.strip(), seen))
    else:
        locs = root.findall("sm:url/sm:loc", ns) or root.findall("url/loc")
        for loc in locs:
            if loc.text:
                urls.append(loc.text.strip())
    return urls


def inspect_urls(service, site: str, all_urls: list[str], sitemap_set: set[str], out_dir: Path) -> int:
    raw_results: list[dict] = []
    flat_rows: list[list] = []
    quota_hit = False
    for idx, url in enumerate(all_urls, 1):
        entry: dict = {"url": url, "in_sitemap": url in sitemap_set}
        err_msg = ""
        try:
            resp = (
                service.urlInspection()
                .index()
                .inspect(body={"inspectionUrl": url, "siteUrl": site, "languageCode": "en-US"})
                .execute()
            )
            entry["response"] = resp
            res = resp.get("inspectionResult", {})
            st = res.get("indexStatusResult", {})
            mob = res.get("mobileUsabilityResult", {})
            rich = res.get("richResultsResult", {})
            g_canon = st.get("googleCanonical", "")
            u_canon = st.get("userCanonical", "")
            rich_types = ",".join(item.get("richResultType", "") for item in rich.get("detectedItems", []))
            flat_rows.append([
                url,
                url in sitemap_set,
                st.get("verdict", ""),
                st.get("coverageState", ""),
                st.get("indexingState", ""),
                st.get("robotsTxtState", ""),
                st.get("pageFetchState", ""),
                st.get("lastCrawlTime", ""),
                st.get("crawledAs", ""),
                g_canon,
                u_canon,
                bool(g_canon and u_canon and g_canon == u_canon),
                mob.get("verdict", ""),
                rich.get("verdict", ""),
                rich_types,
                "",
            ])
        except HttpError as exc:
            err_msg = f"HTTP {exc.resp.status}: {exc._get_reason()}"
            entry["error"] = err_msg
            flat_rows.append([url, url in sitemap_set, *([""] * 13), err_msg])
            if exc.resp.status == 429:
                print(f"URL Inspection quota hit at {idx}/{len(all_urls)}: {err_msg}", file=sys.stderr)
                quota_hit = True
        except Exception as exc:
            err_msg = str(exc)
            entry["error"] = err_msg
            flat_rows.append([url, url in sitemap_set, *([""] * 13), err_msg])
        raw_results.append(entry)
        if quota_hit:
            break
        if idx % 20 == 0 or idx == len(all_urls):
            print(f"  Inspected {idx}/{len(all_urls)} URLs")
        time.sleep(0.15)

    (out_dir / "url_inspection.json").write_text(json.dumps(raw_results, indent=2), encoding="utf-8")
    with (out_dir / "url_inspection.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow([
            "url",
            "in_sitemap",
            "verdict",
            "coverageState",
            "indexingState",
            "robotsTxtState",
            "pageFetchState",
            "lastCrawlTime",
            "crawledAs",
            "googleCanonical",
            "userCanonical",
            "canonical_match",
            "mobile_verdict",
            "rich_results_verdict",
            "rich_results_types",
            "error",
        ])
        w.writerows(flat_rows)
    return len(flat_rows)


def main() -> int:
    default_out = REPO_ROOT / "search_console_reports" / date.today().strftime("%d-%b-%Y").lower()
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--secret", type=Path, default=DEFAULT_SECRET)
    p.add_argument("--token", type=Path, default=DEFAULT_TOKEN)
    p.add_argument("--out", type=Path, default=default_out)
    p.add_argument("--site", help="Override Search Console property URL")
    p.add_argument("--skip-inspection", action="store_true")
    args = p.parse_args()

    creds = get_credentials(args.secret, args.token)
    service = build("searchconsole", "v1", credentials=creds, cache_discovery=False)
    site = pick_site(service, args.site)
    print(f"Using property: {site}")

    args.out.mkdir(parents=True, exist_ok=True)
    end_d = date.today() - timedelta(days=1)
    start_d = subtract_months(end_d, 16)
    last28_start = end_d - timedelta(days=27)
    prev28_end = end_d - timedelta(days=28)
    prev28_start = end_d - timedelta(days=55)

    ranges = {
        "full_16mo": {"start": start_d.isoformat(), "end": end_d.isoformat()},
        "last28": {"start": last28_start.isoformat(), "end": end_d.isoformat()},
        "prev28": {"start": prev28_start.isoformat(), "end": prev28_end.isoformat()},
    }

    exports = [
        ("chart.csv", ["date"], ranges["full_16mo"]),
        ("queries.csv", ["query"], ranges["full_16mo"]),
        ("pages.csv", ["page"], ranges["full_16mo"]),
        ("query_pages.csv", ["query", "page"], ranges["full_16mo"]),
        ("page_dates.csv", ["page", "date"], ranges["full_16mo"]),
        ("countries.csv", ["country"], ranges["full_16mo"]),
        ("devices.csv", ["device"], ranges["full_16mo"]),
        ("search_appearance.csv", ["searchAppearance"], ranges["full_16mo"]),
        ("query_pages_last28.csv", ["query", "page"], ranges["last28"]),
        ("query_pages_prev28.csv", ["query", "page"], ranges["prev28"]),
        ("pages_last28.csv", ["page"], ranges["last28"]),
        ("pages_prev28.csv", ["page"], ranges["prev28"]),
    ]

    row_counts: dict[str, int] = {}
    pages_urls: set[str] = set()
    chart_max_date = ""

    for fname, dims, rng in exports:
        rows = query_analytics(service, site, dims, rng["start"], rng["end"])
        count = write_analytics_csv(args.out / fname, dims, rows)
        row_counts[fname] = count
        if fname == "pages.csv":
            pages_urls = {r["keys"][0] for r in rows if r.get("keys")}
        if fname == "chart.csv" and rows:
            chart_max_date = max(r["keys"][0] for r in rows if r.get("keys"))
        print(f"Wrote {fname}: {count} rows")

    totals: dict[str, dict] = {}
    for key, rng in ranges.items():
        t_rows = query_analytics(service, site, [], rng["start"], rng["end"])
        totals[key] = t_rows[0] if t_rows else {}

    sitemaps_resp = service.sitemaps().list(siteUrl=site).execute()
    (args.out / "sitemaps.json").write_text(json.dumps(sitemaps_resp, indent=2), encoding="utf-8")

    inspection_count = 0
    if not args.skip_inspection:
        try:
            sitemap_urls = fetch_sitemap_urls(SITEMAP_URL)
        except Exception as exc:
            print(f"Warning: failed to fetch {SITEMAP_URL}: {exc}", file=sys.stderr)
            sitemap_urls = []
        sitemap_set = set(sitemap_urls)
        all_urls = sorted(sitemap_set | pages_urls)
        print(f"Inspecting {len(all_urls)} URLs (sitemap={len(sitemap_set)}, pages={len(pages_urls)})...")
        inspection_count = inspect_urls(service, site, all_urls, sitemap_set, args.out)
        row_counts["url_inspection.csv"] = inspection_count

    meta = {
        "property": site,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "ranges": ranges,
        "chart_max_date": chart_max_date,
        "totals": totals,
        "row_counts": row_counts,
    }
    (args.out / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print("\n=== Export Summary ===")
    print(f"Output dir:     {args.out}")
    print(f"Date range:     {start_d} .. {end_d}")
    print(f"Chart max date: {chart_max_date}")
    for fname, count in row_counts.items():
        print(f"  {fname:<26} {count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
