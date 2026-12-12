from typing import Any

import orjson
from fastapi import Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logger import get_logger

logger = get_logger(__name__)

_TRUSTED_PROXY_PREFIXES = ("127.", "10.", "172.16.", "172.17.", "172.18.", "172.19.", "172.2", "172.30.", "172.31.", "192.168.")
_TRUSTED_PROXY_EXACT = {"127.0.0.1", "::1", "localhost", "testclient"}


def get_client_ip(request: Request | None) -> str:
    if not request:
        return "127.0.0.1"

    peer_host = request.client.host if request.client and request.client.host else "127.0.0.1"
    is_trusted_proxy = peer_host in _TRUSTED_PROXY_EXACT or peer_host.startswith(_TRUSTED_PROXY_PREFIXES)

    if is_trusted_proxy:
        cf_ip = request.headers.get("cf-connecting-ip")
        if cf_ip:
            return cf_ip.strip()

        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()

        real_ip = request.headers.get("x-real-ip")
        if real_ip:
            return real_ip.strip()

    return peer_host


def get_user_agent(request: Request | None) -> str:
    if not request:
        return ""
    return request.headers.get("user-agent", "")


async def record_audit_log(
    db: AsyncSession,
    action: str,
    resource_type: str,
    resource_id: str | int,
    user_id: int | None = None,
    user_email: str | None = None,
    user_role: str | None = None,
    changes: dict[str, Any] | None = None,
    request: Request | None = None,
    actor_type: str = "user",
    actor_id: str | None = None,
    meta: dict[str, Any] | None = None,
) -> None:
    """
    Persists an immutable audit log record for security, tracking, and compliance.
    """
    ip_addr = get_client_ip(request)
    ua = get_user_agent(request)
    merged_changes = {**(changes or {}), **(meta or {})} if (changes or meta) else None
    changes_json = orjson.dumps(merged_changes).decode("utf-8") if merged_changes else None

    # Auto-populate actor_id from user_id if not explicitly provided
    resolved_actor_id = str(actor_id) if actor_id is not None else (str(user_id) if user_id is not None else None)

    stmt = text("""
        INSERT INTO audit_logs (
            user_id, user_email, user_role, action, resource_type,
            resource_id, ip_address, user_agent, changes, actor_type, actor_id, created_at
        ) VALUES (
            :user_id, :user_email, :user_role, :action, :resource_type,
            :resource_id, :ip_address, :user_agent, CAST(:changes AS jsonb), :actor_type, :actor_id, NOW()
        )
    """)

    try:
        async with db.begin_nested():
            await db.execute(
                stmt,
                {
                    "user_id": user_id,
                    "user_email": user_email,
                    "user_role": user_role,
                    "action": action,
                    "resource_type": resource_type,
                    "resource_id": str(resource_id),
                    "ip_address": ip_addr,
                    "user_agent": ua,
                    "changes": changes_json,
                    "actor_type": actor_type,
                    "actor_id": resolved_actor_id,
                }
            )
    except Exception as e:
        # Non-blocking fallback: never crash main user flow if audit log insert encounters error
        logger.error(f"Failed to write audit log: {e}")
