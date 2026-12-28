import asyncio
import logging
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages active WebSocket clients with channel subscriptions."""

    def __init__(self) -> None:
        self._connections: dict[WebSocket, dict[str, Any]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, symbol: str = "NIFTY", user_id: str | None = None) -> None:
        await websocket.accept()
        async with self._lock:
            self._connections[websocket] = {
                "symbol": symbol.upper(),
                "user_id": user_id,
                "connected_at": datetime.now(timezone.utc).isoformat(),
            }
        logger.info("WebSocket connected (symbol=%s, authenticated=%s, total=%d)", symbol, bool(user_id), len(self._connections))

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._connections.pop(websocket, None)
        logger.info("WebSocket disconnected (total=%d)", len(self._connections))

    async def update_subscription(self, websocket: WebSocket, symbol: str) -> None:
        async with self._lock:
            if websocket in self._connections:
                self._connections[websocket]["symbol"] = symbol.upper()

    async def broadcast_json(self, payload: dict[str, Any], symbol: str | None = None) -> None:
        async with self._lock:
            targets = [
                ws for ws, meta in self._connections.items()
                if symbol is None or meta["symbol"] == symbol.upper()
            ]
        stale: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            await self.disconnect(ws)

    @property
    def active_count(self) -> int:
        return len(self._connections)


ws_manager = ConnectionManager()

