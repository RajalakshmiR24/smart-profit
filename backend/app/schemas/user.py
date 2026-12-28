from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class UserPreferenceUpdate(BaseModel):
    default_instrument: Optional[str] = Field(default=None, min_length=2, max_length=32)
    default_interval: Optional[str] = Field(default=None, pattern="^(1m|3m|5m|15m|30m|1h|1d)$")
    auto_refresh_seconds: Optional[int] = Field(default=None, ge=5, le=300)
    theme: Optional[str] = Field(default=None, pattern="^(dark|slate|midnight)$")
    oi_alert_threshold_pct: Optional[float] = Field(default=None, ge=1.0, le=500.0)
    compact_tables: Optional[bool] = None


class UserPreferenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    default_instrument: str
    default_interval: str
    auto_refresh_seconds: int
    theme: str
    oi_alert_threshold_pct: float
    compact_tables: bool
    updated_at: datetime


class WatchlistCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: Optional[str] = Field(default=None, max_length=255)
    symbols: list[str] = Field(default_factory=list, max_length=50)


class WatchlistUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    description: Optional[str] = Field(default=None, max_length=255)
    symbols: Optional[list[str]] = Field(default=None, max_length=50)


class WatchlistResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str] = None
    symbols: list[str]
    created_at: datetime
    updated_at: datetime

