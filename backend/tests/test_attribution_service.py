"""Tests for WP-2 UTM & multi-touch funnel attribution service and endpoints."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import text

from app.main import app
from app.services.attribution_service import (
    CANONICAL_CHANNELS,
    AttributionFunnelResponse,
    attach_lead_attribution,
    classify_attribution_channel,
    extract_attribution_fields,
    get_attribution_funnel,
)
from tests.factories import make_job, make_lead

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)


@pytest.mark.parametrize(
    ("kwargs", "expected"),
    [
        # 1. Google Business Profile
        (
            {"utm_source": "google", "utm_medium": "organic", "utm_campaign": "gbp_oceanside"},
            "google_business_profile",
        ),
        ({"utm_campaign": "GBP_San_Diego"}, "google_business_profile"),
        (
            {"utm_source": "google", "utm_medium": "organic", "utm_campaign": "gbp_services"},
            "google_business_profile",
        ),
        (
            {"utm_source": "google", "utm_medium": "organic", "utm_campaign": "gbp_products"},
            "google_business_profile",
        ),
        # 2. Google Ads
        ({"click_id": "gclid_abc123"}, "google_ads"),
        ({"click_id": "gbraid_xyz"}, "google_ads"),
        ({"click_id": "wbraid_xyz"}, "google_ads"),
        ({"click_id": "Cj0KCQiA123", "click_id_type": "gclid"}, "google_ads"),
        ({"click_id": "Cj0KCQiA123"}, "google_ads"),
        ({"utm_source": "google", "utm_medium": "cpc", "utm_campaign": "cpc"}, "google_ads"),
        ({"utm_source": "adwords", "utm_medium": "paid_search"}, "google_ads"),
        ({"utm_medium": "cpc"}, "google_ads"),
        # 3. Directories & Trust Profiles
        ({"utm_source": "apple_maps"}, "directories_trust"),
        ({"utm_campaign": "apple_maps"}, "directories_trust"),
        ({"utm_source": "bing_places"}, "directories_trust"),
        ({"utm_campaign": "bing_places"}, "directories_trust"),
        ({"utm_source": "yelp"}, "directories_trust"),
        ({"utm_campaign": "yelp_profile"}, "directories_trust"),
        ({"utm_source": "owens_corning"}, "directories_trust"),
        ({"utm_campaign": "oc_preferred"}, "directories_trust"),
        ({"utm_source": "chamber"}, "directories_trust"),
        ({"utm_campaign": "chamber_directory"}, "directories_trust"),
        # 4. Paid Social (precedence over organic_social)
        ({"click_id": "fb.1.1700000.999"}, "paid_social"),
        ({"click_id": "IwAR0abc", "click_id_type": "fbclid"}, "paid_social"),
        ({"click_id": "IwAR0xyz123"}, "paid_social"),
        ({"click_id": "IwZXh0bgNhZW0CMTAAAR123"}, "paid_social"),
        ({"click_id": "PAZXh0bgNhZW0BMQAAAR123"}, "paid_social"),
        ({"utm_source": "facebook", "utm_medium": "paid_social"}, "paid_social"),
        ({"utm_source": "instagram", "utm_medium": "cpc_social"}, "paid_social"),
        ({"utm_source": "facebook", "utm_campaign": "paid_social"}, "paid_social"),
        ({"utm_campaign": "paid_social"}, "paid_social"),
        # 2b/3b. Real msclkid (32-char hex) must NOT fall into google_ads
        ({"click_id": "0f1e2d3c4b5a69788796a5b4c3d2e1f0"}, "directories_trust"),
        (
            {"click_id": "0f1e2d3c4b5a69788796a5b4c3d2e1f0", "utm_medium": "cpc"},
            "directories_trust",
        ),
        # 5. Organic Social
        ({"utm_source": "instagram", "utm_campaign": "ig_bio"}, "organic_social"),
        ({"utm_source": "facebook", "utm_campaign": "fb_profile"}, "organic_social"),
        ({"utm_source": "nextdoor", "utm_campaign": "nd_profile"}, "organic_social"),
        ({"utm_campaign": "ig_bio"}, "organic_social"),
        ({"utm_campaign": "fb_profile"}, "organic_social"),
        ({"utm_campaign": "nd_profile"}, "organic_social"),
        # 6. Offline / QR / Email Signature
        ({"utm_medium": "qr", "utm_campaign": "qr_truck"}, "offline_qr_email"),
        ({"utm_campaign": "qr_yard_sign"}, "offline_qr_email"),
        ({"utm_medium": "print"}, "offline_qr_email"),
        ({"utm_medium": "truck_wrap"}, "offline_qr_email"),
        ({"utm_medium": "yard_sign"}, "offline_qr_email"),
        ({"utm_medium": "email_signature"}, "offline_qr_email"),
        ({"utm_campaign": "email_signature"}, "offline_qr_email"),
        # 7. Google Organic
        ({"utm_source": "google"}, "google_organic"),
        ({"referrer": "https://www.google.com/search?q=oceanside+roofer"}, "google_organic"),
        ({"referrer_host": "google.co.uk"}, "google_organic"),
        # 8. Direct / Referral fallback
        ({}, "direct_referral"),
        ({"referrer": "https://www.example.com/blog"}, "direct_referral"),
    ],
)
def test_classify_attribution_channel_all_branches_and_13_utm_tags(kwargs, expected):
    assert classify_attribution_channel(**kwargs) == expected
    assert expected in CANONICAL_CHANNELS


@pytest.mark.parametrize(
    ("payload", "expected_channel", "expected_cid"),
    [
        (
            {"clickId": "IwAR0xyz123", "landingPage": "/?fbclid=IwAR0xyz123"},
            "paid_social",
            "IwAR0xyz123",
        ),
        (
            {"landingPage": "/roof-repair?fbclid=IwAR0lpOnly"},
            "paid_social",
            "IwAR0lpOnly",
        ),
        (
            {
                "clickId": "0f1e2d3c4b5a69788796a5b4c3d2e1f0",
                "landingPage": "/?msclkid=0f1e2d3c4b5a69788796a5b4c3d2e1f0",
            },
            "directories_trust",
            "0f1e2d3c4b5a69788796a5b4c3d2e1f0",
        ),
        (
            {"landingPage": "/?msclkid=11223344556677889900aabbccddeeff"},
            "directories_trust",
            "11223344556677889900aabbccddeeff",
        ),
    ],
)
def test_extract_real_fbclid_and_msclkid_with_and_without_landing_page(
    payload, expected_channel, expected_cid,
):
    fields = extract_attribution_fields(payload)
    assert fields.click_id == expected_cid
    assert fields.attributed_channel == expected_channel


def test_extract_attribution_fields_truncation_and_nested_payload():
    long_150 = "a" * 150
    long_600 = "https://riseuproofing.com/" + ("p" * 600)
    fields = extract_attribution_fields(
        {
            "attribution": {
                "visitorId": "v" * 80,
                "sessionId": "s" * 80,
                "firstTouch": {
                    "utmSource": "instagram",
                    "utmCampaign": "ig_bio",
                    "landingPage": "/first",
                },
                "lastTouch": {
                    "utmSource": "google",
                    "utmMedium": "cpc",
                    "utmCampaign": long_150,
                    "utmContent": long_150,
                    "utmTerm": long_150,
                    "gclid": "gclid_" + long_150,
                    "landingPage": long_600,
                },
            }
        }
    )

    assert len(fields.visitor_id) == 64
    assert len(fields.session_id) == 64
    assert len(fields.utm_campaign) == 128
    assert len(fields.utm_content) == 128
    assert len(fields.utm_term) == 128
    assert len(fields.click_id) == 128
    assert len(fields.landing_page) == 512
    assert fields.first_touch_source == "instagram"
    assert fields.first_touch_campaign == "ig_bio"
    assert fields.attributed_channel == "google_ads"


@pytest.mark.asyncio
async def test_track_persists_new_attribution_columns_and_response_model(client, db):
    sid = f"attr-{uuid.uuid4().hex[:12]}"
    res = await client.post(
        "/api/track",
        headers={"cf-connecting-ip": "203.0.113.50", "user-agent": BROWSER_UA},
        json={
            "sessionId": sid,
            "eventType": "pageview",
            "pagePath": "/services/roof-repair",
            "utmSource": "google",
            "utmMedium": "cpc",
            "utmCampaign": "north_county_ads",
            "utmContent": "ad_variant_b",
            "utmTerm": "roof repair oceanside",
            "gclid": "Cj0KCQiA_track_123",
            "landingPage": "/services/roof-repair?utm_source=google&gclid=Cj0KCQiA_track_123",
        },
    )
    assert res.status_code == 200
    assert res.json() == {"ok": True}

    row = (
        await db.execute(
            text(
                "SELECT utm_source, utm_medium, utm_campaign, utm_content, utm_term, "
                "click_id, landing_page FROM analytics_events WHERE session_id = :sid"
            ),
            {"sid": sid},
        )
    ).one()
    assert row.utm_source == "google"
    assert row.utm_medium == "cpc"
    assert row.utm_campaign == "north_county_ads"
    assert row.utm_content == "ad_variant_b"
    assert row.utm_term == "roof repair oceanside"
    assert row.click_id == "Cj0KCQiA_track_123"
    assert row.landing_page.startswith("/services/roof-repair")


@pytest.mark.asyncio
async def test_attach_lead_attribution_30_day_fallback_and_cutoff(db):
    sid = f"sess-{uuid.uuid4().hex[:10]}"
    vid = f"vis-{uuid.uuid4().hex[:10]}"

    # Old event (> 30 days) must be ignored
    await db.execute(
        text(
            "INSERT INTO analytics_events (session_id, event_type, page_path, utm_source, "
            "utm_medium, utm_campaign, created_at) "
            "VALUES (:sid, 'pageview', '/', 'yelp', 'referral', 'yelp_profile', :ts)"
        ),
        {"sid": sid, "ts": datetime.now(UTC) - timedelta(days=45)},
    )
    # Recent event within 30 days
    await db.execute(
        text(
            "INSERT INTO analytics_events (session_id, event_type, page_path, utm_source, "
            "utm_medium, utm_campaign, utm_content, click_id, landing_page, created_at) "
            "VALUES (:sid, 'pageview', '/estimate', 'google', 'cpc', 'oceanside_ads', "
            "'hero_v1', 'gclid_30d', '/estimate?gclid=gclid_30d', :ts)"
        ),
        {"sid": sid, "ts": datetime.now(UTC) - timedelta(days=5)},
    )

    lead = await make_lead(
        db,
        full_name="Attribution Fallback Lead",
        email=f"attr_{uuid.uuid4().hex[:6]}@test.local",
    )
    resolved = await attach_lead_attribution(db, lead.id, {"sessionId": sid, "visitorId": vid})

    assert resolved.attributed_channel == "google_ads"
    row = (
        await db.execute(
            text(
                "SELECT visitor_id, session_id, utm_source, utm_campaign, utm_content, "
                "first_touch_source, landing_page, attributed_channel FROM leads WHERE id = :lid"
            ),
            {"lid": lead.id},
        )
    ).one()
    assert row.visitor_id == vid
    assert row.session_id == sid
    assert row.utm_source == "google"
    assert row.utm_campaign == "oceanside_ads"
    assert row.utm_content == "hero_v1"
    assert row.first_touch_source == "google"
    assert row.landing_page == "/estimate?gclid=gclid_30d"
    assert row.attributed_channel == "google_ads"

    # Lead whose only session event is > 30 days ago falls back to direct_referral
    stale_sid = f"stale-{uuid.uuid4().hex[:10]}"
    await db.execute(
        text(
            "INSERT INTO analytics_events (session_id, event_type, page_path, utm_source, "
            "utm_medium, utm_campaign, created_at) "
            "VALUES (:sid, 'pageview', '/', 'facebook', 'paid_social', 'paid_social', :ts)"
        ),
        {"sid": stale_sid, "ts": datetime.now(UTC) - timedelta(days=31)},
    )
    stale_lead = await make_lead(
        db,
        full_name="Stale Attribution Lead",
        email=f"stale_{uuid.uuid4().hex[:6]}@test.local",
    )
    stale_res = await attach_lead_attribution(db, stale_lead.id, {"sessionId": stale_sid})
    assert stale_res.attributed_channel == "direct_referral"


@pytest.mark.asyncio
async def test_public_estimate_and_contact_persist_lead_attribution(client, db):
    est_email = f"est_attr_{uuid.uuid4().hex[:6]}@test.local"
    est_res = await client.post(
        "/api/estimate",
        headers={"cf-connecting-ip": "203.0.113.51", "user-agent": BROWSER_UA},
        json={
            "fullName": "Estimate Attribution Homeowner",
            "phone": "760-433-0192",
            "email": est_email,
            "address": "120 Coast Hwy",
            "city": "Oceanside",
            "zip": "92054",
            "turnstileToken": "dummy_turnstile_token",
            "attribution": {
                "visitorId": "vis_est_1",
                "sessionId": "sess_est_1",
                "firstTouch": {
                    "utmSource": "google",
                    "utmMedium": "organic",
                    "utmCampaign": "gbp_oceanside",
                    "landingPage": "/",
                },
                "lastTouch": {
                    "utmSource": "google",
                    "utmMedium": "organic",
                    "utmCampaign": "gbp_oceanside",
                    "landingPage": "/estimate",
                },
            },
        },
    )
    assert est_res.status_code == 200
    est_lead_id = est_res.json()["leadId"]
    est_row = (
        await db.execute(
            text("SELECT attributed_channel, utm_campaign, visitor_id FROM leads WHERE id = :id"),
            {"id": est_lead_id},
        )
    ).one()
    assert est_row.attributed_channel == "google_business_profile"
    assert est_row.utm_campaign == "gbp_oceanside"
    assert est_row.visitor_id == "vis_est_1"

    cnt_email = f"cnt_attr_{uuid.uuid4().hex[:6]}@test.local"
    cnt_res = await client.post(
        "/api/contact",
        headers={"cf-connecting-ip": "203.0.113.52", "user-agent": BROWSER_UA},
        json={
            "fullName": "Contact Attribution Homeowner",
            "phone": "760-433-0193",
            "email": cnt_email,
            "message": "Need a roof inspection quote please.",
            "turnstileToken": "dummy_turnstile_token",
            "utmSource": "yelp",
            "utmCampaign": "yelp_profile",
            "visitorId": "vis_cnt_1",
        },
    )
    assert cnt_res.status_code == 200
    cnt_lead_id = cnt_res.json()["leadId"]
    cnt_row = (
        await db.execute(
            text("SELECT attributed_channel, utm_campaign, visitor_id FROM leads WHERE id = :id"),
            {"id": cnt_lead_id},
        )
    ).one()
    assert cnt_row.attributed_channel == "directories_trust"
    assert cnt_row.utm_campaign == "yelp_profile"
    assert cnt_row.visitor_id == "vis_cnt_1"


@pytest.mark.asyncio
async def test_attribution_funnel_first_vs_last_touch_and_admin_route_auth(client, db, auth_owner):
    # Unauthenticated request must return 401
    unauth = await client.get("/api/admin/marketing/attribution-funnel")
    assert unauth.status_code == 401

    # Verify explicit response_model on modified/added routes
    route_models = {
        getattr(r, "path", None): getattr(r, "response_model", None) for r in app.routes
    }
    assert route_models.get("/api/track") is not None
    assert route_models.get("/api/admin/marketing/attribution-funnel") is AttributionFunnelResponse

    # Seed multi-touch session & lead + won job
    sid = f"funnel-{uuid.uuid4().hex[:8]}"
    await db.execute(
        text(
            "INSERT INTO analytics_events (session_id, event_type, page_path, utm_source, "
            "utm_medium, utm_campaign, created_at) VALUES "
            "(:sid, 'pageview', '/', 'instagram', 'social', 'ig_bio', NOW() - INTERVAL '2 hours'), "
            "(:sid, 'pageview', '/estimate', 'google', 'cpc', 'brand_cpc', "
            "NOW() - INTERVAL '1 hour')"
        ),
        {"sid": sid},
    )
    lead = await make_lead(
        db,
        full_name="Funnel MultiTouch Lead",
        email=f"funnel_{uuid.uuid4().hex[:6]}@test.local",
        status="won",
    )
    await db.execute(
        text(
            "UPDATE leads SET session_id = :sid, utm_source = 'google', utm_medium = 'cpc', "
            "utm_campaign = 'brand_cpc', first_touch_source = 'instagram', "
            "first_touch_campaign = 'ig_bio', attributed_channel = 'google_ads' WHERE id = :lid"
        ),
        {"sid": sid, "lid": lead.id},
    )
    await make_job(db, lead_id=lead.id, contract_value=18500.0)

    last_funnel = await get_attribution_funnel(db, days=30, touch="last")
    last_by_ch = {r.channel: r for r in last_funnel.channels}
    assert last_by_ch["google_ads"].leads >= 1
    assert last_by_ch["google_ads"].wonJobs >= 1
    assert last_by_ch["google_ads"].revenue >= 18500.0

    first_funnel = await get_attribution_funnel(db, days=30, touch="first")
    first_by_ch = {r.channel: r for r in first_funnel.channels}
    assert first_by_ch["organic_social"].leads >= 1
    assert first_by_ch["organic_social"].wonJobs >= 1
    assert first_by_ch["organic_social"].revenue >= 18500.0

    # Authenticated admin API call
    res = await client.get(
        "/api/admin/marketing/attribution-funnel?days=30&touch=first", headers=auth_owner,
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["days"] == 30
    assert payload["touch"] == "first"
    assert len(payload["channels"]) == len(CANONICAL_CHANNELS)
    assert payload["totals"]["revenue"] >= 18500.0


@pytest.mark.asyncio
async def test_multi_event_untagged_second_page_preserves_page1_utms(db):
    sid = f"multi-{uuid.uuid4().hex[:10]}"
    await db.execute(
        text(
            "INSERT INTO analytics_events (session_id, event_type, page_path, utm_source, "
            "utm_medium, utm_campaign, landing_page, created_at) VALUES "
            "(:sid, 'pageview', '/', 'google', 'cpc', 'brand', '/?utm_source=google', "
            "NOW() - INTERVAL '10 minutes'), "
            "(:sid, 'pageview', '/estimate', NULL, NULL, NULL, NULL, NOW() - INTERVAL '1 minute')"
        ),
        {"sid": sid},
    )
    # Give Event 2 a referrer so it matches the untagged-referrer-only regression pattern
    await db.execute(
        text(
            "UPDATE analytics_events SET referrer = 'https://riseuprac.com/' "
            "WHERE session_id = :sid AND page_path = '/estimate'"
        ),
        {"sid": sid},
    )
    lead = await make_lead(
        db, full_name="Multi Event Lead", email=f"multi_{uuid.uuid4().hex[:6]}@test.local",
    )
    resolved = await attach_lead_attribution(db, lead.id, {"sessionId": sid})
    assert resolved.utm_source == "google"
    assert resolved.utm_medium == "cpc"
    assert resolved.utm_campaign == "brand"
    assert resolved.attributed_channel == "google_ads"


@pytest.mark.asyncio
async def test_funnel_landing_page_fbclid_and_track_malformed_inputs(client, db):
    # Track malformed JSON array & integer pagePath never 500
    bad_json = await client.post(
        "/api/track",
        headers={"cf-connecting-ip": "203.0.113.55", "user-agent": BROWSER_UA},
        json=["not", "a", "dict"],
    )
    assert bad_json.status_code == 200
    assert bad_json.json() == {"ok": False}

    int_path = await client.post(
        "/api/track",
        headers={"cf-connecting-ip": "203.0.113.56", "user-agent": BROWSER_UA},
        json={"sessionId": f"int-{uuid.uuid4().hex[:8]}", "pagePath": 123},
    )
    assert int_path.status_code == 200
    assert int_path.json() == {"ok": True}

    # Session with fbclid in landing_page (no utm_* columns) routes to paid_social, not google_ads
    fb_sid = f"fb-{uuid.uuid4().hex[:8]}"
    await db.execute(
        text(
            "INSERT INTO analytics_events (session_id, event_type, page_path, click_id, "
            "landing_page, created_at) VALUES (:sid, 'pageview', '/', 'IwAR0sess123', "
            "'/?fbclid=IwAR0sess123', NOW())"
        ),
        {"sid": fb_sid},
    )
    # Cancelled job must be excluded from funnel wonJobs/revenue
    lead = await make_lead(
        db, full_name="Cancelled Job Lead", email=f"canc_{uuid.uuid4().hex[:6]}@test.local",
    )
    await db.execute(
        text("UPDATE leads SET attributed_channel = 'paid_social' WHERE id = :lid"),
        {"lid": lead.id},
    )
    await make_job(db, lead_id=lead.id, status="cancelled", contract_value=99999.0)

    funnel = await get_attribution_funnel(db, days=30, touch="last")
    by_ch = {r.channel: r for r in funnel.channels}
    assert by_ch["paid_social"].sessions >= 1
    assert by_ch["paid_social"].revenue < 99999.0
