"""Deterministic pre-AI bot signals and unambiguous spam rules for lead screening."""

import re
from typing import Any

from app.services.lead_classifier import Decision
from app.utils.spam import score_interaction_telemetry

RULES_MODEL = "screening-rules-v2"
HONEYPOT_FIELDS = ("website", "business_fax", "company_website")
UNASSIGNED_NANP_NPAS = frozenset({"244", "387", "555", "933", "950", "958", "959", "976"})

_MIN_TOKEN_LEN = 6
_MIN_LETTERS = 4
_MIN_MIXED_LEN = 8
_MIN_CASE_TRANSITIONS = 4
_MIN_CONS_TOKEN_LEN = 12
_MIN_CONS_STREAK = 6
_NANP_COUNTRY_LEN = 11
_NANP_LOCAL_LEN = 10
_MAX_GMAIL_DOTS = 4

_ROOFING_CONTEXT_RE = re.compile(
    r"\b(?:roof(?:ing|s)?|shingle|tile|leak(?:ing|s)?|gutter|flashing|fascia|soffit|"
    r"skylight|flat\s+roof|solar|stucco|repair|replace(?:ment)?|reroof|re-roof|"
    r"inspect(?:ion)?|estimate|quote|construction|remodel|patio|siding|attic|vent|"
    r"eave|valley|ridge|tar|underlayment|chimney|cricket|downspout)\b",
    re.IGNORECASE,
)
_FAKE_DOC_LURE_RE = re.compile(
    r"(?:adobe\s+acrobat\s+link|acrobat\.adobe|docusign|onedrive|sharepoint|"
    r"shared\s+(?:a\s+)?(?:detailed\s+)?document|outlining\s+our\s+specific\s+requirements)",
    re.IGNORECASE,
)
_VOWELS = frozenset("aeiouyAEIOUY")


def _letter_stats(letters: list[str]) -> tuple[int, int]:
    max_cons = 0
    cur_cons = 0
    vowels = 0
    for ch in letters:
        if ch in _VOWELS:
            vowels += 1
            cur_cons = 0
        else:
            cur_cons += 1
            max_cons = max(max_cons, cur_cons)
    return vowels, max_cons


def is_random_token(text: str | None) -> bool:
    """Detect single whitespace-free bot fuzzing tokens like KGemhRJddVcOwbGS."""
    s = (text or "").strip()
    lower = s.lower()
    invalid_shape = (
        len(s) < _MIN_TOKEN_LEN
        or any(ch.isspace() for ch in s)
        or "@" in s
        or "://" in s
        or lower.startswith("www.")
    )
    if invalid_shape:
        return False
    letters = [ch for ch in s if ch.isascii() and ch.isalpha()]
    if len(letters) < _MIN_LETTERS:
        return False

    transitions = sum(
        1
        for a, b in zip(s, s[1:], strict=False)
        if a.isascii()
        and b.isascii()
        and a.isalpha()
        and b.isalpha()
        and a.islower() != b.islower()
    )
    if len(s) >= _MIN_MIXED_LEN and transitions >= _MIN_CASE_TRANSITIONS:
        return True

    vowels, max_cons = _letter_stats(letters)
    return vowels == 0 or (len(s) >= _MIN_CONS_TOKEN_LEN and max_cons >= _MIN_CONS_STREAK)


def _reserved_area_code(phone: str | None) -> bool:
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) == _NANP_COUNTRY_LEN and digits.startswith("1"):
        digits = digits[1:]
    if len(digits) != _NANP_LOCAL_LEN:
        return False
    npa = digits[:3]
    nxx = digits[3:6]
    if npa[0] in ("0", "1") or npa[1:] == "11" or npa[1] == "9":
        return True
    if npa.startswith(("37", "96")) or npa in UNASSIGNED_NANP_NPAS:
        return True
    return nxx[0] in ("0", "1") or nxx in ("555", "911")


def _dot_stuffed_gmail(email: str | None) -> bool:
    raw = (email or "").strip().lower()
    if "@" not in raw:
        return False
    local, domain = raw.split("@", 1)
    if domain not in ("gmail.com", "googlemail.com"):
        return False
    base = local.split("+", 1)[0]
    return ".." in base or base.count(".") >= _MAX_GMAIL_DOTS


def extract_signals(body: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
    """Compute bounded spam/quality signals from raw request + normalized payload."""
    message = str(payload.get("message") or payload.get("notes") or "").strip()
    subject = str(payload.get("subject") or "").strip()
    name = str(payload.get("fullName") or "").strip()
    address = str(payload.get("address") or "").strip()
    combined_text = " ".join(part for part in (subject, message) if part).strip()

    honeypot_hit = any(
        isinstance(body.get(field), str) and bool(body.get(field, "").strip())
        for field in HONEYPOT_FIELDS
    )
    zero_interaction, _ = score_interaction_telemetry(body)
    has_roofing = bool(_ROOFING_CONTEXT_RE.search(combined_text))
    has_doc_lure = bool(
        combined_text and _FAKE_DOC_LURE_RE.search(combined_text) and not has_roofing
    )

    return {
        "honeypotHit": honeypot_hit,
        "zeroInteraction": zero_interaction,
        "randomMessage": is_random_token(message),
        "randomName": is_random_token(name),
        "randomAddress": is_random_token(address),
        "reservedAreaCode": _reserved_area_code(payload.get("phone")),
        "dotStuffedGmail": _dot_stuffed_gmail(payload.get("email")),
        "fakeDocLure": has_doc_lure,
        "hasRoofingContext": has_roofing,
        "hasPhone": bool(str(payload.get("phone") or "").strip()),
        "hasEmail": bool(str(payload.get("email") or "").strip()),
        "hasMessage": bool(message),
    }


def deterministic_decision(payload: dict[str, Any], context: dict[str, Any]) -> Decision | None:
    """Return an immediate Decision for unmistakable automated bots or fake-RFP lures."""
    raw_signals = context.get("signals")
    signals = raw_signals if isinstance(raw_signals, dict) else extract_signals(payload, payload)

    if signals.get("honeypotHit"):
        return Decision(
            route="spam",
            reason_code="irrelevant_junk",
            reason="Automated form submission triggered a hidden honeypot field.",
        )
    if signals.get("zeroInteraction"):
        return Decision(
            route="spam",
            reason_code="irrelevant_junk",
            reason="Automated zero-interaction form submission.",
        )
    if signals.get("fakeDocLure"):
        return Decision(
            route="spam",
            reason_code="unsolicited_sales",
            reason=(
                "Unsolicited external document-link lure with no roofing or construction request."
            ),
        )
    if signals.get("randomMessage"):
        return Decision(
            route="spam",
            reason_code="irrelevant_junk",
            reason="Automated random-token message with no roofing or construction request.",
        )
    if (
        (signals.get("reservedAreaCode") or signals.get("dotStuffedGmail"))
        and (
            signals.get("randomName")
            or signals.get("randomAddress")
            or not signals.get("hasMessage")
        )
        and not signals.get("hasRoofingContext")
    ):
        return Decision(
            route="spam",
            reason_code="irrelevant_junk",
            reason="Automated bot submission with invalid contact signals and no roofing request.",
        )
    return None
