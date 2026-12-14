"""Date helpers in the configured timezone (Settings -> General -> Timezone)."""

from datetime import datetime
from zoneinfo import ZoneInfo


def get_tz() -> ZoneInfo:
    try:
        from app.config import settings

        return ZoneInfo(settings.TZ)
    except Exception:
        return ZoneInfo("UTC")


def local_now() -> datetime:
    return datetime.now(get_tz())


def local_date_str(days_ago: int = 0) -> str:
    """Calendar day (YYYY-MM-DD) in the configured timezone."""
    from datetime import timedelta

    return (local_now() - timedelta(days=days_ago)).strftime("%Y-%m-%d")
