from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import AuditLog, User, UserPreference, Watchlist


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, user_id: int) -> Optional[User]:
        return self.db.get(User, user_id)

    def get_by_email(self, email: str) -> Optional[User]:
        stmt = select(User).where(User.email == email.lower().strip())
        return self.db.scalar(stmt)

    def create_user(self, email: str, full_name: str, hashed_password: str, role: str = "trader") -> User:
        user = User(
            email=email.lower().strip(),
            full_name=full_name.strip(),
            hashed_password=hashed_password,
            role=role,
            is_active=True,
        )
        self.db.add(user)
        self.db.flush()

        pref = UserPreference(user_id=user.id)
        self.db.add(pref)

        default_wl = Watchlist(
            user_id=user.id,
            name="Core Indices",
            description="Benchmark index derivatives watchlist",
            symbols=["NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY"],
        )
        self.db.add(default_wl)
        self.db.commit()
        self.db.refresh(user)
        return user

    def update_last_login(self, user: User) -> None:
        user.last_login_at = datetime.now(timezone.utc)
        self.db.commit()

    def get_preferences(self, user_id: int) -> UserPreference:
        stmt = select(UserPreference).where(UserPreference.user_id == user_id)
        pref = self.db.scalar(stmt)
        if not pref:
            pref = UserPreference(user_id=user_id)
            self.db.add(pref)
            self.db.commit()
            self.db.refresh(pref)
        return pref

    def update_preferences(self, pref: UserPreference, updates: dict) -> UserPreference:
        for key, value in updates.items():
            if value is not None:
                setattr(pref, key, value)
        self.db.commit()
        self.db.refresh(pref)
        return pref

    def list_watchlists(self, user_id: int) -> list[Watchlist]:
        stmt = select(Watchlist).where(Watchlist.user_id == user_id).order_by(Watchlist.created_at.asc())
        return list(self.db.scalars(stmt).all())

    def get_watchlist(self, user_id: int, watchlist_id: int) -> Optional[Watchlist]:
        stmt = select(Watchlist).where(Watchlist.id == watchlist_id, Watchlist.user_id == user_id)
        return self.db.scalar(stmt)

    def create_watchlist(self, user_id: int, name: str, description: str | None, symbols: list[str]) -> Watchlist:
        wl = Watchlist(
            user_id=user_id,
            name=name.strip(),
            description=description,
            symbols=[s.upper().strip() for s in symbols if s.strip()],
        )
        self.db.add(wl)
        self.db.commit()
        self.db.refresh(wl)
        return wl

    def update_watchlist(self, wl: Watchlist, updates: dict) -> Watchlist:
        if updates.get("name") is not None:
            wl.name = updates["name"].strip()
        if "description" in updates and updates["description"] is not None:
            wl.description = updates["description"]
        if updates.get("symbols") is not None:
            wl.symbols = [s.upper().strip() for s in updates["symbols"] if s.strip()]
        self.db.commit()
        self.db.refresh(wl)
        return wl

    def delete_watchlist(self, wl: Watchlist) -> None:
        self.db.delete(wl)
        self.db.commit()

    def log_audit(
        self,
        action: str,
        user_id: int | None = None,
        resource: str | None = None,
        ip_address: str | None = None,
        details: str | None = None,
    ) -> None:
        entry = AuditLog(
            user_id=user_id,
            action=action,
            resource=resource,
            ip_address=ip_address,
            details=details,
        )
        self.db.add(entry)
        self.db.commit()

