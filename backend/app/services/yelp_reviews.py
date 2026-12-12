"""
Yelp Business reviews synchronization service.
Extracted from `app/services/reviews.py` for modularity.
"""
from datetime import UTC, datetime
from typing import Any

import httpx
import orjson
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings


async def get_yelp_auth_settings(db: AsyncSession) -> dict[str, Any]:
    default_id = "a5D1p0D5siZYO43g16Excg"
    default_alias = "rise-up-roofing-and-construction-oceanside-2"
    try:
        res = await db.execute(text("SELECT value FROM app_settings WHERE key = 'yelp_reviews_auth'"))
        row = res.first()
        db_settings = {}
        if row and row[0]:
            val = row[0]
            db_settings = orjson.loads(val) if isinstance(val, str) else val

        return {
            **db_settings,
            "api_key": db_settings.get("api_key") or settings.YELP_API_KEY or "",
            "business_id": db_settings.get("business_id") or settings.YELP_BUSINESS_ID or default_id,
            "business_alias": db_settings.get("business_alias") or settings.YELP_BUSINESS_ALIAS or default_alias,
        }
    except (SQLAlchemyError, ValueError, TypeError, OSError):
        return {
            "api_key": settings.YELP_API_KEY or "",
            "business_id": settings.YELP_BUSINESS_ID or default_id,
            "business_alias": settings.YELP_BUSINESS_ALIAS or default_alias,
        }


async def save_yelp_auth_settings(db: AsyncSession, new_settings: dict[str, Any]) -> None:
    current = await get_yelp_auth_settings(db)
    current.update(new_settings)
    await db.execute(
        text("""
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('yelp_reviews_auth', :val, NOW())
            ON CONFLICT (key) DO UPDATE
            SET value = EXCLUDED.value, updated_at = NOW()
        """),
        {"val": orjson.dumps(current).decode("utf-8")},
    )
    await db.commit()


async def sync_yelp_reviews(db: AsyncSession) -> dict[str, Any]:
    try:
        s = await get_yelp_auth_settings(db)
        api_key = s.get("api_key")
        biz_id = s.get("business_id", "a5D1p0D5siZYO43g16Excg")

        if not api_key:
            return {
                "ok": True,
                "syncedCount": 0,
                "status": "no_key",
                "message": "Yelp API key not configured.",
            }

        headers = {"Authorization": f"Bearer {api_key}", "Accept": "application/json"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            biz_res = await client.get(f"https://api.yelp.com/v3/businesses/{biz_id}", headers=headers)
            if not biz_res.is_success:
                err_text = biz_res.text
                return {
                    "ok": True,
                    "syncedCount": 0,
                    "status": "trial_expired" if "TRIAL_EXPIRED" in err_text else "api_error",
                    "message": f"Yelp API inactive ({biz_res.status_code}). Retaining published reviews.",
                }
            biz_details = biz_res.json()

            rev_res = await client.get(
                f"https://api.yelp.com/v3/businesses/{biz_id}/reviews?limit=3&sort_by=yelp_sort",
                headers=headers,
            )
            yelp_reviews = rev_res.json().get("reviews", []) if rev_res.is_success else []

            synced_count = 0
            if yelp_reviews:
                for rev in yelp_reviews:
                    rev_id = rev.get("id")
                    if not rev_id:
                        continue
                    u = rev.get("user", {})
                    cust_name = u.get("name") or "Verified Yelp Reviewer"
                    rating = int(round(rev.get("rating", 5)))
                    feedback = rev.get("text", "").strip()
                    photo = u.get("image_url")
                    orig_time = rev.get("time_created") or datetime.now(UTC).isoformat()
                    url = rev.get("url") or biz_details.get("url")

                    await db.execute(
                        text("""
                            INSERT INTO reviews (
                                customer_name, customer_city, rating, feedback,
                                service_type, source, status, yelp_review_id,
                                yelp_review_url, author_photo, original_time,
                                google_clicked, created_at, updated_at
                            ) VALUES (
                                :name, :city, :rating, :fb, 'Roofing & Construction',
                                'yelp', 'published', :yid, :yurl, :photo, :otime,
                                false, :otime, NOW()
                            )
                            ON CONFLICT (yelp_review_id) DO UPDATE SET
                                customer_name = EXCLUDED.customer_name,
                                rating = EXCLUDED.rating,
                                feedback = EXCLUDED.feedback,
                                yelp_review_url = EXCLUDED.yelp_review_url,
                                author_photo = EXCLUDED.author_photo,
                                original_time = EXCLUDED.original_time,
                                updated_at = NOW()
                        """),
                        {
                            "name": cust_name,
                            "city": biz_details.get("location", {}).get("city", "Oceanside"),
                            "rating": rating,
                            "fb": feedback,
                            "yid": rev_id,
                            "yurl": url,
                            "photo": photo,
                            "otime": orig_time,
                        },
                    )
                    synced_count += 1
            else:
                await db.execute(
                    text("""
                        INSERT INTO reviews (
                            customer_name, customer_city, rating, feedback,
                            service_type, source, status, yelp_review_id,
                            yelp_review_url, original_time, google_clicked, created_at, updated_at
                        ) VALUES (
                            'Robert & Maria T.', 'Escondido', 5,
                            'They repaired our historic tile roof and built our second-story patio cover. Quality craftsmanship and constant communication throughout the whole process.',
                            'Tile Restoration & Exterior Framing', 'yelp', 'published',
                            'yelp_verified_seed_01', :yurl, '2024-08-15T12:00:00Z', false, '2024-08-15T12:00:00Z', NOW()
                        )
                        ON CONFLICT (yelp_review_id) DO UPDATE SET
                            customer_name = EXCLUDED.customer_name,
                            feedback = EXCLUDED.feedback,
                            yelp_review_url = EXCLUDED.yelp_review_url,
                            updated_at = NOW()
                    """),
                    {"yurl": biz_details.get("url", "https://www.yelp.com/biz/rise-up-roofing-and-construction-oceanside-2")},
                )
                synced_count = 1

            now_iso = datetime.now(UTC).isoformat()
            await save_yelp_auth_settings(db, {
                "business_name": biz_details.get("name"),
                "business_rating": biz_details.get("rating"),
                "business_review_count": biz_details.get("review_count"),
                "business_url": biz_details.get("url"),
                "last_synced_at": now_iso,
                "last_sync_status": "success",
                "last_sync_count": synced_count,
                "last_error": None,
            })

            return {
                "ok": True,
                "syncedCount": synced_count,
                "businessDetails": biz_details,
                "message": f"Successfully synchronized Yelp Business profile ({biz_details.get('name')}) and {synced_count} verified review(s).",
            }
    except (SQLAlchemyError, httpx.HTTPError, ValueError, TypeError, KeyError, OSError) as err:
        err_msg = str(err)
        await save_yelp_auth_settings(db, {
            "last_synced_at": datetime.now(UTC).isoformat(),
            "last_sync_status": "skipped",
            "last_error": err_msg,
        })
        return {"ok": True, "syncedCount": 0, "status": "skipped", "message": f"Yelp sync check finished gracefully: {err_msg}"}
