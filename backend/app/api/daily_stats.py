"""Daily stats for the UI: today's live report, the finished days and the Telegram schedule."""

import asyncio
import time
from datetime import datetime
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.middleware.auth import require_auth
from app.services import daily_stats
from app.services.health_checker import health_checker
from app.services.notifications import notification_service
from app.utils.logger import logger

router = APIRouter(prefix="/api/daily-stats", tags=["daily-stats"])

# Building the report asks several modules (uploader, *arr); several open pages must not repeat that.
_CACHE_SECONDS = 45
_cache: Optional[tuple[float, str, Dict[str, Any]]] = None
_build_lock = asyncio.Lock()


def _now() -> datetime:
    return datetime.now(notification_service._get_tz())


async def _today_report(force: bool = False) -> Dict[str, Any]:
    global _cache
    now = _now()
    day = now.strftime("%Y-%m-%d")
    cached = _cache
    if not force and cached and cached[1] == day and time.time() - cached[0] < _CACHE_SECONDS:
        return cached[2]
    async with _build_lock:
        cached = _cache
        if (
            not force
            and cached
            and cached[1] == day
            and time.time() - cached[0] < _CACHE_SECONDS
        ):
            return cached[2]
        report = await health_checker.build_daily_report(now, advance_traffic=False)
        _cache = (time.time(), day, report)
        return report


@router.get("")
async def get_daily_stats(
    days: int = Query(14, ge=1, le=30),
    refresh: bool = False,
    username: str = Depends(require_auth),
):
    """Today's report (live), the finished days (newest first) and when the Telegram report goes out."""
    today = await _today_report(force=refresh)
    cfg = notification_service.get_config()
    return {
        "today": today,
        "history": daily_stats.get_history(today["date"], days),
        "schedule": {
            "time": health_checker.daily_report_time_label(),
            "last_sent": health_checker.last_daily_report_day(),
            "telegram_enabled": notification_service.is_enabled(),
            "has_target": bool(
                notification_service._get_targets_for_event("daily_stats")
            ),
            "timezone": str(notification_service._get_tz()),
            "configured": bool(cfg.get("bot_token")),
        },
    }


@router.post("/send")
async def send_daily_stats_now(username: str = Depends(require_auth)):
    """Send today's report to Telegram right away (the scheduled report is not affected)."""
    if not notification_service._get_targets_for_event("daily_stats"):
        raise HTTPException(
            status_code=400,
            detail="No Telegram target is set for the Daily Stats event",
        )
    try:
        report = await _today_report(force=True)
        sent = await health_checker.send_daily_report(report)
    except Exception as e:
        logger.error(f"Daily stats: sending now failed: {e}")
        raise HTTPException(status_code=500, detail="Sending the report failed")
    return {"sent": bool(sent)}
