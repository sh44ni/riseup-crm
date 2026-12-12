from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from fastapi import HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import redis as redis_mod
from app.core.config import settings
from app.core.logger import get_logger
from app.services import turnstile as turnstile_service
from app.services.form_token import verify_form_token
from app.utils.formatting import format_person_name
from app.utils.phone import format_us_phone, validate_and_clean_us_phone
from app.utils.spam import (
    SpamAttemptRecord,
    check_spam_content,
    check_spam_email,
    check_speed_trap,
    normalize_phone_e164,
    score_interaction_telemetry,
)
from app.utils.spam_logger import log_spam_attempt

logger = get_logger(__name__)

IP_VELOCITY_LIMIT = 3
IP_VELOCITY_WINDOW_SECONDS = 600
PHONE_VELOCITY_LIMIT = 2
PHONE_VELOCITY_WINDOW_SECONDS = 86400
_LEGACY_TIMING_KEYS = ("formElapsedMs", "form_elapsed_ms", "formStartedAt", "form_started_at")


@dataclass
class PublicSubmissionValidationResult:
    is_blocked: bool
    full_name: str = ""
    phone: str | None = None
    email: str | None = None
    block_reason: str | None = None
    block_detail: str | None = None


def coerce_str(val: Any) -> str:
    """Safely coerce scalar JSON values to a stripped string; non-scalars become empty."""
    if val is None or isinstance(val, (bool, list, dict)):
        return ""
    return str(val).strip()


async def parse_json_dict(request: Request) -> dict[str, Any]:
    """Parse a JSON object body from request or raise HTTP 400 on malformed/non-dict payloads."""
    try:
        body = await request.json()
    except (ValueError, UnicodeDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON payload") from exc
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="Invalid JSON payload")
    return body


async def check_submission_velocity(
    client_ip: str,
    phone_e164: str | None = None,
    redis_client: Any = None,
) -> tuple[bool, str]:
    """Enforce per-IP (<=3/10m) and per-phone (<=2/24h) Redis velocity caps; no-op if Redis unavailable."""
    client = redis_client
    try:
        if client is None:
            if not await redis_mod.is_redis_available():
                return False, ""
            client = redis_mod.get_redis()

        checks: list[tuple[str, int, int, str]] = []
        if client_ip:
            checks.append((f"antispam:vel:ip:{client_ip}", IP_VELOCITY_LIMIT, IP_VELOCITY_WINDOW_SECONDS, "ip_velocity_exceeded"))
        if phone_e164:
            checks.append((f"antispam:vel:phone:{phone_e164[-10:]}", PHONE_VELOCITY_LIMIT, PHONE_VELOCITY_WINDOW_SECONDS, "phone_velocity_exceeded"))

        for key, limit, window_s, reason in checks:
            count = await client.incr(key)
            if count == 1 or await client.ttl(key) == -1:
                await client.expire(key, window_s)
            if count > limit:
                return True, reason
    except redis_mod.REDIS_ERRORS as exc:
        if redis_client is None and hasattr(redis_mod, "_redis_available"):
            redis_mod._redis_available = False
        logger.warning(f"[ANTISPAM] Velocity check skipped (Redis unavailable): {exc}")
        return False, ""
    else:
        return False, ""


async def _record_spam(
    db: AsyncSession,
    spam_logger: Callable,
    *,
    block_reason: str,
    block_detail: str,
    form_type: str,
    client_ip: str,
    user_agent: str | None,
    referer: str,
    body: dict[str, Any],
) -> PublicSubmissionValidationResult:
    logger.info(f"[SPAM BLOCKED] {block_reason} ({block_detail}) on {form_type} from IP {client_ip}")
    await spam_logger(
        db,
        SpamAttemptRecord(
            block_reason=block_reason,
            block_detail=block_detail,
            form_type=form_type,
            ip_address=client_ip,
            user_agent=user_agent,
            page_referer=referer,
            payload_snapshot=body,
        ),
    )
    return PublicSubmissionValidationResult(
        is_blocked=True, block_reason=block_reason, block_detail=block_detail
    )


async def _check_form_timing(
    body: dict[str, Any],
    *,
    redis_client: Any,
    enforce_form_token: bool,
    claim_nonce: bool,
) -> tuple[bool, str]:
    """Return (is_blocked, detail) for formToken or dev fallback speed-trap."""
    form_token = body.get("formToken") or body.get("form_token")
    if form_token:
        ok, reason = await verify_form_token(
            form_token, redis_client=redis_client, claim_nonce=claim_nonce
        )
        return (False, "") if ok else (True, reason)
    if not settings.is_dev_like or enforce_form_token:
        return True, "form_token_missing"
    if not claim_nonce and any(
        body.get(k) is not None and body.get(k) != "" for k in _LEGACY_TIMING_KEYS
    ):
        return check_speed_trap(body)
    return False, ""


async def _verify_turnstile_or_raise(
    body: dict[str, Any],
    *,
    client_ip: str,
    turnstile_verifier: Callable,
    block_fn: Callable,
) -> None:
    if not settings.CLOUDFLARE_TURNSTILE_SECRET_KEY:
        return
    token = (
        body.get("turnstileToken")
        or body.get("turnstile_token")
        or body.get("cf-turnstile-response")
    )
    if not token:
        await block_fn("turnstile", "turnstile_missing")
        raise HTTPException(
            status_code=400,
            detail="Security check required. Please retry or call (760) 622-1230.",
        )
    is_valid = isinstance(token, str) and await turnstile_verifier(token, client_ip)
    if not is_valid:
        await block_fn("turnstile", "invalid_turnstile_token")
        raise HTTPException(
            status_code=400,
            detail="Security check expired. Please retry or call (760) 622-1230.",
        )


async def validate_public_submission(
    db: AsyncSession,
    body: dict[str, Any],
    *,
    form_type: str,
    client_ip: str,
    user_agent: str | None,
    referer: str,
    require_phone: bool = False,
    content_fields: list[str] | None = None,
    verify_turnstile_fn: Callable | None = None,
    log_spam_fn: Callable | None = None,
    enforce_form_token: bool = False,
    redis_client: Any = None,
) -> PublicSubmissionValidationResult:
    """
    Shared multi-layer anti-spam & input validation pipeline for public lead forms:
      1. Signed form token pre-check without claiming nonce (or dev/test legacy speed-trap)
      2. Interaction telemetry scoring (blocks unambiguous zero-interaction bots)
      3. Cloudflare Turnstile verification (fail-closed 400 when secret configured)
      4. Name & optional/required strict NANP phone validation (400 on missing/invalid)
      5. Single-use form token nonce claim (only after user-correctable 400 checks pass)
      6. Redis velocity limiter (<=3/10m per IP, <=2/24h per normalized 10-digit phone)
      7. Suspicious email domain & content spam filters (silent drop)
    """
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    spam_logger = log_spam_fn or log_spam_attempt
    turnstile_verifier = verify_turnstile_fn or turnstile_service.verify_turnstile_token

    async def block(reason: str, detail: str) -> PublicSubmissionValidationResult:
        return await _record_spam(
            db,
            spam_logger,
            block_reason=reason,
            block_detail=detail,
            form_type=form_type,
            client_ip=client_ip,
            user_agent=user_agent,
            referer=referer,
            body=body,
        )

    # 1. Signed form token pre-check (does NOT burn Redis nonce before 400 checks)
    timing_blocked, timing_reason = await _check_form_timing(
        body, redis_client=redis_client, enforce_form_token=enforce_form_token, claim_nonce=False
    )
    if timing_blocked:
        return await block("speed_trap", timing_reason)

    # 2. Interaction telemetry scoring (Silent drop)
    is_bot_telemetry, telemetry_reason = score_interaction_telemetry(body)
    if is_bot_telemetry:
        return await block("bot_telemetry", telemetry_reason)

    # 3. Cloudflare Turnstile verification (Fail-closed when secret key configured)
    await _verify_turnstile_or_raise(
        body, client_ip=client_ip, turnstile_verifier=turnstile_verifier, block_fn=block
    )

    full_name = format_person_name(coerce_str(body.get("fullName") or body.get("name")))
    phone_raw = coerce_str(body.get("phone"))
    if require_phone and (not full_name or not phone_raw):
        raise HTTPException(status_code=400, detail="Name and phone are required")
    if not full_name:
        raise HTTPException(status_code=400, detail="Name is required")

    # 4. Strict NANP phone validation (400 error so legitimate users can fix typos)
    phone: str | None = None
    if phone_raw:
        is_valid_phone, cleaned_phone = validate_and_clean_us_phone(phone_raw)
        if not is_valid_phone:
            await block("invalid_phone", f"invalid_nanp_phone_{phone_raw}")
            raise HTTPException(
                status_code=400,
                detail="Please enter a valid 10-digit US phone number (including area code).",
            )
        phone = format_us_phone(cleaned_phone)

    # 5. Claim single-use form token nonce only after user-correctable 400 checks succeed
    if body.get("formToken") or body.get("form_token"):
        claim_blocked, claim_reason = await _check_form_timing(
            body, redis_client=redis_client, enforce_form_token=enforce_form_token, claim_nonce=True
        )
        if claim_blocked:
            return await block("speed_trap", claim_reason)

    # 6. Redis IP & phone velocity limiter (Silent drop; safe no-op if Redis unavailable)
    vel_exceeded, vel_reason = await check_submission_velocity(
        client_ip, normalize_phone_e164(phone), redis_client=redis_client
    )
    if vel_exceeded:
        return await block("velocity_limit", vel_reason)

    raw_email = coerce_str(body.get("email")).lower()
    email = raw_email if raw_email else None

    # 7. Suspicious email domain & content spam filters (Silent drop)
    if email:
        is_spam_email, email_reason = check_spam_email(email)
        if is_spam_email:
            return await block("spam_content", email_reason)

    parts = [*(coerce_str(p) for p in (content_fields or [])), full_name, email or ""]
    is_spam_content, spam_reason = check_spam_content(" ".join(p for p in parts if p))
    if is_spam_content:
        return await block("spam_content", spam_reason)

    return PublicSubmissionValidationResult(
        is_blocked=False,
        full_name=full_name,
        phone=phone,
        email=email,
    )
