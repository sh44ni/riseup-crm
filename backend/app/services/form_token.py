"""Signed single-use form tokens for public lead submission timing and replay protection."""
import base64
import binascii
import hashlib
import hmac
import json
import re
import secrets
import time
from typing import Any

from app.core import redis as redis_mod
from app.core.config import settings
from app.core.logger import get_logger

logger = get_logger(__name__)
FORM_TOKEN_TTL_SECONDS = 3600
MIN_FORM_ELAPSED_MS = 1800
_B64URL_RE = re.compile(r"^[A-Za-z0-9_-]+$")
_DEV_FALLBACK_SEED = "riseup-dev-form-token-fallback-key"


def _get_hmac_key() -> bytes:
    """Derive HMAC key from SESSION_SECRET_KEY, or dev-only fallback in dev/test."""
    if settings.SESSION_SECRET_KEY:
        return hashlib.sha256(f"form-token:{settings.SESSION_SECRET_KEY}".encode()).digest()
    if settings.is_dev_like:
        return hashlib.sha256(_DEV_FALLBACK_SEED.encode()).digest()
    msg = "SESSION_SECRET_KEY missing"
    raise RuntimeError(msg)


def _sign(payload_b64: str) -> bytes:
    return hmac.new(_get_hmac_key(), payload_b64.encode("ascii"), hashlib.sha256).digest()

def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")

def _b64url_decode(encoded: str) -> bytes | None:
    if not encoded or not _B64URL_RE.match(encoded):
        return None
    try:
        return base64.urlsafe_b64decode(encoded + ("=" * (-len(encoded) % 4)))
    except (ValueError, binascii.Error):
        return None

def issue_form_token(form_id: str = "public") -> tuple[str, int]:
    """Issue a signed URL-safe form token and its TTL in seconds."""
    payload = {
        "nonce": secrets.token_hex(12),
        "issued_at_ms": int(time.time() * 1000),
        "form_id": (form_id or "public").strip() or "public",
    }
    b64 = _b64url_encode(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode())
    return f"{b64}.{_b64url_encode(_sign(b64))}", FORM_TOKEN_TTL_SECONDS

def _decode_verified_payload(token: str) -> tuple[dict[str, Any] | None, str]:
    if not token or not isinstance(token, str):
        return None, "form_token_malformed"
    payload_b64, sep, sig_b64 = token.partition(".")
    actual_sig = _b64url_decode(sig_b64) if sep and "." not in sig_b64 else None
    payload_bytes = _b64url_decode(payload_b64) if actual_sig is not None else None
    if actual_sig is None or payload_bytes is None:
        return None, "form_token_malformed"
    if not hmac.compare_digest(actual_sig, _sign(payload_b64)):
        return None, "form_token_invalid_signature"
    try:
        decoded = json.loads(payload_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, "form_token_malformed"
    return (decoded, "") if isinstance(decoded, dict) else (None, "form_token_malformed")

async def _claim_nonce(nonce: str, redis_client: Any = None) -> bool:
    """Claim nonce once in Redis via SET NX EX. Returns False only on confirmed replay."""
    client = redis_client
    try:
        if client is None:
            if not await redis_mod.is_redis_available():
                return True
            client = redis_mod.get_redis()
        claimed = await client.set(
            f"form_token:nonce:{nonce}", "1", ex=FORM_TOKEN_TTL_SECONDS, nx=True
        )
    except redis_mod.REDIS_ERRORS as exc:
        if redis_client is None and hasattr(redis_mod, "_redis_available"):
            redis_mod._redis_available = False
        logger.warning(f"[FORM_TOKEN] Redis replay check unavailable; allowing gracefully: {exc}")
        return True
    else:
        return bool(claimed)

def _validate_claims(
    payload: dict[str, Any], expected_form_id: str | None, min_elapsed_ms: int
) -> tuple[str | None, str]:
    nonce = payload.get("nonce")
    issued_at = payload.get("issued_at_ms")
    form_id = payload.get("form_id")
    valid = (
        isinstance(nonce, str) and bool(nonce) and not isinstance(issued_at, bool)
        and isinstance(issued_at, (int, float)) and isinstance(form_id, str)
    )
    if not valid:
        return None, "form_token_malformed"
    elapsed_ms = int(time.time() * 1000) - int(issued_at)
    if elapsed_ms > FORM_TOKEN_TTL_SECONDS * 1000:
        return None, "form_token_expired"
    if elapsed_ms < min_elapsed_ms:
        return None, "form_token_too_fast"
    if expected_form_id is not None and form_id != expected_form_id:
        return None, "form_token_form_mismatch"
    return nonce, ""

async def verify_form_token(
    token: str,
    expected_form_id: str | None = None,
    redis_client: Any = None,
    min_elapsed_ms: int = MIN_FORM_ELAPSED_MS,
    claim_nonce: bool = True,
) -> tuple[bool, str]:
    """Verify HMAC signature, TTL, minimum fill time, form_id, and optional single-use nonce."""
    payload, err = _decode_verified_payload(token)
    if payload is None:
        return False, err
    nonce, err = _validate_claims(payload, expected_form_id, min_elapsed_ms)
    if nonce is None:
        return False, err
    if claim_nonce and not await _claim_nonce(nonce, redis_client=redis_client):
        return False, "form_token_replay_detected"
    return True, ""
