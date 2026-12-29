from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.api.deps import get_market_service
from app.core.config import get_settings
from app.providers.dhan_provider import DhanMarketDataProvider
from app.providers.factory import (
    _build_dhan_provider,
    get_market_data_provider,
    persist_dhan_env,
    set_active_provider,
    switch_market_data_provider,
)
from app.schemas.market import (
    AnalyticsSuiteResponse,
    BigOIMovementResponse,
    ConnectingDotsResponse,
    DashboardSummary,
    FuturesOIResponse,
    HistoricalDataResponse,
    OIChartsResponse,
    OIStatsResponse,
    OptionChainResponse,
    PremiumAnalysisResponse,
    TrendingOIResponse,
)
from app.services.market_service import MarketAnalyticsService

router = APIRouter(tags=["Market Analytics"])


class DhanConnectRequest(BaseModel):
    client_id: str = Field(min_length=4, max_length=64)
    access_token: str = Field(min_length=16, max_length=4096)
    persist_env: bool = True


class DhanAutoLoginRequest(BaseModel):
    client_id: str = Field(min_length=4, max_length=64)
    pin: str = Field(min_length=4, max_length=12)
    totp_secret: str = Field(min_length=8, max_length=128)
    persist_env: bool = True


class ProviderSwitchRequest(BaseModel):
    provider: Literal["sample", "dhan", "external"]


@router.get("/provider/health", tags=["System"])
def provider_health():
    """Return health, staleness, and disclosure diagnostics for the active market data provider."""
    return get_market_data_provider().health_check()


@router.post("/provider/dhan/connect", tags=["System"])
def connect_dhan_live(req: DhanConnectRequest):
    """Verify DhanHQ v2 credentials against /v2/profile and activate live market data."""
    candidate = _build_dhan_provider(
        client_id=req.client_id,
        access_token=req.access_token,
    )
    verification = candidate.verify_connection()
    set_active_provider(candidate)
    if req.persist_env:
        persist_dhan_env(req.client_id, req.access_token, provider_mode="dhan")
        get_settings.cache_clear()
    return {
        "connected": True,
        "provider": candidate.provider_name,
        "persisted_to_env": req.persist_env,
        "verification": verification,
        "health": candidate.health_check(),
    }


@router.post("/provider/dhan/renew", tags=["System"])
def renew_dhan_token():
    """Extend active Dhan JWT via /v2/RenewToken (or regenerate via TOTP if configured)."""
    provider = get_market_data_provider()
    if not isinstance(provider, DhanMarketDataProvider):
        raise HTTPException(status_code=400, detail="Dhan live provider is not currently active.")
    res = provider.renew_access_token(allow_totp_fallback=True)
    return {
        **res,
        "health": provider.health_check(),
    }


@router.post("/provider/dhan/configure-auto-login", tags=["System"])
def configure_dhan_auto_login(req: DhanAutoLoginRequest):
    """Configure Dhan Client ID + PIN + TOTP secret for 100% automatic daily token generation."""
    candidate = _build_dhan_provider(
        client_id=req.client_id,
        access_token="",
        pin=req.pin,
        totp_secret=req.totp_secret,
    )
    token_res = candidate.generate_access_token_totp()
    verification = candidate.verify_connection()
    set_active_provider(candidate)
    if req.persist_env:
        persist_dhan_env(
            client_id=req.client_id,
            access_token=candidate.access_token,
            provider_mode="dhan",
            pin=req.pin,
            totp_secret=req.totp_secret,
        )
        get_settings.cache_clear()
    return {
        "connected": True,
        "provider": candidate.provider_name,
        "persisted_to_env": req.persist_env,
        "refresh": token_res,
        "verification": verification,
        "health": candidate.health_check(),
    }


@router.post("/provider/switch", tags=["System"])
def switch_provider(req: ProviderSwitchRequest):
    """Switch active provider between sample dataset, DhanHQ live, and custom external adapter."""
    try:
        active = switch_market_data_provider(req.provider)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "provider": active.provider_name,
        "is_mock": active.is_mock,
        "health": active.health_check(),
    }


@router.get("/instruments")
def list_instruments(service: MarketAnalyticsService = Depends(get_market_service)):
    return service.list_instruments()


@router.get("/dashboard", response_model=DashboardSummary)
def get_dashboard(service: MarketAnalyticsService = Depends(get_market_service)):
    return service.get_dashboard()


@router.get("/futures-oi", response_model=FuturesOIResponse)
def get_futures_oi(
    segment: str = Query(default="all", pattern="^(all|index|equity)$"),
    expiry_type: str = Query(default="current", pattern="^(current|next)$"),
    buildup: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=64),
    sort_by: str = Query(default="oi_change_pct"),
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_futures_oi(
        segment=segment,
        expiry_type=expiry_type,
        buildup=buildup,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@router.get("/trending-oi", response_model=TrendingOIResponse)
def get_trending_oi(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    expiry: Optional[str] = Query(default=None),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m|1h|1d)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_trending_oi(symbol=symbol, expiry=expiry, interval=interval)


@router.get("/big-oi-movement", response_model=BigOIMovementResponse)
def get_big_oi_movement(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    expiry: Optional[str] = Query(default=None),
    threshold_pct: float = Query(default=15.0, ge=1.0, le=500.0),
    option_type: str = Query(default="ALL", pattern="^(ALL|CE|PE)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_big_oi_movements(
        symbol=symbol,
        expiry=expiry,
        threshold_pct=threshold_pct,
        option_type=option_type,
    )


@router.get("/option-chain", response_model=OptionChainResponse)
def get_option_chain(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    expiry: Optional[str] = Query(default=None),
    strike_range: int = Query(default=12, ge=0, le=25),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_option_chain(symbol=symbol, expiry=expiry, strike_range=strike_range)


@router.get("/oi-statistics", response_model=OIStatsResponse)
def get_oi_statistics(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    expiry: Optional[str] = Query(default=None),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_oi_stats(symbol=symbol, expiry=expiry)


@router.get("/oi-charts", response_model=OIChartsResponse)
def get_oi_charts(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    expiry: Optional[str] = Query(default=None),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m|1h|1d)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_oi_charts(symbol=symbol, expiry=expiry, interval=interval)


@router.get("/advance-chart")
def get_advance_chart(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m|1h|1d)$"),
    range_key: str = Query(default="1d", pattern="^(1d|5d|1m|3m|6m|1y|5y)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    """Return dense OHLCV + OI series for the multi-pane Advance Chart terminal."""
    return service.get_advance_chart(symbol=symbol, interval=interval, range_key=range_key)


@router.get("/futures-analysis")
def get_futures_analysis(
    symbol: str = Query(default="BANKNIFTY", min_length=2, max_length=32),
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    expiry_type: str = Query(default="current", pattern="^(current|next)$"),
    date: Optional[str] = Query(default=None),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m|1h)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    """Return interval-wise Futures OI Analysis table + OHLCV/OI series for Futures OI Chart."""
    return service.get_futures_analysis(
        symbol=symbol,
        mode=mode,
        expiry_type=expiry_type,
        selected_date=date,
        interval=interval,
    )


@router.get("/futures-buzz")
def get_futures_buzz(
    index: str = Query(default="NIFTY50", max_length=32),
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=64),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    """Return proportional treemap heatmap items for Futures OI Buzz."""
    return service.get_futures_buzz(
        index_name=index,
        mode=mode,
        selected_date=date,
        search=search,
    )


@router.get("/futures-pre-open")
def get_futures_pre_open(
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    expiry_type: str = Query(default="current", pattern="^(current|next)$"),
    date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=64),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_futures_pre_open(mode=mode, expiry_type=expiry_type, selected_date=date, search=search)


@router.get("/market-movers")
def get_market_movers(
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    asset: str = Query(default="ALL", max_length=32),
    expiry_type: str = Query(default="current", pattern="^(current|next)$"),
    date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=64),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_market_movers(mode=mode, asset=asset, expiry_type=expiry_type, selected_date=date, search=search)


@router.get("/banks-analysis")
def get_banks_analysis(
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    date: Optional[str] = Query(default=None),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_banks_analysis(mode=mode, selected_date=date, interval=interval)


@router.get("/eod-oi-analyzer")
def get_eod_oi_analyzer(
    symbol: str = Query(default="BANKNIFTY", min_length=2, max_length=32),
    expiry_type: str = Query(default="current", pattern="^(current|next)$"),
    days: int = Query(default=45, ge=10, le=120),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_eod_oi_analyzer(symbol=symbol, expiry_type=expiry_type, days=days)


@router.get("/options-strike-analysis")
def get_options_strike_analysis(
    symbol: str = Query(default="BANKNIFTY", min_length=2, max_length=32),
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    expiry: Optional[str] = Query(default=None),
    strike_price: Optional[float] = Query(default=None),
    date: Optional[str] = Query(default=None),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_options_strike_analysis(
        symbol=symbol,
        mode=mode,
        expiry=expiry,
        strike_price=strike_price,
        selected_date=date,
        interval=interval,
    )


@router.get("/options-oi-spurt")
def get_options_oi_spurt(
    symbol: str = Query(default="BANKNIFTY", min_length=2, max_length=32),
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    expiry: Optional[str] = Query(default=None),
    date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=32),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_options_oi_spurt(
        symbol=symbol,
        mode=mode,
        expiry=expiry,
        selected_date=date,
        search=search,
    )


@router.get("/options-premium", response_model=PremiumAnalysisResponse)
def get_options_premium(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    expiry: Optional[str] = Query(default=None),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_premium_analysis(symbol=symbol, expiry=expiry)


@router.get("/historical-data", response_model=HistoricalDataResponse)
def get_historical_data(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    dataset_type: str = Query(default="oi", pattern="^(oi|option_chain|futures|premium)$"),
    date: Optional[str] = Query(default=None),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m|1h|1d)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_historical_data(
        symbol=symbol,
        dataset_type=dataset_type,
        selected_date=date,
        interval=interval,
    )


@router.get("/analytics", response_model=AnalyticsSuiteResponse)
def get_additional_analytics(
    symbol: str = Query(default="NIFTY", min_length=2, max_length=32),
    expiry: Optional[str] = Query(default=None),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_additional_analytics(symbol=symbol, expiry=expiry)


@router.get("/connecting-dots", response_model=ConnectingDotsResponse)
def get_connecting_dots(
    symbol: str = Query(default="BANKNIFTY", min_length=2, max_length=32),
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    date: Optional[str] = Query(default=None),
    interval: str = Query(default="5m", pattern="^(1m|3m|5m|15m|30m|1h)$"),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_connecting_dots(
        symbol=symbol,
        mode=mode,
        selected_date=date,
        interval=interval,
    )


@router.get("/equity-announcements")
def get_equity_announcements(
    search: Optional[str] = Query(default=None, max_length=64),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_equity_announcements(
        search=search,
        start_date=start_date,
        end_date=end_date,
        page=page,
        limit=limit,
    )


@router.get("/fii-dii-capital-market")
def get_fii_dii_capital_market(
    period: str = Query(default="day", pattern="^(day|week|month)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=15, ge=1, le=100),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_fii_dii_capital_market(
        period=period,
        page=page,
        limit=limit,
    )


@router.get("/fii-derivative-stats")
def get_fii_derivative_stats(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=15, ge=1, le=100),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_fii_derivative_stats(page=page, limit=limit)


@router.get("/participant-wise-oi")
def get_participant_wise_oi(
    date: Optional[str] = Query(default=None),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_participant_wise_oi(selected_date=date)


@router.get("/fii-long-short-ratio")
def get_fii_long_short_ratio(
    days: int = Query(default=240, ge=60, le=365),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_fii_long_short_ratio(days=days)


@router.get("/world-indices")
def get_world_indices(service: MarketAnalyticsService = Depends(get_market_service)):
    return service.get_world_indices()


@router.get("/vix-index")
def get_vix_index(
    mode: str = Query(default="live", pattern="^(live|historical)$"),
    date: Optional[str] = Query(default=None),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_vix_index(mode=mode, selected_date=date)


@router.get("/market-holidays")
def get_market_holidays(
    year: int = Query(default=2026, ge=2024, le=2030),
    service: MarketAnalyticsService = Depends(get_market_service),
):
    return service.get_market_holidays(year=year)


@router.get("/update-logs")
def get_update_logs(service: MarketAnalyticsService = Depends(get_market_service)):
    return service.get_update_logs()

