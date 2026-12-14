"""
VOD Panel (Nimbus Admin API) client.

VOD Sync reads the panel's `live_connections` action instead of Plex sessions.
The panel documents the action but not the row fields, so the normalizer picks
the first available value from a list of likely key names and keeps the raw row.
"""

import asyncio
import re
import time
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from app.config import settings
from app.utils.logger import logger

PAGE_SIZE = 1000
MAX_PAGES = 10
CACHE_TTL_SECONDS = 4.0


class VodPanelError(Exception):
    """Raised when the panel is unreachable or answers unexpectedly."""


def count_vod(connections: list[dict]) -> int:
    """Concurrent on-demand streams (movies + series). Live TV is not counted."""
    return sum(1 for c in connections if c.get("stream_type") in ("movie", "series"))


def count_live(connections: list[dict]) -> int:
    """Concurrent live TV streams."""
    return sum(1 for c in connections if c.get("stream_type") == "live")


def get_vodpanel_config() -> tuple[str, str, str]:
    url = (getattr(settings, "VODPANEL_URL", "") or "").strip().rstrip("/")
    code = (getattr(settings, "VODPANEL_ACCESS_CODE", "") or "").strip().strip("/")
    key = (getattr(settings, "VODPANEL_API_KEY", "") or "").strip()
    return url, code, key


def is_configured(url: str, code: str, key: str) -> bool:
    return bool(url and code and key)


def _first(row: dict, keys: tuple[str, ...]) -> Any:
    for key in keys:
        value = row.get(key)
        if value not in (None, "", "null"):
            return value
    return None


def _to_unix(value: Any) -> Optional[int]:
    if value in (None, ""):
        return None
    try:
        number = float(value)
        # Milliseconds -> seconds
        return int(number / 1000) if number > 1e11 else int(number)
    except (TypeError, ValueError):
        pass
    if isinstance(value, str):
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S"):
            try:
                return int(
                    datetime.strptime(value[:19], fmt)
                    .replace(tzinfo=timezone.utc)
                    .timestamp()
                )
            except ValueError:
                continue
    return None


_LIVE_TYPES = {"live", "1", "created", "created_live", "3", "radio", "4", "channel"}
_MOVIE_TYPES = {"movie", "movies", "vod", "2"}
_SERIES_TYPES = {"series", "episode", "episodes", "5"}
_LIVE_FORMATS = {"ts", "mpegts", "m3u8", "hls", "rtmp"}
_VOD_FORMATS = {"vod", "mp4", "mkv", "avi", "mov", "mpg", "mpeg", "m4v", "webm"}
_EPISODE_RE = re.compile(r"\bS\d{1,3}\s?E\d{1,3}\b|\bStaffel\s?\d+|\bSeason\s?\d+", re.I)


def classify_stream(
    type_value: Any, container: Any, title: Any
) -> Optional[str]:
    """Return "live", "movie" or "series".

    The panel does not document the row fields, so the type is resolved from a
    type field when it holds a known value, else from the delivery format
    (TS/HLS = live, VOD/MP4/... = on demand) and an episode marker in the title.
    """
    raw = str(type_value).strip().lower() if type_value is not None else ""
    if raw in _SERIES_TYPES:
        return "series"
    if raw in _MOVIE_TYPES:
        return "series" if title and _EPISODE_RE.search(str(title)) else "movie"
    if raw in _LIVE_TYPES:
        return "live"

    fmt = str(container).strip().lower() if container is not None else ""
    if fmt in _LIVE_FORMATS:
        return "live"
    if fmt in _VOD_FORMATS:
        return "series" if title and _EPISODE_RE.search(str(title)) else "movie"
    if title and _EPISODE_RE.search(str(title)):
        return "series"
    return None


def normalize_connection(row: dict, index: int) -> dict:
    started = _to_unix(
        _first(
            row,
            (
                "date_start",
                "date_started",
                "started",
                "start_time",
                "started_at",
                "connected_since",
                "date",
            ),
        )
    )
    now = int(time.time())
    duration = _first(row, ("duration", "online_seconds"))
    try:
        duration_seconds = int(float(duration)) if duration is not None else None
    except (TypeError, ValueError):
        duration_seconds = None
    if duration_seconds is None and started and started <= now:
        duration_seconds = now - started

    stream_type = _first(
        row, ("stream_type", "type", "media_type", "stream_type_id", "streams_type")
    )
    title = _first(
        row,
        (
            "stream_display_name",
            "stream_name",
            "title",
            "name",
            "channel",
            "stream",
            "movie",
        ),
    )
    container = _first(row, ("container", "format", "output"))
    return {
        "id": str(
            _first(row, ("activity_id", "uuid", "id", "connection_id"))
            or f"conn-{index}"
        ),
        "user": _first(row, ("username", "user", "user_name", "line", "login")),
        "title": title,
        "stream_type": classify_stream(stream_type, container, title),
        "ip": _first(row, ("user_ip", "ip", "client_ip", "remote_addr")),
        "country": _first(row, ("geoip_country_code", "country_code", "country")),
        "isp": _first(row, ("isp", "geoip_isp")),
        "server": _first(row, ("server_name", "server", "server_id")),
        "container": container,
        "user_agent": _first(row, ("user_agent", "ua", "device", "player")),
        "started_at": started,
        "duration_seconds": duration_seconds,
        "raw": row,
    }


def _extract_rows(payload: Any) -> tuple[list[dict], Optional[int]]:
    """Return (rows, total) from the several shapes the panel may answer with."""
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)], None

    if isinstance(payload, dict):
        status = payload.get("status")
        if status and status != "STATUS_SUCCESS":
            reason = payload.get("error") or status
            raise VodPanelError(str(reason))

        data = payload.get("data")
        total = payload.get("recordsFiltered") or payload.get("recordsTotal")
        try:
            total_int = int(total) if total is not None else None
        except (TypeError, ValueError):
            total_int = None

        if isinstance(data, list):
            return [r for r in data if isinstance(r, dict)], total_int
        if isinstance(data, dict):
            # Some panels key rows by id
            return [r for r in data.values() if isinstance(r, dict)], total_int
        if data is None:
            return [], total_int

    raise VodPanelError("Unexpected response from the VOD panel")


async def _admin_get(
    client: httpx.AsyncClient, url: str, code: str, key: str, action: str, **params
) -> Any:
    endpoint = f"{url}/{code}/"
    try:
        response = await client.get(
            endpoint, params={"api_key": key, "action": action, **params}
        )
    except httpx.HTTPError as exc:
        raise VodPanelError(f"{type(exc).__name__}: {exc}") from exc

    if response.status_code == 429:
        retry = response.headers.get("Retry-After", "?")
        raise VodPanelError(f"Rate limited by the panel (retry after {retry}s)")
    if response.status_code >= 400:
        raise VodPanelError(f"Panel answered HTTP {response.status_code}")
    try:
        return response.json()
    except ValueError as exc:
        raise VodPanelError(
            "The panel did not return JSON (check URL and access code)"
        ) from exc


async def test_connection(url: str, code: str, key: str) -> dict:
    """Validate credentials with the cheap `user_info` action."""
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        payload = await _admin_get(client, url.rstrip("/"), code.strip("/"), key, "user_info")
    if isinstance(payload, dict) and payload.get("status") not in (
        None,
        "STATUS_SUCCESS",
    ):
        raise VodPanelError(str(payload.get("error") or payload.get("status")))
    data = payload.get("data") if isinstance(payload, dict) else None
    username = data.get("username") if isinstance(data, dict) else None
    return {"username": username}


async def fetch_live_connections() -> list[dict]:
    url, code, key = get_vodpanel_config()
    if not is_configured(url, code, key):
        raise VodPanelError("VOD panel is not configured")

    rows: list[dict] = []
    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        for page in range(MAX_PAGES):
            payload = await _admin_get(
                client,
                url,
                code,
                key,
                "live_connections",
                start=page * PAGE_SIZE,
                limit=PAGE_SIZE,
            )
            page_rows, total = _extract_rows(payload)
            rows.extend(page_rows)
            if len(page_rows) < PAGE_SIZE or (total is not None and len(rows) >= total):
                break

    return [normalize_connection(row, i) for i, row in enumerate(rows)]


_cache: dict[str, Any] = {"at": 0.0, "data": None}
_lock = asyncio.Lock()


async def get_live_connections_cached() -> list[dict]:
    """Short-lived cache so the UI poll and the peak tracker share one request."""
    async with _lock:
        if _cache["data"] is not None and time.time() - _cache["at"] < CACHE_TTL_SECONDS:
            return _cache["data"]
        data = await fetch_live_connections()
        _cache["data"] = data
        _cache["at"] = time.time()
        return data


def clear_cache() -> None:
    _cache["data"] = None
    _cache["at"] = 0.0


def log_failure(exc: Exception) -> None:
    logger.warning(f"VOD panel request failed: {exc}")
