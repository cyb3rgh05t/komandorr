"""Daily stats: per-day counters, collectors and the report shown in Telegram and in the UI."""

import asyncio
import json
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional

import httpx

from app.utils.localtime import get_tz, local_date_str
from app.utils.logger import logger

_STATE_FILE = Path(__file__).parent.parent.parent / "data" / "daily_stats.json"
_KEEP_DAYS = 30
_COLLECTOR_TIMEOUT = 20  # seconds a slow module may delay the report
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
        state.setdefault("snapshots", {})
        _state = state
    return state


def _save() -> None:
    state = _load()
    cutoff = local_date_str(_KEEP_DAYS)
    for key in ("days", "details", "snapshots"):
        state[key] = {d: v for d, v in state[key].items() if d >= cutoff}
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


def group_errors(entries: list[Dict[str, str]]) -> list[Dict[str, Any]]:
    """One item per failing name and reason: how often and at which times."""
    grouped: Dict[tuple[str, str], list[str]] = {}
    for entry in entries:
        grouped.setdefault((entry["name"], entry.get("info", "")), []).append(
            entry["t"]
        )
    return [
        {"name": name, "info": info, "count": len(times), "times": times}
        for (name, info), times in grouped.items()
    ]


def summarize_groups(
    groups: list[Dict[str, Any]], max_names: int = 5, max_times: int = 3
) -> list[str]:
    """One text line per failing name: what happened, how often and at which times."""
    lines = []
    for item in groups[:max_names]:
        times = item["times"]
        shown = ", ".join(times[:max_times])
        if len(times) > max_times:
            shown += ", …"
        label = f"{item['name']}: {item['info']}" if item["info"] else item["name"]
        lines.append(
            f"{label} ×{len(times)} ({shown})" if len(times) > 1 else f"{label} ({shown})"
        )
    if len(groups) > max_names:
        lines.append(f"+{len(groups) - max_names} more")
    return lines


def summarize_errors(
    entries: list[Dict[str, str]], max_names: int = 5, max_times: int = 3
) -> list[str]:
    return summarize_groups(group_errors(entries), max_names, max_times)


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


# ── report ────────────────────────────────────────────────────────

ERROR_KEYS = {
    "services": "service_errors",
    "vpn": "vpn_errors",
    "nfs": "nfs_errors",
    "posterizarr": "posterizarr_errors",
}


def configured_modules() -> Dict[str, bool]:
    """Which modules exist on this installation; unconfigured ones are left out of the report."""
    from app.config import settings
    from app.services import vod_panel
    from app.services.monitor import monitor

    return {
        "streams": vod_panel.is_configured(*vod_panel.get_vodpanel_config()),
        "services": bool(monitor.get_all_services()),
        "vpn": bool(
            getattr(settings, "VPN_PROXY_INSTANCES", None)
            or getattr(settings, "VPN_PROXY_URL", "")
        ),
        "nfs": bool(getattr(settings, "NFS_MOUNT_INSTANCES", None)),
        "posterizarr": bool(getattr(settings, "POSTERIZARR_INSTANCES", None)),
        "autoscan": bool(getattr(settings, "AUTOSCAN_INSTANCES", None)),
        "uploader": bool(getattr(settings, "UPLOADER_BASE_URL", "")),
    }


def collect_services(day: datetime) -> Dict[str, Any]:
    """Current service states and the average response time of the local day."""
    from app.database import db, ResponseHistoryDB
    from app.services.monitor import monitor

    services = [s for s in monitor.get_all_services() if getattr(s, "enabled", True)]
    counts: Dict[str, int] = {}
    for s in services:
        counts[str(s.status)] = counts.get(str(s.status), 0) + 1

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
            avg_ms = round(sum(values) / len(values))
    except Exception as e:
        logger.debug(f"Daily stats: response history failed: {e}")
    finally:
        session.close()

    return {
        "total": len(services),
        "online": counts.get("online", 0),
        "problem": counts.get("problem", 0),
        "offline": counts.get("offline", 0),
        "not_online": [s.name for s in services if str(s.status) != "online"],
        "avg_ms": avg_ms,
    }


async def _bounded(coro: Any) -> Any:
    """Result of *coro*, or None when it fails or takes too long (a slow module must not block the report)."""
    try:
        return await asyncio.wait_for(coro, _COLLECTOR_TIMEOUT)
    except Exception as e:
        logger.debug(f"Daily stats: collector skipped: {type(e).__name__}")
        return None


async def build_report(
    now: datetime, traffic: Optional[tuple[float, float]] = None
) -> Dict[str, Any]:
    """Everything the dashboard knows about the local day of *now*, as plain data.

    *traffic* is the upload/download growth in GB since the previous report (the caller owns that baseline).
    """
    date = now.strftime("%Y-%m-%d")
    counters = get_counters(date)
    modules = configured_modules()

    uploads, downloads = await asyncio.gather(
        _bounded(collect_uploader_completed()), _bounded(collect_downloads(now))
    )

    def errors(module: str) -> Dict[str, Any]:
        key = ERROR_KEYS[module]
        return {
            "count": int(counters.get(key, 0)),
            "groups": group_errors(get_error_details(date, key)),
        }

    unionfs = []
    for name, free, total in collect_unionfs():
        unionfs.append(
            {
                "name": name,
                "free_gb": round(free, 2),
                "total_gb": round(total, 2),
                "used_percent": round((total - free) / total * 100, 1),
            }
        )

    return {
        "date": date,
        "generated_at": now.isoformat(),
        "partial": False,
        "modules": modules,
        "streams": {
            "live_peak": int(counters.get("live_peak", 0)),
            "vod_peak": collect_vod_peak(date),
        },
        "errors": {module: errors(module) for module in ERROR_KEYS},
        "posterizarr_created": int(counters.get("posterizarr_created", 0)),
        "traffic": (
            {"up_gb": round(traffic[0], 3), "down_gb": round(traffic[1], 3)}
            if traffic
            else None
        ),
        "unionfs": unionfs,
        "uploads": uploads,
        "autoscans": (
            int(counters.get("autoscan_processed", 0)) if modules["autoscan"] else None
        ),
        "downloads": (
            {"movies": downloads[0], "episodes": downloads[1]} if downloads else None
        ),
        "services": collect_services(now),
    }


def report_to_sections(report: Dict[str, Any]) -> list[tuple]:
    """The Telegram digest: ``(emoji, title, rows)`` sections, rows being ``(label, value[, details])``."""
    modules = report["modules"]
    errors = report["errors"]

    def count(module: str) -> str:
        value = errors[module]["count"]
        return f"{value} ✅" if value == 0 else f"{value} ⚠️"

    def details(module: str) -> list[str]:
        return summarize_groups(errors[module]["groups"])

    sections: list[tuple] = []

    if modules["streams"]:
        sections.append(
            (
                "📺",
                "Streams",
                [
                    ("Live TV peak", str(report["streams"]["live_peak"])),
                    ("VOD peak", str(report["streams"]["vod_peak"])),
                ],
            )
        )

    rows: list[tuple] = []
    for module, label in (("services", "Services"), ("vpn", "VPN"), ("nfs", "NFS")):
        if modules[module]:
            rows.append((label, count(module), details(module)))
    sections.append(("🚨", "Errors", rows))

    if modules["posterizarr"]:
        sections.append(
            (
                "🖼",
                "Posterizarr",
                [
                    ("Created", str(report["posterizarr_created"])),
                    ("Errors", count("posterizarr"), details("posterizarr")),
                ],
            )
        )

    traffic = report["traffic"]
    if traffic:
        sections.append(
            (
                "📡",
                "Traffic",
                [
                    ("Upload", f"↑ {format_size_gb(traffic['up_gb'])}"),
                    ("Download", f"↓ {format_size_gb(traffic['down_gb'])}"),
                ],
            )
        )

    sections.append(
        (
            "💿",
            "UnionFS",
            [
                (
                    mount["name"],
                    f"{format_size_gb(mount['free_gb'])} free of "
                    f"{format_size_gb(mount['total_gb'])} ({mount['used_percent']:.1f}% used)",
                )
                for mount in report["unionfs"]
            ],
        )
    )

    activity: list[tuple[str, str]] = []
    if report["uploads"] is not None:
        activity.append(("Uploads", str(report["uploads"])))
    if report["autoscans"] is not None:
        activity.append(("Autoscans", str(report["autoscans"])))
    if report["downloads"]:
        activity.append(("Movies imported", str(report["downloads"]["movies"])))
        activity.append(("Episodes imported", str(report["downloads"]["episodes"])))
    sections.append(("⚙️", "Activity", activity))

    return sections


# ── history ───────────────────────────────────────────────────────


def save_snapshot(date: str, report: Dict[str, Any]) -> None:
    """Keep the finished report of a day so the UI can show it later."""
    with _lock:
        _load()["snapshots"][date] = report
        _save()


def _partial_report(date: str, state: Dict[str, Any]) -> Dict[str, Any]:
    """What can be told about a day without a stored report: the counters and error details."""
    counters = state["days"].get(date, {})
    details = state["details"].get(date, {})

    def errors(module: str) -> Dict[str, Any]:
        key = ERROR_KEYS[module]
        return {
            "count": int(counters.get(key, 0)),
            "groups": group_errors(details.get(key, [])),
        }

    return {
        "date": date,
        "partial": True,
        "modules": {},
        "streams": {
            "live_peak": int(counters.get("live_peak", 0)),
            "vod_peak": collect_vod_peak(date),
        },
        "errors": {module: errors(module) for module in ERROR_KEYS},
        "posterizarr_created": int(counters.get("posterizarr_created", 0)),
        "traffic": None,
        "unionfs": [],
        "uploads": None,
        "autoscans": (
            int(counters["autoscan_processed"])
            if "autoscan_processed" in counters
            else None
        ),
        "downloads": None,
        "services": None,
    }


def get_history(today: str, days: int) -> list[Dict[str, Any]]:
    """Finished days (newest first): the stored report, or a partial one built from the counters."""
    with _lock:
        state = _load()
        snapshots = dict(state["snapshots"])
        dates = sorted(
            (set(snapshots) | set(state["days"])) - {today}, reverse=True
        )[:days]
        partials = {
            d: _partial_report(d, state) for d in dates if d not in snapshots
        }
    return [snapshots.get(d) or partials[d] for d in dates]
