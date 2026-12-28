from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, utcnow


class Exchange(Base, TimestampMixin):
    __tablename__ = "exchanges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(16), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    country: Mapped[str] = mapped_column(String(64), default="India", nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    instruments: Mapped[list["Instrument"]] = relationship(back_populates="exchange")


class Instrument(Base, TimestampMixin):
    __tablename__ = "instruments"
    __table_args__ = (
        UniqueConstraint("exchange_id", "symbol", name="uq_instrument_exchange_symbol"),
        CheckConstraint("lot_size > 0", name="ck_instrument_lot_size_positive"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    exchange_id: Mapped[int] = mapped_column(
        ForeignKey("exchanges.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    symbol: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    instrument_type: Mapped[str] = mapped_column(String(24), nullable=False)  # INDEX | EQUITY
    sector: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    lot_size: Mapped[int] = mapped_column(Integer, nullable=False)
    strike_step: Mapped[float] = mapped_column(Float, default=50.0, nullable=False)
    is_fno_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    exchange: Mapped["Exchange"] = relationship(back_populates="instruments")
    expiries: Mapped[list["Expiry"]] = relationship(
        back_populates="instrument", cascade="all, delete-orphan"
    )


class Expiry(Base, TimestampMixin):
    __tablename__ = "expiries"
    __table_args__ = (
        UniqueConstraint("instrument_id", "expiry_date", name="uq_expiry_instrument_date"),
        Index("ix_expiries_instrument_active", "instrument_id", "is_active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    instrument_id: Mapped[int] = mapped_column(
        ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False
    )
    expiry_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_type: Mapped[str] = mapped_column(String(16), default="weekly", nullable=False)  # weekly | monthly
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    instrument: Mapped["Instrument"] = relationship(back_populates="expiries")


class MarketSnapshot(Base):
    __tablename__ = "market_snapshots"
    __table_args__ = (
        Index("ix_market_snapshots_inst_ts", "instrument_id", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    instrument_id: Mapped[int] = mapped_column(
        ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False
    )
    spot_price: Mapped[float] = mapped_column(Float, nullable=False)
    prev_close: Mapped[float] = mapped_column(Float, nullable=False)
    open_price: Mapped[float] = mapped_column(Float, nullable=False)
    high_price: Mapped[float] = mapped_column(Float, nullable=False)
    low_price: Mapped[float] = mapped_column(Float, nullable=False)
    change: Mapped[float] = mapped_column(Float, nullable=False)
    change_pct: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    vix: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    is_mock: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), default="SAMPLE_DATASET", nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class FuturesOI(Base):
    __tablename__ = "futures_oi"
    __table_args__ = (
        Index("ix_futures_oi_inst_exp_ts", "instrument_id", "expiry_id", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    instrument_id: Mapped[int] = mapped_column(
        ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False
    )
    expiry_id: Mapped[int] = mapped_column(
        ForeignKey("expiries.id", ondelete="CASCADE"), nullable=False
    )
    ltp: Mapped[float] = mapped_column(Float, nullable=False)
    prev_close: Mapped[float] = mapped_column(Float, nullable=False)
    price_change: Mapped[float] = mapped_column(Float, nullable=False)
    price_change_pct: Mapped[float] = mapped_column(Float, nullable=False)
    oi: Mapped[int] = mapped_column(BigInteger, nullable=False)
    prev_oi: Mapped[int] = mapped_column(BigInteger, nullable=False)
    oi_change: Mapped[int] = mapped_column(BigInteger, nullable=False)
    oi_change_pct: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[int] = mapped_column(BigInteger, nullable=False)
    basis: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    buildup_type: Mapped[str] = mapped_column(String(32), nullable=False)
    is_mock: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class OptionChainRow(Base):
    __tablename__ = "option_chain"
    __table_args__ = (
        Index("ix_option_chain_inst_exp_strike", "instrument_id", "expiry_id", "strike_price"),
        Index("ix_option_chain_ts", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    instrument_id: Mapped[int] = mapped_column(
        ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False
    )
    expiry_id: Mapped[int] = mapped_column(
        ForeignKey("expiries.id", ondelete="CASCADE"), nullable=False
    )
    strike_price: Mapped[float] = mapped_column(Float, nullable=False)
    # CALL side
    ce_ltp: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    ce_change: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    ce_volume: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    ce_oi: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    ce_oi_change: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    ce_iv: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    ce_bid: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    ce_ask: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    # PUT side
    pe_ltp: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    pe_change: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    pe_volume: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    pe_oi: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    pe_oi_change: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    pe_iv: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    pe_bid: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    pe_ask: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    is_mock: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class OIMovement(Base):
    __tablename__ = "oi_movements"
    __table_args__ = (
        Index("ix_oi_movements_inst_ts", "instrument_id", "timestamp"),
        Index("ix_oi_movements_type", "option_type"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    instrument_id: Mapped[int] = mapped_column(
        ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False
    )
    expiry_id: Mapped[int] = mapped_column(
        ForeignKey("expiries.id", ondelete="CASCADE"), nullable=False
    )
    strike_price: Mapped[float] = mapped_column(Float, nullable=False)
    option_type: Mapped[str] = mapped_column(String(4), nullable=False)  # CE | PE
    oi: Mapped[int] = mapped_column(BigInteger, nullable=False)
    oi_change: Mapped[int] = mapped_column(BigInteger, nullable=False)
    oi_change_pct: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[int] = mapped_column(BigInteger, nullable=False)
    ltp: Mapped[float] = mapped_column(Float, nullable=False)
    significance: Mapped[str] = mapped_column(String(24), default="HIGH", nullable=False)
    interpretation: Mapped[str] = mapped_column(String(64), nullable=False)
    is_mock: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class HistoricalMarketData(Base):
    __tablename__ = "historical_market_data"
    __table_args__ = (
        Index("ix_hist_market_inst_interval_ts", "instrument_id", "interval", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    instrument_id: Mapped[int] = mapped_column(
        ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False
    )
    interval: Mapped[str] = mapped_column(String(16), nullable=False)  # 1m, 3m, 5m, 15m, 1d
    open_price: Mapped[float] = mapped_column(Float, nullable=False)
    high_price: Mapped[float] = mapped_column(Float, nullable=False)
    low_price: Mapped[float] = mapped_column(Float, nullable=False)
    close_price: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    call_oi: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    put_oi: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    pcr: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    is_mock: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

