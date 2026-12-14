from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from datetime import datetime, timezone

from app.middleware.auth import require_auth
from app.database import db, PlexStatsDB
from app.services import vod_panel
from app.services.peak_tracker import record_peak
from app.services.redis_cache import cache_delete
from app.utils.logger import logger

router = APIRouter(prefix="/api/vodpanel", tags=["vodpanel"])


class VodPanelTestRequest(BaseModel):
    url: str
    access_code: str
    api_key: str


@router.post("/test-connection")
async def test_connection(
    body: VodPanelTestRequest, username: str = Depends(require_auth)
):
    url = body.url.strip().rstrip("/")
    code = body.access_code.strip().strip("/")
    key = body.api_key.strip()
    if not vod_panel.is_configured(url, code, key):
        return {"connected": False, "error": "Missing URL, access code or API key"}

    try:
        info = await vod_panel.test_connection(url, code, key)
        return {"connected": True, "username": info.get("username")}
    except vod_panel.VodPanelError as e:
        return {"connected": False, "error": str(e)}


@router.get("/connections")
async def get_connections(username: str = Depends(require_auth)):
    """Current live connections of the VOD panel (VOD Sync streams)."""
    url, code, key = vod_panel.get_vodpanel_config()
    if not vod_panel.is_configured(url, code, key):
        return {
            "error": False,
            "not_configured": True,
            "message": "VOD panel is not configured",
            "connections": [],
            "total": 0,
        }

    try:
        connections = await vod_panel.get_live_connections_cached()
    except vod_panel.VodPanelError as e:
        vod_panel.log_failure(e)
        return {
            "error": True,
            "not_configured": False,
            "message": str(e),
            "connections": [],
            "total": 0,
        }

    try:
        record_peak(vod_panel.count_vod(connections))
    except Exception as e:
        logger.warning(f"Failed to update peak: {e}")

    return {
        "error": False,
        "not_configured": False,
        "connections": connections,
        "total": len(connections),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/stats")
async def get_stats(username: str = Depends(require_auth)):
    """All-time peak of concurrent live connections (stored in the database)."""
    url, code, key = vod_panel.get_vodpanel_config()
    session = db.get_session()
    try:
        stats = session.query(PlexStatsDB).first()
        return {
            "configured": vod_panel.is_configured(url, code, key),
            "peak_concurrent": stats.peak_concurrent if stats else 0,
            "last_updated": (
                stats.last_updated.isoformat() if stats and stats.last_updated else None
            ),
        }
    finally:
        session.close()


@router.post("/stats/reset")
async def reset_peak(username: str = Depends(require_auth)):
    session = db.get_session()
    try:
        stats = session.query(PlexStatsDB).first()
        if stats:
            stats.peak_concurrent = 0  # type: ignore
            stats.last_updated = datetime.now(timezone.utc).replace(tzinfo=None)  # type: ignore
            session.commit()
        cache_delete("plex:stats")
        return {"success": True, "peak_concurrent": 0}
    except Exception as e:
        logger.error(f"Error resetting peak: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)
        )
    finally:
        session.close()
