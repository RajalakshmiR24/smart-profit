from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.user import (
    UserPreferenceResponse,
    UserPreferenceUpdate,
    WatchlistCreate,
    WatchlistResponse,
    WatchlistUpdate,
)

router = APIRouter(tags=["User Workspace"])


@router.get("/settings", response_model=UserPreferenceResponse)
def get_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = UserRepository(db).get_preferences(current_user.id)
    return UserPreferenceResponse.model_validate(pref)


@router.put("/settings", response_model=UserPreferenceResponse)
def update_settings(
    payload: UserPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = UserRepository(db)
    pref = repo.get_preferences(current_user.id)
    updated = repo.update_preferences(pref, payload.model_dump(exclude_unset=True))
    repo.log_audit("UPDATE_PREFERENCES", user_id=current_user.id, resource="settings")
    return UserPreferenceResponse.model_validate(updated)


@router.get("/watchlists", response_model=list[WatchlistResponse])
def list_watchlists(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = UserRepository(db).list_watchlists(current_user.id)
    return [WatchlistResponse.model_validate(w) for w in items]


@router.post("/watchlists", response_model=WatchlistResponse, status_code=status.HTTP_201_CREATED)
def create_watchlist(
    payload: WatchlistCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = UserRepository(db)
    wl = repo.create_watchlist(current_user.id, payload.name, payload.description, payload.symbols)
    repo.log_audit("CREATE_WATCHLIST", user_id=current_user.id, resource=f"watchlist:{wl.id}")
    return WatchlistResponse.model_validate(wl)


@router.put("/watchlists/{watchlist_id}", response_model=WatchlistResponse)
def update_watchlist(
    watchlist_id: int,
    payload: WatchlistUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = UserRepository(db)
    wl = repo.get_watchlist(current_user.id, watchlist_id)
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found.")
    updated = repo.update_watchlist(wl, payload.model_dump(exclude_unset=True))
    return WatchlistResponse.model_validate(updated)


@router.delete("/watchlists/{watchlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_watchlist(
    watchlist_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = UserRepository(db)
    wl = repo.get_watchlist(current_user.id, watchlist_id)
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found.")
    repo.delete_watchlist(wl)
    repo.log_audit("DELETE_WATCHLIST", user_id=current_user.id, resource=f"watchlist:{watchlist_id}")
    return Response(status_code=status.HTTP_204_NO_CONTENT)

