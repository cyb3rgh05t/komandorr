import { useState, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import { uploaderApi } from "../../services/uploaderApi";
import { getPlexActivityCategory } from "../../utils/plexActivities";
import {
  LayoutDashboard,
  Settings,
  Info,
  Menu,
  X,
  Server,
  Activity,
  TrendingUp,
  HardDrive,
  Webhook,
  Mail,
  Users,
  BarChart3,
  Upload,
  ChevronDown,
  TvIcon,
  Tv2Icon,
  FilmIcon,
  Download,
  Tv,
  Film,
  AlertCircle,
  Clock,
  ListOrdered,
  Shield,
  Palette,
  History,
  AppWindow,
  Disc3,
} from "lucide-react";
import VersionBadge from "../VersionBadge";

export default function Sidebar() {
  const { t } = useTranslation();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [expandedTabs, setExpandedTabs] = useState({
    plex: false,
    services: false,
    downloads: false,
    uploader: false,
    vodplexsync: false,
    autoscan: false,
    posterizarr: false,
    storage: false,
  });

  // Toggle tab expansion
  const toggleTab = (tabName) => {
    setExpandedTabs((prev) => ({
      ...prev,
      [tabName]: !prev[tabName],
    }));
  };

  // Fetch invites to count expired/unused
  const { data: invites = [] } = useQuery({
    queryKey: ["invites"],
    queryFn: async () => {
      try {
        return await api.get("/invites/");
      } catch {
        return [];
      }
    },
    staleTime: 15000,
    refetchInterval: 30000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  // Fetch list of configured Plex instances so we can aggregate sessions
  // across all of them (the Plex sidebar tab is not tied to a single
  // instance, unlike VOD Plex-Sync which uses plex_sync.instance_id).
  const { data: plexInstancesData } = useQuery({
    queryKey: ["plex-instances"],
    queryFn: async () => {
      try {
        return await api.get("/plex/instances");
      } catch {
        return { instances: [] };
      }
    },
    staleTime: 60000,
    refetchInterval: 60000,
    placeholderData: (previousData) => previousData,
  });
  const plexInstances = plexInstancesData?.instances || [];

  // VOD Plex-Sync uses a single configured instance (plex_sync.instance_id),
  // unlike the Plex tab badge which aggregates across all instances.
  const { data: settingsData } = useQuery({
    queryKey: ["settings-plex-sync"],
    queryFn: async () => {
      try {
        return await api.get("/settings");
      } catch {
        return {};
      }
    },
    staleTime: 60000,
    refetchInterval: 60000,
    placeholderData: (previousData) => previousData,
  });
  const plexSyncInstanceId = settingsData?.plex_sync?.instance_id || "";
  const plexSyncEnabled = settingsData?.plex_sync?.enabled !== false;
  const hasSettingsPayload =
    !!settingsData && Object.keys(settingsData).length > 0;
  const hasConfigList = (path) => {
    const value = path
      .split(".")
      .reduce((acc, key) => (acc == null ? undefined : acc[key]), settingsData);
    return Array.isArray(value) && value.length > 0;
  };
  const hasTextConfig = (path) => {
    const value = path
      .split(".")
      .reduce((acc, key) => (acc == null ? undefined : acc[key]), settingsData);
    return typeof value === "string" && value.trim().length > 0;
  };
  const shouldShowConfiguredFeature = (configured) =>
    !hasSettingsPayload || configured;

  // Fetch Plex sessions for active session count (aggregated across all instances)
  const { data: sessionsAgg } = useQuery({
    queryKey: ["plex-sessions-all", plexInstances.map((i) => i.id).join(",")],
    queryFn: async () => {
      if (plexInstances.length === 0) {
        try {
          const response = await api.get("/plex/sessions");
          return {
            sessions: response?.sessions || [],
            message: response?.message,
          };
        } catch {
          return { sessions: [], message: undefined };
        }
      }
      const results = await Promise.all(
        plexInstances.map(async (inst) => {
          try {
            return await api.get(
              `/plex/sessions?instance_id=${encodeURIComponent(inst.id)}`,
            );
          } catch {
            return { sessions: [] };
          }
        }),
      );
      const allSessions = results.flatMap((r) => r?.sessions || []);
      const anyConfigured = results.some(
        (r) => !r?.message?.toLowerCase?.().includes("not configured"),
      );
      return {
        sessions: allSessions,
        message: anyConfigured ? undefined : "not configured",
      };
    },
    enabled: true,
    refetchInterval: 10000,
    staleTime: 5000,
    placeholderData: (previousData) => previousData,
  });

  const activeSessions = sessionsAgg?.sessions || [];
  const plexConfigured = !sessionsAgg?.message
    ?.toLowerCase()
    .includes("not configured");

  // Fetch Plex activities for the VOD Sync instance only (matches the Live
  // page), so the badge doesn't include streams from unrelated Plex instances.
  const { data: plexActivityAgg } = useQuery({
    queryKey: ["plex-activities-sidebar", plexSyncInstanceId],
    queryFn: async () => {
      try {
        const url = plexSyncInstanceId
          ? `/plex/activities?instance_id=${encodeURIComponent(plexSyncInstanceId)}`
          : "/plex/activities";
        const response = await api.get(url);
        return {
          count: Array.isArray(response?.activities)
            ? response.activities.filter(
                (activity) => getPlexActivityCategory(activity) === "stream",
              ).length
            : 0,
        };
      } catch {
        return { count: 0 };
      }
    },
    refetchInterval: 10000,
    staleTime: 5000,
    enabled: plexSyncEnabled,
    placeholderData: (previousData) => previousData,
  });

  const plexActivityInstanceCount = plexActivityAgg?.count || 0;

  // Fetch arr-activity queue for Downloads badges
  const { data: arrQueueData = {} } = useQuery({
    queryKey: ["arr-activity", "queue"],
    queryFn: async () => {
      try {
        const response = await api.get("/arr-activity/queue");
        return response || {};
      } catch {
        return {};
      }
    },
    refetchInterval: 10000,
    staleTime: 5000,
    placeholderData: (previousData) => previousData,
  });

  // Calculate download counts for Sonarr and Radarr
  const downloadCounts = useMemo(() => {
    const instances = Object.values(arrQueueData);
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;

    let sonarrActive = 0;
    let sonarrStuck = 0;
    let radarrActive = 0;
    let radarrStuck = 0;

    instances.forEach((inst) => {
      if (!inst.enabled || !inst.records) return;
      const isSonarr = inst.type === "sonarr";

      inst.records.forEach((record) => {
        const statusLower = (record.status || "").toLowerCase();
        const trackedState = (record.trackedDownloadState || "").toLowerCase();
        const trackedStatus = (
          record.trackedDownloadStatus || ""
        ).toLowerCase();
        const isActive =
          statusLower.includes("download") || statusLower.includes("import");
        const isCompleted =
          (statusLower.includes("complet") &&
            (record.sizeleft === 0 || record.sizeleft == null)) ||
          trackedState === "importpending";

        // Import-Blocker: "Downloaded - Unable to Import Automatically".
        // Terminal states alone are enough; importpending needs trackedStatus.
        // statusMessages populated on a completed item is also stuck.
        const hasStatusMessages =
          Array.isArray(record.statusMessages) &&
          record.statusMessages.length > 0;
        const isTerminalStuckState =
          trackedState === "importblocked" ||
          trackedState === "importfailed" ||
          trackedState === "failedpending";
        const isImportBlocked =
          isTerminalStuckState ||
          ((trackedStatus === "warning" || trackedStatus === "error") &&
            trackedState === "importpending") ||
          (hasStatusMessages && isCompleted);

        if (isActive) {
          if (isSonarr) sonarrActive++;
          else radarrActive++;
        }

        if (isImportBlocked) {
          // Immediately stuck — kein 5-Minuten-Grace, Import scheitert manuell
          if (isSonarr) sonarrStuck++;
          else radarrStuck++;
        } else if (isCompleted) {
          // Check if stuck (completed for more than 5 minutes)
          const addedTime = record.added ? new Date(record.added).getTime() : 0;
          if (addedTime && addedTime < fiveMinutesAgo) {
            if (isSonarr) sonarrStuck++;
            else radarrStuck++;
          }
        }
      });
    });

    return { sonarrActive, sonarrStuck, radarrActive, radarrStuck };
  }, [arrQueueData]);

  // Fetch uploader in-progress for Active Uploads badge
  const { data: uploaderInProgress } = useQuery({
    queryKey: ["uploader", "inprogress-sidebar"],
    queryFn: async () => {
      try {
        return await uploaderApi.getInProgress();
      } catch {
        return { jobs: [] };
      }
    },
    refetchInterval: 10000,
    staleTime: 5000,
    placeholderData: (previousData) => previousData,
  });

  const activeUploadsCount = uploaderInProgress?.jobs?.length || 0;

  // Fetch uploader failed count for Failed Items badge
  const { data: uploaderFailedCount } = useQuery({
    queryKey: ["uploader", "failed-count-sidebar"],
    queryFn: async () => {
      try {
        return await uploaderApi.getFailedCount();
      } catch {
        return { count: 0 };
      }
    },
    refetchInterval: 15000,
    staleTime: 10000,
    placeholderData: (previousData) => previousData,
  });

  const failedUploadsCount = uploaderFailedCount?.count || 0;

  // Fetch uploader queue for Queue badge
  const { data: uploaderQueue } = useQuery({
    queryKey: ["uploader", "queue-sidebar"],
    queryFn: async () => {
      try {
        return await uploaderApi.getQueue();
      } catch {
        return { files: [] };
      }
    },
    refetchInterval: 15000,
    staleTime: 10000,
    placeholderData: (previousData) => previousData,
  });

  const queueCount = uploaderQueue?.files?.length || 0;

  // Fetch storage summary for health issues badge
  const { data: storageSummary } = useQuery({
    queryKey: ["storage-summary-sidebar"],
    queryFn: async () => {
      try {
        const response = await api.get("/storage/summary");
        return response;
      } catch {
        return null;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
    placeholderData: (previousData) => previousData,
  });

  // Calculate storage issues count (degraded + failed raids, unmounted paths)
  const storageIssuesCount = useMemo(() => {
    if (!storageSummary) return 0;
    let issues = 0;
    // RAID/ZFS issues (already combined in backend)
    issues += storageSummary.degraded_raids || 0;
    issues += storageSummary.failed_raids || 0;
    // Unmounted paths
    issues += storageSummary.unmounted_paths || 0;
    return issues;
  }, [storageSummary]);

  // Fetch services for status badges
  const { data: services = [] } = useQuery({
    queryKey: ["services"],
    queryFn: async () => {
      try {
        return await api.getServices();
      } catch {
        return [];
      }
    },
    staleTime: 10000,
    refetchInterval: 15000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  // Count services by status
  const offlineServices = services.filter((s) => s.status === "offline").length;
  const problemServices = services.filter((s) => s.status === "problem").length;
  const errorServices = services.filter((s) => s.status === "error").length;
  const totalIssues = offlineServices + problemServices + errorServices;

  // Fetch VPN proxy containers for error badge
  const { data: vpnContainers = [] } = useQuery({
    queryKey: ["vpn-proxy-containers-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/vpn-proxy/containers");
      } catch {
        return [];
      }
    },
    staleTime: 15000,
    refetchInterval: 30000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  const { data: vpnInfoMapSidebar = {} } = useQuery({
    queryKey: ["vpn-proxy-vpn-info-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/vpn-proxy/containers/vpn-info-batch");
      } catch {
        return {};
      }
    },
    staleTime: 15000,
    refetchInterval: 30000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  const vpnErrorCount = vpnContainers.filter((c) => {
    const s = (c.docker_status || c.status || "").toLowerCase();
    const isRunningLike =
      s === "running" || s === "healthy" || s === "starting";
    if (s === "unhealthy") return true;
    if (!isRunningLike) return false;

    const info = vpnInfoMapSidebar?.[c.id] || {};
    const vpnStatus = (info.vpn_status || "").toLowerCase();
    const hasIp = Boolean(info.public_ip);
    const vpnConnected =
      (vpnStatus === "running" ||
        vpnStatus === "healthy" ||
        vpnStatus === "connected") &&
      hasIp;
    return !vpnConnected;
  }).length;

  // Fetch NFS Mount dashboard for error badge
  const { data: nfsMountDashboard } = useQuery({
    queryKey: ["nfs-mount-dashboard-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/nfs-mount/dashboard");
      } catch {
        return null;
      }
    },
    staleTime: 30000,
    refetchInterval: 60000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  const nfsMountIssueCount = useMemo(() => {
    if (!nfsMountDashboard || nfsMountDashboard.not_configured) return 0;
    let count = 0;
    const managers = nfsMountDashboard.managers || [];
    managers.forEach((mgr) => {
      if (!mgr.connected) return;
      const mounts = mgr.nfs_mounts || [];
      const mountStatuses = mgr.nfs_mount_statuses || {};
      const exports = mgr.nfs_exports || [];
      const exportStatuses = mgr.nfs_export_statuses || {};
      const mergerfs = mgr.mergerfs_configs || [];
      const mergerfsStatuses = mgr.mergerfs_statuses || {};
      const vpns = mgr.vpn_configs || [];
      const vpnStatuses = mgr.vpn_statuses || {};
      mounts.forEach((m) => {
        if (m.enabled && !mountStatuses[m.id]?.mounted) count++;
        if (m.enabled && !mountStatuses[m.id]?.server_reachable) count++;
      });
      exports.forEach((e) => {
        if (e.enabled && !(exportStatuses[e.id]?.is_active || e.is_active))
          count++;
      });
      mergerfs.forEach((c) => {
        if (!mergerfsStatuses[c.id]?.mounted) count++;
      });
      vpns.forEach((v) => {
        if (v.enabled && !vpnStatuses[v.id]?.connected) count++;
      });
    });
    return count;
  }, [nfsMountDashboard]);

  const { data: posterizarrInstancesData } = useQuery({
    queryKey: ["posterizarr-instances-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/posterizarr/instances");
      } catch {
        return { instances: [] };
      }
    },
    staleTime: 60000,
    refetchInterval: 60000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });
  const posterizarrInstances = posterizarrInstancesData?.instances || [];

  const { data: posterizarrHistoryAgg } = useQuery({
    queryKey: [
      "posterizarr-history-sidebar",
      posterizarrInstances.map((i) => i.id).join(","),
    ],
    queryFn: async () => {
      const ids =
        posterizarrInstances.length > 0
          ? posterizarrInstances.map((i) => i.id)
          : [null];
      const results = await Promise.all(
        ids.map(async (id) => {
          try {
            const url = id
              ? `/posterizarr/runtime-history?instance_id=${encodeURIComponent(id)}&limit=1`
              : "/posterizarr/runtime-history?limit=1";
            const response = await api.get(url);
            const latest = Array.isArray(response?.history)
              ? response.history[0]
              : null;
            return Number(latest?.errors) || 0;
          } catch {
            return 0;
          }
        }),
      );
      return { errors: results };
    },
    staleTime: 30000,
    refetchInterval: 60000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  const posterizarrErrorCount = useMemo(() => {
    const errors = posterizarrHistoryAgg?.errors || [];
    return errors.reduce((total, errors) => total + (Number(errors) || 0), 0);
  }, [posterizarrHistoryAgg]);

  // Fetch Autoscan status + dashboard for queue + error badge
  const { data: autoscanStatus } = useQuery({
    queryKey: ["autoscan-status-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/autoscan/status");
      } catch {
        return null;
      }
    },
    staleTime: 10000,
    refetchInterval: 30000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  const { data: autoscanDashboard } = useQuery({
    queryKey: ["autoscan-dashboard-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/autoscan/dashboard");
      } catch {
        return null;
      }
    },
    staleTime: 10000,
    refetchInterval: 30000,
    retry: false,
    placeholderData: (previousData) => previousData,
    enabled:
      shouldShowConfiguredFeature(hasConfigList("autoscan.instances")) &&
      (autoscanStatus?.instances?.length || 0) > 0,
  });

  const autoscanQueueCount = useMemo(() => {
    const insts = autoscanDashboard?.instances || [];
    let total = 0;
    insts.forEach((i) => {
      const stats = i.stats || {};
      const queue = i.queue || [];
      total += stats.scans_remaining ?? queue.length ?? 0;
    });
    return total;
  }, [autoscanDashboard]);

  const autoscanErrorCount = useMemo(() => {
    const insts = autoscanStatus?.instances || [];
    let count = 0;
    insts.forEach((i) => {
      if (i.connected === false) count++;
    });
    // Per-target unavailability (treat as errors)
    const dashInsts = autoscanDashboard?.instances || [];
    dashInsts.forEach((i) => {
      const avail = i.stats?.targets_available || {};
      Object.values(avail).forEach((v) => {
        if (v === false) count++;
      });
    });
    return count;
  }, [autoscanStatus, autoscanDashboard]);

  // Fetch Webplayer status and stats for active sessions badge
  const { data: webplayerStatus } = useQuery({
    queryKey: ["webplayer-status-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/webplayer/status");
      } catch {
        return null;
      }
    },
    staleTime: 15000,
    refetchInterval: 30000,
    retry: false,
    placeholderData: (previousData) => previousData,
  });

  const { data: webplayerStats } = useQuery({
    queryKey: ["webplayer-stats-sidebar"],
    queryFn: async () => {
      try {
        return await api.get("/webplayer/stats");
      } catch {
        return null;
      }
    },
    staleTime: 5000,
    refetchInterval: 10000,
    retry: false,
    placeholderData: (previousData) => previousData,
    enabled: !!webplayerStatus && webplayerStatus.not_configured !== true,
  });

  const webplayerActiveSessions =
    Number(webplayerStats?.transcode?.sessionsRunning) || 0;

  const showVpnManager = shouldShowConfiguredFeature(
    hasConfigList("vpn_proxy.instances"),
  );
  const showNfsManager = shouldShowConfiguredFeature(
    hasConfigList("nfs_mount.instances"),
  );
  const showStorage = shouldShowConfiguredFeature(
    storageSummary === undefined ||
      (Boolean(storageSummary) && storageSummary?.not_configured !== true),
  );
  const showWebplayer = shouldShowConfiguredFeature(
    hasTextConfig("webplayer.base_url"),
  );
  const showPlex = shouldShowConfiguredFeature(hasConfigList("plex.instances"));
  const showVodPlexSync = shouldShowConfiguredFeature(
    hasTextConfig("plex_sync.instance_id") && plexSyncEnabled,
  );
  const showVodPortal = shouldShowConfiguredFeature(
    hasTextConfig("overseerr.url") || hasTextConfig("overseerr.api_key"),
  );
  const showAutoscan = shouldShowConfiguredFeature(
    hasConfigList("autoscan.instances"),
  );
  const showUploader = shouldShowConfiguredFeature(
    hasTextConfig("uploader.base_url"),
  );
  const showDownloads = shouldShowConfiguredFeature(
    hasConfigList("arr.instances"),
  );
  const showPosterizarr = shouldShowConfiguredFeature(
    hasConfigList("posterizarr.instances"),
  );
  const showExternalApps = shouldShowConfiguredFeature(
    hasConfigList("external_apps.apps"),
  );

  // Count expired invites that are not redeemed
  const expiredUnusedCount = invites.filter(
    (invite) =>
      invite.is_expired && (!invite.users || invite.users.length === 0),
  ).length;

  // Extract all users from invites
  const getAllUsers = () => {
    const usersMap = new Map();
    invites.forEach((invite) => {
      if (invite.users && invite.users.length > 0) {
        invite.users.forEach((user) => {
          if (!usersMap.has(user.id)) {
            usersMap.set(user.id, user);
          }
        });
      }
    });
    return Array.from(usersMap.values());
  };

  const allUsers = getAllUsers();

  // Count expired user accounts
  const expiredUsersCount = allUsers.filter((user) => {
    if (!user.expires_at) return false;
    const expiryDate = new Date(user.expires_at);
    return expiryDate < new Date();
  }).length;

  const menuItems = [
    { path: "/", label: t("nav.dashboard"), icon: LayoutDashboard },
    {
      label: t("nav.services"),
      icon: Server,
      isTab: true,
      tabName: "services",
      items: [
        { path: "/services", label: t("nav.services"), icon: Server },
        {
          path: "/monitor",
          label: t("nav.monitorTraffic", "Ping & Traffic"),
          icon: Activity,
        },
      ],
    },
    showVpnManager && {
      label: "VPN Manager",
      icon: Shield,
      isTab: true,
      tabName: "vpnproxy",
      items: [{ path: "/vpn-proxy", label: "VPN-Proxies", icon: Shield }],
    },
    showNfsManager && {
      label: "NFS Manager",
      icon: HardDrive,
      path: "/nfs-mount",
    },
    showStorage && {
      label: t("nav.storage", "Storage"),
      icon: HardDrive,
      isTab: true,
      tabName: "storage",
      items: [
        {
          path: "/storage?tab=unionfs",
          label: t("storage.unionfsServers", "UnionFS Storage"),
          icon: HardDrive,
        },
        {
          path: "/storage?tab=raidzfs",
          label: t("storage.raidZfsServers", "RAID & ZFS Arrays"),
          icon: Disc3,
        },
      ],
    },
    showWebplayer && {
      label: t("nav.webplayer", "Webplayer"),
      icon: Tv2Icon,
      path: "/webplayer",
    },
    showPlex && {
      label: t("nav.plex"),
      icon: Tv2Icon,
      isTab: true,
      tabName: "plex",
      items: [
        { path: "/vod-activity", label: t("nav.vodActivity"), icon: Activity },
        { path: "/user-accounts", label: t("nav.userAccounts"), icon: Users },
        { path: "/invites", label: t("nav.invites"), icon: Mail },
      ],
    },
    showVodPlexSync && {
      label: t("nav.vodPlexSync", "VoD Plex-Sync"),
      icon: FilmIcon,
      isTab: true,
      tabName: "vodplexsync",
      items: [
        {
          path: "/vod-streams",
          label: t("vodStreams.tabs.live", "Live"),
          icon: Activity,
        },
        {
          path: "/vod-streams-history",
          label: t("vodStreams.tabs.history", "History"),
          icon: History,
        },
      ],
    },
    showVodPortal && {
      label: t("nav.vodPortal"),
      icon: TvIcon,
      path: "/vod-portal",
    },
    showAutoscan && {
      label: "Autoscan",
      icon: Webhook,
      isTab: true,
      tabName: "autoscan",
      items: [
        {
          path: "/autoscan?tab=overview",
          label: t("autoscan.tabs.overview", "Overview"),
          icon: LayoutDashboard,
        },
        {
          path: "/autoscan?tab=history",
          label: t("autoscan.tabs.history", "History"),
          icon: History,
        },
      ],
    },

    showUploader && {
      label: t("nav.uploader"),
      icon: Upload,
      isTab: true,
      tabName: "uploader",
      items: [
        {
          path: "/uploader?tab=overview",
          label: t("uploader.tabs.overview", "Overview"),
          icon: LayoutDashboard,
        },
        {
          path: "/uploader?tab=history",
          label: t("uploader.tabs.history", "History"),
          icon: Clock,
        },
      ],
    },
    showDownloads && {
      label: t("nav.arrActivity", "Downloads"),
      icon: Download,
      isTab: true,
      tabName: "downloads",
      items: [
        {
          path: "/arr-activity?tab=tvshows",
          label: t("arrActivity.tabs.tvShows", "TV Shows"),
          icon: Tv,
        },
        {
          path: "/arr-activity?tab=movies",
          label: t("arrActivity.tabs.movies", "Movies"),
          icon: Film,
        },
        {
          path: "/arr-activity?tab=history",
          label: t("arrActivity.tabs.history", "History"),
          icon: History,
        },
      ],
    },
    showPosterizarr && {
      label: "Posterizarr",
      icon: Palette,
      path: "/posterizarr",
    },
    showExternalApps && {
      label: "External Apps",
      icon: AppWindow,
      path: "/external-apps",
    },
    { path: "/settings", label: t("nav.settings"), icon: Settings },
    { path: "/about", label: t("nav.about"), icon: Info },
  ].filter(Boolean);

  const isActive = (path) => {
    // Handle paths with query params
    if (path.includes("?")) {
      return location.pathname + location.search === path;
    }
    return location.pathname === path;
  };

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="md:hidden fixed top-4 left-4 z-50 p-2 bg-theme-card rounded-lg border border-theme text-theme-text"
      >
        {isOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Tablet/Desktop Toggle Button - Shows on md and up, hides on 2xl+ */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`hidden md:block 2xl:hidden fixed z-50 p-2 bg-theme-card rounded-lg border border-theme text-theme-text hover:bg-theme-hover transition-colors ${
          isOpen ? "top-4 left-4" : "top-[10px] left-[14px]"
        }`}
        title={isOpen ? "Collapse sidebar" : "Expand sidebar"}
      >
        {isOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Overlay for mobile/tablet when expanded */}
      {isOpen && (
        <div
          className="2xl:hidden fixed inset-0 bg-black bg-opacity-50 z-30"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar - Collapsed on tablet (md-2xl), expanded on large desktop (2xl+) */}
      <aside
        className={`
          fixed md:sticky top-0 left-0 h-screen z-40
          bg-theme-card border-r border-theme
          transition-all duration-300 ease-in-out
          ${
            isOpen
              ? "w-72 translate-x-0"
              : "-translate-x-full md:translate-x-0 md:w-16 2xl:w-72"
          }
        `}
      >
        <div className="flex flex-col h-full">
          {/* Logo - Hidden when collapsed on tablet, but keep space for hamburger toggle */}
          <div
            className={`flex items-center justify-center overflow-hidden transition-all ${
              isOpen ? "p-4 h-20" : "md:p-0 md:h-14 2xl:p-4 2xl:h-20"
            }`}
          >
            <img
              src="/logo.svg"
              alt="Komandorr Logo"
              className={`w-auto object-contain transition-all ${
                isOpen ? "h-12" : "md:h-0 2xl:h-12"
              }`}
            />
          </div>

          {/* Navigation */}
          <nav
            className={`flex-1 overflow-y-auto overflow-x-hidden transition-all scrollbar-thin scrollbar-thumb-theme-border scrollbar-track-transparent ${
              isOpen ? "p-4" : "md:p-2 2xl:p-4"
            }`}
          >
            <ul className="space-y-2">
              {menuItems.map((item) => {
                if (item.isTab) {
                  // Tab with subtabs
                  const Icon = item.icon;
                  const isExpanded = expandedTabs[item.tabName];
                  const hasActiveSub = item.items.some((sub) =>
                    isActive(sub.path),
                  );

                  // Check if Plex tab has any subtabs with warning badges (expired invites/users)
                  const hasPlexBadge =
                    item.tabName === "plex" &&
                    (expiredUnusedCount > 0 || expiredUsersCount > 0);

                  // Check if Plex tab has active streams
                  const hasPlexActivityBadge =
                    item.tabName === "plex" &&
                    plexConfigured &&
                    activeSessions.length > 0;

                  // Check if Services tab has any issues
                  const hasServicesBadge =
                    item.tabName === "services" && totalIssues > 0;

                  // Check if Uploader tab has active or failed uploads (show separate badges)
                  const hasActiveUploadsBadge =
                    item.tabName === "uploader" && activeUploadsCount > 0;
                  const hasFailedUploadsBadge =
                    item.tabName === "uploader" && failedUploadsCount > 0;

                  // Check if Autoscan tab has queued scans or errors
                  const hasAutoscanQueueBadge =
                    item.tabName === "autoscan" && autoscanQueueCount > 0;
                  const hasAutoscanErrorBadge =
                    item.tabName === "autoscan" && autoscanErrorCount > 0;

                  // Check if Downloads tab has active or stuck downloads (show separate badges)
                  const totalActiveDownloads =
                    downloadCounts.sonarrActive + downloadCounts.radarrActive;
                  const totalStuckDownloads =
                    downloadCounts.sonarrStuck + downloadCounts.radarrStuck;
                  const hasActiveDownloadsBadge =
                    item.tabName === "downloads" && totalActiveDownloads > 0;
                  const hasStuckDownloadsBadge =
                    item.tabName === "downloads" && totalStuckDownloads > 0;

                  // Check if VPN Proxy tab has any error containers
                  const hasVpnProxyBadge =
                    item.tabName === "vpnproxy" && vpnErrorCount > 0;

                  // Check if VoD Plex-Sync tab has active streams
                  const hasVodPlexSyncBadge =
                    item.tabName === "vodplexsync" &&
                    plexActivityInstanceCount > 0;

                  // Check if Storage tab has any health issues
                  const hasStorageTabBadge =
                    item.tabName === "storage" && storageIssuesCount > 0;

                  // Check if Posterizarr tab has any script errors (mirror Overview subtab)
                  const hasPosterizarrTabBadge =
                    item.tabName === "posterizarr" && posterizarrErrorCount > 0;

                  return (
                    <div key={item.label}>
                      <button
                        onClick={() => {
                          if (!isOpen) {
                            setIsOpen(true);
                            setExpandedTabs((prev) => ({
                              ...prev,
                              [item.tabName]: true,
                            }));
                          } else {
                            toggleTab(item.tabName);
                          }
                        }}
                        className={`
                          w-full flex items-center gap-3 rounded-lg
                          transition-all duration-200
                          ${
                            isOpen
                              ? "px-4 py-3"
                              : "md:px-2 md:py-3 md:justify-center 2xl:px-4 2xl:justify-start"
                          }
                          ${
                            hasActiveSub
                              ? "bg-theme-primary text-black"
                              : "text-theme-text-muted hover:bg-theme-primary/20 hover:text-theme-primary"
                          }
                        `}
                        title={!isOpen ? item.label : ""}
                      >
                        <Icon size={20} className="flex-shrink-0" />
                        <span
                          className={`flex-1 transition-all overflow-hidden whitespace-nowrap text-left ${
                            isOpen ? "" : "md:hidden 2xl:block"
                          }`}
                        >
                          {item.label}
                        </span>
                        {(hasPlexBadge || hasServicesBadge) && (
                          <span
                            className={`inline-flex items-center justify-center w-5 h-5 text-xs font-bold rounded-full bg-yellow-500 text-black ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            !
                          </span>
                        )}{" "}
                        {hasVpnProxyBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {vpnErrorCount}
                          </span>
                        )}{" "}
                        {hasStorageTabBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {storageIssuesCount}
                          </span>
                        )}{" "}
                        {hasVodPlexSyncBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-green-500 text-black ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {plexActivityInstanceCount}
                          </span>
                        )}{" "}
                        {hasPlexActivityBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-green-500 text-black ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {activeSessions.length}
                          </span>
                        )}
                        {hasActiveUploadsBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-green-500 text-black ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {activeUploadsCount}
                          </span>
                        )}
                        {hasFailedUploadsBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {failedUploadsCount}
                          </span>
                        )}
                        {hasAutoscanQueueBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-blue-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {autoscanQueueCount}
                          </span>
                        )}
                        {hasAutoscanErrorBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {autoscanErrorCount}
                          </span>
                        )}
                        {hasActiveDownloadsBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-green-500 text-black ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {totalActiveDownloads}
                          </span>
                        )}
                        {hasStuckDownloadsBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-yellow-500 text-black ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {totalStuckDownloads}
                          </span>
                        )}
                        {hasPosterizarrTabBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {posterizarrErrorCount}
                          </span>
                        )}
                        <ChevronDown
                          size={16}
                          className={`flex-shrink-0 transition-transform ${
                            isExpanded ? "rotate-180" : ""
                          } ${isOpen ? "" : "md:hidden 2xl:block"}`}
                        />
                      </button>

                      {/* Subtabs - Show when expanded AND sidebar is open (or on 2xl+ screens) */}
                      {isExpanded && (
                        <ul
                          className={`mt-1 ml-4 space-y-1 border-l border-theme-border transition-all ${
                            isOpen ? "" : "hidden 2xl:block"
                          }`}
                        >
                          {item.items.map((subItem) => {
                            const SubIcon = subItem.icon;
                            const active = isActive(subItem.path);
                            const invitesExpiredBadge =
                              subItem.path === "/invites" &&
                              expiredUnusedCount > 0;
                            const usersExpiredBadge =
                              subItem.path === "/user-accounts" &&
                              expiredUsersCount > 0;
                            const vodActivityBadge =
                              subItem.path === "/vod-activity" &&
                              activeSessions.length > 0;
                            const servicesBadge =
                              subItem.path === "/services" && totalIssues > 0;
                            const monitorBadge =
                              subItem.path === "/monitor" && totalIssues > 0;
                            const trafficBadge = subItem.path === "/traffic";

                            // Downloads subtab badges
                            const isTvShows =
                              subItem.path === "/arr-activity?tab=tvshows";
                            const isMovies =
                              subItem.path === "/arr-activity?tab=movies";
                            const tvShowsActiveBadge =
                              isTvShows && downloadCounts.sonarrActive > 0;
                            const tvShowsStuckBadge =
                              isTvShows && downloadCounts.sonarrStuck > 0;
                            const moviesActiveBadge =
                              isMovies && downloadCounts.radarrActive > 0;
                            const moviesStuckBadge =
                              isMovies && downloadCounts.radarrStuck > 0;

                            // Uploader Active Uploads badge
                            const isActiveUploads =
                              subItem.path === "/uploader?tab=active";
                            const activeUploadsBadge =
                              isActiveUploads && activeUploadsCount > 0;

                            // Uploader Queue badge
                            const isQueue =
                              subItem.path === "/uploader?tab=queue";
                            const queueBadge = isQueue && queueCount > 0;

                            // Uploader Failed Items badge
                            const isFailedItems =
                              subItem.path === "/uploader?tab=failed";
                            const failedUploadsBadge =
                              isFailedItems && failedUploadsCount > 0;

                            // VPN Proxy error badge
                            const vpnProxyBadge =
                              subItem.path === "/vpn-proxy" &&
                              vpnErrorCount > 0;

                            // VoD Streams Live badge
                            const vodStreamsLiveBadge =
                              subItem.path === "/vod-streams" &&
                              plexActivityInstanceCount > 0;

                            // Posterizarr Overview sub-item: error badge
                            const isPosterizarrOverview =
                              subItem.path === "/posterizarr?tab=overview";
                            const posterizarrErrorSubBadge =
                              isPosterizarrOverview &&
                              posterizarrErrorCount > 0;

                            // Build array of badges to show
                            const badges = [];

                            if (invitesExpiredBadge) {
                              badges.push({
                                count: expiredUnusedCount,
                                color: "bg-red-500",
                              });
                            }
                            if (usersExpiredBadge) {
                              badges.push({
                                count: expiredUsersCount,
                                color: "bg-red-500",
                              });
                            }
                            if (vodActivityBadge) {
                              badges.push({
                                count: activeSessions.length,
                                color: "bg-green-500",
                              });
                            }
                            if (servicesBadge || monitorBadge) {
                              badges.push({
                                count: totalIssues,
                                color: "bg-red-500",
                              });
                            }
                            // TV Shows: separate badges for active and stuck
                            if (tvShowsActiveBadge) {
                              badges.push({
                                count: downloadCounts.sonarrActive,
                                color: "bg-green-500",
                              });
                            }
                            if (tvShowsStuckBadge) {
                              badges.push({
                                count: downloadCounts.sonarrStuck,
                                color: "bg-yellow-500",
                              });
                            }
                            // Movies: separate badges for active and stuck
                            if (moviesActiveBadge) {
                              badges.push({
                                count: downloadCounts.radarrActive,
                                color: "bg-green-500",
                              });
                            }
                            if (moviesStuckBadge) {
                              badges.push({
                                count: downloadCounts.radarrStuck,
                                color: "bg-yellow-500",
                              });
                            }
                            // Uploader: separate badges for active, queue, and failed
                            if (activeUploadsBadge) {
                              badges.push({
                                count: activeUploadsCount,
                                color: "bg-green-500",
                              });
                            }
                            if (queueBadge) {
                              badges.push({
                                count: queueCount,
                                color: "bg-blue-500",
                              });
                            }
                            if (failedUploadsBadge) {
                              badges.push({
                                count: failedUploadsCount,
                                color: "bg-red-500",
                              });
                            }
                            if (vpnProxyBadge) {
                              badges.push({
                                count: vpnErrorCount,
                                color: "bg-red-500",
                              });
                            }
                            if (vodStreamsLiveBadge) {
                              badges.push({
                                count: plexActivityInstanceCount,
                                color: "bg-green-500",
                              });
                            }
                            if (posterizarrErrorSubBadge) {
                              badges.push({
                                count: posterizarrErrorCount,
                                color: "bg-red-500",
                              });
                            }

                            return (
                              <li key={subItem.path}>
                                <Link
                                  to={subItem.path}
                                  onClick={() => setIsOpen(false)}
                                  className={`
                                    flex items-center gap-3 rounded-lg px-3 py-2
                                    transition-all duration-200 relative
                                    ${
                                      active
                                        ? "bg-theme-primary text-black"
                                        : "text-theme-text-muted hover:bg-theme-primary/20 hover:text-theme-primary"
                                    }
                                  `}
                                >
                                  <SubIcon
                                    size={18}
                                    className="flex-shrink-0"
                                  />
                                  <span className="flex-1 overflow-hidden whitespace-nowrap text-sm">
                                    {subItem.label}
                                  </span>
                                  {badges.map((badge, index) => {
                                    const isLight =
                                      badge.color.includes("green") ||
                                      badge.color.includes("yellow") ||
                                      badge.color.includes("amber") ||
                                      badge.color.includes("lime");
                                    return (
                                      <span
                                        key={index}
                                        className={`inline-flex items-center justify-center min-w-5 px-1.5 py-0.5 text-xs font-bold rounded-full ${badge.color} ${isLight ? "text-black" : "text-white"}`}
                                      >
                                        {badge.count}
                                      </span>
                                    );
                                  })}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                } else if (item.external) {
                  // External link item
                  const Icon = item.icon;

                  return (
                    <li key={item.label} className="relative group">
                      <a
                        href={item.external}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsOpen(false)}
                        className={`
                          flex items-center gap-3 rounded-lg
                          transition-all duration-200 relative
                          ${
                            isOpen
                              ? "px-4 py-3"
                              : "md:px-2 md:py-3 md:justify-center 2xl:px-4 2xl:justify-start"
                          }
                          text-theme-text-muted hover:bg-theme-primary/20 hover:text-theme-primary
                        `}
                        title={!isOpen ? item.label : ""}
                      >
                        <Icon size={20} className="flex-shrink-0" />
                        <span
                          className={`flex-1 transition-all overflow-hidden whitespace-nowrap ${
                            isOpen ? "" : "md:hidden 2xl:block"
                          }`}
                        >
                          {item.label}
                        </span>
                      </a>
                      {/* Tooltip for collapsed state on tablets */}
                      {!isOpen && (
                        <div className="hidden md:group-hover:block 2xl:hidden absolute left-full ml-2 top-1/2 -translate-y-1/2 z-50 px-3 py-2 bg-theme-card border border-theme rounded-lg shadow-lg whitespace-nowrap text-sm">
                          {item.label}
                        </div>
                      )}
                    </li>
                  );
                } else {
                  // Regular menu item
                  const Icon = item.icon;
                  const active = isActive(item.path);

                  // Check for Storage issues badge
                  const isStorage = item.path === "/storage";
                  const showStorageBadge = isStorage && storageIssuesCount > 0;

                  // Check for NFS Mount issues badge
                  const isNfsMount = item.path === "/nfs-mount";
                  const showNfsMountBadge =
                    isNfsMount && nfsMountIssueCount > 0;

                  // Check for Posterizarr errors badge
                  const isPosterizarr = item.path === "/posterizarr";
                  const showPosterizarrBadge =
                    isPosterizarr && posterizarrErrorCount > 0;

                  // Check for Webplayer active sessions badge
                  const isWebplayer = item.path === "/webplayer";
                  const showWebplayerSessionsBadge =
                    isWebplayer && webplayerActiveSessions > 0;

                  return (
                    <li key={item.path} className="relative group">
                      <Link
                        to={item.path}
                        onClick={() => setIsOpen(false)}
                        className={`
                          flex items-center gap-3 rounded-lg
                          transition-all duration-200 relative
                          ${
                            isOpen
                              ? "px-4 py-3"
                              : "md:px-2 md:py-3 md:justify-center 2xl:px-4 2xl:justify-start"
                          }
                          ${
                            active
                              ? "bg-theme-primary text-black"
                              : "text-theme-text-muted hover:bg-theme-primary/20 hover:text-theme-primary"
                          }
                        `}
                        title={!isOpen ? item.label : ""}
                      >
                        <Icon size={20} className="flex-shrink-0" />
                        <span
                          className={`flex-1 transition-all overflow-hidden whitespace-nowrap ${
                            isOpen ? "" : "md:hidden 2xl:block"
                          }`}
                        >
                          {item.label}
                        </span>
                        {showStorageBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-5 px-1.5 py-0.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {storageIssuesCount}
                          </span>
                        )}
                        {showNfsMountBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-5 px-1.5 py-0.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {nfsMountIssueCount}
                          </span>
                        )}
                        {showPosterizarrBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-5 px-1.5 py-0.5 text-xs font-bold rounded-full bg-red-500 text-white ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {posterizarrErrorCount}
                          </span>
                        )}
                        {showWebplayerSessionsBadge && (
                          <span
                            className={`inline-flex items-center justify-center min-w-5 px-1.5 py-0.5 text-xs font-bold rounded-full bg-green-500 text-black ${
                              isOpen ? "" : "md:hidden 2xl:inline-flex"
                            }`}
                          >
                            {webplayerActiveSessions}
                          </span>
                        )}
                      </Link>
                      {/* Tooltip for collapsed state on tablets */}
                      {!isOpen && (
                        <div className="hidden md:group-hover:block 2xl:hidden absolute left-full ml-2 top-1/2 -translate-y-1/2 z-50 px-3 py-2 bg-theme-card border border-theme rounded-lg shadow-lg whitespace-nowrap text-sm">
                          {item.label}
                        </div>
                      )}
                    </li>
                  );
                }
              })}
            </ul>
          </nav>

          {/* Footer - Hidden when collapsed on tablet */}
          <div
            className={`transition-all overflow-hidden ${
              isOpen ? "p-4" : "md:p-0 md:h-0 2xl:p-4 2xl:h-auto"
            }`}
          >
            <VersionBadge />
          </div>
        </div>
      </aside>
    </>
  );
}
