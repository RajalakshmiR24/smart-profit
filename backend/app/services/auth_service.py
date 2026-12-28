import secrets

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.auth import TokenResponse, UserLogin, UserRegister

GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"


class AuthService:
    def __init__(self, db: Session) -> None:
        self.repo = UserRepository(db)
        self.settings = get_settings()

    def _issue_tokens(self, user: User) -> TokenResponse:
        access = create_access_token(subject=str(user.id), extra_claims={"email": user.email, "role": user.role})
        refresh = create_refresh_token(subject=str(user.id))
        return TokenResponse(
            access_token=access,
            refresh_token=refresh,
            expires_in=self.settings.access_token_expire_minutes * 60,
        )

    def register(self, payload: UserRegister, ip_address: str | None = None) -> tuple[User, TokenResponse]:
        existing = self.repo.get_by_email(payload.email)
        if existing:
            raise AppError(
                "An account with this email already exists. Please sign in instead.",
                status_code=409,
                code="EMAIL_EXISTS",
            )
        user = self.repo.create_user(
            email=payload.email,
            full_name=payload.full_name,
            hashed_password=hash_password(payload.password),
        )
        self.repo.log_audit("USER_REGISTER", user_id=user.id, resource="auth", ip_address=ip_address)
        return user, self._issue_tokens(user)

    def login(self, payload: UserLogin, ip_address: str | None = None) -> tuple[User, TokenResponse]:
        user = self.repo.get_by_email(payload.email)
        if not user or not verify_password(payload.password, user.hashed_password):
            self.repo.log_audit("LOGIN_FAILED", resource="auth", ip_address=ip_address, details=payload.email)
            raise AppError("Invalid email or password. Please check and try again.", status_code=401, code="INVALID_CREDENTIALS")
        if not user.is_active:
            raise AppError("This account has been deactivated. Contact support.", status_code=403, code="ACCOUNT_DISABLED")
        self.repo.update_last_login(user)
        self.repo.log_audit("USER_LOGIN", user_id=user.id, resource="auth", ip_address=ip_address)
        return user, self._issue_tokens(user)

    def google_auth(self, credential: str, ip_address: str | None = None) -> tuple[User, TokenResponse]:
        if not self.settings.google_client_id.strip():
            raise AppError(
                "Google Sign-In is not configured on the backend. Set GOOGLE_CLIENT_ID in backend/.env and restart the server.",
                status_code=503,
                code="GOOGLE_AUTH_NOT_CONFIGURED",
            )

        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.get(GOOGLE_TOKENINFO_URL, params={"id_token": credential})
        except httpx.HTTPError as exc:
            raise AppError(
                "Unable to reach Google authentication service. Please try again.",
                status_code=502,
                code="GOOGLE_UNAVAILABLE",
            ) from exc

        if resp.status_code != 200:
            raise AppError("Invalid or expired Google credential. Please try signing in again.", status_code=401, code="GOOGLE_INVALID_TOKEN")

        info = resp.json()
        aud = str(info.get("aud") or "")
        if aud != self.settings.google_client_id.strip():
            raise AppError("Google token audience mismatch. Check GOOGLE_CLIENT_ID configuration.", status_code=401, code="GOOGLE_AUD_MISMATCH")

        email_verified = str(info.get("email_verified") or "").lower() == "true"
        email = str(info.get("email") or "").strip().lower()
        if not email or not email_verified:
            raise AppError("Google account email must be verified to sign in.", status_code=401, code="GOOGLE_EMAIL_UNVERIFIED")

        full_name = str(info.get("name") or email.split("@")[0]).strip()[:120]
        user = self.repo.get_by_email(email)
        if user:
            if not user.is_active:
                raise AppError("This account has been deactivated.", status_code=403, code="ACCOUNT_DISABLED")
            self.repo.update_last_login(user)
            self.repo.log_audit("USER_GOOGLE_LOGIN", user_id=user.id, resource="auth", ip_address=ip_address)
        else:
            # Assign cryptographically random unusable password for OAuth-created accounts
            user = self.repo.create_user(
                email=email,
                full_name=full_name,
                hashed_password=hash_password(secrets.token_urlsafe(32)),
            )
            self.repo.log_audit("USER_GOOGLE_REGISTER", user_id=user.id, resource="auth", ip_address=ip_address)

        return user, self._issue_tokens(user)

    def refresh(self, refresh_token: str) -> TokenResponse:
        payload = decode_token(refresh_token, expected_type="refresh")
        if not payload:
            raise AppError("Invalid or expired refresh token.", status_code=401, code="INVALID_REFRESH_TOKEN")
        user = self.repo.get_by_id(int(payload["sub"]))
        if not user or not user.is_active:
            raise AppError("User account not found or inactive.", status_code=401, code="INVALID_USER")
        return self._issue_tokens(user)
