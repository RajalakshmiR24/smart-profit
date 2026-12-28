import re
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

_NAME_RE = re.compile(r"^[A-Za-z][A-Za-z\s.'-]{1,119}$")
_SPECIAL_RE = re.compile(r"[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>/?`~]")


class UserRegister(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: Optional[str] = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        cleaned = " ".join(v.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters long.")
        if not _NAME_RE.match(cleaned):
            raise ValueError("Full name may only contain letters, spaces, dots, hyphens, and apostrophes.")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        missing: list[str] = []
        if len(v) < 8:
            missing.append("at least 8 characters")
        if not any(c.isupper() for c in v):
            missing.append("one uppercase letter")
        if not any(c.islower() for c in v):
            missing.append("one lowercase letter")
        if not any(c.isdigit() for c in v):
            missing.append("one number")
        if not _SPECIAL_RE.search(v):
            missing.append("one special character")
        if missing:
            raise ValueError(f"Password must contain {', '.join(missing)}.")
        return v

    @model_validator(mode="after")
    def check_passwords_match(self) -> "UserRegister":
        if self.confirm_password is not None and self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_login_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()


class GoogleAuthRequest(BaseModel):
    credential: str = Field(min_length=20, max_length=8192)


class TokenRefresh(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    last_login_at: Optional[datetime] = None
    created_at: datetime


class AuthResponse(BaseModel):
    user: UserResponse
    tokens: TokenResponse
