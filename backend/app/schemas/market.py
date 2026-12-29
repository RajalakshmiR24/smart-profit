from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class DataMeta(BaseModel):
    """Metadata attached to every market response so mock vs live data is explicit."""

    is_mock: bool = Field(description="True when served from development sample dataset")
    data_source: str = Field(description="SAMPLE_DATASET or authorized provider identifier")
    data_label: str = Field(description="Human-readable disclosure label")
    provider_status: str = "HEALTHY"
    is_stale: bool = False
    timestamp: datetime
    market_session: dict[str, Any]


class InstrumentItem(BaseModel):
    symbol: str
    name: str
    exchange: str
    instrument_type: Literal["INDEX", "EQUITY"]
    sector: Optional[str] = None
    lot_size: int
    strike_step: float
    expiries: list[str]
    current_expiry: str
    next_expiry: str


class IndexQuote(BaseModel):
    symbol: str
    name: str
    spot_price: float
    prev_close: float
    open_price: float
    high_price: float
    low_price: float
    change: float
    change_pct: float
    volume: int
    pcr: float
    total_call_oi: int
    total_put_oi: int
    sentiment: str
    sparkline: list[float]


class GlobalIndicator(BaseModel):
    symbol: str
    name: str
    region: str
    price: float
    change: float
    change_pct: float
    status: str


class MoverItem(BaseModel):
    symbol: str
    name: str
    ltp: float
    change_pct: float
    oi_change_pct: float
    buildup_type: str
    volume: int


class DashboardSummary(BaseModel):
    indices: list[IndexQuote]
    global_markets: list[GlobalIndicator]
    india_vix: dict[str, Any]
    market_sentiment: dict[str, Any]
    top_gainers: list[MoverItem]
    top_losers: list[MoverItem]
    activity_summary: dict[str, Any]
    intraday_chart: list[dict[str, Any]]
    meta: DataMeta


class FuturesOIRow(BaseModel):
    symbol: str
    name: str
    instrument_type: Literal["INDEX", "EQUITY"]
    sector: str
    expiry: str
    lot_size: int
    spot_price: float
    ltp: float
    prev_close: float
    price_change: float
    price_change_pct: float
    basis: float
    oi: int
    prev_oi: int
    oi_change: int
    oi_change_pct: float
    volume: int
    rollover_pct: float
    buildup_type: str
    buildup_signal: str
    historical_oi_5d: list[int]


class FuturesOIResponse(BaseModel):
    rows: list[FuturesOIRow]
    summary: dict[str, Any]
    meta: DataMeta


class TrendingOIPoint(BaseModel):
    time: str
    timestamp: str
    spot_price: float
    call_oi: int
    put_oi: int
    call_oi_change: int
    put_oi_change: int
    diff_oi: int
    diff_oi_pct: float
    pcr: float
    call_writing: str
    put_writing: str
    sentiment: str
    interpretation: str


class TrendingOIResponse(BaseModel):
    symbol: str
    expiry: str
    interval: str
    latest: TrendingOIPoint
    series: list[TrendingOIPoint]
    summary: dict[str, Any]
    meta: DataMeta


class BigOIMovementItem(BaseModel):
    id: str
    symbol: str
    expiry: str
    strike_price: float
    option_type: Literal["CE", "PE"]
    ltp: float
    price_change_pct: float
    oi: int
    oi_change: int
    oi_change_pct: float
    volume: int
    volume_change_pct: float
    iv: float
    significance: Literal["EXTREME", "HIGH", "MODERATE"]
    interpretation: str
    detected_at: str
    history: list[dict[str, Any]]


class BigOIMovementResponse(BaseModel):
    symbol: str
    expiry: str
    threshold_pct: float
    movements: list[BigOIMovementItem]
    summary: dict[str, Any]
    meta: DataMeta


class OptionSide(BaseModel):
    ltp: float
    change: float
    change_pct: float
    volume: int
    oi: int
    oi_change: int
    oi_change_pct: float
    iv: float
    bid: float
    ask: float
    delta: float
    buildup: str


class OptionChainStrike(BaseModel):
    strike_price: float
    is_atm: bool
    is_itm_call: bool
    is_itm_put: bool
    call: OptionSide
    put: OptionSide
    strike_pcr: float


class OptionChainResponse(BaseModel):
    symbol: str
    expiry: str
    spot_price: float
    atm_strike: float
    max_pain: float
    pcr: float
    total_call_oi: int
    total_put_oi: int
    total_call_oi_change: int
    total_put_oi_change: int
    total_call_volume: int
    total_put_volume: int
    strikes: list[OptionChainStrike]
    meta: DataMeta


class OIStatsResponse(BaseModel):
    symbol: str
    expiry: str
    spot_price: float
    atm_strike: float
    max_pain: float
    total_call_oi: int
    total_put_oi: int
    total_call_oi_change: int
    total_put_oi_change: int
    pcr_oi: float
    pcr_volume: float
    pcr_oi_change: float
    atm_call_oi: int
    atm_put_oi: int
    highest_call_oi_strike: float
    highest_put_oi_strike: float
    support_zones: list[float]
    resistance_zones: list[float]
    participation: dict[str, Any]
    strike_distribution: list[dict[str, Any]]
    meta: DataMeta


class OIChartsResponse(BaseModel):
    symbol: str
    expiry: str
    interval: str
    candles: list[dict[str, Any]]
    strike_oi: list[dict[str, Any]]
    price_vs_oi: list[dict[str, Any]]
    call_vs_put_trend: list[dict[str, Any]]
    meta: DataMeta


class PremiumAnalysisResponse(BaseModel):
    symbol: str
    expiry: str
    spot_price: float
    atm_strike: float
    atm_straddle_premium: float
    rows: list[dict[str, Any]]
    historical_premium: list[dict[str, Any]]
    summary: dict[str, Any]
    meta: DataMeta


class HistoricalDataResponse(BaseModel):
    symbol: str
    dataset_type: str
    selected_date: str
    interval: str
    records: list[dict[str, Any]]
    summary: dict[str, Any]
    meta: DataMeta


class AnalyticsSuiteResponse(BaseModel):
    symbol: str
    expiry: str
    participant_oi: list[dict[str, Any]]
    fii_dii_activity: list[dict[str, Any]]
    eod_oi_analysis: list[dict[str, Any]]
    active_strikes_iv: list[dict[str, Any]]
    market_breadth: dict[str, Any]
    straddle_strangle: dict[str, Any]
    meta: DataMeta


SignalDirection = Literal["UP", "DOWN", "NEUTRAL"]


class ConnectingDotsRow(BaseModel):
    index: int
    date_time: str
    timestamp: str
    trend: Literal["Ext. Bullish", "Bullish", "Neutral", "Bearish", "Ext. Bearish"]
    bull_count: int
    bear_count: int
    dow_jones: SignalDirection
    vix: SignalDirection
    volume: SignalDirection
    active_strike_iv: SignalDirection
    active_strike_oi: SignalDirection
    oi_inter: SignalDirection
    vwap: SignalDirection
    supertrend: SignalDirection
    rsi: SignalDirection
    price: SignalDirection
    daily_trend: SignalDirection
    spot_price: float
    rsi_value: float
    notes: dict[str, str] = Field(default_factory=dict)


class ConnectingDotsResponse(BaseModel):
    mode: Literal["live", "historical"]
    symbol: str
    selected_date: str
    interval: str
    total_rows: int
    rows: list[ConnectingDotsRow]
    summary: dict[str, Any]
    min_date: Optional[str] = None
    max_date: Optional[str] = None
    available_dates: list[str] = []
    meta: DataMeta

