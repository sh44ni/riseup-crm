"""Regression tests for public form anti-spam fixes and Phase 1 modernization."""
import time
from unittest.mock import AsyncMock, patch

import fakeredis.aioredis as fakeredis_aio
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.services.antispam import check_submission_velocity, validate_public_submission
from app.services.form_token import (
    FORM_TOKEN_TTL_SECONDS,
    MIN_FORM_ELAPSED_MS,
    issue_form_token,
    verify_form_token,
)
from app.utils.spam import (
    check_spam_content,
    check_speed_trap,
    normalize_phone_e164,
    score_interaction_telemetry,
)


def _issue_token_at(offset_seconds: float, form_id: str = "public") -> str:
    now = time.time()
    with patch("app.services.form_token.time.time", return_value=now + offset_seconds):
        token, _ = issue_form_token(form_id=form_id)
    return token


def test_va_loan_and_veteran_phrases_pass_spam_filter():
    for msg in (
        "Need VA loan roof certification in Oceanside",
        "Looking for a VA roof inspection near Camp Pendleton",
        "Requesting VA certification quote for tile roof",
    ):
        is_spam, reason = check_spam_content(msg)
        assert not is_spam, f"Unexpectedly blocked '{msg}': {reason}"

    for spam_msg in (
        "Hire a VA to manage your leads",
        "Our trained VA can handle your CRM",
    ):
        is_spam, _ = check_spam_content(spam_msg)
        assert is_spam


def test_allowlisted_homeowner_urls_and_emails_pass_while_spam_links_fail():
    for msg in (
        "Here is our property listing: https://www.zillow.com/homedetails/123-Main-St/12345_zpid/",
        "Roof photos shared here: https://drive.google.com/drive/folders/1AbCdEf?usp=sharing",
        "Album link https://photos.google.com/share/AF1QipN and reply to user@gmail.com",
        "Also on https://www.redfin.com/CA/Oceanside/home/123 and https://www.dropbox.com/s/abc/roof.jpg?dl=0",
    ):
        is_spam, reason = check_spam_content(msg)
        assert not is_spam, f"Unexpectedly blocked '{msg}': {reason}"

    for spam_msg in (
        "Check out https://best-seo-agency.biz for traffic",
        "Visit https://zillow.com.best-seo-agency.biz/promo",
    ):
        is_spam, _ = check_spam_content(spam_msg)
        assert is_spam


def test_speed_trap_allows_clock_skew_and_uses_elapsed_ms():
    future_ms = (time.time() + 120) * 1000
    assert check_speed_trap({"formStartedAt": future_ms}) == (False, "")

    assert check_speed_trap({"formElapsedMs": 2500}) == (False, "")
    assert check_speed_trap({"form_elapsed_ms": 2500}) == (False, "")
    assert check_speed_trap({"formElapsedMs": -50}) == (False, "")

    is_bot, reason = check_speed_trap({"formElapsedMs": 400})
    assert is_bot is True
    assert reason == "speed_trap_triggered_400ms"

    assert check_speed_trap({"formElapsedMs": "bad"}) == (True, "speed_trap_invalid_timestamp")
    assert check_speed_trap({}) == (True, "speed_trap_missing_timestamp")


def test_interaction_telemetry_and_phone_normalization():
    # Zero-interaction with populated text payload is blocked
    assert score_interaction_telemetry({
        "fullName": "Bot User",
        "telemetry": {
            "trustedPointerEvents": 0,
            "trustedKeyEvents": 0,
            "focusTransitions": 0,
            "pasteCount": 0,
        },
    }) == (True, "zero_interaction_telemetry")

    # Assistive autofill with real pointer click or focus transition passes
    assert score_interaction_telemetry({
        "fullName": "Jane Autofill",
        "telemetry": {
            "trustedPointerEvents": 1,
            "trustedKeyEvents": 0,
            "focusTransitions": 1,
            "pasteCount": 0,
        },
    }) == (False, "")

    assert normalize_phone_e164("(760) 622-1230") == "+17606221230"
    assert normalize_phone_e164("1-760-622-1230") == "+17606221230"
    assert normalize_phone_e164("622-1230") is None


@pytest.mark.asyncio
async def test_form_token_verification_lifecycle():
    fake_redis = fakeredis_aio.FakeRedis(decode_responses=True)

    # Too fast (< 1800ms)
    fast_token = _issue_token_at(-0.2, form_id="contact")
    assert await verify_form_token(fast_token, redis_client=fake_redis) == (
        False,
        "form_token_too_fast",
    )

    # Expired (> 3600s)
    expired_token = _issue_token_at(-(FORM_TOKEN_TTL_SECONDS + 10), form_id="contact")
    assert await verify_form_token(expired_token, redis_client=fake_redis) == (
        False,
        "form_token_expired",
    )

    # Tampered signature
    valid_token = _issue_token_at(-5.0, form_id="contact")
    payload_part, sig_part = valid_token.split(".")
    tampered_sig = ("A" if sig_part[0] != "A" else "B") + sig_part[1:]
    assert await verify_form_token(f"{payload_part}.{tampered_sig}", redis_client=fake_redis) == (
        False,
        "form_token_invalid_signature",
    )

    # Form ID mismatch
    res_mismatch = await verify_form_token(
        valid_token, expected_form_id="estimate", redis_client=fake_redis
    )
    assert res_mismatch == (False, "form_token_form_mismatch")

    # First use succeeds; second use (replay) is rejected
    res_first = await verify_form_token(
        valid_token, expected_form_id="contact", redis_client=fake_redis
    )
    assert res_first == (True, "")
    res_replay = await verify_form_token(
        valid_token, expected_form_id="contact", redis_client=fake_redis
    )
    assert res_replay == (False, "form_token_replay_detected")


@pytest.mark.asyncio
async def test_validate_public_submission_modernized_pipeline():
    mock_db = AsyncMock()
    spam_log = AsyncMock()
    fake_redis = fakeredis_aio.FakeRedis(decode_responses=True)
    valid_token = _issue_token_at(-5.0, form_id="contact")
    base_body = {
        "fullName": "Jane Homeowner",
        "phone": "760-622-1230",
        "email": "jane@gmail.com",
        "formToken": valid_token,
        "turnstileToken": "valid-ts-token",
        "telemetry": {
            "trustedPointerEvents": 2,
            "trustedKeyEvents": 0,
            "focusTransitions": 2,
            "pasteCount": 0,
        },
        # Legacy autofill fields must no longer trigger false-positive rejections
        "business_fax": "760-555-0199",
        "company_website": "https://homeowner-employer.example",
        "contact_secondary_email": "jane.alt@gmail.com",
    }

    with patch.object(settings, "CLOUDFLARE_TURNSTILE_SECRET_KEY", "test-secret"):
        res_pass = await validate_public_submission(
            mock_db,
            base_body,
            form_type="contact",
            client_ip="10.0.0.1",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            verify_turnstile_fn=AsyncMock(return_value=True),
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
    assert res_pass.is_blocked is False
    assert res_pass.phone == "(760) 622-1230"

    # Replaying same formToken is rejected
    with patch.object(settings, "CLOUDFLARE_TURNSTILE_SECRET_KEY", "test-secret"):
        res_replay = await validate_public_submission(
            mock_db,
            base_body,
            form_type="contact",
            client_ip="10.0.0.2",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            verify_turnstile_fn=AsyncMock(return_value=True),
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
    assert res_replay.is_blocked is True
    assert res_replay.block_detail == "form_token_replay_detected"

    # Missing turnstileToken fails CLOSED when secret key is configured
    fresh_token = _issue_token_at(-5.0, form_id="contact")
    no_ts_body = {k: v for k, v in base_body.items() if k != "turnstileToken"}
    no_ts_body["formToken"] = fresh_token
    with (
        patch.object(settings, "CLOUDFLARE_TURNSTILE_SECRET_KEY", "test-secret"),
        pytest.raises(HTTPException) as exc_missing_ts,
    ):
        await validate_public_submission(
            mock_db,
            no_ts_body,
            form_type="contact",
            client_ip="10.0.0.3",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
    assert exc_missing_ts.value.status_code == 400
    assert spam_log.await_args_list[-1].args[1].block_detail == "turnstile_missing"

    # Zero-interaction telemetry with text payload is rejected
    bot_token = _issue_token_at(-5.0, form_id="contact")
    res_bot_tel = await validate_public_submission(
        mock_db,
        {
            **base_body,
            "formToken": bot_token,
            "telemetry": {
                "trustedPointerEvents": 0,
                "trustedKeyEvents": 0,
                "focusTransitions": 0,
                "pasteCount": 0,
            },
        },
        form_type="contact",
        client_ip="10.0.0.4",
        user_agent="pytest",
        referer="/contact",
        require_phone=True,
        verify_turnstile_fn=AsyncMock(return_value=True),
        log_spam_fn=spam_log,
        redis_client=fake_redis,
    )
    assert res_bot_tel.is_blocked is True
    assert res_bot_tel.block_reason == "bot_telemetry"

    # Enforced missing formToken is rejected
    res_missing_ft = await validate_public_submission(
        mock_db,
        {"fullName": "Jane", "phone": "760-622-1230", "turnstileToken": "ok"},
        form_type="contact",
        client_ip="10.0.0.5",
        user_agent="pytest",
        referer="/contact",
        require_phone=True,
        enforce_form_token=True,
        log_spam_fn=spam_log,
        redis_client=fake_redis,
    )
    assert res_missing_ft.is_blocked is True
    assert res_missing_ft.block_detail == "form_token_missing"

    # 7-digit phone still raises 400 with actionable message
    bad_phone_token = _issue_token_at(-5.0, form_id="contact")
    with pytest.raises(HTTPException) as exc_phone:
        await validate_public_submission(
            mock_db,
            {**base_body, "formToken": bad_phone_token, "phone": "622-1230"},
            form_type="contact",
            client_ip="10.0.0.6",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
    assert exc_phone.value.status_code == 400
    assert (
        exc_phone.value.detail
        == "Please enter a valid 10-digit US phone number (including area code)."
    )

    # Invalid Turnstile token still raises 400 with retry/phone message
    bad_ts_token = _issue_token_at(-5.0, form_id="estimate")
    with (
        patch.object(settings, "CLOUDFLARE_TURNSTILE_SECRET_KEY", "test-secret"),
        pytest.raises(HTTPException) as exc_ts,
    ):
        await validate_public_submission(
            mock_db,
            {**base_body, "formToken": bad_ts_token, "turnstileToken": "bad-token"},
            form_type="estimate",
            client_ip="10.0.0.7",
            user_agent="pytest",
            referer="/estimate",
            require_phone=True,
            verify_turnstile_fn=AsyncMock(return_value=False),
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
    assert exc_ts.value.status_code == 400
    assert exc_ts.value.detail == "Security check expired. Please retry or call (760) 622-1230."

    # B2B SEO solicitation still silently blocked
    seo_token = _issue_token_at(-5.0, form_id="contact")
    res_seo = await validate_public_submission(
        mock_db,
        {**base_body, "formToken": seo_token},
        form_type="contact",
        client_ip="10.0.0.8",
        user_agent="pytest",
        referer="/contact",
        require_phone=True,
        content_fields=["We offer free SEO review to grow your business"],
        log_spam_fn=spam_log,
        redis_client=fake_redis,
    )
    assert res_seo.is_blocked is True
    assert res_seo.block_reason == "spam_content"


@pytest.mark.asyncio
async def test_redis_velocity_limits_and_safe_noop():
    fake_redis = fakeredis_aio.FakeRedis(decode_responses=True)

    # Phone velocity: <= 2 per 24h per normalized 10-digit phone (across different IPs)
    for idx, ip in enumerate(("192.0.2.1", "192.0.2.2")):
        res = await check_submission_velocity(ip, "+17606221230", redis_client=fake_redis)
        assert res == (False, ""), f"Unexpected block on {idx}"
    res_phone_cap = await check_submission_velocity(
        "192.0.2.3", "+17606221230", redis_client=fake_redis
    )
    assert res_phone_cap == (True, "phone_velocity_exceeded")

    # IP velocity: <= 3 per 10m per IP (across different phones)
    for suffix in ("0001", "0002", "0003"):
        res = await check_submission_velocity(
            "198.51.100.1", f"+1760622{suffix}", redis_client=fake_redis
        )
        assert res == (False, "")
    res_ip_cap = await check_submission_velocity(
        "198.51.100.1", "+17606220004", redis_client=fake_redis
    )
    assert res_ip_cap == (True, "ip_velocity_exceeded")

    # Safe no-op when Redis is unavailable
    with patch("app.core.redis.is_redis_available", new=AsyncMock(return_value=False)):
        assert await check_submission_velocity("198.51.100.1", "+17606221230") == (False, "")


@pytest.mark.asyncio
async def test_400_validation_does_not_burn_form_token_nonce():
    mock_db = AsyncMock()
    spam_log = AsyncMock()
    fake_redis = fakeredis_aio.FakeRedis(decode_responses=True)
    retry_token = _issue_token_at(-5.0, form_id="contact")

    # First attempt fails with HTTP 400 (invalid phone); nonce must NOT be burned
    with (
        patch.object(settings, "CLOUDFLARE_TURNSTILE_SECRET_KEY", "test-secret"),
        pytest.raises(HTTPException) as exc_400,
    ):
        await validate_public_submission(
            mock_db,
            {
                "fullName": "Jane Retry",
                "phone": "622-1230",
                "email": "jane@gmail.com",
                "formToken": retry_token,
                "turnstileToken": "valid-ts",
            },
            form_type="contact",
            client_ip="10.1.0.1",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            verify_turnstile_fn=AsyncMock(return_value=True),
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
    assert exc_400.value.status_code == 400

    # Immediate retry with corrected phone and the SAME formToken must succeed
    with patch.object(settings, "CLOUDFLARE_TURNSTILE_SECRET_KEY", "test-secret"):
        res_retry = await validate_public_submission(
            mock_db,
            {
                "fullName": "Jane Retry",
                "phone": "760-622-1230",
                "email": "jane@gmail.com",
                "formToken": retry_token,
                "turnstileToken": "valid-ts",
            },
            form_type="contact",
            client_ip="10.1.0.1",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            verify_turnstile_fn=AsyncMock(return_value=True),
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
    assert res_retry.is_blocked is False
    assert res_retry.phone == "(760) 622-1230"


@pytest.mark.asyncio
async def test_validate_public_submission_velocity_limits_end_to_end():
    mock_db = AsyncMock()
    spam_log = AsyncMock()
    fake_redis = fakeredis_aio.FakeRedis(decode_responses=True)

    # Same IP across distinct phones: 3 pass, 4th is blocked
    for idx in range(4):
        tok = _issue_token_at(-5.0, form_id="contact")
        res = await validate_public_submission(
            mock_db,
            {
                "fullName": "Jane Velocity",
                "phone": f"760-622-100{idx}",
                "email": "jane@gmail.com",
                "formToken": tok,
                "turnstileToken": "ok",
            },
            form_type="contact",
            client_ip="203.0.113.9",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            verify_turnstile_fn=AsyncMock(return_value=True),
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
        if idx < 3:
            assert res.is_blocked is False
        else:
            assert res.is_blocked is True
            assert res.block_reason == "velocity_limit"
            assert res.block_detail == "ip_velocity_exceeded"

    # Same normalized phone across distinct IPs: 2 pass, 3rd is blocked
    for idx in range(3):
        tok = _issue_token_at(-5.0, form_id="contact")
        res = await validate_public_submission(
            mock_db,
            {
                "fullName": "Jane PhoneCap",
                "phone": "760-622-9999",
                "email": "jane@gmail.com",
                "formToken": tok,
                "turnstileToken": "ok",
            },
            form_type="contact",
            client_ip=f"203.0.113.{20 + idx}",
            user_agent="pytest",
            referer="/contact",
            require_phone=True,
            verify_turnstile_fn=AsyncMock(return_value=True),
            log_spam_fn=spam_log,
            redis_client=fake_redis,
        )
        if idx < 2:
            assert res.is_blocked is False
        else:
            assert res.is_blocked is True
            assert res.block_reason == "velocity_limit"
            assert res.block_detail == "phone_velocity_exceeded"


@pytest.mark.parametrize("endpoint", ["/api/contact", "/api/estimate"])
def test_public_endpoints_handle_non_string_and_non_dict_payloads(endpoint):
    async def _fake_get_db():
        yield AsyncMock()

    app.dependency_overrides[get_db] = _fake_get_db
    try:
        with (
            patch(
                "app.middlewares.rate_limit.check_rate_limit",
                new=AsyncMock(return_value=(True, 4, 600)),
            ),
            patch("app.api.public.contact.log_spam_attempt", new=AsyncMock()),
            patch("app.api.public.estimate.log_spam_attempt", new=AsyncMock()),
            patch("app.api.public.contact.find_or_create_client", new=AsyncMock(return_value=1)),
            patch("app.api.public.estimate.find_or_create_client", new=AsyncMock(return_value=1)),
            patch(
                "app.api.public.contact.find_active_lead", new=AsyncMock(return_value={"id": 42})
            ),
            patch(
                "app.api.public.estimate.find_active_lead", new=AsyncMock(return_value={"id": 42})
            ),
            patch("app.api.public.contact.merge_inquiry_into_lead", new=AsyncMock(return_value=42)),
            patch(
                "app.api.public.estimate.merge_inquiry_into_lead", new=AsyncMock(return_value=42)
            ),
            patch("app.core.redis.is_redis_available", new=AsyncMock(return_value=False)),
        ):
            tc = TestClient(app, raise_server_exceptions=False)
            res_list = tc.post(endpoint, json=["not-a-dict"])
            res_non_str = tc.post(
                endpoint,
                json={
                    "fullName": "Jane Coerced",
                    "phone": 7606221230,
                    "message": ["hi"],
                    "notes": 123,
                    "zip": 92054,
                    "roofSqf": ["invalid"],
                    "estimatedValue": "bad",
                    "turnstileToken": "valid-token",
                    "formElapsedMs": 2500,
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert res_list.status_code == 400
    assert res_non_str.status_code == 200
    assert res_non_str.json()["ok"] is True


def test_get_public_form_token_endpoint_schema_and_no_store():
    with patch(
        "app.middlewares.rate_limit.check_rate_limit",
        new=AsyncMock(return_value=(True, 59, 60)),
    ):
        tc = TestClient(app, raise_server_exceptions=False)
        res = tc.get("/api/public/form-token?form_id=contact")

    assert res.status_code == 200
    assert res.headers.get("cache-control") == "no-store"
    data = res.json()
    assert isinstance(data["formToken"], str)
    assert "." in data["formToken"]
    assert data["expiresInSeconds"] == FORM_TOKEN_TTL_SECONDS
    assert data["minElapsedMs"] == MIN_FORM_ELAPSED_MS


@pytest.mark.parametrize("endpoint", ["/api/contact", "/api/estimate"])
def test_public_endpoints_propagate_400_for_invalid_phone_and_turnstile(endpoint):
    async def _fake_get_db():
        yield AsyncMock()

    app.dependency_overrides[get_db] = _fake_get_db
    try:
        with patch(
            "app.middlewares.rate_limit.check_rate_limit",
            new=AsyncMock(return_value=(True, 4, 600)),
        ), patch("app.api.public.contact.log_spam_attempt", new=AsyncMock()), patch(
            "app.api.public.estimate.log_spam_attempt", new=AsyncMock()
        ):
            tc = TestClient(app, raise_server_exceptions=False)
            res_phone = tc.post(
                endpoint,
                json={
                    "fullName": "Jane Homeowner",
                    "phone": "622-1230",
                    "email": "jane@gmail.com",
                    "turnstileToken": "valid-token",
                    "formElapsedMs": 2500,
                },
            )
            with patch.object(settings, "CLOUDFLARE_TURNSTILE_SECRET_KEY", "test-secret"), patch(
                "app.api.public.contact.verify_turnstile_token", new=AsyncMock(return_value=False)
            ), patch(
                "app.api.public.estimate.verify_turnstile_token", new=AsyncMock(return_value=False)
            ):
                res_ts = tc.post(
                    endpoint,
                    json={
                        "fullName": "Jane Homeowner",
                        "phone": "760-622-1230",
                        "email": "jane@gmail.com",
                        "turnstileToken": "bad-token",
                        "formElapsedMs": 2500,
                    },
                )
                res_missing_ts = tc.post(
                    endpoint,
                    json={
                        "fullName": "Jane Homeowner",
                        "phone": "760-622-1230",
                        "email": "jane@gmail.com",
                        "formElapsedMs": 2500,
                    },
                )
    finally:
        app.dependency_overrides.clear()

    assert res_phone.status_code == 400
    assert (
        res_phone.json()["detail"]
        == "Please enter a valid 10-digit US phone number (including area code)."
    )
    assert res_ts.status_code == 400
    assert (
        res_ts.json()["detail"]
        == "Security check expired. Please retry or call (760) 622-1230."
    )
    assert res_missing_ts.status_code == 400
    assert (
        res_missing_ts.json()["detail"]
        == "Security check required. Please retry or call (760) 622-1230."
    )
