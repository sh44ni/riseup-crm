"""UTM & multi-touch funnel attribution extraction, classification, and reporting."""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from typing import Any, Literal
from urllib.parse import parse_qs, urlparse

from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analytics import AnalyticsEvent
from app.models.client import Lead

CANONICAL_CHANNELS: tuple[str, ...] = (
    "google_business_profile", "google_ads", "directories_trust", "paid_social",
    "organic_social", "offline_qr_email", "google_organic", "direct_referral",
)
_GBP_CAMPS = {"gbp_oceanside", "gbp_san_diego", "gbp_services", "gbp_products"}
_DIR_SOURCES = {"apple_maps", "bing_places", "yelp", "owens_corning", "chamber"}
_DIR_CAMPS = {"apple_maps", "bing_places", "yelp_profile", "oc_preferred", "chamber_directory"}
_PAID_SOCIAL_MEDIA = {"paid_social", "cpc_social"}
_SOCIAL_SRCS = {"instagram", "facebook", "nextdoor"}
_SOCIAL_CAMPS = {"ig_bio", "fb_profile", "nd_profile"}
_OFFLINE_MEDIA = {"qr", "print", "email_signature", "truck_wrap", "yard_sign"}
_G_CID_TYPES = {"gclid", "gbraid", "wbraid", "google", "google_ads"}
_FB_CID_TYPES = {"fbclid", "fb", "facebook", "meta"}
_FB_CID_PREFIXES = ("fbclid", "fb.", "iwar", "iwzx", "pazx")
_MS_CID_TYPES = {"msclkid", "ms", "bing", "microsoft"}
_CID_KEYS = ("gclid", "gbraid", "wbraid", "fbclid", "msclkid")
_MS_HEX_RE = re.compile(r"^[0-9a-f]{32}$", re.IGNORECASE)
_GOOGLE_HOST_RE = re.compile(r"^(?:[a-z0-9-]+\.)*google\.[a-z.]{2,}$", re.IGNORECASE)
_SOCIAL_HOSTS = ("facebook.com", "fb.com", "instagram.com", "nextdoor.com")
_SESS_SQL = (
    "SELECT DISTINCT ON (session_id) session_id, utm_source, utm_medium, utm_campaign, click_id, "
    "landing_page, referrer FROM analytics_events WHERE created_at >= :dt AND (page_path NOT LIKE "
    "'/admin%' OR page_path IS NULL) AND page_path NOT ILIKE '%localhost%' AND page_path NOT "
    "ILIKE '%127.0.0.1%' ORDER BY session_id, (CASE WHEN utm_source IS NOT NULL OR utm_medium IS "
    "NOT NULL OR utm_campaign IS NOT NULL OR click_id IS NOT NULL THEN 0 ELSE 1 END), "
)


@dataclass(frozen=True)
class AttributionFields:
    visitor_id: str | None = None
    session_id: str | None = None
    utm_source: str | None = None
    utm_medium: str | None = None
    utm_campaign: str | None = None
    utm_content: str | None = None
    utm_term: str | None = None
    click_id: str | None = None
    click_id_type: str | None = None
    first_touch_source: str | None = None
    first_touch_campaign: str | None = None
    landing_page: str | None = None
    referrer: str | None = None
    attributed_channel: str = "direct_referral"


class AttributionFunnelTotals(BaseModel):
    sessions: int
    leads: int
    wonJobs: int
    revenue: float


class AttributionChannelRow(AttributionFunnelTotals):
    channel: str
    conversionRatePct: float
    winRatePct: float


class AttributionCampaignRow(AttributionFunnelTotals):
    campaign: str
    channel: str


class AttributionFunnelResponse(BaseModel):
    days: int
    touch: Literal["last", "first"]
    channels: list[AttributionChannelRow]
    topCampaigns: list[AttributionCampaignRow]
    totals: AttributionFunnelTotals


def _clean_str(val: Any, max_len: int) -> str | None:
    if val is None or isinstance(val, (bool, dict, list)):
        return None
    return s[:max_len] if (s := str(val).strip()) else None


def _pick(srcs: tuple[dict[str, Any], ...], keys: tuple[str, ...], max_len: int) -> str | None:
    for src in srcs:
        for key in keys:
            if (val := _clean_str(src.get(key), max_len)) is not None:
                return val
    return None


def _extract_host(referrer: str | None) -> str:
    raw = (referrer or "").strip()
    if not raw or raw.startswith("/"):
        return ""
    return (urlparse(raw if "://" in raw or raw.startswith("//") else f"https://{raw}").hostname or "").lower()  # noqa: E501


def _click_from_landing(cid: str | None, lp: str | None, ctype: str | None = None) -> tuple[str | None, str | None]:  # noqa: E501
    if lp and "?" in lp:
        qs = parse_qs(urlparse(lp).query)
        for k in _CID_KEYS:
            if qs.get(k) and (val := _clean_str(qs[k][0], 128)) and (not cid or (not ctype and val == cid)):  # noqa: E501
                return val, k
    return cid, ctype


def _extract_click_id(srcs: tuple[dict[str, Any], ...], lp: str | None) -> tuple[str | None, str | None]:  # noqa: E501
    cid, ctype = _pick(srcs, ("clickId", "click_id"), 128), _pick(srcs, ("clickIdType", "click_id_type"), 32)  # noqa: E501
    if not cid:
        for k in _CID_KEYS:
            if val := _pick(srcs, (k,), 128):
                return val, k
    return _click_from_landing(cid, lp, ctype)


def classify_attribution_channel(  # noqa: PLR0913, PLR0917
    utm_source: str | None = None, utm_medium: str | None = None, utm_campaign: str | None = None,
    click_id: str | None = None, click_id_type: str | None = None,
    referrer: str | None = None, referrer_host: str | None = None,
) -> str:
    """Classify traffic/lead attribution into one of 8 canonical channels by strict precedence."""
    src, med, camp, cid, ctype = ((v or "").strip().lower() for v in (
        utm_source, utm_medium, utm_campaign, click_id, click_id_type,
    ))
    host = (referrer_host or _extract_host(referrer)).strip().lower()
    fb_cid = ctype in _FB_CID_TYPES or cid.startswith(_FB_CID_PREFIXES)
    ms_cid = ctype in _MS_CID_TYPES or cid.startswith("msclkid") or bool(_MS_HEX_RE.match(cid))
    non_g = fb_cid or ms_cid or host.endswith((*_SOCIAL_HOSTS, "bing.com")) or src in {*_SOCIAL_SRCS, "bing", "microsoft"}  # noqa: E501
    g_cid = ctype in _G_CID_TYPES or cid.startswith(("gclid", "gbraid", "wbraid")) or (
        bool(cid) and not non_g and src in {"", "google", "adwords"}
        and med not in _PAID_SOCIAL_MEDIA | _OFFLINE_MEDIA
        and camp not in _DIR_CAMPS | _SOCIAL_CAMPS | {"paid_social", "email_signature"}
    )
    ch = "direct_referral"
    if camp.startswith("gbp") or (src == "google" and med == "organic" and camp in _GBP_CAMPS):
        ch = "google_business_profile"
    elif g_cid or ((src in {"google", "adwords"} or (not src and not non_g)) and med in {"cpc", "ppc", "paid_search"}):  # noqa: E501
        ch = "google_ads"
    elif src in _DIR_SOURCES or camp in _DIR_CAMPS or ms_cid or src in {"bing", "microsoft"}:
        ch = "directories_trust"
    elif fb_cid or med in _PAID_SOCIAL_MEDIA or camp == "paid_social":
        ch = "paid_social"
    elif src in _SOCIAL_SRCS or camp in _SOCIAL_CAMPS or host.endswith(_SOCIAL_HOSTS):
        ch = "organic_social"
    elif med in _OFFLINE_MEDIA or camp == "email_signature" or "qr" in camp:
        ch = "offline_qr_email"
    elif src == "google" or bool(_GOOGLE_HOST_RE.match(host)):
        ch = "google_organic"
    return ch


def extract_attribution_fields(body: dict[str, Any], *, referer: str | None = None) -> AttributionFields:  # noqa: E501
    """Safely extract and truncate flat or nested attribution fields from a public payload."""
    attr = body.get("attribution") if isinstance(body.get("attribution"), dict) else {}
    first = attr.get("firstTouch") if isinstance(attr.get("firstTouch"), dict) else {}
    last = attr.get("lastTouch") if isinstance(attr.get("lastTouch"), dict) else {}
    ls, fs, ids = (last, body, attr, first), (first, body, attr), (body, attr, last, first)
    usrc, umed, ucamp = (_pick(ls, k, 128) for k in (("utmSource", "utm_source"), ("utmMedium", "utm_medium"), ("utmCampaign", "utm_campaign")))  # noqa: E501
    lp = _pick(ls, ("landingPage", "landing_page"), 512)
    cid, ctype = _extract_click_id(ls, lp)
    ref = _pick(ls, ("referrer", "referer"), 512) or _clean_str(referer, 512)
    f_src = _pick((body, attr), ("firstTouchSource", "first_touch_source"), 128) or _pick(fs, ("utmSource", "utm_source"), 128) or usrc  # noqa: E501
    f_camp = _pick((body, attr), ("firstTouchCampaign", "first_touch_campaign"), 128) or _pick(fs, ("utmCampaign", "utm_campaign"), 128) or ucamp  # noqa: E501
    return AttributionFields(
        visitor_id=_pick(ids, ("visitorId", "visitor_id"), 64),
        session_id=_pick(ids, ("sessionId", "session_id"), 64),
        utm_source=usrc, utm_medium=umed, utm_campaign=ucamp,
        utm_content=_pick(ls, ("utmContent", "utm_content"), 128),
        utm_term=_pick(ls, ("utmTerm", "utm_term"), 128), click_id=cid, click_id_type=ctype,
        landing_page=lp, referrer=ref, first_touch_source=f_src, first_touch_campaign=f_camp,
        attributed_channel=classify_attribution_channel(usrc, umed, ucamp, cid, ctype, ref),
    )


async def resolve_and_persist_event_attribution(  # noqa: PLR0913
    db: AsyncSession, body: dict[str, Any], *, session_id: str, event_type: str, page_path: str,
    ua: str, device: str, country: str, city: str, duration_ms: int | None,
    feed_events: set[str], referer: str | None = None,
) -> AttributionFields:
    """Persist analytics, call, and feed events with truncated UTM/click/landing attribution."""
    f = extract_attribution_fields(body, referer=referer)
    scroll = int(body["scrollPct"]) if body.get("scrollPct") is not None else None
    xp, yp = (float(body[k]) if body.get(k) is not None else None for k in ("xPct", "yPct"))
    el, lbl = body.get("element"), body.get("label")
    c = {"sid": session_id, "p": page_path, "dev": device, "c": country, "city": city}
    if event_type == "call":
        await db.execute(text("INSERT INTO call_events (session_id,page_path,device_type,country,city,created_at) VALUES (:sid,:p,:dev,:c,:city,NOW())"), c)  # noqa: E501
    db.add(AnalyticsEvent(
        session_id=session_id, event_type=event_type, page_path=page_path, element=el, label=lbl,
        x_pct=xp, y_pct=yp, scroll_pct=scroll, referrer=f.referrer, user_agent=ua, device_type=device,  # noqa: E501
        country=country, city=city, utm_source=f.utm_source, utm_medium=f.utm_medium,
        utm_campaign=f.utm_campaign, utm_content=f.utm_content, utm_term=f.utm_term,
        click_id=f.click_id, landing_page=f.landing_page, duration_ms=duration_ms,
    ))
    await db.flush()
    if event_type in feed_events:
        await db.execute(text(
            "INSERT INTO activity_log (session_id,event_type,page_path,label,element,device_type,"
            "country,city,scroll_pct,duration_ms,utm_source,utm_medium,utm_campaign,created_at) "
            "VALUES (:sid,:et,:p,:lbl,:el,:dev,:c,:city,:scr,:dur,:usrc,:umed,:ucamp,NOW())"
        ), {**c, "et": event_type, "el": el, "lbl": lbl or el, "scr": scroll, "dur": duration_ms,
            "usrc": f.utm_source, "umed": f.utm_medium, "ucamp": f.utm_campaign})
    return f


def _merge_history(d: dict[str, Any], evs: list[Any]) -> None:
    tagged = [ev for ev in evs if any((ev.utm_source, ev.utm_medium, ev.utm_campaign, ev.click_id))]
    e, et, lt = evs[0], (tagged[0] if tagged else evs[0]), (tagged[-1] if tagged else evs[-1])
    for k in ("utm_source", "utm_medium", "utm_campaign", "click_id", "utm_content", "utm_term"):
        d[k] = d[k] or _clean_str(getattr(lt, k), 128)
    lp = d["landing_page"] or _clean_str(e.landing_page or lt.landing_page, 512)
    d["landing_page"] = lp
    d["click_id"], d["click_id_type"] = _click_from_landing(d["click_id"], lp, d["click_id_type"])
    d["referrer"] = d["referrer"] or _clean_str(e.referrer or lt.referrer, 512)
    for dk, ek in (("first_touch_source", "utm_source"), ("first_touch_campaign", "utm_campaign")):
        d[dk] = d[dk] or _clean_str(getattr(et, ek), 128) or d[ek]


async def attach_lead_attribution(
    db: AsyncSession, lead_id: int, body: dict[str, Any], *, referer: str | None = None,
) -> AttributionFields:
    """Attach attribution to a lead, falling back to 30-day analytics_events by session/visitor."""
    d = asdict(extract_attribution_fields(body, referer=referer))
    sids = [s for s in (d["session_id"], d["visitor_id"]) if s]
    if sids and not any(d[k] for k in ("utm_source", "utm_medium", "utm_campaign", "click_id")):
        evs = (await db.execute(text(
            "SELECT utm_source, utm_medium, utm_campaign, utm_content, utm_term, click_id, "
            "landing_page, referrer FROM analytics_events WHERE session_id = ANY(:sids) AND "
            "created_at >= :dt AND (utm_source IS NOT NULL OR utm_medium IS NOT NULL OR "
            "utm_campaign IS NOT NULL OR click_id IS NOT NULL OR referrer IS NOT NULL OR "
            "landing_page IS NOT NULL) ORDER BY created_at ASC, id ASC"
        ), {"sids": sids, "dt": datetime.now(UTC) - timedelta(days=30)})).fetchall()
        if evs:
            _merge_history(d, evs)
    d["attributed_channel"] = classify_attribution_channel(
        d["utm_source"], d["utm_medium"], d["utm_campaign"], d["click_id"], d["click_id_type"], d["referrer"],  # noqa: E501
    )
    if lead := await db.get(Lead, lead_id):
        for k in ("visitor_id", "session_id", "utm_source", "utm_medium", "utm_campaign",
                  "utm_content", "utm_term", "first_touch_source", "first_touch_campaign", "landing_page"):  # noqa: E501
            if d[k] is not None and (k not in {"first_touch_source", "first_touch_campaign", "landing_page"} or getattr(lead, k) is None):  # noqa: E501
                setattr(lead, k, d[k])
        if lead.attributed_channel is None or d["attributed_channel"] != "direct_referral":
            lead.attributed_channel = d["attributed_channel"]
        await db.flush()
    return AttributionFields(**d)


def _lead_ch_camp(row: Any, touch: Literal["last", "first"]) -> tuple[str, str | None]:
    if touch == "first" and (row.first_touch_source or row.first_touch_campaign):
        same = row.first_touch_source == row.utm_source and row.first_touch_campaign == row.utm_campaign  # noqa: E501
        ch = row.attributed_channel if same and row.attributed_channel in CANONICAL_CHANNELS else (
            classify_attribution_channel(row.first_touch_source, row.utm_medium if same else None, row.first_touch_campaign)  # noqa: E501
        )
        return ch, row.first_touch_campaign
    ch = row.attributed_channel if row.attributed_channel in CANONICAL_CHANNELS else (
        classify_attribution_channel(row.utm_source, row.utm_medium, row.utm_campaign)
    )
    return ch, row.utm_campaign


async def get_attribution_funnel(
    db: AsyncSession, *, days: int = 30, touch: Literal["last", "first"] = "last",
) -> AttributionFunnelResponse:
    """Aggregate sessions -> leads -> won jobs -> revenue across the 8 canonical channels."""
    since_dt = datetime.now(UTC) - timedelta(days=days)
    ch_stats: dict[str, list[float]] = {ch: [0, 0, 0, 0.0] for ch in CANONICAL_CHANNELS}
    camp_stats: dict[tuple[str, str], list[float]] = defaultdict(lambda: [0, 0, 0, 0.0])
    sess_q = text(_SESS_SQL + ("created_at ASC, id ASC" if touch == "first" else "created_at DESC, id DESC"))  # noqa: E501, S608
    for r in (await db.execute(sess_q, {"dt": since_dt})).fetchall():
        cid, ctype = _click_from_landing(r.click_id, r.landing_page)
        ch = classify_attribution_channel(r.utm_source, r.utm_medium, r.utm_campaign, cid, ctype, r.referrer)  # noqa: E501
        ch_stats[ch][0] += 1
        if r.utm_campaign:
            camp_stats[(str(r.utm_campaign), ch)][0] += 1
    lead_q = text(
        "SELECT l.status, l.estimated_value, l.utm_source, l.utm_medium, l.utm_campaign, "
        "l.first_touch_source, l.first_touch_campaign, l.attributed_channel, COALESCE(j.cnt, 0) "
        "AS job_count, COALESCE(j.rev, 0) AS job_revenue FROM leads l LEFT JOIN (SELECT lead_id, "
        "COUNT(*) AS cnt, COALESCE(SUM(contract_value), 0) AS rev FROM jobs WHERE lead_id IS NOT "
        "NULL AND COALESCE(status, '') != 'cancelled' AND lead_id IN (SELECT id FROM leads WHERE "
        "created_at >= :dt) GROUP BY lead_id) j ON j.lead_id = l.id WHERE l.created_at >= :dt"
    )
    for r in (await db.execute(lead_q, {"dt": since_dt})).fetchall():
        ch, camp = _lead_ch_camp(r, touch)
        won = int(r.job_count) if r.job_count else (1 if r.status == "won" else 0)
        rev = float(r.job_revenue) if r.job_count else (float(r.estimated_value or 0) if r.status == "won" else 0.0)  # noqa: E501
        for tgt in (ch_stats[ch], camp_stats[(str(camp), ch)] if camp else None):
            if tgt is not None:
                tgt[1], tgt[2], tgt[3] = tgt[1] + 1, tgt[2] + won, tgt[3] + rev
    ch_rows = sorted((AttributionChannelRow(
        channel=ch, sessions=int(s[0]), leads=int(s[1]), wonJobs=int(s[2]), revenue=round(s[3], 2),
        conversionRatePct=round((s[1] / s[0]) * 100, 1) if s[0] else 0.0,
        winRatePct=round((s[2] / s[1]) * 100, 1) if s[1] else 0.0,
    ) for ch, s in ch_stats.items()), key=lambda r: (-r.leads, -r.sessions, -r.wonJobs, CANONICAL_CHANNELS.index(r.channel)))  # noqa: E501
    top_camps = sorted((AttributionCampaignRow(
        campaign=c, channel=ch, sessions=int(v[0]), leads=int(v[1]), wonJobs=int(v[2]), revenue=round(v[3], 2),  # noqa: E501
    ) for (c, ch), v in camp_stats.items()), key=lambda r: (-r.leads, -r.sessions, -r.revenue, r.campaign))[:20]  # noqa: E501
    return AttributionFunnelResponse(
        days=days, touch=touch, channels=ch_rows, topCampaigns=top_camps,
        totals=AttributionFunnelTotals(
            sessions=sum(r.sessions for r in ch_rows), leads=sum(r.leads for r in ch_rows),
            wonJobs=sum(r.wonJobs for r in ch_rows), revenue=round(sum(r.revenue for r in ch_rows), 2),  # noqa: E501
        ),
    )
