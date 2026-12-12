"""Pinned, packaged branding. A changed asset fails verification instead of changing history."""

import hashlib
import json
from pathlib import Path

from app.schemas.proposal_document import BrandSnapshot

STATIC_ROOT = Path(__file__).resolve().parents[2] / "static"


def load_riseup_brand() -> BrandSnapshot:
    profile = STATIC_ROOT / "branding/riseup-v1/profile.json"
    snapshot = BrandSnapshot.model_validate(json.loads(profile.read_text(encoding="utf-8")))
    for asset in snapshot.assets:
        content = (STATIC_ROOT / asset.storageKey).read_bytes()
        if hashlib.sha256(content).hexdigest() != asset.sha256:
            message = "Packaged brand artwork does not match its pinned version"
            raise ValueError(message)
    return snapshot
