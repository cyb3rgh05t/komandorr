"""
Background health checker for VPN, NFS, Posterizarr, Storage, and Uploader services.
Runs independently of the UI — sends Telegram notifications when problems are detected.
"""

import asyncio
import httpx
import json
from pathlib import Path
from app.utils.logger import logger
from app.services import daily_stats
from app.services.notifications import notification_service

_STATE_FILE = Path(__file__).parent.parent.parent / "data" / "health_state.json"
STORAGE_WARNING_FREE_GB = 10 * 1024
STORAGE_CRITICAL_FREE_GB = 1024


class HealthChecker:
    """Periodically checks service health and sends notifications."""

    # Require N consecutive failed checks before alerting (flap protection)
    FAILURE_THRESHOLD = 2

    def __init__(self):
        self._running = False
        self._vpn_issue_state: dict[str, str] = {}
        self._nfs_error_state: dict[str, bool] = (
            {}
        )  # track per-instance NFS error state
        self._nfs_failure_count: dict[str, int] = {}  # consecutive failed checks
        self._autoscan_error_state: dict[str, bool] = {}
        self._autoscan_failure_count: dict[str, int] = {}  # consecutive failed checks
        self._autoscan_target_state: dict[str, set[str]] = {}
        self._traffic_high_count: dict[str, int] = {}  # consecutive high-traffic checks
        self._traffic_high_state: dict[str, bool] = {}  # track per-service alert state
        # Unified per-issue daily-gate state (storage/posterizarr/uploader/...).
        # Keys are namespaced by prefix (e.g. "storage_path:...", "posterizarr:...", "uploader:failed").
        self._issue_last_notify_day: dict[str, str] = self._load_state()

    def _load_state(self) -> dict[str, str]:
        """Load persisted daily-gate state from disk."""
        try:
            if _STATE_FILE.exists():
                data = json.loads(_STATE_FILE.read_text())
                # New unified key, fallback to legacy storage-only key
                return (
                    data.get("issue_last_notify_day")
                    or data.get("storage_last_notify_day")
                    or {}
                )
        except Exception as e:
            logger.warning(f"Could not load health state: {e}")
        return {}

    def _save_state(self) -> None:
        """Persist daily-gate state to disk so it survives restarts."""
        try:
            _STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
            _STATE_FILE.write_text(
                json.dumps({"issue_last_notify_day": self._issue_last_notify_day})
            )
        except Exception as e:
            logger.warning(f"Could not save health state: {e}")

    def stop(self):
        self._running = False

    def _mark_nfs_error(self, inst_name: str, reason: str = "") -> None:
        """Flag an NFS instance as failing and count the incident once per outage."""
        if not self._nfs_error_state.get(inst_name):
            daily_stats.record_error("nfs_errors", inst_name, reason)
        self._nfs_error_state[inst_name] = True

    async def start(self, interval: int = 60):
        """Start the health check loop."""
        self._running = True
        logger.info(f"Starting background health checker (interval: {interval}s)")

        # Wait a bit before first check to let services initialize
        await asyncio.sleep(30)

        while self._running:
            try:
                await asyncio.gather(
                    self._check_vpn(),
                    self._check_nfs(),
                    self._check_posterizarr(),
                    self._check_autoscan(),
                    self._check_storage(),
                    self._check_uploader(),
                    self._check_traffic(),
                    self._check_daily_report(),
                    return_exceptions=True,
                )
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Health checker error: {e}")

            await asyncio.sleep(interval)

    # ── VPN ────────────────────────────────────────────────────────

    @staticmethod
    def _classify_vpn_issue(
        docker_status: str, vpn_status: str, has_ip: bool
    ) -> tuple[str | None, str]:
        """Return (issue_type, reason). issue_type is one of stopped/unhealthy/not_connected."""
        stopped_states = {"stopped", "exited", "dead", "removed", "created"}
        unhealthy_states = {"unhealthy"}
        connected_states = {"running", "healthy", "connected"}

        ds = (docker_status or "").lower()
        vs = (vpn_status or "").lower()

        if ds in stopped_states:
            return "stopped", f"Container status: {ds}"

        if ds in unhealthy_states or vs in unhealthy_states:
            return "unhealthy", f"VPN status: {vs or ds or 'unhealthy'}"

        if vs not in connected_states or not has_ip:
            reason = f"VPN status: {vs or 'unknown'}"
            if not has_ip:
                reason += ", no public IP"
            return "not_connected", reason

        return None, ""

    async def _check_vpn(self):
        """Check VPN container health via VPN Proxy Manager API."""
        from app.config import settings

        url = getattr(settings, "VPN_PROXY_URL", "")
        api_key = getattr(settings, "VPN_PROXY_API_KEY", "")
        if not url or not api_key:
            return

        headers = {"X-API-Key": api_key}
        base = url.rstrip("/")

        # Fetch both vpn-info-batch and full container list for proper names
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.get(
                    f"{base}/api/containers/vpn-info-batch", headers=headers
                )
                resp.raise_for_status()
                data = resp.json()

                # Fetch full container list to get docker_name / name
                container_names: dict[str, str] = {}
                container_statuses: dict[str, str] = {}
                try:
                    containers_resp = await client.get(
                        f"{base}/api/containers", headers=headers
                    )
                    containers_resp.raise_for_status()
                    for c in containers_resp.json():
                        cid = str(c.get("id", ""))
                        # Prefer docker_name, fall back to name
                        container_names[cid] = (
                            c.get("docker_name") or c.get("name") or f"Container {cid}"
                        )
                        container_statuses[cid] = (
                            c.get("docker_status") or c.get("status") or ""
                        )
                except Exception:
                    pass
        except Exception as e:
            logger.debug(f"Health checker: VPN API unreachable: {e}")
            return

        for container_id, info in data.items():
            vpn_status = (info.get("vpn_status") or "").lower()
            has_ip = bool(info.get("public_ip"))
            container_id_str = str(container_id)
            docker_status = (container_statuses.get(container_id_str) or "").lower()

            # Resolve container name: container list > vpn-info > fallback
            container_name = (
                container_names.get(container_id_str)
                or info.get("container_name")
                or f"Container {container_id}"
            )

            issue_type, reason = self._classify_vpn_issue(
                docker_status=docker_status,
                vpn_status=vpn_status,
                has_ip=has_ip,
            )
            previous_issue = self._vpn_issue_state.get(container_id_str)

            logger.debug(
                f"VPN check [{container_name}]: docker_status={docker_status or 'unknown'} "
                f"vpn_status={vpn_status or 'unknown'} has_ip={has_ip} -> "
                f"issue={issue_type or 'healthy'} ({reason or 'ok'})"
            )

            if issue_type is None:
                # VPN is healthy now — send recovery if it was previously in error
                self._vpn_issue_state[container_id_str] = "healthy"
                if previous_issue and previous_issue != "healthy":
                    logger.info(
                        f"VPN recovered [{container_name}]: previous_issue={previous_issue}"
                    )
                    try:
                        sent = await notification_service.notify_vpn_recovery(
                            container_name=container_name,
                            public_ip=info.get("public_ip", ""),
                            url=url,
                        )
                        logger.debug(
                            f"VPN recovery notification [{container_name}]: sent={sent}"
                        )
                    except Exception:
                        pass
                continue

            self._vpn_issue_state[container_id_str] = issue_type
            if previous_issue != issue_type:
                daily_stats.record_error("vpn_errors", container_name, reason)
            # stopped/exited should notify only once until recovery
            if issue_type == "stopped":
                if previous_issue != "stopped":
                    logger.warning(
                        f"VPN stopped [{container_name}]: "
                        f"docker_status={docker_status or 'unknown'} (one-shot notification)"
                    )
                    try:
                        sent = await notification_service.notify_vpn_stopped(
                            container_name=container_name,
                            status=docker_status or "unknown",
                            url=url,
                        )
                        logger.debug(
                            f"VPN stopped notification [{container_name}]: sent={sent}"
                        )
                    except Exception:
                        pass
                else:
                    logger.debug(
                        f"VPN stopped still active [{container_name}]: "
                        f"suppressing repeat notification"
                    )
                continue

            # unhealthy / not_connected should continue with cooldown behavior
            logger.warning(
                f"VPN issue [{container_name}]: type={issue_type} reason={reason}"
            )
            try:
                sent = await notification_service.notify_vpn_error(
                    container_name=container_name, error=reason, url=url
                )
                logger.debug(
                    f"VPN error notification [{container_name}]: "
                    f"type={issue_type} sent={sent}"
                )
            except Exception:
                pass

    # ── NFS ────────────────────────────────────────────────────────

    async def _check_nfs(self):
        """Check NFS mount/export/mergerfs health for all instances."""
        from app.config import settings

        instances = getattr(settings, "NFS_MOUNT_INSTANCES", []) or []
        if not instances:
            return

        for inst in instances:
            base_url = inst.get("url", "")
            api_key = inst.get("api_key", "")
            inst_name = inst.get("name", inst.get("id", "unknown"))

            if not base_url or not api_key:
                continue

            try:
                mounts, mount_statuses, exports, export_statuses = (
                    None,
                    None,
                    None,
                    None,
                )
                mergerfs_configs, mergerfs_statuses = None, None

                async with httpx.AsyncClient(timeout=15) as client:
                    headers = {"X-API-Key": api_key}
                    base = base_url.rstrip("/")

                    resps = await asyncio.gather(
                        client.get(f"{base}/api/nfs/mounts", headers=headers),
                        client.get(f"{base}/api/nfs/status", headers=headers),
                        client.get(f"{base}/api/nfs/exports", headers=headers),
                        client.get(f"{base}/api/nfs/exports-status", headers=headers),
                        client.get(f"{base}/api/mergerfs/configs", headers=headers),
                        client.get(f"{base}/api/mergerfs/status", headers=headers),
                        return_exceptions=True,
                    )

                failed_endpoints = []

                def safe_json(r, endpoint_name):
                    if isinstance(r, Exception):
                        failed_endpoints.append(endpoint_name)
                        return []
                    try:
                        r.raise_for_status()
                        return r.json()
                    except Exception:
                        failed_endpoints.append(endpoint_name)
                        return []

                mounts = safe_json(resps[0], "/nfs/mounts")
                mount_statuses = safe_json(resps[1], "/nfs/status")
                exports = safe_json(resps[2], "/nfs/exports")
                export_statuses = safe_json(resps[3], "/nfs/exports-status")
                mergerfs_configs = safe_json(resps[4], "/mergerfs/configs")
                mergerfs_statuses = safe_json(resps[5], "/mergerfs/status")

                # Check if ALL responses failed → instance completely unreachable
                all_failed = all(isinstance(r, Exception) for r in resps)
                if all_failed:
                    first_err = next(
                        (r for r in resps if isinstance(r, Exception)), None
                    )
                    err_text = (
                        f"{type(first_err).__name__}: {first_err}"
                        if first_err and str(first_err)
                        else (
                            type(first_err).__name__
                            if first_err
                            else "connection failed"
                        )
                    )
                    self._nfs_failure_count[inst_name] = (
                        self._nfs_failure_count.get(inst_name, 0) + 1
                    )
                    if self._nfs_failure_count[
                        inst_name
                    ] >= self.FAILURE_THRESHOLD and not self._nfs_error_state.get(
                        inst_name
                    ):
                        self._mark_nfs_error(
                            inst_name, f"unreachable ({err_text})"
                        )
                        try:
                            await notification_service.notify_nfs_error(
                                inst_name,
                                f"Instance unreachable: {err_text}",
                            )
                        except Exception:
                            pass
                    else:
                        logger.debug(
                            f"NFS flap protection: '{inst_name}' fail "
                            f"{self._nfs_failure_count[inst_name]}/{self.FAILURE_THRESHOLD}"
                        )
                    continue

                # Reachable again → reset failure counter
                self._nfs_failure_count.pop(inst_name, None)

                mount_status_map = {s["id"]: s for s in mount_statuses}
                export_status_map = {s["id"]: s for s in export_statuses}
                mergerfs_status_map = {s["id"]: s for s in mergerfs_statuses}

                issues = []
                if failed_endpoints:
                    issues.append(
                        f"API endpoint check failed: {', '.join(sorted(set(failed_endpoints)))}"
                    )

                for m in mounts:
                    if m.get("enabled") and not mount_status_map.get(m["id"], {}).get(
                        "mounted"
                    ):
                        issues.append(f"Mount '{m.get('name', m['id'])}' not mounted")
                for e in exports:
                    st = export_status_map.get(e["id"], {})
                    if e.get("enabled") and not (
                        st.get("is_active") or e.get("is_active")
                    ):
                        issues.append(f"Export '{e.get('name', e['id'])}' not active")
                for c in mergerfs_configs:
                    if not mergerfs_status_map.get(c["id"], {}).get("mounted"):
                        issues.append(
                            f"MergerFS '{c.get('name', c['id'])}' not mounted"
                        )

                if issues:
                    self._mark_nfs_error(inst_name, "; ".join(issues[:3]))
                    try:
                        await notification_service.notify_nfs_error(
                            inst_name, "; ".join(issues[:5])
                        )
                    except Exception:
                        pass
                else:
                    # No issues — send recovery if previously in error
                    if self._nfs_error_state.get(inst_name):
                        self._nfs_error_state[inst_name] = False
                        try:
                            await notification_service.notify_nfs_recovery(inst_name)
                        except Exception:
                            pass

            except Exception as e:
                self._mark_nfs_error(inst_name, str(e))
                logger.debug(f"Health checker: NFS '{inst_name}' check failed: {e}")
                try:
                    await notification_service.notify_nfs_error(inst_name, str(e))
                except Exception:
                    pass

    # ── Posterizarr ────────────────────────────────────────────────

    async def _check_posterizarr(self):
        """Check Posterizarr runtime history for errors.

        Daily-gate pattern (same as storage): at most one notification per
        instance per day; gate is cleared automatically once the latest run
        reports zero errors so the next failure notifies again.
        """
        from app.config import settings
        from datetime import datetime, timezone

        instances = (
            list(settings.POSTERIZARR_INSTANCES)
            if getattr(settings, "POSTERIZARR_INSTANCES", None)
            else []
        )
        if not instances:
            return

        today = datetime.now(timezone.utc).date().isoformat()
        current_issue_keys: set[str] = set()

        for inst in instances:
            inst_url = inst.get("url", "")
            inst_api_key = inst.get("api_key", "")
            inst_id = inst.get("id", "")
            inst_name = inst.get("name", inst_id or "unknown")

            if not inst_url or not inst_api_key:
                continue

            try:
                url = f"{inst_url.rstrip('/')}/api/runtime-history"
                async with httpx.AsyncClient(timeout=15) as client:
                    resp = await client.get(
                        url, params={"api_key": inst_api_key, "limit": 1}
                    )
                    resp.raise_for_status()
                    data = resp.json()
            except Exception as e:
                logger.debug(
                    f"Health checker: Posterizarr '{inst_name}' unreachable: {e}"
                )
                continue

            issue_key = f"posterizarr:{inst_id or inst_name}"

            history_items = data.get("history", [])
            if not history_items:
                if issue_key in self._issue_last_notify_day:
                    current_issue_keys.add(issue_key)
                continue

            latest = history_items[0]

            # New finished run that created items: report it once. The first
            # observation only records the baseline so a restart does not
            # re-announce an old run.
            run_key = f"posterizarr_run:{inst_id or inst_name}"
            run_id = str(latest.get("id") or latest.get("timestamp") or "")
            total_created = latest.get("total_images", 0) or 0
            if run_id:
                previous_run = self._issue_last_notify_day.get(run_key)
                if previous_run != run_id:
                    self._issue_last_notify_day[run_key] = run_id
                    self._save_state()
                    if previous_run is not None and total_created > 0:
                        try:
                            await notification_service.notify_posterizarr_created(
                                inst_name,
                                str(latest.get("mode") or ""),
                                str(
                                    latest.get("runtime_formatted")
                                    or latest.get("runtime_seconds")
                                    or "—"
                                ),
                                int(total_created),
                                {
                                    key: int(latest.get(key) or 0)
                                    for key in (
                                        "posters",
                                        "seasons",
                                        "backgrounds",
                                        "titlecards",
                                        "collections",
                                    )
                                },
                                int(latest.get("errors") or 0),
                            )
                        except Exception as e:
                            logger.debug(
                                f"Health checker: Posterizarr created notification failed: {e}"
                            )

            error_count = latest.get("errors", 0) or 0
            if error_count <= 0:
                continue

            current_issue_keys.add(issue_key)
            if self._issue_last_notify_day.get(issue_key) == today:
                continue
            try:
                await notification_service.notify_posterizarr_error(
                    inst_name,
                    f"Latest run had {error_count} error(s)",
                )
                self._issue_last_notify_day[issue_key] = today
                self._save_state()
            except Exception:
                pass

        # Clear gate for instances that have recovered so a new error re-notifies.
        posterizarr_keys = {
            k
            for k in self._issue_last_notify_day.keys()
            if k.startswith("posterizarr:")
        }
        resolved_keys = posterizarr_keys - current_issue_keys
        if resolved_keys:
            for key in resolved_keys:
                self._issue_last_notify_day.pop(key, None)
            self._save_state()

    # ── Autoscan ─────────────────────────────────────────

    async def _check_autoscan(self):
        """Check Autoscan instance reachability + per-target availability."""
        import base64 as _b64
        from app.config import settings

        instances = list(getattr(settings, "AUTOSCAN_INSTANCES", []) or [])
        if not instances:
            return

        for inst in instances:
            inst_url = (inst.get("url") or "").rstrip("/")
            inst_name = inst.get("name") or inst.get("id") or "autoscan"
            user = inst.get("username") or ""
            pwd = inst.get("password") or ""
            if not inst_url:
                continue

            headers = {}
            if user or pwd:
                token = _b64.b64encode(f"{user}:{pwd}".encode()).decode()
                headers["Authorization"] = f"Basic {token}"

            # 1) instance reachability via /api/health
            try:
                async with httpx.AsyncClient(timeout=10) as client:
                    resp = await client.get(f"{inst_url}/api/health", headers=headers)
                    resp.raise_for_status()
            except Exception as e:
                logger.debug(f"Health checker: Autoscan '{inst_name}' unreachable: {e}")
                self._autoscan_failure_count[inst_name] = (
                    self._autoscan_failure_count.get(inst_name, 0) + 1
                )
                if self._autoscan_failure_count[
                    inst_name
                ] >= self.FAILURE_THRESHOLD and not self._autoscan_error_state.get(
                    inst_name
                ):
                    self._autoscan_error_state[inst_name] = True
                    try:
                        await notification_service.notify_autoscan_error(
                            inst_name, f"Instance unreachable: {e}"
                        )
                    except Exception:
                        pass
                else:
                    logger.debug(
                        f"Autoscan flap protection: '{inst_name}' fail "
                        f"{self._autoscan_failure_count[inst_name]}/{self.FAILURE_THRESHOLD}"
                    )
                continue

            # Reachable again → reset failure counter
            self._autoscan_failure_count.pop(inst_name, None)

            # 2) per-target availability via /api/stats
            try:
                async with httpx.AsyncClient(timeout=10) as client:
                    resp = await client.get(f"{inst_url}/api/stats", headers=headers)
                    resp.raise_for_status()
                    stats = resp.json() or {}
            except Exception as e:
                logger.debug(
                    f"Health checker: Autoscan '{inst_name}' /stats failed: {e}"
                )
                stats = {}

            targets_avail = stats.get("targets_available") or {}
            processed = stats.get("scans_processed")
            if processed is not None:
                try:
                    daily_stats.record_cumulative(
                        "autoscan_processed", inst_name, int(processed)
                    )
                except (TypeError, ValueError):
                    pass
            unavailable = {name for name, ok in targets_avail.items() if ok is False}
            previous = self._autoscan_target_state.get(inst_name, set())

            new_down = unavailable - previous
            recovered = previous - unavailable

            if new_down:
                try:
                    await notification_service.notify_autoscan_error(
                        inst_name,
                        f"Targets unreachable: {', '.join(sorted(new_down))}",
                    )
                except Exception:
                    pass

            if recovered and not unavailable and previous:
                # All targets back AND we previously had outages → recovery
                try:
                    await notification_service.notify_autoscan_recovery(inst_name)
                except Exception:
                    pass
            elif recovered and unavailable:
                # Partial recovery — just log, no spam notification
                logger.info(
                    f"Autoscan '{inst_name}': partial recovery for {sorted(recovered)}, still down: {sorted(unavailable)}"
                )

            self._autoscan_target_state[inst_name] = unavailable

            # Instance reachable again → clear instance-level error
            if self._autoscan_error_state.get(inst_name) and not unavailable:
                self._autoscan_error_state[inst_name] = False
                try:
                    await notification_service.notify_autoscan_recovery(inst_name)
                except Exception:
                    pass

    # ── Storage ────────────────────────────────────────────────────

    async def _check_storage(self):
        """Check storage usage across all monitored services."""
        from app.services.monitor import monitor
        from datetime import datetime, timezone

        STORAGE_RISKY_STATUSES = {
            "degraded",
            "failed",
            "faulted",
            "offline",
            "unavail",
            "unavailable",
        }
        current_issue_keys = set()
        today = datetime.now(timezone.utc).date().isoformat()

        for service in monitor.get_all_services():
            storage = getattr(service, "storage", None)
            if not storage:
                continue

            hostname = getattr(storage, "hostname", "unknown")

            # Warn based on free space per path, not percentage used.
            for path in getattr(storage, "storage_paths", []) or []:
                percent = float(getattr(path, "percent", 0) or 0)
                free_gb = float(getattr(path, "free", 0) or 0)
                if free_gb <= STORAGE_WARNING_FREE_GB:
                    issue_key = f"storage_path:{hostname}:{path.path}"
                    current_issue_keys.add(issue_key)
                    if self._issue_last_notify_day.get(issue_key) == today:
                        continue
                    try:
                        await notification_service.notify_storage_warning(
                            hostname=hostname,
                            path=path.path,
                            percent=percent,
                            free_gb=free_gb,
                            severity=(
                                "critical"
                                if free_gb < STORAGE_CRITICAL_FREE_GB
                                else "warning"
                            ),
                        )
                        self._issue_last_notify_day[issue_key] = today
                        self._save_state()
                    except Exception:
                        pass

            # Check RAID arrays
            for raid in getattr(storage, "raid_arrays", []) or []:
                raid_status = (getattr(raid, "status", "") or "").lower()
                if raid_status in STORAGE_RISKY_STATUSES:
                    issue_key = f"storage_raid:{hostname}:{raid.device}"
                    current_issue_keys.add(issue_key)
                    if self._issue_last_notify_day.get(issue_key) == today:
                        continue
                    try:
                        await notification_service.notify_storage_warning(
                            hostname=hostname,
                            path=f"RAID: {raid.device} ({raid_status or 'unknown'})",
                            percent=0,
                            free_gb=0,
                        )
                        self._issue_last_notify_day[issue_key] = today
                        self._save_state()
                    except Exception:
                        pass

            # Check ZFS pools
            for pool in getattr(storage, "zfs_pools", []) or []:
                pool_status = (getattr(pool, "status", "") or "").lower()
                pool_state = (getattr(pool, "state", "") or "").lower()
                if (
                    pool_status in STORAGE_RISKY_STATUSES
                    or pool_state in STORAGE_RISKY_STATUSES
                ):
                    issue_key = f"storage_zfs:{hostname}:{pool.pool}"
                    current_issue_keys.add(issue_key)
                    if self._issue_last_notify_day.get(issue_key) == today:
                        continue
                    try:
                        await notification_service.notify_storage_warning(
                            hostname=hostname,
                            path=f"ZFS: {pool.pool} ({pool_status or pool_state or 'unknown'})",
                            percent=0,
                            free_gb=0,
                        )
                        self._issue_last_notify_day[issue_key] = today
                        self._save_state()
                    except Exception:
                        pass

        # Reset per-day suppression when a storage issue is resolved.
        # Scope to storage_* keys only — other features (posterizarr/uploader)
        # manage their own keys in the same shared dict.
        storage_keys = {
            k for k in self._issue_last_notify_day.keys() if k.startswith("storage_")
        }
        resolved_keys = storage_keys - current_issue_keys
        if resolved_keys:
            for key in resolved_keys:
                self._issue_last_notify_day.pop(key, None)
            self._save_state()

    # ── Uploader ───────────────────────────────────────────────────

    async def _check_uploader(self):
        """Check uploader for failed jobs.

        Daily-gate pattern (same as storage): at most one notification per day;
        gate is cleared automatically once the failed-count returns to zero so
        the next failure notifies again.
        """
        from app.config import settings
        from datetime import datetime, timezone

        base_url = getattr(settings, "UPLOADER_BASE_URL", "")
        if not base_url:
            return

        try:
            url = f"{base_url.rstrip('/')}/srv/api/jobs/failed_count.php"
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                data = resp.json()
        except Exception as e:
            logger.debug(f"Health checker: Uploader unreachable: {e}")
            return

        today = datetime.now(timezone.utc).date().isoformat()
        issue_key = "uploader:failed"
        failed_count = int(data.get("count", 0) or 0) if isinstance(data, dict) else 0

        if failed_count > 0:
            if self._issue_last_notify_day.get(issue_key) == today:
                return
            try:
                await notification_service.notify_uploader_failed(failed_count)
                self._issue_last_notify_day[issue_key] = today
                self._save_state()
            except Exception:
                pass
        else:
            # No failures → clear gate so the next failure re-notifies.
            if issue_key in self._issue_last_notify_day:
                self._issue_last_notify_day.pop(issue_key, None)
                self._save_state()

    # ── Traffic ────────────────────────────────────────────────────

    async def _check_traffic(self):
        """Check traffic bandwidth — alert when ≥95% sustained for 2+ minutes."""
        from app.services.monitor import monitor

        TRAFFIC_HIGH_THRESHOLD = 95.0
        # With 60s health-check interval, 2 consecutive checks = ~2 minutes
        REQUIRED_CONSECUTIVE = 2

        for service in monitor.get_all_services():
            traffic = getattr(service, "traffic", None)
            if not traffic or not getattr(traffic, "last_updated", None):
                continue

            max_bw = getattr(traffic, "max_bandwidth", 0) or 0
            if max_bw <= 0:
                continue

            bw_up = getattr(traffic, "bandwidth_up", 0) or 0
            bw_down = getattr(traffic, "bandwidth_down", 0) or 0
            current_bw = bw_up + bw_down
            percent = min((current_bw / max_bw) * 100, 100.0)

            svc_key = service.id

            if percent >= TRAFFIC_HIGH_THRESHOLD:
                self._traffic_high_count[svc_key] = (
                    self._traffic_high_count.get(svc_key, 0) + 1
                )

                if self._traffic_high_count[
                    svc_key
                ] >= REQUIRED_CONSECUTIVE and not self._traffic_high_state.get(svc_key):
                    self._traffic_high_state[svc_key] = True
                    bw_str = f"{current_bw:.1f} / {max_bw:.1f} MB/s"
                    try:
                        await notification_service.notify_traffic_high(
                            service.name, percent, bw_str
                        )
                    except Exception:
                        pass
            else:
                # Below threshold — reset counter
                self._traffic_high_count[svc_key] = 0

                if self._traffic_high_state.get(svc_key):
                    self._traffic_high_state[svc_key] = False
                    try:
                        await notification_service.notify_traffic_recovery(
                            service.name, percent
                        )
                    except Exception:
                        pass

    # ── Daily stats ────────────────────────────────────────────────

    DAILY_REPORT_DEFAULT_TIME = "23:59"

    def _daily_report_time(self) -> tuple[int, int]:
        raw = notification_service.get_config().get("daily_report_time")
        try:
            hour, minute = str(raw or self.DAILY_REPORT_DEFAULT_TIME).split(":")
            return min(23, max(0, int(hour))), min(59, max(0, int(minute)))
        except ValueError:
            return 23, 59

    async def _check_daily_report(self):
        """Send the dashboard's numbers for today (00:00 to the report time) once per day.

        The default 23:59 keeps the report inside the same calendar day, so the
        uploader's "completed today" counter is still valid. If the backend was
        down at that minute the report goes out at the next check of the same day.
        """
        from datetime import datetime
        from app.services.monitor import monitor
        tz = notification_service._get_tz()
        now = datetime.now(tz)
        hour, minute = self._daily_report_time()
        if (now.hour, now.minute) < (hour, minute):
            return

        date_key = now.strftime("%Y-%m-%d")
        gate_key = "daily_report:last"
        if self._issue_last_notify_day.get(gate_key) == date_key:
            return
        # Mark first: a failing send must not repeat every minute.
        self._issue_last_notify_day[gate_key] = date_key
        self._save_state()

        if not notification_service._get_targets_for_event("daily_stats"):
            self._snapshot_traffic(daily_stats.collect_traffic_totals())
            return

        from app.config import settings
        from app.services import vod_panel

        counters = daily_stats.get_counters(date_key)
        sections: list[tuple[str, str, list[tuple]]] = []

        def count(key: str) -> str:
            value = counters.get(key, 0)
            return f"{value} ✅" if value == 0 else f"{value} ⚠️"

        def details(key: str) -> list[str]:
            return daily_stats.summarize_errors(
                daily_stats.get_error_details(date_key, key)
            )

        if vod_panel.is_configured(*vod_panel.get_vodpanel_config()):
            sections.append(
                (
                    "📺",
                    "Streams",
                    [
                        ("Live TV peak", str(counters.get("live_peak", 0))),
                        ("VOD peak", str(daily_stats.collect_vod_peak(date_key))),
                    ],
                )
            )

        errors: list[tuple] = []
        if monitor.get_all_services():
            errors.append(("Services", count("service_errors"), details("service_errors")))
        if getattr(settings, "VPN_PROXY_INSTANCES", None) or getattr(
            settings, "VPN_PROXY_URL", ""
        ):
            errors.append(("VPN", count("vpn_errors"), details("vpn_errors")))
        if getattr(settings, "NFS_MOUNT_INSTANCES", None):
            errors.append(("NFS", count("nfs_errors"), details("nfs_errors")))
        sections.append(("🚨", "Errors", errors))

        if getattr(settings, "POSTERIZARR_INSTANCES", None):
            sections.append(
                (
                    "🖼",
                    "Posterizarr",
                    [
                        ("Created", str(counters.get("posterizarr_created", 0))),
                        (
                            "Errors",
                            count("posterizarr_errors"),
                            details("posterizarr_errors"),
                        ),
                    ],
                )
            )

        traffic = self._traffic_since_last_report(daily_stats.collect_traffic_totals())
        if traffic:
            up, down = traffic
            sections.append(
                (
                    "📡",
                    "Traffic",
                    [
                        ("Upload", f"↑ {daily_stats.format_size_gb(up)}"),
                        ("Download", f"↓ {daily_stats.format_size_gb(down)}"),
                    ],
                )
            )

        unionfs = []
        for name, free, total in daily_stats.collect_unionfs():
            used_percent = (total - free) / total * 100
            unionfs.append(
                (
                    name,
                    f"{daily_stats.format_size_gb(free)} free of "
                    f"{daily_stats.format_size_gb(total)} ({used_percent:.1f}% used)",
                )
            )
        sections.append(("💿", "UnionFS", unionfs))

        activity: list[tuple[str, str]] = []
        uploaded = await daily_stats.collect_uploader_completed()
        if uploaded is not None:
            activity.append(("Uploads", str(uploaded)))
        if getattr(settings, "AUTOSCAN_INSTANCES", None):
            activity.append(("Autoscans", str(counters.get("autoscan_processed", 0))))
        downloads = await daily_stats.collect_downloads(now)
        if downloads is not None:
            movies, episodes = downloads
            activity.append(("Movies imported", str(movies)))
            activity.append(("Episodes imported", str(episodes)))
        sections.append(("⚙️", "Activity", activity))

        try:
            await notification_service.notify_daily_stats(
                now.strftime("%d.%m.%Y"), sections
            )
        except Exception as e:
            logger.debug(f"Health checker: daily stats notification failed: {e}")

    def _snapshot_traffic(self, totals: dict) -> None:
        for service_id, (up, down) in totals.items():
            self._issue_last_notify_day[f"daily_traffic:{service_id}"] = f"{up}|{down}"
        self._save_state()

    def _traffic_since_last_report(self, totals: dict) -> tuple[float, float] | None:
        """Summed upload/download deltas of the cumulative counters since the previous report."""
        up_sum = down_sum = 0.0
        seen = False
        for service_id, (up, down) in totals.items():
            previous = self._issue_last_notify_day.get(f"daily_traffic:{service_id}")
            if previous:
                try:
                    prev_up, prev_down = (float(v) for v in previous.split("|"))
                except ValueError:
                    continue
                # A counter that went down was reset (reboot): skip that service.
                if up >= prev_up and down >= prev_down:
                    up_sum += up - prev_up
                    down_sum += down - prev_down
                    seen = True
        self._snapshot_traffic(totals)
        return (up_sum, down_sum) if seen else None


health_checker = HealthChecker()
