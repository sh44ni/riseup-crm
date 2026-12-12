#!/usr/bin/env python3
"""Two-tier monotonic ratchet + dirty-tree checksum guard for staged execution."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRATCH = Path(
    r"C:\Users\imzee\.gemini\antigravity\brain\20b283dc-b84a-4adf-bbd2-595e77fa48f4\scratch"
)
STATE_PATH = SCRATCH / "stage_ratchet_state.json"
HASH_PATH = SCRATCH / "dirty_baseline_hashes.json"

sys.path.insert(0, str(ROOT))
from scripts import quality_ratchet as qr  # noqa: E402

STAGE_ORDER = [
    "WP-0", "WP-1", "WP-2", "WP-3", "WP-4", "WP-5", "WP-6",
    "P01", "P02", "P03", "P04", "P05",
    "P06", "P07", "P08", "P09", "P10", "P11",
    "P12", "P13", "P14", "P15", "FINAL",
]

STAGE_ALLOWLISTS: dict[str, list[str]] = {
    "WP-0": [
        "scripts/stage_ratchet_guard.py",
        "scripts/verify_seo_page_gates.py",
        "scripts/rescue_autofill_leads.sql",
        "scripts/inspect_live_gsc_urls.py",
    ],
    "WP-1": [
        "backend/app/services/form_token.py",
        "backend/app/utils/spam.py",
        "backend/app/services/antispam.py",
        "backend/app/api/public/track.py",
        "backend/app/api/public/estimate.py",
        "backend/app/api/public/contact.py",
        "backend/app/core/config.py",
        "backend/tests/test_antispam_regression.py",
        "website/lib/formTelemetry.ts",
        "website/lib/ballpark.ts",
        "website/components/home/ClosingLeadForm.tsx",
        "website/components/home/HeroBallparkBar.tsx",
        "website/components/marketing/ContactForm.tsx",
        "website/lib/__tests__/homepage-logic.test.mts",
    ],
    "WP-2": [
        "backend/alembic/versions/0016_lead_and_event_utm_attribution.py",
        "backend/app/models/analytics.py",
        "backend/app/models/client.py",
        "backend/app/services/attribution_service.py",
        "backend/app/api/public/track.py",
        "backend/app/api/public/estimate.py",
        "backend/app/api/public/contact.py",
        "backend/app/api/admin/marketing.py",
        "backend/tests/test_attribution_service.py",
    ],
    "WP-3": [
        "website/app/layout.tsx",
        "website/public/tracker.js",
        "website/lib/ballpark.ts",
        "website/components/marketing/ContactForm.tsx",
        "website/components/shared/Turnstile.tsx",
        "website/lib/__tests__/attribution.test.mts",
        "crm/src/api/marketingApi.ts",
        "crm/src/types/marketingTypes.ts",
        "crm/src/components/marketing/MarketingAttributionFunnelCard.tsx",
        "crm/src/components/marketing/MarketingAttributionFunnelCard.test.tsx",
        "crm/src/pages/MarketingPage.tsx",
    ],
    "WP-4": [
        "website/components/layout/Footer.tsx",
        "website/lib/seo/metadata.ts",
        "website/app/(marketing)/",
        "website/components/home/",
        "website/components/marketing/",
        "website/lib/data/projects.ts",
        "website/lib/data/guides.ts",
        "website/public/img/projects/",
        "website/next.config.ts",
    ],
    "WP-5": [
        "website/lib/data/services.ts",
        "website/lib/data/serviceAreas.ts",
        "website/app/sitemap.ts",
    ],
    "WP-6": [],
    "WP-7": [
        "website/lib/data/services.ts",
        "website/lib/data/serviceAreas.ts",
        "website/lib/data/guides.ts",
        "website/app/(marketing)/services/[slug]/page.tsx",
        "website/lib/__tests__/homepage-logic.test.mts",
        "website/app/sitemap.ts",
        "website/public/llms.txt",
        "website/public/img/",
        "website/public/images/",
    ],
}

IGNORE_PREFIXES = (
    "website/.next/", "crm/dist/", "crm/coverage/", "search_console_reports/",
    "tmp/", "artifacts/", "output/", "playwright-report/", "test-results/",
    "plans/seo-analytics-antispam-",
)
IGNORE_PARTS = {"node_modules", ".venv", "venv", "__pycache__", ".git", ".pytest_cache", ".mypy_cache"}


def cumulative_allowlist(stage: str) -> list[str]:
    if stage in STAGE_ORDER and stage not in ("WP-0", "WP-1", "WP-2", "WP-3", "WP-4", "WP-5", "WP-6", "FINAL"):
        idx = STAGE_ORDER.index("FINAL") - 1
    elif stage == "FINAL":
        idx = len(STAGE_ORDER) - 1
    else:
        idx = STAGE_ORDER.index(stage)
    allowed: list[str] = []
    for s in STAGE_ORDER[: idx + 1]:
        key = "WP-7" if s.startswith("P") else s
        allowed.extend(STAGE_ALLOWLISTS.get(key, []))
    return list(dict.fromkeys(allowed))


def is_allowed(rel: str, allowed: list[str]) -> bool:
    return any(rel == a or (a.endswith("/") and rel.startswith(a)) for a in allowed)


def is_ignored(rel: str) -> bool:
    if set(rel.split("/")) & IGNORE_PARTS:
        return True
    return any(rel.startswith(p) for p in IGNORE_PREFIXES)


def check_dirty_hashes(allowed: list[str]) -> list[str]:
    baseline: dict[str, dict[str, str]] = json.loads(HASH_PATH.read_text(encoding="utf-8"))
    errors: list[str] = []
    for rel, info in baseline.items():
        if is_allowed(rel, allowed) or is_ignored(rel):
            continue
        p = ROOT / rel
        if not p.exists():
            errors.append(f"Deleted baseline file outside allowlist: {rel}")
            continue
        cur = hashlib.sha256(p.read_bytes()).hexdigest()
        if cur != info["sha256"]:
            errors.append(f"Unplanned modification outside allowlist: {rel}")
    proc = subprocess.run(["git", "status", "--porcelain", "-z"], cwd=ROOT, capture_output=True, check=True)
    for e in proc.stdout.decode("utf-8", errors="replace").split("\0"):
        if not e:
            continue
        rel = e[3:].replace("\\", "/").split(" -> ")[-1]
        if is_ignored(rel) or rel in baseline or is_allowed(rel, allowed):
            continue
        if Path(ROOT / rel).is_file():
            errors.append(f"Unexpected new dirty file outside allowlist: {rel}")
    return errors


def check_touched_file_caps(allowed: list[str]) -> list[str]:
    errors: list[str] = []
    for item in allowed:
        if item.endswith("/"):
            continue
        p = ROOT / item
        if not p.is_file():
            continue
        lines = len(p.read_text(encoding="utf-8", errors="ignore").splitlines())
        if item.startswith("backend/app/") and item.endswith(".py") and lines > 400:
            errors.append(f"Backend file > 400 lines ({lines}): {item}")
        if item.startswith("crm/src/") and item.endswith((".ts", ".tsx")):
            cap = 472 if item.endswith("MarketingPage.tsx") else 300
            if lines > cap:
                errors.append(f"CRM file > {cap} lines ({lines}): {item}")
    return errors


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--init", action="store_true", help="Initialize stage_ratchet_state.json")
    ap.add_argument("--stage", default="FINAL", choices=STAGE_ORDER)
    ap.add_argument("--skip-routes", action="store_true")
    args = ap.parse_args(argv)

    q_args = argparse.Namespace(
        eslint_json=None, knip_json=None, backend_coverage=None, frontend_coverage=None, skip_routes=args.skip_routes
    )
    current = qr.compute_metrics(q_args)

    if args.init:
        STATE_PATH.write_text(json.dumps({"metrics": current}, indent=2), encoding="utf-8")
        print("Initialized stage_ratchet_state.json:")
        print(json.dumps(current, indent=2))
        return 0

    state = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    ceilings: dict[str, float | None] = state["metrics"]
    results = qr.compare(ceilings, current)
    print(qr.render_table(results))

    failures: list[str] = [f"Metric regressed: {r.name} ({r.baseline} -> {r.current})" for r in results if r.status == "regressed"]
    allowed = cumulative_allowlist(args.stage)
    failures.extend(check_dirty_hashes(allowed))
    failures.extend(check_touched_file_caps(allowed))

    if failures:
        print("\nSTAGE RATCHET FAILED:", file=sys.stderr)
        for f in failures[:25]:
            print(f" - {f}", file=sys.stderr)
        return 1

    new_ceilings = qr.updated_baseline(ceilings, current)
    if new_ceilings != ceilings:
        STATE_PATH.write_text(json.dumps({"metrics": new_ceilings}, indent=2), encoding="utf-8")
        print("\nStage ceilings tightened downward.")
    print(f"\nStage ratchet PASSED ({args.stage}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
