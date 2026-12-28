from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


def get_market_session_info(now: datetime | None = None) -> dict:
    """Return Indian equity derivatives market session state (IST).

    NSE F&O Regular Hours: Mon-Fri, 09:15 to 15:30 IST.
    Pre-Open: 09:00 to 09:15 IST.
    Post-Close: 15:30 to 16:00 IST.
    """
    current_utc = now or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)
    ist_now = current_utc.astimezone(IST)
    weekday = ist_now.weekday()  # 0=Mon, 6=Sun
    t = ist_now.time()

    if weekday >= 5:
        status = "CLOSED"
        label = "Weekend Closed"
        is_open = False
    elif time(9, 0) <= t < time(9, 15):
        status = "PRE_OPEN"
        label = "Pre-Open Session"
        is_open = False
    elif time(9, 15) <= t <= time(15, 30):
        status = "OPEN"
        label = "Market Open"
        is_open = True
    elif time(15, 30) < t <= time(16, 0):
        status = "POST_CLOSE"
        label = "Post-Close Session"
        is_open = False
    else:
        status = "CLOSED"
        label = "Market Closed"
        is_open = False

    return {
        "status": status,
        "label": label,
        "is_open": is_open,
        "timezone": "Asia/Kolkata",
        "exchange_time": ist_now.strftime("%Y-%m-%d %H:%M:%S IST"),
        "regular_hours": "09:15 - 15:30 IST",
    }

