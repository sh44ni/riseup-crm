from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

PERMISSION_ALIASES: dict[str, str] = {
    "contracts.create": "contracts.edit", "contracts.send": "contracts.edit",
    "finances.view_invoices": "finances.view", "finances.view_profit_ledger": "finances.view",
    "finances.create_invoices": "finances.edit", "finances.record_payment": "finances.edit",
    "finances.view_expenses": "finances.view", "finances.manage_expenses": "finances.edit",
    "jobs.view_jobs": "jobs.view", "jobs.change_stage": "jobs.edit",
    "jobs.manage_permits": "jobs.edit", "jobs.delete": "jobs.edit",
    "clients.view_clients": "clients.view", "users.manage": "users.assign_roles",
    "users.edit": "users.assign_roles", "roles.manage": "roles.edit",
    "tasks.view": "calendar.view", "tasks.create": "calendar.create_event",
    "tasks.edit": "calendar.create_event",
    "warranties.issue": "warranties.create", "warranties:issue": "warranties.create",
    "analytics.view": "reports.view", "reviews.manage": "reports.view",
    "templates.manage": "estimator_settings.edit", "leads.manage": "leads.edit",
    "field.view_calendar": "calendar.view", "field.manage_crew": "jobs.edit",
    "photos.upload": "jobs.edit", "photos.delete": "jobs.edit",
    "inspections.conduct": "inspections.create",
}

def normalize_permission_key(key: str) -> str:
    norm = key.replace(":", ".")
    return PERMISSION_ALIASES.get(norm, PERMISSION_ALIASES.get(key, norm))


# ── Company signature access ────────────────────────────────────────────────
# Single company contractor signature (Edith Guerrero). Levels are hierarchical:
# edit ⊃ use ⊃ view ⊃ none.
SIGNATURE_LEVELS: tuple[str, ...] = ("none", "view", "use", "edit")
_SIGNATURE_RANK: dict[str, int] = {lvl: i for i, lvl in enumerate(SIGNATURE_LEVELS)}


def normalize_signature_level(level: Any) -> str:
    val = str(level or "none").strip().lower()
    return val if val in _SIGNATURE_RANK else "none"


def signature_rank(level: Any) -> int:
    return _SIGNATURE_RANK[normalize_signature_level(level)]


def max_signature_level(levels) -> str:
    best = "none"
    for lvl in levels or []:
        if signature_rank(lvl) > signature_rank(best):
            best = normalize_signature_level(lvl)
    return best


class AuthUser:
    def __init__(
        self,
        id: int,
        name: str,
        email: str,
        role: str,
        status: str = "active",
        phone: str | None = None,
        avatar_url: str | None = None,
        permissions: dict[str, str] | None = None,
        is_protected_owner: bool = False,
        signature_access: str = "none",
        is_api_key: bool = False,
        api_key_id: int | None = None,
        kind: str | None = None,
    ):
        self.id, self.name, self.email = id, name, email
        self.role, self.status, self.phone = role, status, phone
        self.avatar_url, self.permissions = avatar_url, permissions or {}
        self.is_protected_owner, self.is_api_key = is_protected_owner, is_api_key
        # Owners always hold full (edit) access to the company signature; API keys never do.
        if is_api_key:
            self.signature_access = "none"
        elif role == "owner" or is_protected_owner:
            self.signature_access = "edit"
        else:
            self.signature_access = normalize_signature_level(signature_access)
        self.api_key_id = api_key_id
        self.kind = "api_key" if is_api_key else (kind or "user")
        self.user_id = None if self.kind == "api_key" else id

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)

    def get(self, item: str, default: Any = None) -> Any:
        return getattr(self, item, default)

    def __contains__(self, item: str) -> bool:
        return hasattr(self, item)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id, "name": self.name, "email": self.email, "role": self.role,
            "status": self.status, "phone": self.phone, "avatar_url": self.avatar_url,
            "permissions": self.permissions, "is_protected_owner": self.is_protected_owner,
            "signature_access": self.signature_access,
            "is_api_key": self.is_api_key, "api_key_id": self.api_key_id,
            "kind": self.kind, "user_id": self.user_id,
        }


def has_signature_access(user: Any, level: str) -> bool:
    """True when ``user`` holds at least ``level`` access to the company signature."""
    if not user:
        return False
    status = getattr(user, "status", None) if not isinstance(user, dict) else user.get("status")
    if status and status != "active":
        return False
    getter = user.get if isinstance(user, dict) else (lambda k, d=None: getattr(user, k, d))
    if getter("is_api_key", False):
        return False
    if getter("role") == "owner" or getter("is_protected_owner", False):
        return True
    return signature_rank(getter("signature_access", "none")) >= signature_rank(level)


async def resolve_signature_access(
    db: Any, user_id: int, role: str | None = None, is_protected_owner: bool = False
) -> str:
    """Effective company-signature access = highest level across all of the user's roles."""
    if role == "owner" or is_protected_owner:
        return "edit"
    rows = (await db.execute(
        text("""
            SELECT r.signature_access
            FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = :uid
        """),
        {"uid": user_id},
    )).scalars().all()
    return max_signature_level(rows)


def has_permission(
    user: AuthUser | None,
    permission: str,
    required_scope: str | None = None
) -> bool:
    if not user or user.status != "active":
        return False

    direct_key = permission.replace(":", ".")
    norm_key = normalize_permission_key(permission)

    # Protected Owner check
    if user.role == "owner" or user.is_protected_owner:
        return True

    perms = getattr(user, "permissions", {}) or {}
    if isinstance(perms, dict):
        user_scope = (
            perms.get("*")
            or perms.get(direct_key)
            or perms.get(permission)
            or perms.get(norm_key)
        )
    elif isinstance(perms, (list, tuple, set)):
        user_scope = (
            "all"
            if (
                "*" in perms
                or direct_key in perms
                or permission in perms
                or norm_key in perms
            )
            else None
        )
    else:
        user_scope = None

    if not user_scope or user_scope == "none":
        return False

    if not required_scope:
        return True

    if required_scope == "all":
        return user_scope == "all"
    if required_scope == "assigned":
        return user_scope in ("assigned", "all")
    if required_scope == "own":
        return user_scope in ("own", "assigned", "all")

    return True

def has_any_permission(user: AuthUser | None, permissions: list[str]) -> bool:
    return any(has_permission(user, p) for p in permissions)

def get_permission_scope(user: AuthUser | None, permission: str) -> str | None:
    if not user or user.status != "active":
        return None

    if user.role == "owner" or getattr(user, "is_protected_owner", False):
        return "all"

    direct_key = permission.replace(":", ".")
    norm_key = normalize_permission_key(permission)
    perms = getattr(user, "permissions", {}) or {}
    if isinstance(perms, dict):
        if perms.get("*"):
            return "all"
        return perms.get(direct_key) or perms.get(permission) or perms.get(norm_key)
    if isinstance(perms, (list, tuple, set)):
        if (
            "*" in perms
            or direct_key in perms
            or permission in perms
            or norm_key in perms
        ):
            return "all"
        return None

    return None

class ScopeFilterResult(dict):
    """Dict that also supports tuple unpacking: allowed, clause, params = build_scope_filter(...)"""
    def __iter__(self):
        yield self.get("allowed", False)
        yield self.get("clause", "1=0")
        params = self.get("params")
        if isinstance(params, dict):
            yield list(params.values())
        else:
            yield params or []

def build_scope_filter(
    user: Any,
    permission: str | None = None,
    action: str | None = None,
    creator_col: str = "created_by",
    assigned_col: str = "assigned_to_user_id",
    param_offset: int = 1,
    param_prefix: str | None = None
) -> ScopeFilterResult:
    """
    Returns ScopeFilterResult with keys 'allowed', 'clause', 'params'.
    Compatible with both dictionary access (scope['allowed']) and tuple unpacking.
    """
    perm = permission or action or ""
    
    # Handle user whether AuthUser object or dict
    u_obj = user
    if isinstance(user, dict):
        u_obj = AuthUser(
            id=user.get("id", 0),
            name=user.get("name", ""),
            email=user.get("email", ""),
            role=user.get("role", ""),
            status=user.get("status", "active"),
            permissions=user.get("permissions", {}),
            is_protected_owner=user.get("is_protected_owner", user.get("role") == "owner"),
        )

    scope = get_permission_scope(u_obj, perm) if u_obj else None
    if not u_obj or not scope:
        return ScopeFilterResult({"allowed": False, "clause": "1=0", "params": {}})

    if scope == "all":
        return ScopeFilterResult({"allowed": True, "clause": "1=1", "params": {}})

    uid = getattr(u_obj, "id", None) or (user.get("id") if isinstance(user, dict) else None)

    if param_prefix is not None:
        p_name = f"{param_prefix}uid"
        if scope == "assigned":
            clause = f"({assigned_col} = :{p_name} OR {creator_col} = :{p_name})"
            return ScopeFilterResult({"allowed": True, "clause": clause, "params": {p_name: uid}})
        if scope == "own":
            clause = f"{creator_col} = :{p_name}"
            return ScopeFilterResult({"allowed": True, "clause": clause, "params": {p_name: uid}})
    else:
        if scope == "assigned":
            clause = f"({assigned_col} = ${param_offset} OR {creator_col} = ${param_offset})"
            return ScopeFilterResult({"allowed": True, "clause": clause, "params": [uid]})
        if scope == "own":
            clause = f"{creator_col} = ${param_offset}"
            return ScopeFilterResult({"allowed": True, "clause": clause, "params": [uid]})

    return ScopeFilterResult({"allowed": False, "clause": "1=0", "params": {}})

def check_resource_access(
    user: Any,
    permission: str,
    creator_id: int | None = None,
    assigned_id: int | None = None
) -> bool:
    """
    Validates whether the current user has access to a specific record based on
    their resolved permission scope ('all', 'assigned', 'own', 'none').
    """
    if not user:
        return False

    u_obj = user
    if isinstance(user, dict):
        u_obj = AuthUser(
            id=user.get("id", 0),
            name=user.get("name", ""),
            email=user.get("email", ""),
            role=user.get("role", ""),
            status=user.get("status", "active"),
            permissions=user.get("permissions", {}),
            is_protected_owner=user.get("is_protected_owner", user.get("role") == "owner"),
        )

    if u_obj.role == "owner" or getattr(u_obj, "is_protected_owner", False):
        return True

    scope = get_permission_scope(u_obj, permission)
    if not scope or scope == "none":
        return False

    if scope == "all":
        return True

    # API keys are evaluated strictly by scope ('all') and never possess human ownership
    if getattr(u_obj, "is_api_key", False) or getattr(u_obj, "kind", "user") == "api_key":
        return False

    uid = getattr(u_obj, "id", None)
    if uid is None or uid == 0 or uid == "0":
        return False


    str_uid = str(uid)
    str_creator = str(creator_id) if creator_id is not None else None
    str_assigned = str(assigned_id) if assigned_id is not None else None

    if scope == "assigned":
        return (str_assigned is not None and str_assigned == str_uid) or (str_creator is not None and str_creator == str_uid)

    if scope == "own":
        return str_creator is not None and str_creator == str_uid

    return False

async def get_user_effective_permissions(db: AsyncSession, user_id: int) -> tuple[dict[str, str], bool]:
    """
    Resolves effective permissions union across all roles assigned to user.
    """
    sql = text("""
        SELECT 
            r.name as role_name,
            r.is_protected,
            p.key as permission_key,
            rp.scope
        FROM user_roles ur
        JOIN roles r ON ur.role_id = r.id
        LEFT JOIN role_permissions rp ON r.id = rp.role_id
        LEFT JOIN permissions p ON rp.permission_id = p.id
        WHERE ur.user_id = :user_id
    """)

    result = await db.execute(sql, {"user_id": user_id})
    rows = result.mappings().all()

    is_protected_owner = False
    permissions: dict[str, str] = {}

    for r in rows:
        if r.get("role_name") == "Owner":
            is_protected_owner = True

        p_key = r.get("permission_key")
        scope = r.get("scope")
        if p_key and scope:
            existing = permissions.get(p_key)
            if not existing:
                permissions[p_key] = scope
            elif existing != "all":
                if scope == "all":
                    permissions[p_key] = "all"
                elif (existing == "own" and scope == "assigned") or (existing == "assigned" and scope == "own"):
                    permissions[p_key] = "assigned"

    if is_protected_owner:
        permissions["*"] = "all"

    return permissions, is_protected_owner

def require_permission(permission: str, required_scope: str | None = None):
    from app.middlewares.auth import require_permission as _req_perm
    return _req_perm(permission, required_scope)

def require_any_permission(permissions: list[str]):
    from app.middlewares.auth import require_any_permission as _req_any
    return _req_any(permissions)

def require_auth_user():
    from app.middlewares.auth import require_auth
    return require_auth

from app.core.rbac_seed import SYSTEM_PERMISSIONS, seed_system_rbac  # noqa: E402, F401

