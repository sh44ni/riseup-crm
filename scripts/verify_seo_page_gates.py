#!/usr/bin/env python3
"""10-point SEO, indexability, heading, image, schema, and HTML/Text parity verifier."""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_BUILD = ROOT / "website" / ".next" / "server" / "app"
PUBLIC_DIR = ROOT / "website" / "public"
BASELINE_PATH = Path(
    r"C:\Users\imzee\.gemini\antigravity\brain\20b283dc-b84a-4adf-bbd2-595e77fa48f4\scratch\html_parity_baseline.json"
)
BASE_URL = "https://riseuprac.com"
BANNED_CLICHES = [
    "in today's fast-paced world",
    "look no further",
    "at the end of the day",
    "your trusted partner",
    "seamless experience",
    "elevate your home",
    "dive into",
    "testament to",
    "comprehensive suite",
    "robust solution",
    "game-changer",
    "peace of mind",
]
CODE_LOCAL_ANCHORS = [
    "1096492", "san diego", "title 24", "crc r908", "owens corning",
    "oceanside", "c-39", "class b", "ca ", "county", "wui", "crrc",
]
DEAD_URLS = ("business.escondidochamber.org", "images.unsplash.com", "media.base44.com")


class PageInspector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.skip_depth = 0
        self.main_depth = 0
        self.in_title = False
        self.in_jsonld = False
        self.heading_tag: str | None = None
        self.title_parts: list[str] = []
        self.jsonld_buf: list[str] = []
        self.jsonlds: list[str] = []
        self.robots_meta: list[str] = []
        self.descriptions: list[str] = []
        self.canonicals: list[str] = []
        self.headings: list[tuple[int, str]] = []
        self.imgs: list[dict[str, str]] = []
        self.hrefs: list[str] = []
        self.full_words: list[str] = []
        self.main_words: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        amap = {k: (v or "") for k, v in attrs}
        if tag == "title":
            self.in_title = True
        elif tag == "meta":
            name = amap.get("name", "").lower()
            if name == "robots":
                self.robots_meta.append(amap.get("content", ""))
            elif name == "description":
                self.descriptions.append(amap.get("content", ""))
        elif tag == "link" and "canonical" in amap.get("rel", "").lower().split():
            self.canonicals.append(amap.get("href", ""))
        elif tag == "script":
            if amap.get("type", "").lower() == "application/ld+json":
                self.in_jsonld = True
                self.jsonld_buf = []
            self.skip_depth += 1
            return
        elif tag in ("style", "noscript", "template", "svg"):
            self.skip_depth += 1
            return

        if tag == "main":
            self.main_depth += 1
        elif tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            self.heading_tag = tag
            self.headings.append((int(tag[1]), ""))
        elif tag == "img":
            self.imgs.append(amap)
        elif tag == "a" and amap.get("href"):
            self.hrefs.append(amap["href"])

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self.in_title = False
        elif tag == "script":
            if self.in_jsonld:
                self.jsonlds.append("".join(self.jsonld_buf))
                self.in_jsonld = False
            if self.skip_depth > 0:
                self.skip_depth -= 1
        elif tag in ("style", "noscript", "template", "svg") and self.skip_depth > 0:
            self.skip_depth -= 1
        elif tag == "main" and self.main_depth > 0:
            self.main_depth -= 1
        elif tag == self.heading_tag:
            self.heading_tag = None

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_parts.append(data)
        if self.in_jsonld:
            self.jsonld_buf.append(data)
        if self.skip_depth == 0:
            txt = data.strip()
            if txt:
                self.full_words.append(txt)
                if self.main_depth > 0:
                    self.main_words.append(txt)
                if self.heading_tag and self.headings:
                    lvl, prev = self.headings[-1]
                    self.headings[-1] = (lvl, (prev + " " + txt).strip())


def html_path_for(ptype: str, slug: str) -> tuple[Path, str]:
    if ptype == "static":
        route = "/" if slug == "home" else f"/{slug.strip('/')}"
        fname = "index.html" if slug == "home" else f"{slug.strip('/')}.html"
        return APP_BUILD / fname, route
    prefix = {"service": "services", "service-area": "service-area", "guide": "guides", "project": "projects"}[ptype]
    return APP_BUILD / prefix / f"{slug}.html", f"/{prefix}/{slug}"


def check_page(
    ptype: str,
    slug: str,
    baseline: dict[str, dict[str, float]],
    llms_txt: str,
    sitemap_urls: set[str],
    city_unique_tokens: dict[str, set[str]],
) -> tuple[bool, list[str], dict[str, str]]:
    hpath, route = html_path_for(ptype, slug)
    errs: list[str] = []
    if not hpath.is_file():
        return False, [f"Missing compiled HTML: {hpath}"], {}

    raw = hpath.read_text(encoding="utf-8", errors="ignore")
    ins = PageInspector()
    ins.feed(raw)

    title = html.unescape("".join(ins.title_parts)).strip()
    desc = html.unescape(ins.descriptions[0]).strip() if ins.descriptions else ""
    canonical = ins.canonicals[0].strip() if ins.canonicals else ""
    expected_url = f"{BASE_URL}/" if route == "/" else f"{BASE_URL}{route}"

    # 1. Indexability & meta tags
    if any("noindex" in r.lower() or "nofollow" in r.lower() for r in ins.robots_meta):
        errs.append(f"Blocking robots meta: {ins.robots_meta}")
    if not title or len(title) > 70:
        errs.append(f"Title missing or >70 chars ({len(title)}): {title!r}")
    if not (110 <= len(desc) <= 170):
        errs.append(f"Meta description outside 110-170 chars ({len(desc)})")

    # 2. Canonical
    if canonical.rstrip("/") != expected_url.rstrip("/"):
        errs.append(f"Canonical mismatch: got {canonical!r}, expected {expected_url!r}")

    # 3. Sitemap + llms.txt (for non-static core content pages)
    if sitemap_urls and expected_url.rstrip("/") not in {u.rstrip("/") for u in sitemap_urls}:
        errs.append(f"Missing from sitemap: {expected_url}")
    if ptype in ("service", "service-area", "guide") and expected_url not in llms_txt and route not in llms_txt:
        errs.append(f"Missing from public/llms.txt: {route}")

    # 4. Heading hierarchy
    h1s = [lvl for lvl, _ in ins.headings if lvl == 1]
    if len(h1s) != 1:
        errs.append(f"Expected 1 H1, found {len(h1s)}")
    prev_lvl = 0
    for lvl, txt in ins.headings:
        if prev_lvl and lvl > prev_lvl + 1:
            errs.append(f"Skipped heading h{prev_lvl} -> h{lvl}: {txt[:45]!r}")
            break
        prev_lvl = lvl

    # 5. Text/HTML parity
    ftext = " ".join(ins.full_words)
    mtext = " ".join(ins.main_words)
    m_match = re.search(r"<main\b[^>]*>.*?</main>", raw, re.S)
    m_bytes = len(m_match.group(0).encode("utf-8")) if m_match else 0
    raw_bytes = len(raw.encode("utf-8"))
    main_words_n = len(mtext.split())
    full_ratio = len(ftext.encode("utf-8")) / raw_bytes * 100 if raw_bytes else 0.0
    main_ratio = len(mtext.encode("utf-8")) / m_bytes * 100 if m_bytes else 0.0
    family = {"service": "services", "service-area": "service-area", "guide": "guides", "project": "projects"}.get(ptype)
    if family and family in baseline:
        b = baseline[family]
        if not (b["main_words_min"] <= main_words_n <= b["main_words_max"]):
            errs.append(f"<main> words {main_words_n} outside [{b['main_words_min']}, {b['main_words_max']}]")
        if not (b["main_ratio_min"] <= main_ratio <= b["main_ratio_max"]):
            errs.append(f"<main> Text/HTML {main_ratio:.2f}% outside [{b['main_ratio_min']}, {b['main_ratio_max']}]%")
        if not (b["full_ratio_min"] <= full_ratio <= b["full_ratio_max"]):
            errs.append(f"Full Text/HTML {full_ratio:.2f}% outside [{b['full_ratio_min']}, {b['full_ratio_max']}]%")

    # 6. JSON-LD validity & banned dead links
    if not ins.jsonlds:
        errs.append("No JSON-LD script found")
    for raw_ld in ins.jsonlds:
        try:
            obj = json.loads(raw_ld)
            if obj.get("@context") != "https://schema.org":
                errs.append("JSON-LD missing @context https://schema.org")
            if "undefined" in raw_ld:
                errs.append("JSON-LD contains 'undefined'")
        except json.JSONDecodeError as exc:
            errs.append(f"Invalid JSON-LD: {exc}")
    for dead in DEAD_URLS:
        if dead in raw:
            errs.append(f"Dead/disallowed external URL in HTML: {dead}")

    # 7. Image alt & local asset check
    for img in ins.imgs:
        if img.get("aria-hidden") == "true":
            continue
        if "alt" not in img or not img["alt"].strip():
            errs.append(f"Image missing non-empty alt: {img.get('src', '')[:60]}")
        src = img.get("src", "")
        if src.startswith("/") and not src.startswith("/_next/") and not (PUBLIC_DIR / src.lstrip("/")).exists():
            errs.append(f"Missing local image asset: {src}")

    # 8. Copy quality (no AI cliches outside verified owner review quote, >=2 local/code anchors)
    low_m = mtext.lower().replace("leave you with peace of mind", "")
    for cliche in BANNED_CLICHES:
        if cliche in low_m:
            errs.append(f"Banned AI cliché in copy: {cliche!r}")
    anchors_hit = sum(1 for a in CODE_LOCAL_ANCHORS if a in low_m)
    if ptype in ("service", "service-area", "guide") and anchors_hit < 2:
        errs.append(f"Only {anchors_hit} local/code anchors found in <main> (need >=2)")

    # 9. Cross-city prose uniqueness (via city-specific paragraphs/FAQs in <main> or tokens)
    if ptype == "service-area" and slug in city_unique_tokens:
        mine = city_unique_tokens[slug]
        for other, oset in city_unique_tokens.items():
            if other == slug or not (mine | oset):
                continue
            jacc = len(mine & oset) / len(mine | oset)
            if 1.0 - jacc < 0.45:
                errs.append(f"City prose similarity too high vs {other}: unique={(1-jacc)*100:.1f}% (<45%)")
                break

    # 10. Internal link check
    internal = [h for h in ins.hrefs if h.startswith("/") and not h.startswith("//")]
    if len(set(internal)) < 2:
        errs.append("Fewer than 2 internal links")
    sitemap_routes = {u.rstrip("/").removeprefix(BASE_URL).strip("/") for u in sitemap_urls}
    for h in internal:
        clean_h = h.split("#", 1)[0].split("?", 1)[0].strip("/")
        if clean_h and clean_h not in sitemap_routes and not (APP_BUILD / f"{clean_h}.html").is_file() and not (APP_BUILD / clean_h / "index.html").is_file():
            errs.append(f"Broken internal link target: {h}")

    return len(errs) == 0, errs, {"title": title, "desc": desc, "main_words": str(main_words_n), "main_ratio": f"{main_ratio:.2f}%"}


def load_city_tokens() -> dict[str, set[str]]:
    src = ROOT / "website" / "lib" / "data" / "serviceAreas.ts"
    if not src.exists():
        return {}
    txt = src.read_text(encoding="utf-8", errors="ignore")
    chunks = re.split(r"\{\s*slug:\s*['\"]", txt)[1:]
    stop = {"the", "and", "for", "with", "that", "your", "from", "are", "this", "across", "into", "roof", "roofing"}
    out: dict[str, set[str]] = {}
    for c in chunks:
        slug = re.split(r"['\"]", c, 1)[0]
        words = {w for w in re.findall(r"[a-z0-9]{3,}", c.lower()) if w not in stop and w != slug}
        out[slug] = words
    return out


def discover_sitemap_urls() -> tuple[set[str], list[tuple[str, str]]]:
    urls: set[str] = set()
    for cand in (APP_BUILD / "sitemap.xml.body", APP_BUILD / "sitemap.xml"):
        if cand.is_file():
            urls = set(re.findall(r"<loc>(.*?)</loc>", cand.read_text(encoding="utf-8", errors="ignore")))
            break
    targets: list[tuple[str, str]] = []
    for sub, ptype in [("services", "service"), ("service-area", "service-area"), ("guides", "guide"), ("projects", "project")]:
        d = APP_BUILD / sub
        if d.exists():
            for f in sorted(d.glob("*.html")):
                targets.append((ptype, f.stem))
    for f in sorted(APP_BUILD.glob("*.html")):
        if f.stem not in ("_global-error", "_not-found", "services", "service-area", "guides", "projects"):
            slug = "home" if f.stem == "index" else f.stem
            targets.append(("static", slug))
    return urls, targets


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--type", choices=["service", "service-area", "guide", "project", "static"])
    ap.add_argument("--slug")
    ap.add_argument("--all-built", action="store_true")
    args = ap.parse_args(argv)

    baseline = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))
    llms_txt = (PUBLIC_DIR / "llms.txt").read_text(encoding="utf-8", errors="ignore")
    sitemap_urls, all_targets = discover_sitemap_urls()
    city_tokens = load_city_tokens()

    if args.all_built:
        run_list = all_targets
    elif args.type and args.slug:
        run_list = [(args.type, args.slug)]
    else:
        ap.error("Specify --all-built or both --type and --slug")

    failed = 0
    seen_titles: dict[str, str] = {}
    seen_descs: dict[str, str] = {}
    for ptype, slug in run_list:
        ok, errs, meta = check_page(ptype, slug, baseline, llms_txt, sitemap_urls, city_tokens)
        if meta.get("title"):
            if meta["title"] in seen_titles:
                errs.append(f"Duplicate title with {seen_titles[meta['title']]}")
                ok = False
            seen_titles[meta["title"]] = f"{ptype}/{slug}"
        if meta.get("desc"):
            if meta["desc"] in seen_descs:
                errs.append(f"Duplicate meta description with {seen_descs[meta['desc']]}")
                ok = False
            seen_descs[meta["desc"]] = f"{ptype}/{slug}"
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {ptype}/{slug} words={meta.get('main_words','-')} main_ratio={meta.get('main_ratio','-')}")
        for e in errs:
            print(f"   - {e}")
        if not ok:
            failed += 1

    print(f"\nSummary: {len(run_list) - failed}/{len(run_list)} passed, {failed} failed.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
