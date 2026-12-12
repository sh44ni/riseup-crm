"""
Authentication Pydantic Schemas
================================
Request and response models for admin login, session management, token issuance,
and staff profile verification.
"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    """
    Credentials payload for administrative authentication.
    """
    email: str = Field(..., min_length=3, max_length=255, description="Staff or administrator email address")
    password: str = Field(..., min_length=1, description="Account password")
    remember_me: bool | None = Field(default=True, description="Extend session duration across browser sessions")

    model_config = ConfigDict(extra="ignore")


class TokenResponse(BaseModel):
    """
    Session token response model.
    """
    token: str
    token_type: str = "bearer"
    expires_in: int | None = None

    model_config = ConfigDict(extra="allow")


class UserProfileResponse(BaseModel):
    """
    Authenticated user profile and role/permissions snapshot.
    """
    id: int
    name: str
    email: str
    role: str
    phone: str | None = None
    avatar_url: str | None = None
    permissions: dict[str, Any] | list[str] | None = None
    is_protected_owner: bool | None = False
    status: str | None = "active"
    last_login_at: datetime | str | None = None
    created_at: datetime | str | None = None
    signature_access: str | None = "none"

    model_config = ConfigDict(from_attributes=True, extra="allow")


class LoginResponse(BaseModel):
    """
    Successful login response schema.
    """
    ok: bool = True
    token: str
    user: UserProfileResponse | dict[str, Any]

    model_config = ConfigDict(extra="allow")


class SessionItem(BaseModel):
    id: int
    ip_address: str | None = None
    user_agent: str | None = None
    last_seen_at: str | None = None
    created_at: str | None = None
    is_current: bool = False

    model_config = ConfigDict(extra="allow")


class SessionListResponse(BaseModel):
    ok: bool = True
    sessions: list[SessionItem]

    model_config = ConfigDict(extra="allow")


class SessionActionResponse(BaseModel):
    ok: bool = True
    message: str | None = None
    revoked_count: int | None = None

    model_config = ConfigDict(extra="allow")


class VerifyOtpRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255, description="Staff or applicant email address")
    otp: str = Field(..., min_length=4, max_length=10, description="6-digit verification code")

    model_config = ConfigDict(extra="ignore")


class ResendOtpRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255, description="Staff or applicant email address")

    model_config = ConfigDict(extra="ignore")

