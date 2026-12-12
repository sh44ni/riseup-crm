import re
from typing import Any

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import get_client_ip, get_user_agent
from app.core.database import get_db
from app.core.logger import get_logger
from app.middlewares.rate_limit import rate_limit
from app.services.attribution_service import resolve_and_persist_event_attribution
from app.services.form_token import MIN_FORM_ELAPSED_MS, issue_form_token

logger = get_logger(__name__)

router = APIRouter(tags=["Analytics"])


class FormTokenResponse(BaseModel):
    formToken: str
    expiresInSeconds: int
    minElapsedMs: int


@router.get(
    "/api/public/form-token",
    response_model=FormTokenResponse,
    dependencies=[Depends(rate_limit("public-form-token", 60, 60))],
)
async def get_public_form_token(
    response: Response,
    form_id: str = Query(default="public", max_length=64),
) -> FormTokenResponse:
    """Issue a signed short-lived form token for public lead form submissions."""
    token, expires_in = issue_form_token(form_id=form_id)
    response.headers["Cache-Control"] = "no-store"
    return FormTokenResponse(
        formToken=token,
        expiresInSeconds=expires_in,
        minElapsedMs=MIN_FORM_ELAPSED_MS,
    )

BOT_UA_RE = re.compile(
    r"HeadlessChrome|PhantomJS|bot\b|crawler|spider|slurp|lighthouse|pagespeed|pingdom|uptimerobot|statuscake|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|python-requests|curl/|wget/|httpx/",
    re.IGNORECASE,
)

FEED_EVENTS = {
    "pageview", "call", "form_start", "form_submit", "button_click",
    "nav_click", "scroll", "session_end", "outbound_link", "estimate_view",
    "tab_switch", "image_view", "video_play", "estimate_submit", "contact_submit",
    "ai_chat_open", "ai_chat_message", "ai_vision_upload", "ai_ballpark_quote", "ai_lead_captured",
}

def detect_device(ua: str) -> str:
    if re.search(r"Mobi|Android", ua, re.I):
        return "mobile"
    if re.search(r"Tablet|iPad", ua, re.I):
        return "tablet"
    return "desktop"


def _clamp_duration_ms(raw: object) -> int | None:
    if raw is None:
        return None
    dur_val = int(raw)
    return min(dur_val, 1800000) if dur_val >= 0 else None

class TrackEventResponse(BaseModel):
    ok: bool
    ignored: str | None = None


def _check_ignored(request: Request, body: dict[str, Any], page_path: str, ua: str) -> str | None:
    if page_path.startswith("/admin") or page_path.startswith("/api/admin"):
        return "admin"
    if get_client_ip(request) in ("127.0.0.1", "::1", "localhost", "0.0.0.0"):
        return "localhost_ip"
    referrer = str(body.get("referrer") or request.headers.get("referer") or "")
    origin = str(request.headers.get("origin") or "")
    host = str(request.headers.get("host") or "")
    for check_val in (referrer, origin, host, page_path):
        low = check_val.lower()
        if any(tok in low for tok in ("localhost", "127.0.0.1", "0.0.0.0", ":3000", ":5173")):
            return "localhost_environment"
    if not ua or not str(ua).strip() or BOT_UA_RE.search(ua):
        return "bot"
    return None


@router.post(
    "/api/track",
    response_model=TrackEventResponse,
    response_model_exclude_none=True,
    dependencies=[Depends(rate_limit("analytics-track", 120, 60))],
)
async def track_web_event(request: Request, db: AsyncSession = Depends(get_db)):
    try:
        body = await request.json()
        if not isinstance(body, dict):
            return {"ok": False}
        raw_path = body.get("pagePath")
        page_path = (str(raw_path).strip() if raw_path not in (None, "") else "/") or "/"
        ua = get_user_agent(request)
        if ignored := _check_ignored(request, body, page_path, ua):
            return {"ok": True, "ignored": ignored}

        session_id = str(body.get("sessionId") or "unknown_session")[:64]
        event_type = str(body.get("eventType") or "pageview")[:64]
        device = detect_device(ua)
        duration_ms = _clamp_duration_ms(body.get("durationMs"))

        # Instant edge header geo extraction (0ms latency!)
        country = request.headers.get("cf-ipcountry") or ""
        city = request.headers.get("cf-ipcity") or ""

        await resolve_and_persist_event_attribution(
            db,
            body,
            session_id=session_id,
            event_type=event_type,
            page_path=page_path,
            ua=ua,
            device=device,
            country=country,
            city=city,
            duration_ms=duration_ms,
            feed_events=FEED_EVENTS,
            referer=request.headers.get("referer"),
        )

        return {"ok": True}
    except (SQLAlchemyError, ValueError, TypeError, KeyError, AttributeError, RuntimeError) as e:
        # Silently log error, never break public visitor session
        logger.error(f"{e}")
        return {"ok": False}
