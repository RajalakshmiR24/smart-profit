"""DhanHQ v2 Token Renewal & TOTP Auto-Login Helpers (pure stdlib, zero extra deps).

Official documented DhanHQ endpoints:
  - GET  https://api.dhan.co/v2/RenewToken         (extends an *active* JWT for another 24h)
  - POST https://auth.dhan.co/app/generateAccessToken (generates a fresh JWT via Client ID + PIN + TOTP)

Security: Never logs or returns PINs, TOTP secrets, OTP codes, or full tokens in error messages.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import struct
import time
from typing import Any

import httpx

from app.core.errors import AppError

logger = logging.getLogger(__name__)
DHAN_AUTH_BASE_URL = "https://auth.dhan.co"


def generate_totp(secret: str, for_time: int | None = None, step: int = 30, digits: int = 6) -> str:
    """Compute an RFC 6238 6-digit TOTP code from a Base32 shared secret."""
    normalized = "".join(secret.strip().upper().split())
    if not normalized:
        raise ValueError("TOTP secret is empty.")
    # Pad Base32 string to a multiple of 8 characters
    padding = (-len(normalized)) % 8
    try:
        key = base64.b32decode(normalized + ("=" * padding), casefold=True)
    except Exception as exc:
        raise ValueError("Invalid Base32 TOTP secret.") from exc

    timestamp = int(time.time()) if for_time is None else int(for_time)
    counter = timestamp // step
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(code_int % (10**digits)).zfill(digits)


def _extract_token(payload: dict[str, Any]) -> tuple[str | None, str | None]:
    """Extract (access_token, expiry_time) across DhanHQ v2 response key variations."""
    data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
    token = (
        payload.get("accessToken")
        or payload.get("access_token")
        or payload.get("token")
        or data.get("accessToken")
        or data.get("access_token")
        or data.get("token")
    )
    expiry = (
        payload.get("expiryTime")
        or payload.get("expiry_time")
        or data.get("expiryTime")
        or data.get("expiry_time")
    )
    return (str(token).strip() if token else None, str(expiry).strip() if expiry else None)


def _extract_dhan_error_summary(payload: dict[str, Any]) -> str:
    """Safely extract Dhan's error reason without ever echoing credentials."""
    if not isinstance(payload, dict):
        return ""
    status = payload.get("status")
    msg = (
        payload.get("errorMessage")
        or payload.get("message")
        or payload.get("remarks")
        or payload.get("error")
        or payload.get("detail")
    )
    if isinstance(msg, dict):
        msg = msg.get("error_message") or msg.get("message") or str(msg)
    code = payload.get("errorCode") or payload.get("errorType")
    parts = [str(p).strip() for p in (status, code, msg) if p]
    if parts:
        return " | ".join(parts)
    keys = ", ".join(sorted(payload.keys()))
    return f"keys: {keys}" if keys else ""


def renew_dhan_access_token(
    client_id: str,
    access_token: str,
    base_url: str = "https://api.dhan.co/v2",
    timeout_seconds: int = 10,
) -> dict[str, Any]:
    """Extend a currently active DhanHQ JWT token for another 24 hours via /v2/RenewToken."""
    if not client_id.strip() or not access_token.strip():
        raise AppError(
            "Dhan Client ID and current Access Token are required to renew.",
            status_code=400,
            code="DHAN_RENEW_MISSING_CREDS",
        )
    url = f"{base_url.rstrip('/')}/RenewToken"
    headers = {
        "Accept": "application/json",
        "access-token": access_token.strip(),
        "dhanClientId": client_id.strip(),
        "User-Agent": "SmartProfit/1.0",
    }
    try:
        with httpx.Client(timeout=timeout_seconds) as client:
            resp = client.get(url, headers=headers)
            if resp.status_code in (401, 403):
                raise AppError(
                    "Current Dhan token is already expired or invalid and cannot be renewed. "
                    "Enable TOTP Auto-Login or paste a fresh token.",
                    status_code=401,
                    code="DHAN_RENEW_EXPIRED",
                )
            resp.raise_for_status()
            payload = resp.json()
    except AppError:
        raise
    except httpx.HTTPError as exc:
        raise AppError(
            f"Dhan RenewToken request failed: {exc.__class__.__name__}",
            status_code=503,
            code="DHAN_UNAVAILABLE",
        ) from exc

    new_token, expiry = _extract_token(payload)
    if not new_token:
        summary = _extract_dhan_error_summary(payload)
        logger.warning("Dhan RenewToken response missing accessToken (%s)", summary)
        detail = f" ({summary})" if summary else ""
        raise AppError(
            f"Dhan RenewToken did not return a new access token{detail}.",
            status_code=502,
            code="DHAN_RENEW_BAD_RESPONSE",
        )
    return {"access_token": new_token, "expiry_time": expiry}


def generate_dhan_access_token_with_totp(
    client_id: str,
    pin: str,
    totp_secret: str,
    timeout_seconds: int = 10,
) -> dict[str, Any]:
    """Generate a fresh 24h DhanHQ JWT access token automatically using PIN + TOTP secret."""
    cid = client_id.strip()
    clean_pin = pin.strip()
    if not cid or not clean_pin or not totp_secret.strip():
        raise AppError(
            "Dhan Client ID, PIN, and TOTP Secret are required for automatic login.",
            status_code=400,
            code="DHAN_TOTP_MISSING_CREDS",
        )
    try:
        otp = generate_totp(totp_secret)
    except ValueError as exc:
        raise AppError(str(exc), status_code=400, code="DHAN_TOTP_INVALID_SECRET") from exc

    url = f"{DHAN_AUTH_BASE_URL}/app/generateAccessToken"
    params = {"dhanClientId": cid, "pin": clean_pin, "totp": otp}
    headers = {"Accept": "application/json", "User-Agent": "SmartProfit/1.0"}
    try:
        with httpx.Client(timeout=timeout_seconds) as client:
            resp = client.post(url, params=params, headers=headers)
            if resp.status_code in (400, 401, 403):
                raise AppError(
                    "Dhan TOTP auto-login rejected. Verify your Client ID, 6-digit PIN, "
                    "and Base32 TOTP secret (and ensure system clock is synced).",
                    status_code=401,
                    code="DHAN_TOTP_FAILED",
                )
            resp.raise_for_status()
            payload = resp.json()
    except AppError:
        raise
    except httpx.HTTPError as exc:
        raise AppError(
            f"Dhan TOTP auth endpoint unreachable: {exc.__class__.__name__}",
            status_code=503,
            code="DHAN_UNAVAILABLE",
        ) from exc

    new_token, expiry = _extract_token(payload)
    if not new_token:
        summary = _extract_dhan_error_summary(payload)
        logger.warning("Dhan TOTP response missing accessToken (%s)", summary)
        detail = f" ({summary})" if summary else ""
        raise AppError(
            f"Dhan TOTP auth did not return an access token{detail}. "
            "Check your Client ID, 6-digit PIN, Base32 TOTP secret, and system clock.",
            status_code=502,
            code="DHAN_TOTP_BAD_RESPONSE",
        )
    return {"access_token": new_token, "expiry_time": expiry}

