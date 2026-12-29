import asyncio
import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import Base, engine
from app.core.errors import register_exception_handlers
from app.core.logging import setup_logging
from app.core.rate_limit import InMemoryRateLimiter, RateLimitMiddleware
from app.core.security import decode_token
from app.models import market as _market_models  # noqa: F401
from app.models import paper_trading as _paper_models  # noqa: F401
from app.models import user as _user_models  # noqa: F401
from app.providers.dhan_provider import DhanMarketDataProvider
from app.providers.factory import get_market_data_provider
from app.services.market_service import MarketAnalyticsService
from app.websocket.manager import ws_manager

settings = get_settings()
setup_logging(debug=settings.debug)
logger = logging.getLogger(__name__)


async def _market_broadcast_loop() -> None:
    """Periodically broadcast market metadata snapshots to subscribed WebSocket clients."""
    while True:
        try:
            if ws_manager.active_count > 0:
                provider = get_market_data_provider()
                service = MarketAnalyticsService(provider)
                dash = service.get_dashboard()
                await ws_manager.broadcast_json({
                    "type": "market_snapshot",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "is_mock": dash["meta"]["is_mock"],
                    "data_source": dash["meta"]["data_source"],
                    "market_session": dash["meta"]["market_session"],
                    "indices": [
                        {
                            "symbol": idx["symbol"],
                            "spot_price": idx["spot_price"],
                            "change": idx["change"],
                            "change_pct": idx["change_pct"],
                            "pcr": idx["pcr"],
                        }
                        for idx in dash["indices"]
                    ],
                })
        except Exception as exc:
            logger.warning("WebSocket broadcast loop error: %s", exc)
        await asyncio.sleep(12)


async def _dhan_token_auto_renew_loop() -> None:
    """Periodically renew active Dhan JWT tokens well before the 24h expiry window."""
    # Small startup delay so app boots immediately
    await asyncio.sleep(5)
    interval_seconds = max(1800.0, float(settings.dhan_auto_renew_hours) * 3600.0)
    while True:
        try:
            provider = get_market_data_provider()
            if isinstance(provider, DhanMarketDataProvider) and provider._is_configured():
                res = await asyncio.to_thread(provider.renew_access_token, True)
                logger.info(
                    "Dhan token auto-refresh succeeded (mode=%s, expiry=%s)",
                    res.get("mode"),
                    res.get("expiry_time"),
                )
        except Exception as exc:
            logger.warning("Dhan token auto-refresh skipped/failed: %s", exc)
        await asyncio.sleep(interval_seconds)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure schema exists for local SQLite dev; use Alembic migrations in PostgreSQL prod
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(bind=engine)
    broadcast_task = asyncio.create_task(_market_broadcast_loop())
    renew_task = asyncio.create_task(_dhan_token_auto_renew_loop())
    logger.info("Smart Profit API started (provider=%s, env=%s)", settings.market_data_provider, settings.environment)
    yield
    broadcast_task.cancel()
    renew_task.cancel()
    for task in (broadcast_task, renew_task):
        try:
            await task
        except asyncio.CancelledError:
            pass


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Smart Profit institutional derivatives & Open Interest analytics API. "
            "Clearly distinguishes development sample datasets from authorized live feeds."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(
        RateLimitMiddleware,
        limiter=InMemoryRateLimiter(limit_per_minute=settings.rate_limit_per_minute),
    )

    register_exception_handlers(app)
    app.include_router(api_router, prefix="/api/v1")

    @app.get("/health", tags=["System"])
    def health():
        provider = get_market_data_provider()
        return {
            "status": "ok",
            "service": settings.app_name,
            "version": settings.app_version,
            "environment": settings.environment,
            "provider": provider.provider_name,
            "is_mock_data": provider.is_mock,
            "ws_connections": ws_manager.active_count,
        }

    @app.websocket("/ws/market")
    async def market_ws(
        websocket: WebSocket,
        symbol: str = Query(default="NIFTY"),
        token: str | None = Query(default=None),
    ):
        user_id: str | None = None
        if token:
            decoded = decode_token(token, expected_type="access")
            if not decoded:
                await websocket.close(code=4401, reason="Invalid authentication token")
                return
            user_id = str(decoded.get("sub"))

        await ws_manager.connect(websocket, symbol=symbol, user_id=user_id)
        try:
            service = MarketAnalyticsService(get_market_data_provider())
            dash = service.get_dashboard()
            await websocket.send_json({
                "type": "connected",
                "symbol": symbol.upper(),
                "authenticated": bool(user_id),
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "is_mock": dash["meta"]["is_mock"],
                "data_source": dash["meta"]["data_source"],
                "data_label": dash["meta"]["data_label"],
                "market_session": dash["meta"]["market_session"],
                "indices": [
                    {
                        "symbol": idx["symbol"],
                        "spot_price": idx["spot_price"],
                        "change": idx["change"],
                        "change_pct": idx["change_pct"],
                        "pcr": idx["pcr"],
                    }
                    for idx in dash["indices"]
                ],
            })

            while True:
                raw_msg = await websocket.receive_text()
                try:
                    msg = json.loads(raw_msg)
                except json.JSONDecodeError:
                    await websocket.send_json({"type": "error", "message": "Invalid JSON message"})
                    continue

                action = msg.get("action")
                if action == "ping":
                    await websocket.send_json({"type": "pong", "timestamp": datetime.now(timezone.utc).isoformat()})
                elif action == "subscribe" and msg.get("symbol"):
                    new_sym = str(msg["symbol"]).upper()
                    await ws_manager.update_subscription(websocket, new_sym)
                    await websocket.send_json({"type": "subscribed", "symbol": new_sym})
        except WebSocketDisconnect:
            await ws_manager.disconnect(websocket)
        except Exception as exc:
            logger.debug("WebSocket closed with exception: %s", exc)
            await ws_manager.disconnect(websocket)

    return app


app = create_app()

