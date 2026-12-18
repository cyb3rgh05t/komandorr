"""Daily stats: per-day counters plus collectors for the numbers in the daily Telegram digest."""

import json
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional

import httpx

from app.utils.localtime import get_tz, local_date_str
from app.utils.logger import logger

_STATE_FILE = Path(__file__).parent.parent.parent / "data" / "daily_stats.json"
_KEEP_DAYS = 14
_lock = threading.Lock()
_state: Optional[Dict[str, Any]] = None


# ── counter store ─────────────────────────────────────────────────


def _load() -> Dict[str, Any]:
    global _state
    state = _state
    if state is None:
        try:
            state = json.loads(_STATE_FILE.read_text()) if _STATE_FILE.exists() else {}
        except Exception as e:
            logger.warning(f"Could not load daily stats: {e}")
            state = {}
        state.setdefault("days", {})
        state.setdefault("baselines", {})
        state.setdefault("details", {})
        _state = state
    return state


def _save() -> None:
    state = _load()
    cutoff = local_date_str(_KEEP_DAYS)
    state["days"] = {d: v for d, v in state["days"].items() if d >= cutoff}
    state["details"] = {d: v for d, v in state["details"].items() if d >= cutoff}
    try:
        _STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        _STATE_FILE.write_text(json.dumps(state))
    except Exception as e:
        logger.warning(f"Could not save daily stats: {e}")


def record_event(key: str, amount: int = 1) -> None:
    """Add *amount* to today's counter *key*."""
    if amount <= 0:
        return
    with _lock:
        day = _load()["days"].setdefault(local_date_str(), {})
        day[key] = int(day.get(key, 0)) + int(amount)
        _save()


def record_error(key: str, name: str, info: str = "") -> None:
    """Count one incident in *key* and remember what failed, when and why."""
    with _lock:
        state = _load()
        today = local_date_str()
        day = state["days"].setdefault(today, {})
        day[key] = int(day.get(key, 0)) + 1
        entries = state["details"].setdefault(today, {}).setdefault(key, [])
        entries.append(
            {
                "t": datetime.now(timezone.utc).astimezone(get_tz()).strftime("%H:%M"),
                "name": name,
                "info": info,
            }
        )
        _save()


def get_error_details(date_str: str, key: str) -> list[Dict[str, str]]:
    with _lock:
        return list(_load()["details"].get(date_str, {}).get(key, []))


def summarize_errors(
    entries: list[Dict[str, str]], max_names: int = 5, max_times: int = 3
) -> list[str]:
    """One line per failing name: what happened, how often and at which times."""
    grouped: Dict[tuple[str, str], list[str]] = {}
    for entry in entries:
        grouped.setdefault((entry["name"], entry.get("info", "")), []).append(
            entry["t"]
        )
    lines = []
    for (name, info), times in list(grouped.items())[:max_names]:
        shown = ", ".join(times[:max_times])
        if len(times) > max_times:
            shown += ", …"
        label = f"{name}: {info}" if info else name
        lines.append(f"{label} ×{len(times)} ({shown})" if len(times) > 1 else f"{label} ({shown})")
    if len(grouped) > max_names:
        lines.append(f"+{len(grouped) - max_names} more")
    return lines


def record_max(key: str, value: int) -> None:
    """Raise today's counter *key* to *value* if it is higher."""
    if value <= 0:
        return
    with _lock:
        day = _load()["days"].setdefault(local_date_str(), {})
        if value > int(day.get(key, 0)):
            day[key] = int(value)
            _save()


def record_cumulative(key: str, source: str, current: int) -> None:
    """Add the growth of a cumulative counter (e.g. scans processed) to today's *key*.

    The first observation only stores a baseline; a counter that went down was
    reset by its source, so its new value counts as growth.
    """
    with _lock:
        state = _load()
        baseline_key = f"{key}:{source}"
        previous = state["baselines"].get(baseline_key)
        if previous == current:
            return
        state["baselines"][baseline_key] = current
        if previous is not None:
            delta = current - previous if current >= previous else current
            if delta > 0:
                day = state["days"].setdefault(local_date_str(), {})
                day[key] = int(day.get(key, 0)) + delta
        _save()


def get_counters(date_str: str) -> Dict[str, int]:
    with _lock:
        return dict(_load()["days"].get(date_str, {}))


# ── collectors ────────────────────────────────────────────────────


def day_bounds(day: datetime) -> tuple[datetime, datetime]:
    """Start/end of the local day containing *day*, as naive UTC (the DB convention)."""
    start_local = day.replace(hour=0, minute=0, second=0, microsecond=0)
    end_local = start_local + timedelta(days=1)
    to_naive_utc = lambda d: d.astimezone(timezone.utc).replace(tzinfo=None)
    return to_naive_utc(start_local), to_naive_utc(end_local)


def collect_vod_peak(date_str: str) -> int:
    from app.database import db, DailyPeakDB

    session = db.get_session()
    try:
        row = session.query(DailyPeakDB).filter(DailyPeakDB.date == date_str).first()
        return int(row.peak_concurrent) if row else 0  # type: ignore
    except Exception as e:
        logger.debug(f"Daily stats: VOD peak failed: {e}")
        return 0
    finally:
        session.close()


def collect_traffic_totals() -> Dict[str, tuple[float, float]]:
    """Current cumulative upload/download counters (GB) per service."""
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


def collect_unionfs() -> list[tuple[str, float, float]]:
    """(service name, free GB, total GB) for every reported unionfs mount."""
    from app.services.monitor import monitor

    mounts = []
    for service in monitor.get_all_services():
        storage = getattr(service, "storage", None)
        if not storage:
            continue
        for path in getattr(storage, "storage_paths", []) or []:
            if "unionfs" in str(path.path).lower() and path.total:
                mounts.append(
                    (service.name, float(path.free or 0), float(path.total or 0))
                )
    return sorted(mounts, key=lambda m: m[0].lower())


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
        logger.debug(f"Daily stats: uploader unreachable: {e}")
        return None


async def collect_downloads(day: datetime) -> Optional[tuple[int, int]]:
    """(movies, episodes) imported today across all Radarr/Sonarr instances."""
    from app.api.arr_activity import fetch_arr_api, load_arr_config

    start, _ = day_bounds(day)
    page_size = 500
    movies = episodes = 0
    reached = False

    for inst in load_arr_config().get("instances", []):
        url, api_key = inst.get("url", ""), inst.get("api_key", "")
        if not url or not api_key:
            continue
        is_movie = inst.get("type") == "radarr"
        for page in range(1, 6):
            data = await fetch_arr_api(
                url,
                api_key,
                "api/v3/history",
                {
                    "page": page,
                    "pageSize": page_size,
                    "sortKey": "date",
                    "sortDirection": "descending",
                },
            )
            if data.get("error"):
                break
            reached = True
            records = data.get("records") or []
            older = False
            for record in records:
                try:
                    when = datetime.strptime(str(record.get("date"))[:19], "%Y-%m-%dT%H:%M:%S")
                except ValueError:
                    continue
                if when < start:
                    older = True
                    break
                if "imported" in str(record.get("eventType", "")).lower():
                    if is_movie:
                        movies += 1
                    else:
                        episodes += 1
            if older or len(records) < page_size:
                break

    return (movies, episodes) if reached else None


# ── formatting ────────────────────────────────────────────────────


def format_size_gb(gb: float) -> str:
    """Format a size given in GB as MB, GB or TB."""
    if gb >= 1024:
        return f"{gb / 1024:.2f} TB"
    if gb >= 1:
        return f"{gb:.2f} GB"
    return f"{gb * 1024:.0f} MB"
