"""
Background Peak Tracker Service

Periodically polls the VOD panel's live connections and updates the peak
concurrent VOD stream counts (movies + series, no live TV) in the database,
independent of any frontend/browser being open.
"""

import asyncio
from datetime import datetime, timezone
from app.utils.logger import logger
from app.utils.localtime import local_date_str


def record_peak(count: int) -> None:
    """Raise the all-time and daily peak if `count` exceeds the stored values."""
    if count <= 0:
        return

    from app.database import db, PlexStatsDB, DailyPeakDB

    db_session = db.get_session()
    try:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        updated = False

        stats = db_session.query(PlexStatsDB).first()
        if not stats:
            stats = PlexStatsDB(peak_concurrent=count, last_updated=now)
            db_session.add(stats)
            updated = True
        elif count > stats.peak_concurrent:
            stats.peak_concurrent = count  # type: ignore
            stats.last_updated = now  # type: ignore
            updated = True

        today = local_date_str()
        daily = db_session.query(DailyPeakDB).filter(DailyPeakDB.date == today).first()
        if not daily:
            daily = DailyPeakDB(date=today, peak_concurrent=count, updated_at=now)
            db_session.add(daily)
            updated = True
        elif count > daily.peak_concurrent:
            daily.peak_concurrent = count  # type: ignore
            daily.updated_at = now  # type: ignore
            updated = True

        if updated:
            db_session.commit()
            from app.services.redis_cache import cache_delete

            cache_delete("plex:stats")
            logger.debug(f"Peak tracker: updated peaks (connections={count})")
    finally:
        db_session.close()


class PeakTracker:
    def __init__(self):
        self.running = False
        self.interval = 10  # seconds
        self.task = None

    async def start_tracking(self):
        """Background task to poll Plex activities and track peaks"""
        self.running = True
        logger.info(f"Starting background peak tracker (every {self.interval}s)")

        while self.running:
            try:
                await asyncio.sleep(self.interval)
                if not self.running:
                    break
                await self._check_and_update_peak()
            except asyncio.CancelledError:
                logger.info("Peak tracker task cancelled")
                break
            except Exception as e:
                logger.error(f"Error in peak tracker: {e}")

    def stop(self):
        self.running = False

    async def _check_and_update_peak(self):
        """Fetch the current live connection count from the panel and update peaks"""
        from app.services import vod_panel

        try:
            url, code, key = vod_panel.get_vodpanel_config()
            if not vod_panel.is_configured(url, code, key):
                return

            connections = await vod_panel.get_live_connections_cached()
            record_peak(vod_panel.count_vod(connections))
            from app.services import daily_stats

            daily_stats.record_max("live_peak", vod_panel.count_live(connections))
        except vod_panel.VodPanelError as e:
            logger.debug(f"Peak tracker: panel request failed: {e}")
        except Exception as e:
            logger.warning(f"Peak tracker error: {e}")


peak_tracker = PeakTracker()
