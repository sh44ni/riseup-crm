
# Exact public endpoints
PUBLIC_EXACT_ROUTES: frozenset[str] = frozenset({
    "/",
    "/health",
    "/ready",
    "/favicon.ico",
    "/openapi.json",
    "/api/admin/auth/login",
    "/api/admin/auth",
    "/api/admin/auth/verify-otp",
    "/api/admin/auth/resend-otp",
})

# Public tree prefixes
PUBLIC_PREFIX_ROUTES: frozenset[str] = frozenset({
    "/docs",
    "/redoc",
    "/developer",
    "/developers",
    "/api/developer/auth",
    "/api/public",
    "/api/cron",
    "/api/contact",
    "/api/estimate",
    "/api/estimator",
    "/api/financing",
    "/api/track",
    "/api/proposal",
    "/api/reviews",
    "/api/review",
    "/api/inspection",
    "/api/warranty",
    "/api/portal",
    "/api/contract",
    "/api/contract/sign",
    "/static",
})

# Master canonical registry of all public, unauthenticated backend routes
PUBLIC_BACKEND_ROUTES: frozenset[str] = PUBLIC_EXACT_ROUTES | PUBLIC_PREFIX_ROUTES

# Public paths that the CRM frontend router and HTTP clients recognize
CRM_PUBLIC_PAGES: frozenset[str] = frozenset({
    "/login",
    "/accept-invite",
    "/contract/sign",
    "/changelogs",
    "/sms-privacy-policy",
    "/internal-sms-privacy-policy",
    "/privacy-policy",
})

CRM_PUBLIC_API_ENDPOINTS: frozenset[str] = frozenset({
    "/auth/login",
    "/public/invitations",
    "/public/contracts",
    "/contract",
    "/contract/sign",
    "/inspection",
    "/warranty",
    "/review",
})

def is_public_backend_route(path: str) -> bool:
    """Checks if a given URL path is a declared public route on the backend."""
    clean_path = path.rstrip("/") or "/"
    if clean_path in PUBLIC_EXACT_ROUTES or clean_path in PUBLIC_PREFIX_ROUTES:
        return True
    for prefix in PUBLIC_PREFIX_ROUTES:
        norm_prefix = prefix.rstrip("/")
        if clean_path == norm_prefix or clean_path.startswith(f"{norm_prefix}/"):
            return True
    return False
