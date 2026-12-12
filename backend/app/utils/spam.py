import math
import re
import time
from dataclasses import dataclass
from typing import Any

from app.core.logger import get_logger

logger = get_logger(__name__)

@dataclass
class SpamAttemptRecord:
    block_reason: str           # 'speed_trap' | 'turnstile' | 'invalid_phone' | 'spam_content' | 'bot_telemetry' | 'velocity_limit'
    block_detail: str           # detailed reason
    form_type: str              # 'contact' | 'estimate' | 'storm_promo'
    ip_address: str | None   = None
    user_agent: str | None   = None
    page_referer: str | None = None
    payload_snapshot: dict[str, Any] | None = None


# Common B2B spam, cold outreach, and bot solicitation phrase patterns
SPAM_PATTERNS = [
    # Virtual Assistant / Offshore Staffing outreach
    re.compile(r"\b(?:virtual\s+)?assistants?\b", re.IGNORECASE),
    re.compile(r"\b(?:trained|dedicated|offshore|part-time|full-time|hire\s+a)\s+va['’s]*\b", re.IGNORECASE),
    re.compile(r"\b(?:delegate\s+tasks?|replaces?\s+(?:the\s+)?workload)\b", re.IGNORECASE),
    re.compile(r"\b(?:hire\s+(?:a\s+)?va|offshore\s+team|remote\s+staff(?:ing)?)\b", re.IGNORECASE),
    re.compile(r"\b10-person\s+team\b", re.IGNORECASE),

    # Marketing, Lead Gen, and Sales Pipeline agency solicitations
    re.compile(r"\b(?:lead\s*gen(?:eration)?|sales\s*pipeline|appointment\s*setting)\b", re.IGNORECASE),
    re.compile(r"\b(?:crm\s*management|cold\s*outreach|(?:scale|grow)\s*your\s*business)\b", re.IGNORECASE),
    re.compile(r"\bopen\s+to\s+(?:discussion|hearing\s+more)\??\b", re.IGNORECASE),
    re.compile(r"\breply\s+(?:yes|stop|interested)\b", re.IGNORECASE),
    re.compile(r"\bopt\s*out\b", re.IGNORECASE),
    re.compile(r"\bzoom\s+call\b", re.IGNORECASE),

    # SEO, Backlinks, Guest Posts, Organic Traffic & Digital Marketing solicitations
    re.compile(r"\b(?:seo|backlinks?|guest\s*posts?|domain\s*authority|(?:search|organic|grow)\s*traffic)\b", re.IGNORECASE),
    re.compile(r"\b(?:audit\s+your\s+site|free\s+seo\s+review|page\s+1\s+on\s+google|drive\s+more\s+visitors)\b", re.IGNORECASE),
    re.compile(r"\b(?:easy\s+wins|quick\s+improvements)\s+(?:on|for)\s+your\s+(?:site|website)\b", re.IGNORECASE),
    re.compile(r"\b(?:without\s+spending\s+a\s+dime\s+on\s+ads|no\s+pitches\b|help\s+businesses\s+like\s+yours)\b", re.IGNORECASE),

    # PR / Podcast / YouTube Interview & Directory Listing bait
    re.compile(r"\b(?:interview\s+business\s+owners|youtube\s+channel|story\s+of\s+entrepreneurship)\b", re.IGNORECASE),
    re.compile(r"\b(?:visibility\s+through\s+search|ai\s+recommendations|take\s+control\s+of\s+your\s+listing)\b", re.IGNORECASE),

    # Custom AI & Bot pitches
    re.compile(r"\b(?:custom-built\s+ai|ai\s+system|mavis)\b", re.IGNORECASE),

    # Known bot boilerplate street addresses (Miami FL / Sheridan WY spammer defaults)
    re.compile(r"\b(?:100\s+se\s+2nd\s+st|(?:30\s+n\s+)?gould\s+st)\b", re.IGNORECASE),

    # Financial / Crypto / Links (including bare domains not preceded by @)
    re.compile(r"\b(?:crypto|bitcoin|forex|telegram\s*group)\b", re.IGNORECASE),
    re.compile(r"https?://|www\.[a-z0-9]|(?<![@\w.])(?:[a-z0-9-]{3,}\.)+(?:com|net|org|io|co|ai|biz|info|agency|xyz)\b(?!@)", re.IGNORECASE),
]

# Homeowner property listing & photo sharing URLs allowed in inquiry notes
ALLOWLISTED_URL_PATTERN = re.compile(
    r"(?:https?://|(?<![@\w.])www\.)(?:[\w-]+\.)*(?:zillow\.com|redfin\.com|realtor\.com|drive\.google\.com|photos\.google\.com|icloud\.com|dropbox\.com)(?::\d+)?(?=[/?#\s),;!?]|$|\.(?!\w))[^\s]*",
    re.IGNORECASE,
)

# Suspicious email domains & keyword fragments used in automated B2B solicitation
SPAM_EMAIL_DOMAIN_PATTERNS = [
    re.compile(r"@[a-z0-9._-]*(?:vettedvas|vasdirect|hirevas|teamva|remoteteam|growthagency|leadgen|coldemail|b2bleads|seoagency)[a-z0-9._-]*\.[a-z]{2,}", re.IGNORECASE),
    re.compile(r"@[a-z0-9._-]*(?:-vas|\.vas|vasdirect|virtualassist)[a-z0-9._-]*\.[a-z]{2,}", re.IGNORECASE),
]

MIN_FORM_FILL_TIME_MS = 1000  # 1.0 second minimum to read and fill form

_TEXT_PAYLOAD_KEYS = (
    "fullName",
    "name",
    "email",
    "phone",
    "address",
    "subject",
    "message",
    "notes",
)


def _parse_nonneg_int(val: Any) -> int | None:
    if isinstance(val, bool) or val is None:
        return None
    try:
        num = int(val)
    except (ValueError, TypeError):
        return None
    else:
        return num if num >= 0 else None


def score_interaction_telemetry(body: dict[str, Any]) -> tuple[bool, str]:
    """Block only unambiguous zero-interaction bot telemetry when text fields are populated."""
    telemetry = body.get("telemetry")
    if not isinstance(telemetry, dict):
        return False, ""

    ptr = _parse_nonneg_int(telemetry.get("trustedPointerEvents"))
    keys = _parse_nonneg_int(telemetry.get("trustedKeyEvents"))
    focus = _parse_nonneg_int(telemetry.get("focusTransitions"))
    if ptr is None or keys is None or focus is None:
        return False, ""

    has_text = any(str(body.get(k) or "").strip() for k in _TEXT_PAYLOAD_KEYS)
    if has_text and ptr == 0 and keys == 0 and focus == 0:
        return True, "zero_interaction_telemetry"

    return False, ""


def normalize_phone_e164(raw: str | None) -> str | None:
    """Normalize a 10-digit US/NANP phone string to +1XXXXXXXXXX, or None."""
    if not raw or not isinstance(raw, str):
        return None
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    if len(digits) != 10:
        return None
    return f"+1{digits}"

def _parse_finite_float(val: Any) -> float | None:
    """Parses a non-boolean value into a finite float, or returns None."""
    if isinstance(val, bool):
        return None
    try:
        num = float(val)
    except (ValueError, TypeError):
        return None
    return num if math.isfinite(num) else None

def check_speed_trap(body: dict[str, Any]) -> tuple[bool, str]:
    """
    Evaluates form fill duration.
    Uses client-measured formElapsedMs when provided, falling back to formStartedAt.
    Returns (is_bot, reason).
    """
    elapsed_ms = (
        body.get("formElapsedMs")
        if body.get("formElapsedMs") is not None
        else body.get("form_elapsed_ms")
    )
    if elapsed_ms is not None and elapsed_ms != "":
        duration_ms = _parse_finite_float(elapsed_ms)
        if duration_ms is None:
            return True, "speed_trap_invalid_timestamp"
    else:
        started_at = body.get("formStartedAt") or body.get("form_started_at")
        if not started_at:
            # Reject direct headless script POSTs that bypass the frontend form
            return True, "speed_trap_missing_timestamp"
        start_ts = _parse_finite_float(started_at)
        if start_ts is None:
            return True, "speed_trap_invalid_timestamp"
        if start_ts < 1e11:  # Timestamp in seconds
            start_ts *= 1000
        duration_ms = time.time() * 1000 - start_ts

    # Negative duration indicates client clock skew ahead of server; allow
    if 0 <= duration_ms < MIN_FORM_FILL_TIME_MS:
        return True, f"speed_trap_triggered_{duration_ms:.0f}ms"

    return False, ""

def check_spam_content(text_content: str | None) -> tuple[bool, str]:
    """
    Scans text message or subject for automated solicitation and link patterns.
    Returns (is_spam, reason).
    """
    if not text_content or not str(text_content).strip():
        return False, ""

    text = ALLOWLISTED_URL_PATTERN.sub(" ", str(text_content))
    for pattern in SPAM_PATTERNS:
        match = pattern.search(text)
        if match:
            return True, f"spam_phrase_matched_{match.group(0)}"

    return False, ""

def check_spam_email(email_address: str | None) -> tuple[bool, str]:
    """
    Scans email address domain for cold solicitation agencies or spam rings.
    Returns (is_spam, reason).
    """
    if not email_address or not str(email_address).strip():
        return False, ""

    email = str(email_address).strip().lower()
    for pattern in SPAM_EMAIL_DOMAIN_PATTERNS:
        match = pattern.search(email)
        if match:
            return True, f"spam_email_domain_{match.group(0)}"

    return False, ""
