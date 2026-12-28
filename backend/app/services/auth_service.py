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

settings = get_settings()


class AuthService:
    def __init__(self, db: Session) -> None:
        self.repo = UserRepository(db)

    def _issue_tokens(self, user: User) -> TokenResponse:
        access = create_access_token(subject=str(user.id), extra_claims={"email": user.email, "role": user.role})
        refresh = create_refresh_token(subject=str(user.id))
        return TokenResponse(
            access_token=access,
            refresh_token=refresh,
            expires_in=settings.access_token_expire_minutes * 60,
        )

    def register(self, payload: UserRegister, ip_address: str | None = None) -> tuple[User, TokenResponse]:
        existing = self.repo.get_by_email(payload.email)
        if existing:
            raise AppError("An account with this email already exists.", status_code=409, code="EMAIL_EXISTS")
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
            raise AppError("Invalid email or password.", status_code=401, code="INVALID_CREDENTIALS")
        if not user.is_active:
            raise AppError("This account has been deactivated.", status_code=403, code="ACCOUNT_DISABLED")
        self.repo.update_last_login(user)
        self.repo.log_audit("USER_LOGIN", user_id=user.id, resource="auth", ip_address=ip_address)
        return user, self._issue_tokens(user)

    def refresh(self, refresh_token: str) -> TokenResponse:
        payload = decode_token(refresh_token, expected_type="refresh")
        if not payload:
            raise AppError("Invalid or expired refresh token.", status_code=401, code="INVALID_REFRESH_TOKEN")
        user = self.repo.get_by_id(int(payload["sub"]))
        if not user or not user.is_active:
            raise AppError("User account not found or inactive.", status_code=401, code="INVALID_USER")
        return self._issue_tokens(user)

