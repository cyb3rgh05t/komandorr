"""Daily stats report: what the dashboard shows for one local calendar day (00:00-24:00)."""

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from zoneinfo import ZoneInfo

import httpx

from app.utils.logger import logger


def day_bounds(day: datetime) -> tuple[datetime, datetime]:
    """Start/end of the local day containing *day*, as naive UTC (the DB convention)."""
    start_local = day.replace(hour=0, minute=0, second=0, microsecond=0)
    end_local = start_local + timedelta(days=1)
    to_naive_utc = lambda d: d.astimezone(timezone.utc).replace(tzinfo=None)
    return to_naive_utc(start_local), to_naive_utc(end_local)


def _format_duration(seconds: int) -> str:
    minutes = int(seconds // 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours}h {minutes}m" if hours else f"{minutes}m"


def collect_plex_stats(day: datetime) -> Optional[Dict[str, Any]]:
    from app.database import (
        db,
        WatchHistoryDB,
        DailyPeakDB,
        InviteDB,
        PlexUserDB,
    )

    start, end = day_bounds(day)
    session = db.get_session()
    try:
        items = (
            session.query(WatchHistoryDB)
            .filter(WatchHistoryDB.viewed_at >= start, WatchHistoryDB.viewed_at < end)
            .all()
        )
        titles = Counter()
        users = Counter()
        for item in items:
            name = item.grandparent_title or item.title
            titles[name] += 1
            users[item.username or item.email or "Unknown"] += 1

        peak_row = (
            session.query(DailyPeakDB)
            .filter(DailyPeakDB.date == day.strftime("%Y-%m-%d"))
            .first()
        )
        invites_created = (
            session.query(InviteDB)
            .filter(InviteDB.created_at >= start, InviteDB.created_at < end)
            .count()
        )
        users_added = (
            session.query(PlexUserDB)
            .filter(PlexUserDB.created_at >= start, PlexUserDB.created_at < end)
            .count()
        )
        return {
            "plays": len(items),
            "movies": sum(1 for i in items if i.type == "movie"),
            "episodes": sum(1 for i in items if i.type == "episode"),
            "watch_seconds": sum(i.duration or 0 for i in items),
            "active_users": len(users),
            "top_user": users.most_common(1)[0] if users else None,
            "top_title": titles.most_common(1)[0] if titles else None,
            "peak": peak_row.peak_concurrent if peak_row else 0,
            "invites_created": invites_created,
            "users_added": users_added,
        }
    except Exception as e:
        logger.error(f"Daily report: Plex stats failed: {e}")
        return None
    finally:
        session.close()


def collect_service_stats(day: datetime) -> Dict[str, Any]:
    from app.database import db, ResponseHistoryDB
    from app.services.monitor import monitor

    services = [s for s in monitor.get_all_services() if getattr(s, "enabled", True)]
    counts = Counter(str(s.status) for s in services)
    not_online = [s.name for s in services if str(s.status) != "online"]

    avg_ms = None
    start, end = day_bounds(day)
    session = db.get_session()
    try:
        rows = (
            session.query(ResponseHistoryDB.response_time)
            .filter(
                ResponseHistoryDB.timestamp >= start, ResponseHistoryDB.timestamp < end
            )
            .all()
        )
        values = [r[0] for r in rows if r[0] is not None and r[0] > 0]
        if values:
            avg_ms = sum(values) / len(values)
    except Exception as e:
        logger.debug(f"Daily report: response history failed: {e}")
    finally:
        session.close()

    return {
        "total": len(services),
        "online": counts.get("online", 0),
        "problem": counts.get("problem", 0),
        "offline": counts.get("offline", 0),
        "not_online": not_online,
        "avg_ms": avg_ms,
    }


def collect_traffic_totals() -> Dict[str, tuple[float, float]]:
    """Current cumulative upload/download counters per service."""
    from app.services.monitor import monitor

    totals = {}
    for service in monitor.get_all_services():
        traffic = getattr(service, "traffic", None)
        if traffic and getattr(traffic, "last_updated", None):
            totals[service.id] = (
                float(traffic.total_up or 0),
                float(traffic.total_down or 0),
            )
    return totals


async def collect_uploader_completed() -> Optional[int]:
    from app.config import settings

    base_url = getattr(settings, "UPLOADER_BASE_URL", "")
    if not base_url:
        return None
    try:
        url = f"{base_url.rstrip('/')}/srv/api/jobs/completed_today_stats.php"
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            data = resp.json()
        return int(data.get("count", 0) or 0) if isinstance(data, dict) else None
    except Exception as e:
        logger.debug(f"Daily report: uploader unreachable: {e}")
        return None


def format_plex_lines(plex: Dict[str, Any]) -> Dict[str, str]:
    top_user = plex["top_user"]
    top_title = plex["top_title"]
    return {
        "plays": (
            f"{plex['plays']} ({plex['movies']} movies, {plex['episodes']} episodes)"
            if plex["plays"]
            else "0"
        ),
        "watch_time": _format_duration(plex["watch_seconds"]) if plex["plays"] else "",
        "active_users": str(plex["active_users"]) if plex["plays"] else "",
        "top_user": f"{top_user[0]} ({top_user[1]})" if top_user else "",
        "top_title": f"{top_title[0]} ({top_title[1]})" if top_title else "",
        "peak": str(plex["peak"]),
    }


def local_now(tz: ZoneInfo) -> datetime:
    return datetime.now(tz)
