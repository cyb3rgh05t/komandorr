import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useToast } from "@/context/ToastContext";
import { clearTimezoneCache } from "@/utils/dateUtils";
import CustomDropdown from "@/components/CustomDropdown";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  Shield,
  AlertCircle,
  Server,
  CheckCircle,
  Settings as SettingsIcon,
  Globe,
  Key,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Save,
  Upload,
  Film,
  FilmIcon,
  Plus,
  Trash2,
  Pencil,
  Bell,
  Send,
  Palette,
  HardDrive,
  Webhook,
  FolderOpen,
  Tv2,
  RefreshCw,
} from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { testPlexConnection } from "@/services/plexService";
import { api } from "@/services/api";
import PageHeader from "@/components/PageHeader";

export default function Settings() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();

  // Auth state
  const [authEnabled, setAuthEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Plex state (multi-instance)
  const [plexInstances, setPlexInstances] = useState([]);
  const [showAddPlex, setShowAddPlex] = useState(false);
  const [newPlexName, setNewPlexName] = useState("");
  const [newPlexUrl, setNewPlexUrl] = useState("");
  const [newPlexToken, setNewPlexToken] = useState("");
  const [showPlexKeys, setShowPlexKeys] = useState({});
  const [plexTestStatus, setPlexTestStatus] = useState({});

  // VOD Sync (VOD panel / Nimbus Admin API) state
  // plex_sync.instance_id is no longer edited here but still picks the default
  // Plex instance for the Plex module, so it is carried through unchanged.
  const [plexSyncInstanceId, setPlexSyncInstanceId] = useState("");
  const [plexSyncEnabled, setPlexSyncEnabled] = useState(true);
  const [vodPanelUrl, setVodPanelUrl] = useState("");
  const [vodPanelCode, setVodPanelCode] = useState("");
  const [vodPanelKey, setVodPanelKey] = useState("");
  const [showVodPanelKey, setShowVodPanelKey] = useState(false);
  const [vodPanelTestStatus, setVodPanelTestStatus] = useState(null);
  const [vodPanelTestError, setVodPanelTestError] = useState("");

  // General settings state
  const [logLevel, setLogLevel] = useState("INFO");
  const [logEnableFile, setLogEnableFile] = useState(true);
  const [timezone, setTimezone] = useState("UTC");
  const [githubToken, setGithubToken] = useState("");
  const [tmdbApiKey, setTmdbApiKey] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(false);

  // Visibility state for sensitive fields
  const [showGithubToken, setShowGithubToken] = useState(false);
  const [showTmdbKey, setShowTmdbKey] = useState(false);
  const [showOverseerrKey, setShowOverseerrKey] = useState(false);

  // VoDWisharr settings state
  const [overseerrUrl, setOverseerrUrl] = useState("");
  const [overseerrApiKey, setOverseerrApiKey] = useState("");
  const [defaultEmailDomain, setDefaultEmailDomain] = useState("");
  const [validatingOverseerr, setValidatingOverseerr] = useState(false);
  const [overseerrValid, setOverseerrValid] = useState(null);

  // Uploader settings state
  const [uploaderUrl, setUploaderUrl] = useState("");
  const [uploaderTestStatus, setUploaderTestStatus] = useState(null);

  // Webplayer settings state
  const [webplayerUrl, setWebplayerUrl] = useState("");
  const [webplayerUsername, setWebplayerUsername] = useState("");
  const [webplayerPassword, setWebplayerPassword] = useState("");
  const [showWebplayerPassword, setShowWebplayerPassword] = useState(false);
  const [webplayerTestStatus, setWebplayerTestStatus] = useState(null);

  // VPN Proxy Manager settings state (multi-instance)
  const [vpnInstances, setVpnInstances] = useState([]);
  const [showAddVpn, setShowAddVpn] = useState(false);
  const [newVpnName, setNewVpnName] = useState("");
  const [newVpnUrl, setNewVpnUrl] = useState("");
  const [newVpnApiKey, setNewVpnApiKey] = useState("");
  const [showVpnKeys, setShowVpnKeys] = useState({});
  const [vpnTestStatus, setVpnTestStatus] = useState({});

  // Posterizarr settings state (multi-instance)
  const [posterizarrInstances, setPosterizarrInstances] = useState([]);
  const [showAddPosterizarr, setShowAddPosterizarr] = useState(false);
  const [newPosterizarrName, setNewPosterizarrName] = useState("");
  const [newPosterizarrUrl, setNewPosterizarrUrl] = useState("");
  const [newPosterizarrApiKey, setNewPosterizarrApiKey] = useState("");
  const [showPosterizarrKeys, setShowPosterizarrKeys] = useState({});
  const [posterizarrTestStatus, setPosterizarrTestStatus] = useState({});

  // NFS Mount Manager settings state (multi-instance)
  const [nfsMountInstances, setNfsMountInstances] = useState([]);
  const [showAddNfsMount, setShowAddNfsMount] = useState(false);
  const [newNfsMountName, setNewNfsMountName] = useState("");
  const [newNfsMountUrl, setNewNfsMountUrl] = useState("");
  const [newNfsMountApiKey, setNewNfsMountApiKey] = useState("");
  const [showNfsMountKeys, setShowNfsMountKeys] = useState({});
  const [nfsMountTestStatus, setNfsMountTestStatus] = useState({});

  // Autoscan settings state (multi-instance, optional Basic Auth)
  const [autoscanInstances, setAutoscanInstances] = useState([]);
  const [showAddAutoscan, setShowAddAutoscan] = useState(false);
  const [newAutoscanName, setNewAutoscanName] = useState("");
  const [newAutoscanUrl, setNewAutoscanUrl] = useState("");
  const [newAutoscanUsername, setNewAutoscanUsername] = useState("");
  const [newAutoscanPassword, setNewAutoscanPassword] = useState("");
  const [showAutoscanPasswords, setShowAutoscanPasswords] = useState({});
  const [autoscanTestStatus, setAutoscanTestStatus] = useState({});

  // *arr instances state
  const [arrInstances, setArrInstances] = useState([]);
  const [showAddArr, setShowAddArr] = useState(false);
  const [newArrName, setNewArrName] = useState("");
  const [newArrType, setNewArrType] = useState("sonarr");
  const [newArrUrl, setNewArrUrl] = useState("");
  const [newArrAccessUrl, setNewArrAccessUrl] = useState("");
  const [newArrApiKey, setNewArrApiKey] = useState("");
  const [showArrKeys, setShowArrKeys] = useState({});
  const [arrTestStatus, setArrTestStatus] = useState({});

  // External Apps settings state
  const [externalApps, setExternalApps] = useState([]);
  const [showAddApp, setShowAddApp] = useState(false);
  const [editingAppIdx, setEditingAppIdx] = useState(null);
  const [newAppName, setNewAppName] = useState("");
  const [newAppUrl, setNewAppUrl] = useState("");
  const [newAppIcon, setNewAppIcon] = useState("");
  const [newAppGroup, setNewAppGroup] = useState("");
  const appIconInputRef = useRef(null);
  const addNfsMountRef = useRef(null);
  const addAutoscanRef = useRef(null);
  const addAppRef = useRef(null);
  const addArrRef = useRef(null);
  const addPlexRef = useRef(null);
  const addPosterizarrRef = useRef(null);
  const addVpnRef = useRef(null);

  // Refs to always access the latest multi-instance state in async save handler
  const plexInstancesRef = useRef(plexInstances);
  plexInstancesRef.current = plexInstances;
  const plexSyncInstanceIdRef = useRef(plexSyncInstanceId);
  plexSyncInstanceIdRef.current = plexSyncInstanceId;
  const plexSyncEnabledRef = useRef(plexSyncEnabled);
  plexSyncEnabledRef.current = plexSyncEnabled;
  const posterizarrInstancesRef = useRef(posterizarrInstances);
  posterizarrInstancesRef.current = posterizarrInstances;
  const nfsMountInstancesRef = useRef(nfsMountInstances);
  nfsMountInstancesRef.current = nfsMountInstances;
  const autoscanInstancesRef = useRef(autoscanInstances);
  autoscanInstancesRef.current = autoscanInstances;
  const arrInstancesRef = useRef(arrInstances);
  arrInstancesRef.current = arrInstances;
  const vpnInstancesRef = useRef(vpnInstances);
  vpnInstancesRef.current = vpnInstances;
  const externalAppsRef = useRef(externalApps);
  externalAppsRef.current = externalApps;

  // Helper: reorder an instance within its array (used by up/down arrow buttons).
  const moveInstance = (setter, idx, dir) => {
    setter((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setPendingChanges(true);
  };

  const handleAppIconUpload = async (
    file,
    callback,
    getAutoSaveApps = null,
  ) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("File size must be less than 2MB");
      return;
    }
    try {
      const formData = new FormData();
      formData.append("file", file);
      const credentials = sessionStorage.getItem("auth_credentials");
      const response = await fetch("/api/upload-icon", {
        method: "POST",
        headers: {
          ...(credentials && { Authorization: `Basic ${credentials}` }),
        },
        body: formData,
      });
      if (response.ok) {
        const data = await response.json();
        callback(data.path);
        toast.success("Icon uploaded successfully");
        // If getAutoSaveApps provided, build the updated apps array and save immediately
        if (typeof getAutoSaveApps === "function") {
          try {
            const appsToSave = getAutoSaveApps(data.path);
            const currentSettings = await api.get("/settings");
            await api.post("/settings", {
              ...currentSettings,
              external_apps: { apps: appsToSave },
            });
          } catch {
            // Ignore auto-save errors - user can save manually
          }
        }
        // Update React Query cache so ExternalApps page gets fresh data
        const freshSettings = await api.get("/settings");
        queryClient.setQueryData(["settings-external-apps"], freshSettings);
      } else {
        toast.error("Failed to upload icon");
      }
    } catch {
      toast.error("Failed to upload icon");
    }
  };

  // Telegram notification settings state
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [telegramTargets, setTelegramTargets] = useState([]);
  const [telegramEvents, setTelegramEvents] = useState({});
  const [telegramEventTypes, setTelegramEventTypes] = useState([]);
  const [showTelegramToken, setShowTelegramToken] = useState(false);
  const [telegramTestStatus, setTelegramTestStatus] = useState(null);
  const [telegramTesting, setTelegramTesting] = useState(false);
  const [telegramTestingTarget, setTelegramTestingTarget] = useState(null);
  const [telegramCooldown, setTelegramCooldown] = useState(5);

  // Unsaved changes state
  const [pendingChanges, setPendingChanges] = useState(false);

  // Tab navigation state
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get("tab");
    const validTabs = [
      "general",
      "auth",
      "plex",
      "plex_sync",
      "overseerr",
      "uploader",
      "webplayer",
      "vpn_proxy",
      "posterizarr",
      "nfs_mount",
      "autoscan",
      "external_apps",
      "notifications",
      "arr",
    ];
    return validTabs.includes(tabParam) ? tabParam : "general";
  });

  // Unsaved changes dialog for tab switching and navigation
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [pendingTab, setPendingTab] = useState(null);
  const [pendingNavUrl, setPendingNavUrl] = useState(null);
  const originalPushStateRef = useRef(null);

  const handleTabSwitch = useCallback(
    (tabId) => {
      if (pendingChanges) {
        setPendingTab(tabId);
        setShowUnsavedDialog(true);
      } else {
        setActiveTab(tabId);
      }
    },
    [pendingChanges],
  );

  // Browser tab/window close warning + SPA navigation guard
  useEffect(() => {
    if (!pendingChanges) return;

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue =
        "You have unsaved changes. Are you sure you want to leave?";
      return e.returnValue;
    };

    // Intercept SPA navigation (sidebar links use history.pushState)
    const originalPushState = window.history.pushState;
    originalPushStateRef.current = originalPushState;
    window.history.pushState = function (...args) {
      const targetUrl = args[2];
      if (targetUrl && !String(targetUrl).startsWith("/settings")) {
        setPendingNavUrl(String(targetUrl));
        setShowUnsavedDialog(true);
        return; // Block navigation, dialog will handle it
      }
      return originalPushState.apply(window.history, args);
    };

    const handlePopState = () => {
      // Push back to settings and show dialog
      originalPushState.call(window.history, null, "", "/settings");
      setPendingNavUrl("__back__");
      setShowUnsavedDialog(true);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.history.pushState = originalPushState;
      originalPushStateRef.current = null;
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [pendingChanges]);

  useEffect(() => {
    // Check auth status
    fetchAuthStatus();
    // Load general settings (includes Plex)
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await api.get("/settings");
      setLogLevel(data.logging.level);
      setLogEnableFile(data.logging.enable_file);
      setTimezone(data.general.timezone);
      setGithubToken(data.api.github_token);
      setTmdbApiKey(data.api.tmdb_api_key);
      setPlexInstances(data.plex?.instances || []);
      setPlexSyncInstanceId(data.plex_sync?.instance_id || "");
      setPlexSyncEnabled(data.plex_sync?.enabled !== false);
      setVodPanelUrl(data.vod_panel?.url || "");
      setVodPanelCode(data.vod_panel?.access_code || "");
      setVodPanelKey(data.vod_panel?.api_key || "");
      if (data.overseerr) {
        setOverseerrUrl(data.overseerr.url || "");
        setOverseerrApiKey(data.overseerr.api_key || "");
        setDefaultEmailDomain(data.overseerr.email_domain || "");
      }
      if (data.uploader) {
        setUploaderUrl(data.uploader.base_url || "");
      }
      if (data.webplayer) {
        setWebplayerUrl(data.webplayer.base_url || "");
        setWebplayerUsername(data.webplayer.username || "");
        setWebplayerPassword(data.webplayer.password || "");
      }
      setVpnInstances(data.vpn_proxy?.instances || []);
      setPosterizarrInstances(data.posterizarr?.instances || []);
      setNfsMountInstances(data.nfs_mount?.instances || []);
      setAutoscanInstances(data.autoscan?.instances || []);
      setArrInstances(data.arr?.instances || data.instances || []);
      setExternalApps(data.external_apps?.apps || []);

      // Auto-validate connections if configured
      const plexInsts = data.plex?.instances || [];
      if (plexInsts.length > 0) {
        validatePlexOnLoad(plexInsts);
      }
      if (data.overseerr?.url && data.overseerr?.api_key) {
        validateOverseerrOnLoad();
      }
      if (data.uploader?.base_url) {
        validateUploaderOnLoad();
      }
      if (
        data.webplayer?.base_url &&
        data.webplayer?.username &&
        data.webplayer?.password
      ) {
        validateWebplayerOnLoad();
      }
      if (data.vpn_proxy?.instances?.length > 0) {
        validateVpnInstancesOnLoad(data.vpn_proxy.instances);
      }
      if (data.posterizarr?.instances?.length > 0) {
        validatePosterizarrOnLoad(data.posterizarr.instances);
      }
      if (data.nfs_mount?.instances?.length > 0) {
        validateNfsMountOnLoad(data.nfs_mount.instances);
      }
      if (data.autoscan?.instances?.length > 0) {
        validateAutoscanOnLoad(data.autoscan.instances);
      }
      if (data.arr?.instances || data.instances) {
        const instances =
          (data.arr && data.arr.instances) || data.instances || [];
        validateArrInstancesOnLoad(instances);
      }

      // Load Telegram notification settings
      loadTelegramSettings();

      // Update React Query cache so ExternalApps page gets fresh data without refetch
      queryClient.setQueryData(["settings-external-apps"], data);
    } catch (error) {
      console.error("Failed to load settings:", error);
    }
  };

  const validatePlexOnLoad = async (instances) => {
    for (const inst of instances) {
      if (inst.url && inst.token) {
        try {
          const result = await testPlexConnection(inst.url, inst.token);
          setPlexTestStatus((prev) => ({
            ...prev,
            [inst.id]: result.valid ? "ok" : "fail",
          }));
          if (result.valid && result.server_name) {
            setPlexInstances((prev) =>
              prev.map((p) =>
                p.id === inst.id
                  ? { ...p, server_name: result.server_name }
                  : p,
              ),
            );
          }
        } catch {
          setPlexTestStatus((prev) => ({ ...prev, [inst.id]: "fail" }));
        }
      }
    }
  };

  const validateOverseerrOnLoad = async () => {
    try {
      const result = await api.get("/overseerr/status");
      if (result.configured && result.reachable) {
        setOverseerrValid(true);
      } else {
        setOverseerrValid(false);
      }
    } catch (error) {
      setOverseerrValid(false);
    }
  };

  const validateUploaderOnLoad = async () => {
    try {
      const result = await api.get("/uploader/status");
      setUploaderTestStatus("ok");
    } catch (error) {
      setUploaderTestStatus("fail");
    }
  };

  const validateWebplayerOnLoad = async () => {
    try {
      const result = await api.get("/webplayer/status");
      setWebplayerTestStatus(result?.connected ? "ok" : "fail");
    } catch (error) {
      setWebplayerTestStatus("fail");
    }
  };

  const validateVpnInstancesOnLoad = async (instances) => {
    for (const inst of instances) {
      if (!inst.url || !inst.api_key) continue;
      try {
        const result = await api.get(`/vpn-proxy/status?vpn_id=${inst.id}`);
        setVpnTestStatus((prev) => ({
          ...prev,
          [inst.id]: result.connected ? "ok" : "fail",
        }));
      } catch {
        setVpnTestStatus((prev) => ({ ...prev, [inst.id]: "fail" }));
      }
    }
  };

  const validatePosterizarrOnLoad = async (instances) => {
    for (const inst of instances) {
      if (inst.url && inst.api_key) {
        try {
          const result = await api.post("/posterizarr/test-connection", {
            url: inst.url,
            api_key: inst.api_key,
          });
          setPosterizarrTestStatus((prev) => ({
            ...prev,
            [inst.id]: result.connected ? "ok" : "fail",
          }));
        } catch {
          setPosterizarrTestStatus((prev) => ({ ...prev, [inst.id]: "fail" }));
        }
      }
    }
  };

  const validateNfsMountOnLoad = async (instances) => {
    try {
      const result = await api.get("/nfs-mount/status");
      if (result.instances) {
        const statusMap = {};
        result.instances.forEach((inst) => {
          statusMap[inst.id] = inst.connected ? "ok" : "fail";
        });
        setNfsMountTestStatus(statusMap);
      }
    } catch (error) {
      // Mark all as failed
      const statusMap = {};
      instances.forEach((inst) => {
        statusMap[inst.id] = "fail";
      });
      setNfsMountTestStatus(statusMap);
    }
  };

  const validateAutoscanOnLoad = async (instances) => {
    try {
      const result = await api.get("/autoscan/status");
      if (result.instances) {
        const statusMap = {};
        result.instances.forEach((inst) => {
          statusMap[inst.id] = inst.connected ? "ok" : "fail";
        });
        setAutoscanTestStatus(statusMap);
      }
    } catch (error) {
      const statusMap = {};
      instances.forEach((inst) => {
        statusMap[inst.id] = "fail";
      });
      setAutoscanTestStatus(statusMap);
    }
  };

  const validateArrInstancesOnLoad = async (instances) => {
    for (const inst of instances) {
      if (inst.url && inst.api_key) {
        try {
          const status = await api.get("/arr-activity/system/status");
          const entry = status?.[inst.id];
          const ok =
            entry &&
            entry.status &&
            !entry.status.error &&
            (entry.status.version ||
              entry.status.buildTime ||
              entry.status.branch);
          setArrTestStatus((prev) => ({
            ...prev,
            [inst.id]: ok ? "ok" : "fail",
          }));
        } catch (e) {
          setArrTestStatus((prev) => ({ ...prev, [inst.id]: "fail" }));
        }
      }
    }
  };

  // Telegram notification functions
  const loadTelegramSettings = async () => {
    try {
      const [data, evtData] = await Promise.all([
        api.get("/notifications/telegram"),
        api.get("/notifications/telegram/events"),
      ]);
      if (data.telegram) {
        setTelegramEnabled(data.telegram.enabled || false);
        setTelegramBotToken(data.telegram.bot_token || "");
        setTelegramTargets(data.telegram.targets || []);
        setTelegramEvents(data.telegram.events || {});
        setTelegramCooldown(data.telegram.cooldown_minutes ?? 5);
      }
      if (evtData.event_types) {
        setTelegramEventTypes(evtData.event_types);
      }
    } catch (error) {
      console.error("Failed to load Telegram settings:", error);
    }
  };

  const handleTestTelegram = async (targetId = null) => {
    setTelegramTesting(true);
    setTelegramTestingTarget(targetId);
    setTelegramTestStatus(null);
    try {
      const url = targetId
        ? `/notifications/telegram/test?target_id=${encodeURIComponent(targetId)}`
        : "/notifications/telegram/test";
      const result = await api.post(url);
      if (result.success) {
        setTelegramTestStatus("ok");
        toast.success(result.message || "Test notification sent!");
      } else {
        setTelegramTestStatus("fail");
        toast.error(result.message || "Failed to send test notification");
      }
    } catch (error) {
      console.error("Failed to test Telegram:", error);
      setTelegramTestStatus("fail");
      toast.error(
        t("settings.telegramTestError") || "Failed to send test notification",
      );
    } finally {
      setTelegramTesting(false);
      setTelegramTestingTarget(null);
    }
  };

  const fetchAuthStatus = async () => {
    try {
      const credentials = sessionStorage.getItem("auth_credentials");
      const response = await fetch("/api/auth/status", {
        headers: credentials ? { Authorization: `Basic ${credentials}` } : {},
      });
      if (response.ok) {
        const data = await response.json();
        setAuthEnabled(data.enabled);
      }
    } catch (error) {
      console.error("Failed to fetch auth status:", error);
    }
  };

  const handleToggleAuth = async () => {
    setLoading(true);
    try {
      const credentials = sessionStorage.getItem("auth_credentials");
      const response = await fetch("/api/auth/toggle", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(credentials && { Authorization: `Basic ${credentials}` }),
        },
        body: JSON.stringify({ enabled: !authEnabled }),
      });

      if (response.ok) {
        const data = await response.json();
        setAuthEnabled(data.enabled);
        toast.success(
          data.enabled ? t("auth.authEnabled") : t("auth.authDisabled"),
        );

        // If enabling auth, clear session and reload to show login screen
        if (data.enabled) {
          sessionStorage.removeItem("auth_credentials");
          setTimeout(() => {
            window.location.reload();
          }, 500);
        }
      } else {
        toast.error(t("auth.updateError"));
      }
    } catch (error) {
      console.error("Failed to toggle auth:", error);
      toast.error(t("auth.updateError"));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateCredentials = async (e) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error(t("auth.passwordMismatch"));
      return;
    }

    setLoading(true);
    try {
      const credentials = sessionStorage.getItem("auth_credentials");
      const response = await fetch("/api/auth/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(credentials && { Authorization: `Basic ${credentials}` }),
        },
        body: JSON.stringify({
          username: username,
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });

      if (response.ok) {
        toast.success(t("auth.credentialsUpdated"));
        setUsername("");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");

        // Redirect to login with new credentials
        setTimeout(() => {
          sessionStorage.removeItem("auth_credentials");
          window.location.reload();
        }, 1500);
      } else {
        toast.error(t("auth.updateError"));
      }
    } catch (error) {
      console.error("Failed to update credentials:", error);
      toast.error(t("auth.updateError"));
    } finally {
      setLoading(false);
    }
  };

  // Plex validation is now per-instance, handled inline in JSX

  const handleValidateOverseerr = async () => {
    if (!overseerrUrl || !overseerrApiKey) {
      toast.error(
        t("settings.overseerrFillAllFields") ||
          "Please fill in URL and API Key",
      );
      return;
    }

    setValidatingOverseerr(true);
    setOverseerrValid(null);

    try {
      const result = await api.get("/overseerr/status");

      if (result.configured && result.reachable) {
        setOverseerrValid(true);
        toast.success(
          t("settings.overseerrValidationSuccess") ||
            "VoDWisharr connection successful",
        );
      } else {
        setOverseerrValid(false);
        toast.error(
          result.message ||
            t("settings.overseerrValidationFailed") ||
            "Cannot connect to VoDWisharr",
        );
      }
    } catch (error) {
      console.error("Failed to validate VoDWisharr:", error);
      setOverseerrValid(false);
      toast.error(
        error.message ||
          t("settings.overseerrValidationError") ||
          "Failed to test connection",
      );
    } finally {
      setValidatingOverseerr(false);
    }
  };

  const handleSaveSettings = async () => {
    setSettingsLoading(true);
    try {
      // Prepare Plex instances payload, including pending new instance (if filled)
      let plexPayload = plexInstancesRef.current;
      const hasPendingPlex = newPlexName && newPlexUrl && newPlexToken;
      if (hasPendingPlex) {
        const pendingId = `plex-${newPlexName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
        plexPayload = [
          ...plexInstancesRef.current,
          {
            id: pendingId,
            name: newPlexName,
            url: newPlexUrl,
            token: newPlexToken,
            server_name: newPlexName,
          },
        ];
      }

      // Prepare VPN Proxy instances payload, including pending new instance (if filled)
      let vpnPayload = vpnInstancesRef.current;
      const hasPendingVpn = newVpnName && newVpnUrl && newVpnApiKey;
      if (hasPendingVpn) {
        const pendingId = `vpn-${newVpnName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
        vpnPayload = [
          ...vpnInstancesRef.current,
          {
            id: pendingId,
            name: newVpnName,
            url: newVpnUrl,
            api_key: newVpnApiKey,
          },
        ];
      }

      // Prepare Posterizarr instances payload, including pending new instance (if filled)
      let posterizarrPayload = posterizarrInstancesRef.current;
      const hasPendingPosterizarr =
        newPosterizarrName && newPosterizarrUrl && newPosterizarrApiKey;
      if (hasPendingPosterizarr) {
        const pendingId = `posterizarr-${newPosterizarrName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
        posterizarrPayload = [
          ...posterizarrInstancesRef.current,
          {
            id: pendingId,
            name: newPosterizarrName,
            url: newPosterizarrUrl,
            api_key: newPosterizarrApiKey,
          },
        ];
      }

      // Prepare NFS Mount instances payload, including pending new instance (if filled)
      let nfsMountPayload = nfsMountInstancesRef.current;
      const hasPendingNfsMount =
        newNfsMountName && newNfsMountUrl && newNfsMountApiKey;
      if (hasPendingNfsMount) {
        const pendingId = `nfs-${newNfsMountName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
        nfsMountPayload = [
          ...nfsMountInstancesRef.current,
          {
            id: pendingId,
            name: newNfsMountName,
            url: newNfsMountUrl,
            api_key: newNfsMountApiKey,
          },
        ];
      }

      // Prepare Autoscan instances payload, including pending new instance (if filled)
      let autoscanPayload = autoscanInstancesRef.current;
      const hasPendingAutoscan = newAutoscanName && newAutoscanUrl;
      if (hasPendingAutoscan) {
        const pendingId = `autoscan-${newAutoscanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
        autoscanPayload = [
          ...autoscanInstancesRef.current,
          {
            id: pendingId,
            name: newAutoscanName,
            url: newAutoscanUrl,
            username: newAutoscanUsername,
            password: newAutoscanPassword,
          },
        ];
      }

      // Prepare *arr instances payload, including pending new instance (if filled)
      let instancesPayload = arrInstancesRef.current;
      const hasPendingNew = newArrName && newArrUrl && newArrApiKey;
      if (hasPendingNew) {
        const pendingId = `${newArrType}-${newArrName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
        instancesPayload = [
          ...arrInstancesRef.current,
          {
            id: pendingId,
            name: newArrName,
            type: newArrType,
            url: newArrUrl,
            api_key: newArrApiKey,
            access_url: newArrAccessUrl || "",
          },
        ];
      }

      const payload = {
        logging: {
          level: logLevel,
          enable_file: logEnableFile,
        },
        general: {
          timezone: timezone,
        },
        api: {
          github_token: githubToken,
          tmdb_api_key: tmdbApiKey,
        },
        plex: {
          instances: plexPayload || [],
        },
        plex_sync: {
          instance_id: plexSyncInstanceIdRef.current || "",
          enabled: plexSyncEnabledRef.current,
        },
        vod_panel: {
          url: vodPanelUrl,
          access_code: vodPanelCode,
          api_key: vodPanelKey,
        },
        overseerr: {
          url: overseerrUrl,
          api_key: overseerrApiKey,
          email_domain: defaultEmailDomain,
        },
        uploader: {
          base_url: uploaderUrl || "",
        },
        webplayer: {
          base_url: webplayerUrl || "",
          username: webplayerUsername || "",
          password: webplayerPassword || "",
        },
        vpn_proxy: {
          instances: vpnPayload || [],
        },
        posterizarr: {
          instances: posterizarrPayload || [],
        },
        nfs_mount: {
          instances: nfsMountPayload || [],
        },
        autoscan: {
          instances: autoscanPayload || [],
        },
        arr: {
          instances: instancesPayload || [],
        },
        external_apps: {
          apps: externalAppsRef.current || [],
        },
      };

      console.log("Saving settings payload:", payload);
      const result = await api.post("/settings", payload);
      console.log("Settings saved successfully, response:", result);

      // Save Telegram settings separately
      try {
        await api.put("/notifications/telegram", {
          enabled: telegramEnabled,
          bot_token: telegramBotToken,
          targets: telegramTargets,
          events: telegramEvents,
          cooldown_minutes: telegramCooldown,
        });
        console.log("Telegram settings saved successfully");
      } catch (telegramError) {
        console.error("Failed to save Telegram settings:", telegramError);
        // Don't fail the whole save if Telegram fails
      }

      // Clear timezone cache so new timezone takes effect immediately
      clearTimezoneCache();

      toast.success(t("settings.settingsSaved"));

      // If we auto-included a pending new Plex instance, clear the add form
      if (hasPendingPlex) {
        setNewPlexName("");
        setNewPlexUrl("");
        setNewPlexToken("");
        setShowAddPlex(false);
      }
      // If we auto-included a pending new Posterizarr instance, clear the add form
      if (hasPendingPosterizarr) {
        setNewPosterizarrName("");
        setNewPosterizarrUrl("");
        setNewPosterizarrApiKey("");
        setShowAddPosterizarr(false);
      }
      // If we auto-included a pending new VPN Proxy instance, clear the add form
      if (hasPendingVpn) {
        setNewVpnName("");
        setNewVpnUrl("");
        setNewVpnApiKey("");
        setShowAddVpn(false);
      }
      // If we auto-included a pending new instance, clear the add form
      if (hasPendingNew) {
        setNewArrName("");
        setNewArrUrl("");
        setNewArrAccessUrl("");
        setNewArrApiKey("");
        setNewArrType("sonarr");
        setShowAddArr(false);
      }
      // If we auto-included a pending NFS Mount instance, clear the add form
      if (hasPendingNfsMount) {
        setNewNfsMountName("");
        setNewNfsMountUrl("");
        setNewNfsMountApiKey("");
        setShowAddNfsMount(false);
      }
      // If we auto-included a pending Autoscan instance, clear the add form
      if (hasPendingAutoscan) {
        setNewAutoscanName("");
        setNewAutoscanUrl("");
        setNewAutoscanUsername("");
        setNewAutoscanPassword("");
        setShowAddAutoscan(false);
      }
      // Reload settings from backend to reflect persisted config/migrations
      console.log("Reloading settings from backend...");
      await loadSettings();
      console.log("Settings reloaded successfully");
      setPendingChanges(false);

      // Invalidate related query caches so other pages pick up changes immediately
      queryClient.invalidateQueries({ queryKey: ["plex-instances"] });
      queryClient.invalidateQueries({ queryKey: ["plex-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["plex-config"] });
      queryClient.invalidateQueries({ queryKey: ["settings-plex-sync"] });
      queryClient.invalidateQueries({ queryKey: ["settings-vod-panel"] });
      queryClient.invalidateQueries({ queryKey: ["vodConnections"] });
      queryClient.invalidateQueries({ queryKey: ["dash-vodsync-settings"] });
      queryClient.invalidateQueries({ queryKey: ["posterizarr-instances"] });
      queryClient.invalidateQueries({ queryKey: ["nfs-instances"] });
      queryClient.invalidateQueries({ queryKey: ["arr-instances"] });
    } catch (error) {
      console.error("Failed to save settings:", error);
      toast.error(t("settings.saveError"));
    } finally {
      setSettingsLoading(false);
    }
  };

  // *arr instance helpers
  const updateArrInstanceField = (index, field, value) => {
    setArrInstances((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
    setPendingChanges(true);
  };

  const removeArrInstance = (index) => {
    setArrInstances((prev) => prev.filter((_, i) => i !== index));
    setPendingChanges(true);
  };

  const addArrInstance = () => {
    if (!newArrName || !newArrUrl || !newArrApiKey) return;
    const id = `${newArrType}-${newArrName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
    const instance = {
      id,
      name: newArrName,
      type: newArrType,
      url: newArrUrl,
      api_key: newArrApiKey,
      access_url: newArrAccessUrl || "",
    };
    setArrInstances((prev) => [...prev, instance]);
    setNewArrName("");
    setNewArrUrl("");
    setNewArrAccessUrl("");
    setNewArrApiKey("");
    setNewArrType("sonarr");
    setShowAddArr(false);
    setPendingChanges(true);
  };

  const toggleShowInstanceKey = (id) => {
    setShowArrKeys((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const testArrInstance = async (inst) => {
    if (!inst?.id) return;
    if (!inst.url || !inst.api_key) {
      toast.error(`Please enter URL and API key for ${inst.name}`);
      return;
    }
    setArrTestStatus((prev) => ({ ...prev, [inst.id]: "loading" }));
    console.log(`Testing ${inst.name} connection...`, {
      url: inst.url,
      type: inst.type,
    });
    try {
      const status = await api.get("/arr-activity/system/status");
      const entry = status?.[inst.id];
      const ok =
        entry &&
        entry.status &&
        !entry.status.error &&
        (entry.status.version || entry.status.buildTime || entry.status.branch);
      if (ok) {
        console.log(`${inst.name} connection successful`, entry.status);
        toast.success(`${inst.name} connection successful`);
      } else {
        console.error(`${inst.name} connection failed:`, entry);
        toast.error(`Cannot connect to ${inst.name}`);
      }
      setArrTestStatus((prev) => ({ ...prev, [inst.id]: ok ? "ok" : "fail" }));
    } catch (e) {
      console.error(`${inst.name} connection error:`, e);
      toast.error(e.message || `Cannot connect to ${inst.name}`);
      setArrTestStatus((prev) => ({ ...prev, [inst.id]: "fail" }));
    }
  };

  const tabs = [
    { id: "general", label: t("settings.general", "General"), icon: Globe },
    {
      id: "auth",
      label: t("auth.authSettings", "Authentication"),
      icon: Shield,
    },
    { id: "plex", label: "Plex Servers", icon: Server },
    { id: "plex_sync", label: "VOD Sync", icon: FilmIcon },
    { id: "overseerr", label: "VoD Portal", icon: Server },
    {
      id: "uploader",
      label: t("uploaderSettings.settings", "Uploader"),
      icon: Upload,
    },
    { id: "webplayer", label: t("nav.webplayer", "Webplayer"), icon: Tv2 },
    { id: "vpn_proxy", label: "VPN Manager", icon: Shield },
    { id: "posterizarr", label: "Posterizarr", icon: Palette },
    { id: "nfs_mount", label: "NFS Manager", icon: HardDrive },
    { id: "autoscan", label: "Autoscan", icon: Webhook },
    { id: "arr", label: "Media Managers", icon: Film },
    { id: "external_apps", label: "External Apps", icon: Globe },
    {
      id: "notifications",
      label: t("settings.notifications", "Notifications"),
      icon: Bell,
    },
  ];

  return (
    <div className="px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6 pb-24">
      <PageHeader icon={SettingsIcon} title={t("nav.settings", "Settings")} />
      {/* Sticky Save Bar */}
      {pendingChanges && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-lg">
          <div className="bg-theme-card border border-orange-500/30 rounded-xl px-5 py-3 flex items-center justify-between gap-4 shadow-[0_8px_32px_rgba(0,0,0,0.4)] backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="p-1.5 rounded-lg bg-orange-500/10">
                <AlertCircle className="w-4 h-4 text-orange-400" />
              </div>
              <span className="text-sm font-medium text-theme-text">
                {t("settings.unsavedChanges", "Unsaved changes")}
              </span>
            </div>
            <button
              onClick={async () => {
                await handleSaveSettings();
              }}
              disabled={settingsLoading}
              className="flex items-center gap-2 px-4 py-2 bg-theme-primary hover:bg-theme-primary/80 text-black rounded-lg text-sm font-semibold transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {settingsLoading ? t("settings.saving") : t("settings.saveNow")}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
        {/* Sidebar Navigation */}
        <aside className="lg:w-60 lg:shrink-0">
          <div className="bg-theme-card border border-theme rounded-xl p-2 lg:sticky lg:top-4">
            <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => handleTabSwitch(tab.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap lg:w-full lg:justify-start ${
                      activeTab === tab.id
                        ? "bg-theme-primary text-black shadow-lg"
                        : "text-theme-text-muted hover:bg-theme-primary/20 hover:text-theme-primary"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Tab Content */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Authentication Settings */}
          {activeTab === "auth" && (
            <>
              {/* Auth Toggle */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      {t("auth.authSettings")}
                    </h3>
                  </div>
                </div>
                <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                  {/* Decorative gradient overlay */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                  <div className="relative">
                    {/* Enable/Disable Auth */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-4 bg-theme-hover backdrop-blur-sm border border-theme rounded-lg hover:border-theme-primary/30 transition-colors">
                        <div>
                          <h3 className="font-medium text-theme-text mb-1">
                            {t("auth.enableAuth")}
                          </h3>
                          <p className="text-sm text-theme-muted">
                            {authEnabled
                              ? t("auth.authEnabled")
                              : t("auth.authDisabled")}
                          </p>
                        </div>
                        <button
                          onClick={handleToggleAuth}
                          disabled={loading}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            authEnabled ? "bg-green-500" : "bg-gray-600"
                          } ${loading ? "opacity-50 cursor-not-allowed" : ""}`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              authEnabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                      <div className="flex items-start gap-2 text-sm text-orange-400 bg-orange-500/10 backdrop-blur-sm border border-orange-500/30 rounded-lg p-3">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <p>
                          {authEnabled
                            ? "Disabling authentication will allow unrestricted access to your dashboard."
                            : "Enable this for an additional security layer on top of Authelia/Traefik."}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Change Credentials Form */}
              {authEnabled && (
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-theme-text">
                        {t("auth.changeCredentials")}
                      </h3>
                    </div>
                  </div>
                  <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                    {/* Decorative gradient overlay */}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                    <div className="relative">
                      <form
                        onSubmit={handleUpdateCredentials}
                        className="space-y-4"
                      >
                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            {t("auth.username")}
                          </label>
                          <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder={t("auth.enterUsername")}
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            {t("auth.currentPassword")}
                          </label>
                          <input
                            type="password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder={t("auth.enterPassword")}
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            {t("auth.newPassword")}
                          </label>
                          <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder={t("auth.enterPassword")}
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            {t("auth.confirmPassword")}
                          </label>
                          <input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder={t("auth.enterPassword")}
                            required
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loading
                            ? t("auth.updating")
                            : t("auth.updateCredentials")}
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* General Settings */}
          {activeTab === "general" && (
            <>
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      {t("settings.generalSettings")}
                    </h3>
                  </div>
                </div>
                <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                  {/* Decorative gradient overlay */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                  <div className="relative">
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          {t("settings.timezone")}
                        </label>
                        <CustomDropdown
                          value={timezone}
                          onChange={(val) => {
                            setTimezone(val);
                            setPendingChanges(true);
                          }}
                          options={[
                            { value: "UTC", label: "UTC" },
                            {
                              value: "America/New_York",
                              label: "America/New_York (EST/EDT)",
                            },
                            {
                              value: "America/Chicago",
                              label: "America/Chicago (CST/CDT)",
                            },
                            {
                              value: "America/Denver",
                              label: "America/Denver (MST/MDT)",
                            },
                            {
                              value: "America/Los_Angeles",
                              label: "America/Los_Angeles (PST/PDT)",
                            },
                            {
                              value: "Europe/London",
                              label: "Europe/London (GMT/BST)",
                            },
                            {
                              value: "Europe/Paris",
                              label: "Europe/Paris (CET/CEST)",
                            },
                            {
                              value: "Europe/Berlin",
                              label: "Europe/Berlin (CET/CEST)",
                            },
                            {
                              value: "Europe/Amsterdam",
                              label: "Europe/Amsterdam (CET/CEST)",
                            },
                            { value: "Asia/Tokyo", label: "Asia/Tokyo (JST)" },
                            {
                              value: "Asia/Shanghai",
                              label: "Asia/Shanghai (CST)",
                            },
                            {
                              value: "Australia/Sydney",
                              label: "Australia/Sydney (AEST/AEDT)",
                            },
                          ]}
                        />
                        <p className="mt-2 text-xs text-theme-muted">
                          {t("settings.timezoneHelp")}
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          {t("settings.logLevel")}
                        </label>
                        <CustomDropdown
                          value={logLevel}
                          onChange={(val) => {
                            setLogLevel(val);
                            setPendingChanges(true);
                          }}
                          options={[
                            { value: "DEBUG", label: "DEBUG" },
                            { value: "INFO", label: "INFO" },
                            { value: "WARNING", label: "WARNING" },
                            { value: "ERROR", label: "ERROR" },
                            { value: "CRITICAL", label: "CRITICAL" },
                          ]}
                        />
                        <p className="mt-2 text-xs text-theme-muted">
                          {t("settings.logLevelHelp")}
                        </p>
                      </div>

                      <div className="flex items-center justify-between p-4 bg-theme-hover backdrop-blur-sm border border-theme rounded-lg hover:border-theme-primary/30 transition-colors">
                        <div>
                          <h3 className="font-medium text-theme-text mb-1">
                            {t("settings.enableFileLogging")}
                          </h3>
                          <p className="text-sm text-theme-muted">
                            {t("settings.enableFileLoggingHelp")}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setLogEnableFile(!logEnableFile);
                            setPendingChanges(true);
                          }}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            logEnableFile ? "bg-green-500" : "bg-gray-600"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              logEnableFile ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* API Configuration */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Key className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      {t("settings.apiConfiguration")}
                    </h3>
                  </div>
                </div>
                <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                  {/* Decorative gradient overlay */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                  <div className="relative">
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          {t("settings.githubToken")}
                        </label>
                        <div className="relative">
                          <input
                            type={showGithubToken ? "text" : "password"}
                            value={githubToken}
                            onChange={(e) => {
                              setGithubToken(e.target.value);
                              setPendingChanges(true);
                            }}
                            className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                          />
                          <button
                            type="button"
                            onClick={() => setShowGithubToken(!showGithubToken)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-primary transition-colors"
                          >
                            {showGithubToken ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        <p className="mt-2 text-xs text-theme-muted">
                          {t("settings.githubTokenHelp")}
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          {t("settings.tmdbApiKey")}
                        </label>
                        <div className="relative">
                          <input
                            type={showTmdbKey ? "text" : "password"}
                            value={tmdbApiKey}
                            onChange={(e) => {
                              setTmdbApiKey(e.target.value);
                              setPendingChanges(true);
                            }}
                            className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                          />
                          <button
                            type="button"
                            onClick={() => setShowTmdbKey(!showTmdbKey)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-primary transition-colors"
                          >
                            {showTmdbKey ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        <p className="mt-2 text-xs text-theme-muted">
                          {t("settings.tmdbApiKeyHelp")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Plex Server Settings */}
            </>
          )}

          {activeTab === "plex" && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Server className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      Plex Server Instances
                    </h3>
                    <p className="text-sm text-theme-muted">
                      Connect to one or more Plex Media Server instances
                    </p>
                  </div>
                </div>
                {!showAddPlex && plexInstances.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddPlex(true);
                      setTimeout(
                        () =>
                          addPlexRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          }),
                        100,
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                  >
                    <Plus size={16} className="text-theme-primary" />
                    Add Instance
                  </button>
                )}
              </div>

              {/* Existing Plex instances */}
              {plexInstances.length > 0 && (
                <div className="space-y-3 mb-4">
                  {plexInstances.map((inst, idx) => (
                    <div
                      key={inst.id}
                      className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-5 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                      <div className="relative space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Server className="w-4 h-4 text-theme-primary" />
                            <span className="font-semibold text-theme-text">
                              {inst.name || inst.server_name || inst.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setPlexInstances, idx, -1)
                              }
                              disabled={idx === 0}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setPlexInstances, idx, 1)
                              }
                              disabled={idx === plexInstances.length - 1}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPlexInstances((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                );
                                setPendingChanges(true);
                              }}
                              className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              Name
                            </label>
                            <input
                              type="text"
                              value={inst.name}
                              onChange={(e) => {
                                setPlexInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    name: e.target.value,
                                  };
                                  return next;
                                });
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="My Plex Server"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              URL
                            </label>
                            <input
                              type="url"
                              value={inst.url}
                              onChange={(e) => {
                                setPlexInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    url: e.target.value,
                                  };
                                  return next;
                                });
                                setPlexTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="http://192.168.1.100:32400"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            Token
                          </label>
                          <div className="relative">
                            <input
                              type={showPlexKeys[inst.id] ? "text" : "password"}
                              value={inst.token}
                              onChange={(e) => {
                                setPlexInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    token: e.target.value,
                                  };
                                  return next;
                                });
                                setPlexTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="XXXXXXXXXXXXXXXXXXXX"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowPlexKeys((prev) => ({
                                  ...prev,
                                  [inst.id]: !prev[inst.id],
                                }))
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-theme-muted hover:text-theme-text transition-colors"
                            >
                              {showPlexKeys[inst.id] ? (
                                <EyeOff size={14} />
                              ) : (
                                <Eye size={14} />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Test Connection Button */}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!inst.url || !inst.token) {
                              toast.error("Please enter URL and Token");
                              return;
                            }
                            setPlexTestStatus((prev) => ({
                              ...prev,
                              [inst.id]: "loading",
                            }));
                            try {
                              const result = await testPlexConnection(
                                inst.url,
                                inst.token,
                              );
                              if (result.valid) {
                                setPlexTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "ok",
                                }));
                                toast.success(`${inst.name} connected`);
                                if (result.server_name) {
                                  setPlexInstances((prev) =>
                                    prev.map((p) =>
                                      p.id === inst.id
                                        ? {
                                            ...p,
                                            server_name: result.server_name,
                                          }
                                        : p,
                                    ),
                                  );
                                }
                              } else {
                                setPlexTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "fail",
                                }));
                                toast.error(
                                  result.message || "Connection failed",
                                );
                              }
                            } catch (e) {
                              setPlexTestStatus((prev) => ({
                                ...prev,
                                [inst.id]: "fail",
                              }));
                              toast.error(
                                e.message || "Cannot connect to Plex",
                              );
                            }
                          }}
                          disabled={
                            plexTestStatus[inst.id] === "loading" ||
                            !inst.url ||
                            !inst.token
                          }
                          className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                            plexTestStatus[inst.id] === "ok"
                              ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                              : plexTestStatus[inst.id] === "fail"
                                ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                : ""
                          }`}
                        >
                          {plexTestStatus[inst.id] === "loading" ? (
                            <span className="flex items-center justify-center gap-2">
                              <svg
                                className="animate-spin h-4 w-4"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Testing...
                            </span>
                          ) : plexTestStatus[inst.id] === "ok" ? (
                            <span className="flex items-center justify-center gap-2">
                              <CheckCircle size={16} />
                              Connected
                            </span>
                          ) : (
                            "Test Connection"
                          )}
                        </button>

                        {plexTestStatus[inst.id] === "fail" && (
                          <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3">
                            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                            <p>
                              Cannot connect to {inst.name}. Check the URL and
                              Token are correct.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new Plex instance */}
              {showAddPlex || plexInstances.length === 0 ? (
                <div
                  ref={addPlexRef}
                  className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden mb-4"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                  <div className="relative space-y-3">
                    <h4 className="text-sm font-semibold text-theme-text">
                      Add Plex Server Instance
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          Name
                        </label>
                        <input
                          type="text"
                          value={newPlexName}
                          onChange={(e) => setNewPlexName(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="My Plex Server"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          URL
                        </label>
                        <input
                          type="url"
                          value={newPlexUrl}
                          onChange={(e) => setNewPlexUrl(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="http://192.168.1.100:32400"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        Token
                      </label>
                      <input
                        type="password"
                        value={newPlexToken}
                        onChange={(e) => setNewPlexToken(e.target.value)}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="XXXXXXXXXXXXXXXXXXXX"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newPlexName || !newPlexUrl || !newPlexToken)
                            return;
                          const id = `plex-${newPlexName
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
                          setPlexInstances((prev) => [
                            ...prev,
                            {
                              id,
                              name: newPlexName,
                              url: newPlexUrl,
                              token: newPlexToken,
                              server_name: newPlexName,
                            },
                          ]);
                          setNewPlexName("");
                          setNewPlexUrl("");
                          setNewPlexToken("");
                          setShowAddPlex(false);
                          setPendingChanges(true);
                        }}
                        disabled={!newPlexName || !newPlexUrl || !newPlexToken}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4 text-theme-primary" />
                        Add Instance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddPlex(false);
                          setNewPlexName("");
                          setNewPlexUrl("");
                          setNewPlexToken("");
                        }}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* VOD Sync (VOD panel) Configuration */}
          {activeTab === "plex_sync" && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                  <FilmIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-theme-text">
                    {t("settings.vodSync.title", "VOD Sync")}
                  </h3>
                  <p className="text-sm text-theme-muted">
                    {t(
                      "settings.vodSync.description",
                      "Live streams are read from the VOD panel (Admin API) instead of Plex",
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 mb-4 bg-theme-hover border border-theme rounded-lg hover:border-theme-primary/30 transition-colors">
                <div>
                  <h3 className="font-medium text-theme-text mb-1">
                    {t("settings.plexSyncEnabled", "Enable VoD Plex-Sync")}
                  </h3>
                  <p className="text-sm text-theme-muted">
                    {t(
                      "settings.plexSyncEnabledHelp",
                      "When disabled, the VoD Plex-Sync sidebar entry and dashboard card are hidden",
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlexSyncEnabled(!plexSyncEnabled);
                    setPendingChanges(true);
                  }}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    plexSyncEnabled ? "bg-green-500" : "bg-gray-600"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      plexSyncEnabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-theme-text mb-2">
                    {t("settings.vodSync.url", "Panel URL")}
                  </label>
                  <input
                    type="url"
                    value={vodPanelUrl}
                    onChange={(e) => {
                      setVodPanelUrl(e.target.value);
                      setVodPanelTestStatus(null);
                      setPendingChanges(true);
                    }}
                    className="w-full px-4 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                    placeholder="https://panel.example.com"
                  />
                  <p className="mt-2 text-xs text-theme-muted">
                    {t(
                      "settings.vodSync.urlHelp",
                      "Public domain (and port) of the panel",
                    )}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-theme-text mb-2">
                    {t("settings.vodSync.accessCode", "Admin API access code")}
                  </label>
                  <input
                    type="text"
                    value={vodPanelCode}
                    onChange={(e) => {
                      setVodPanelCode(e.target.value);
                      setVodPanelTestStatus(null);
                      setPendingChanges(true);
                    }}
                    className="w-full px-4 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                    placeholder="abc123"
                  />
                  <p className="mt-2 text-xs text-theme-muted">
                    {t(
                      "settings.vodSync.accessCodeHelp",
                      "Security > Access codes, type Admin API",
                    )}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-theme-text mb-2">
                    {t("settings.vodSync.apiKey", "Admin API key")}
                  </label>
                  <div className="relative">
                    <input
                      type={showVodPanelKey ? "text" : "password"}
                      value={vodPanelKey}
                      onChange={(e) => {
                        setVodPanelKey(e.target.value);
                        setVodPanelTestStatus(null);
                        setPendingChanges(true);
                      }}
                      className="w-full px-4 py-2 pr-10 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowVodPanelKey(!showVodPanelKey)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-primary transition-colors"
                    >
                      {showVodPanelKey ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-theme-muted">
                    {t(
                      "settings.vodSync.apiKeyHelp",
                      "Profile > API access of an admin user",
                    )}
                  </p>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      setVodPanelTestStatus("loading");
                      setVodPanelTestError("");
                      try {
                        const result = await api.post(
                          "/vodpanel/test-connection",
                          {
                            url: vodPanelUrl,
                            access_code: vodPanelCode,
                            api_key: vodPanelKey,
                          },
                        );
                        if (result?.connected) {
                          setVodPanelTestStatus("ok");
                          toast.success(
                            t(
                              "settings.vodSync.connected",
                              "VOD panel connection successful",
                            ),
                          );
                        } else {
                          setVodPanelTestStatus("fail");
                          setVodPanelTestError(result?.error || "");
                        }
                      } catch (e) {
                        setVodPanelTestStatus("fail");
                        setVodPanelTestError(e.message || "");
                      }
                    }}
                    disabled={
                      vodPanelTestStatus === "loading" ||
                      !vodPanelUrl ||
                      !vodPanelCode ||
                      !vodPanelKey
                    }
                    className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                      vodPanelTestStatus === "ok"
                        ? "!bg-emerald-500/15 !text-emerald-400 !border-emerald-500/30"
                        : vodPanelTestStatus === "fail"
                          ? "!bg-red-500/15 !text-red-400 !border-red-500/30"
                          : ""
                    }`}
                  >
                    {vodPanelTestStatus === "loading" ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        {t("webplayer.testing", "Testing...")}
                      </>
                    ) : vodPanelTestStatus === "ok" ? (
                      <>
                        <CheckCircle size={16} />
                        {t("webplayer.connectionOk", "Connected")}
                      </>
                    ) : (
                      t("webplayer.testConnection", "Test Connection")
                    )}
                  </button>
                </div>

                {vodPanelTestStatus === "fail" && (
                  <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <p>
                      {vodPanelTestError ||
                        t(
                          "settings.vodSync.failed",
                          "Panel not reachable. Check URL, access code and API key.",
                        )}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VoDWisharr Configuration */}
          {activeTab === "overseerr" && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-theme-text">
                    {t("settings.overseerrSettings") ||
                      "VoDWisharr Configuration"}
                  </h3>
                </div>
              </div>
              <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                {/* Decorative gradient overlay */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                <div className="relative">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        {t("settings.overseerrUrl") || "VoDWisharr API URL"}
                      </label>
                      <input
                        type="text"
                        value={overseerrUrl}
                        onChange={(e) => {
                          setOverseerrUrl(e.target.value);
                          setOverseerrValid(null);
                          setPendingChanges(true);
                        }}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="https://overseerr.example.com/api/v1/user"
                      />
                      <p className="mt-2 text-xs text-theme-muted">
                        {t("settings.overseerrUrlHelp") ||
                          "Full API endpoint URL for creating users"}
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        {t("settings.overseerrApiKey") || "VoDWisharr API Key"}
                      </label>
                      <div className="relative">
                        <input
                          type={showOverseerrKey ? "text" : "password"}
                          value={overseerrApiKey}
                          onChange={(e) => {
                            setOverseerrApiKey(e.target.value);
                            setOverseerrValid(null);
                            setPendingChanges(true);
                          }}
                          className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        />
                        <button
                          type="button"
                          onClick={() => setShowOverseerrKey(!showOverseerrKey)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-primary transition-colors"
                        >
                          {showOverseerrKey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-theme-muted">
                        {t("settings.overseerrApiKeyHelp") ||
                          "API key from VoDWisharr settings"}
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        {t("settings.defaultEmailDomain") ||
                          "Default Email Domain"}
                      </label>
                      <input
                        type="text"
                        value={defaultEmailDomain}
                        onChange={(e) => {
                          setDefaultEmailDomain(e.target.value);
                          setPendingChanges(true);
                        }}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="example.com"
                      />
                      <p className="mt-2 text-xs text-theme-muted">
                        {t("settings.defaultEmailDomainHelp") ||
                          "Default domain for user emails (username@domain.com)"}
                      </p>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={handleValidateOverseerr}
                        disabled={
                          validatingOverseerr ||
                          !overseerrUrl ||
                          !overseerrApiKey
                        }
                        className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                          overseerrValid === true
                            ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                            : overseerrValid === false
                              ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                              : ""
                        }`}
                      >
                        {validatingOverseerr ? (
                          <span className="flex items-center justify-center gap-2">
                            <svg
                              className="animate-spin h-4 w-4"
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              ></circle>
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              ></path>
                            </svg>
                            {t("settings.overseerrValidating") || "Testing..."}
                          </span>
                        ) : overseerrValid === true ? (
                          <span className="flex items-center justify-center gap-2">
                            <CheckCircle size={16} />
                            {t("settings.overseerrValidated") || "Connected"}
                          </span>
                        ) : (
                          t("settings.overseerrValidate") || "Test Connection"
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Uploader Settings */}
          {activeTab === "uploader" && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-theme-text">
                    {t("uploaderSettings.settings", {
                      defaultValue: "Uploader",
                    })}
                  </h3>
                </div>
              </div>
              <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                <div className="relative">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        {t("uploaderSettings.baseUrl", {
                          defaultValue: "Uploader Base URL",
                        })}
                      </label>
                      <input
                        type="url"
                        value={uploaderUrl}
                        onChange={(e) => {
                          setUploaderUrl(e.target.value);
                          setUploaderTestStatus(null);
                          setPendingChanges(true);
                        }}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="http://uploader:8080"
                      />
                      <p className="mt-2 text-xs text-theme-muted">
                        {t("uploaderSettings.baseUrlHelp", {
                          defaultValue:
                            "Set the URL of your Uploader service (container or external).",
                        })}
                      </p>
                      <div className="flex gap-3 mt-3">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!uploaderUrl) {
                              toast.error("Please enter Uploader URL");
                              return;
                            }
                            setUploaderTestStatus("loading");
                            console.log("Testing Uploader connection...", {
                              url: uploaderUrl,
                            });
                            try {
                              const result = await api.get("/uploader/status");
                              console.log(
                                "Uploader connection successful",
                                result,
                              );
                              setUploaderTestStatus("ok");
                              toast.success("Uploader connection successful");
                            } catch (e) {
                              console.error("Uploader connection failed:", e);
                              setUploaderTestStatus("fail");
                              toast.error(
                                e.message || "Cannot connect to Uploader",
                              );
                            }
                          }}
                          disabled={
                            uploaderTestStatus === "loading" || !uploaderUrl
                          }
                          className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                            uploaderTestStatus === "ok"
                              ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                              : uploaderTestStatus === "fail"
                                ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                : ""
                          }`}
                        >
                          {uploaderTestStatus === "loading" ? (
                            <span className="flex items-center justify-center gap-2">
                              <svg
                                className="animate-spin h-4 w-4"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              {t("uploaderSettings.testing", {
                                defaultValue: "Testing...",
                              })}
                            </span>
                          ) : uploaderTestStatus === "ok" ? (
                            <span className="flex items-center justify-center gap-2">
                              <CheckCircle size={16} />
                              {t("uploaderSettings.connectionOk", {
                                defaultValue: "Connected",
                              })}
                            </span>
                          ) : (
                            t("uploaderSettings.testConnection", {
                              defaultValue: "Test Connection",
                            })
                          )}
                        </button>
                      </div>

                      {uploaderTestStatus === "fail" && (
                        <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3 mt-3">
                          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                          <p>
                            Cannot connect to Uploader. Check the URL is correct
                            and the service is running.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Webplayer Settings */}
          {activeTab === "webplayer" && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                  <Tv2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-theme-text">
                    {t("nav.webplayer", "Webplayer")}
                  </h3>
                </div>
              </div>
              <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                <div className="relative">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        {t("webplayer.baseUrl", "Webplayer Base URL")}
                      </label>
                      <input
                        type="url"
                        value={webplayerUrl}
                        onChange={(e) => {
                          setWebplayerUrl(e.target.value);
                          setWebplayerTestStatus(null);
                          setPendingChanges(true);
                        }}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="http://streamnet-tv:3000"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        {t("webplayer.adminUsername", "Admin Username")}
                      </label>
                      <input
                        type="text"
                        value={webplayerUsername}
                        onChange={(e) => {
                          setWebplayerUsername(e.target.value);
                          setWebplayerTestStatus(null);
                          setPendingChanges(true);
                        }}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="admin"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        {t("webplayer.adminPassword", "Admin Password")}
                      </label>
                      <div className="relative">
                        <input
                          type={showWebplayerPassword ? "text" : "password"}
                          value={webplayerPassword}
                          onChange={(e) => {
                            setWebplayerPassword(e.target.value);
                            setWebplayerTestStatus(null);
                            setPendingChanges(true);
                          }}
                          className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="••••••••"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowWebplayerPassword(!showWebplayerPassword)
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-primary transition-colors"
                        >
                          {showWebplayerPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-3 mt-3">
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            !webplayerUrl ||
                            !webplayerUsername ||
                            !webplayerPassword
                          ) {
                            toast.error(
                              "Bitte URL, Username und Passwort eintragen",
                            );
                            return;
                          }
                          setWebplayerTestStatus("loading");
                          try {
                            const result = await api.post(
                              "/webplayer/test-connection",
                              {
                                url: webplayerUrl,
                                username: webplayerUsername,
                                password: webplayerPassword,
                              },
                            );

                            if (result?.connected) {
                              setWebplayerTestStatus("ok");
                              toast.success("Webplayer-Verbindung erfolgreich");
                            } else {
                              setWebplayerTestStatus("fail");
                              toast.error(
                                result?.error ||
                                  "Webplayer-Verbindung fehlgeschlagen",
                              );
                            }
                          } catch (e) {
                            setWebplayerTestStatus("fail");
                            toast.error(
                              e.message ||
                                "Webplayer-Verbindung fehlgeschlagen",
                            );
                          }
                        }}
                        disabled={
                          webplayerTestStatus === "loading" ||
                          !webplayerUrl ||
                          !webplayerUsername ||
                          !webplayerPassword
                        }
                        className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                          webplayerTestStatus === "ok"
                            ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                            : webplayerTestStatus === "fail"
                              ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                              : ""
                        }`}
                      >
                        {webplayerTestStatus === "loading" ? (
                          <span className="flex items-center justify-center gap-2">
                            <svg
                              className="animate-spin h-4 w-4"
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              ></circle>
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              ></path>
                            </svg>
                            {t("webplayer.testing", "Testing...")}
                          </span>
                        ) : webplayerTestStatus === "ok" ? (
                          <span className="flex items-center justify-center gap-2">
                            <CheckCircle size={16} />
                            {t("webplayer.connectionOk", "Connected")}
                          </span>
                        ) : (
                          t("webplayer.testConnection", "Test Connection")
                        )}
                      </button>
                    </div>

                    {webplayerTestStatus === "fail" && (
                      <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3 mt-3">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <p>
                          Webplayer nicht erreichbar. Bitte URL und Admin-Login
                          prüfen.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VPN-Proxy Manager Settings (multi-instance) */}
          {activeTab === "vpn_proxy" && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      VPN-Proxy Manager Instances
                    </h3>
                    <p className="text-sm text-theme-muted">
                      Connect to one or more VPN Proxy Manager instances to
                      monitor VPN container status
                    </p>
                  </div>
                </div>
                {!showAddVpn && vpnInstances.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddVpn(true);
                      setTimeout(
                        () =>
                          addVpnRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          }),
                        100,
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                  >
                    <Plus size={16} className="text-theme-primary" />
                    Add Instance
                  </button>
                )}
              </div>

              {vpnInstances.length > 0 && (
                <div className="space-y-3 mb-4">
                  {vpnInstances.map((inst, idx) => (
                    <div
                      key={inst.id}
                      className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-5 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                      <div className="relative space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Shield className="w-4 h-4 text-theme-primary" />
                            <span className="font-semibold text-theme-text">
                              {inst.name || inst.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setVpnInstances, idx, -1)
                              }
                              disabled={idx === 0}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setVpnInstances, idx, 1)
                              }
                              disabled={idx === vpnInstances.length - 1}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVpnInstances((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                );
                                setPendingChanges(true);
                              }}
                              className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              Name
                            </label>
                            <input
                              type="text"
                              value={inst.name}
                              onChange={(e) => {
                                setVpnInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    name: e.target.value,
                                  };
                                  return next;
                                });
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="My VPN Proxy"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              URL
                            </label>
                            <input
                              type="url"
                              value={inst.url}
                              onChange={(e) => {
                                setVpnInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    url: e.target.value,
                                  };
                                  return next;
                                });
                                setVpnTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="http://vpn-proxy:5000"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            API Key
                          </label>
                          <div className="relative">
                            <input
                              type={showVpnKeys[inst.id] ? "text" : "password"}
                              value={inst.api_key}
                              onChange={(e) => {
                                setVpnInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    api_key: e.target.value,
                                  };
                                  return next;
                                });
                                setVpnTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="Paste your VPN Proxy Manager API key"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowVpnKeys((prev) => ({
                                  ...prev,
                                  [inst.id]: !prev[inst.id],
                                }))
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-theme-muted hover:text-theme-text transition-colors"
                            >
                              {showVpnKeys[inst.id] ? (
                                <EyeOff size={14} />
                              ) : (
                                <Eye size={14} />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            if (!inst.url || !inst.api_key) {
                              toast.error("Please enter URL and API Key");
                              return;
                            }
                            setVpnTestStatus((prev) => ({
                              ...prev,
                              [inst.id]: "loading",
                            }));
                            try {
                              const result = await api.get(
                                `/vpn-proxy/status?vpn_id=${inst.id}`,
                              );
                              if (result?.connected) {
                                setVpnTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "ok",
                                }));
                                toast.success(`${inst.name} connected`);
                              } else {
                                setVpnTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "fail",
                                }));
                                toast.error(
                                  result?.error || "Connection failed",
                                );
                              }
                            } catch (e) {
                              setVpnTestStatus((prev) => ({
                                ...prev,
                                [inst.id]: "fail",
                              }));
                              toast.error(
                                e.message ||
                                  "Cannot connect to VPN Proxy Manager",
                              );
                            }
                          }}
                          disabled={
                            vpnTestStatus[inst.id] === "loading" ||
                            !inst.url ||
                            !inst.api_key
                          }
                          className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                            vpnTestStatus[inst.id] === "ok"
                              ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                              : vpnTestStatus[inst.id] === "fail"
                                ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                : ""
                          }`}
                        >
                          {vpnTestStatus[inst.id] === "loading" ? (
                            <span className="flex items-center justify-center gap-2">
                              <svg
                                className="animate-spin h-4 w-4"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Testing...
                            </span>
                          ) : vpnTestStatus[inst.id] === "ok" ? (
                            <span className="flex items-center justify-center gap-2">
                              <CheckCircle size={16} />
                              Connected
                            </span>
                          ) : (
                            "Test Connection"
                          )}
                        </button>

                        {vpnTestStatus[inst.id] === "fail" && (
                          <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3">
                            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                            <p>
                              Cannot connect to {inst.name}. Check the URL and
                              API Key are correct.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {showAddVpn || vpnInstances.length === 0 ? (
                <div
                  ref={addVpnRef}
                  className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden mb-4"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                  <div className="relative space-y-3">
                    <h4 className="text-sm font-semibold text-theme-text">
                      Add VPN Proxy Instance
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          Name
                        </label>
                        <input
                          type="text"
                          value={newVpnName}
                          onChange={(e) => setNewVpnName(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="My VPN Proxy"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          URL
                        </label>
                        <input
                          type="url"
                          value={newVpnUrl}
                          onChange={(e) => setNewVpnUrl(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="http://vpn-proxy:5000"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        API Key
                      </label>
                      <input
                        type="password"
                        value={newVpnApiKey}
                        onChange={(e) => setNewVpnApiKey(e.target.value)}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="Paste your VPN Proxy Manager API key"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newVpnName || !newVpnUrl || !newVpnApiKey)
                            return;
                          const id = `vpn-${newVpnName
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
                          setVpnInstances((prev) => [
                            ...prev,
                            {
                              id,
                              name: newVpnName,
                              url: newVpnUrl,
                              api_key: newVpnApiKey,
                            },
                          ]);
                          setNewVpnName("");
                          setNewVpnUrl("");
                          setNewVpnApiKey("");
                          setShowAddVpn(false);
                          setPendingChanges(true);
                        }}
                        disabled={!newVpnName || !newVpnUrl || !newVpnApiKey}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4 text-theme-primary" />
                        Add Instance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddVpn(false);
                          setNewVpnName("");
                          setNewVpnUrl("");
                          setNewVpnApiKey("");
                        }}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Posterizarr Settings */}
          {activeTab === "posterizarr" && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Palette className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      Posterizarr Instances
                    </h3>
                    <p className="text-sm text-theme-muted">
                      Connect to one or more Posterizarr instances for poster
                      management and status monitoring
                    </p>
                  </div>
                </div>
                {!showAddPosterizarr && posterizarrInstances.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddPosterizarr(true);
                      setTimeout(
                        () =>
                          addPosterizarrRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          }),
                        100,
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                  >
                    <Plus size={16} className="text-theme-primary" />
                    Add Instance
                  </button>
                )}
              </div>

              {/* Existing Posterizarr instances */}
              {posterizarrInstances.length > 0 && (
                <div className="space-y-3 mb-4">
                  {posterizarrInstances.map((inst, idx) => (
                    <div
                      key={inst.id}
                      className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-5 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                      <div className="relative space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Palette className="w-4 h-4 text-theme-primary" />
                            <span className="font-semibold text-theme-text">
                              {inst.name || inst.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setPosterizarrInstances, idx, -1)
                              }
                              disabled={idx === 0}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setPosterizarrInstances, idx, 1)
                              }
                              disabled={idx === posterizarrInstances.length - 1}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPosterizarrInstances((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                );
                                setPendingChanges(true);
                              }}
                              className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              Name
                            </label>
                            <input
                              type="text"
                              value={inst.name}
                              onChange={(e) => {
                                setPosterizarrInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    name: e.target.value,
                                  };
                                  return next;
                                });
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="My Posterizarr"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              URL
                            </label>
                            <input
                              type="url"
                              value={inst.url}
                              onChange={(e) => {
                                setPosterizarrInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    url: e.target.value,
                                  };
                                  return next;
                                });
                                setPosterizarrTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="http://posterizarr:8000"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            API Key
                          </label>
                          <div className="relative">
                            <input
                              type={
                                showPosterizarrKeys[inst.id]
                                  ? "text"
                                  : "password"
                              }
                              value={inst.api_key}
                              onChange={(e) => {
                                setPosterizarrInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    api_key: e.target.value,
                                  };
                                  return next;
                                });
                                setPosterizarrTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="Paste your Posterizarr API key"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowPosterizarrKeys((prev) => ({
                                  ...prev,
                                  [inst.id]: !prev[inst.id],
                                }))
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-theme-muted hover:text-theme-text transition-colors"
                            >
                              {showPosterizarrKeys[inst.id] ? (
                                <EyeOff size={14} />
                              ) : (
                                <Eye size={14} />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Test Connection Button */}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!inst.url || !inst.api_key) {
                              toast.error("Please enter URL and API Key");
                              return;
                            }
                            setPosterizarrTestStatus((prev) => ({
                              ...prev,
                              [inst.id]: "loading",
                            }));
                            try {
                              const result = await api.post(
                                "/posterizarr/test-connection",
                                {
                                  url: inst.url,
                                  api_key: inst.api_key,
                                },
                              );
                              if (result?.connected) {
                                setPosterizarrTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "ok",
                                }));
                                toast.success(`${inst.name} connected`);
                              } else {
                                setPosterizarrTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "fail",
                                }));
                                toast.error(
                                  result?.error || "Connection failed",
                                );
                              }
                            } catch (e) {
                              setPosterizarrTestStatus((prev) => ({
                                ...prev,
                                [inst.id]: "fail",
                              }));
                              toast.error(
                                e.message || "Cannot connect to Posterizarr",
                              );
                            }
                          }}
                          disabled={
                            posterizarrTestStatus[inst.id] === "loading" ||
                            !inst.url ||
                            !inst.api_key
                          }
                          className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                            posterizarrTestStatus[inst.id] === "ok"
                              ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                              : posterizarrTestStatus[inst.id] === "fail"
                                ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                : ""
                          }`}
                        >
                          {posterizarrTestStatus[inst.id] === "loading" ? (
                            <span className="flex items-center justify-center gap-2">
                              <svg
                                className="animate-spin h-4 w-4"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Testing...
                            </span>
                          ) : posterizarrTestStatus[inst.id] === "ok" ? (
                            <span className="flex items-center justify-center gap-2">
                              <CheckCircle size={16} />
                              Connected
                            </span>
                          ) : (
                            "Test Connection"
                          )}
                        </button>

                        {posterizarrTestStatus[inst.id] === "fail" && (
                          <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3">
                            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                            <p>
                              Cannot connect to {inst.name}. Check the URL and
                              API Key are correct.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new Posterizarr instance */}
              {showAddPosterizarr || posterizarrInstances.length === 0 ? (
                <div
                  ref={addPosterizarrRef}
                  className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden mb-4"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                  <div className="relative space-y-3">
                    <h4 className="text-sm font-semibold text-theme-text">
                      Add Posterizarr Instance
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          Name
                        </label>
                        <input
                          type="text"
                          value={newPosterizarrName}
                          onChange={(e) =>
                            setNewPosterizarrName(e.target.value)
                          }
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="My Posterizarr"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          URL
                        </label>
                        <input
                          type="url"
                          value={newPosterizarrUrl}
                          onChange={(e) => setNewPosterizarrUrl(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="http://posterizarr:8000"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        API Key
                      </label>
                      <input
                        type="password"
                        value={newPosterizarrApiKey}
                        onChange={(e) =>
                          setNewPosterizarrApiKey(e.target.value)
                        }
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="Paste your Posterizarr API key"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            !newPosterizarrName ||
                            !newPosterizarrUrl ||
                            !newPosterizarrApiKey
                          )
                            return;
                          const id = `posterizarr-${newPosterizarrName
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
                          setPosterizarrInstances((prev) => [
                            ...prev,
                            {
                              id,
                              name: newPosterizarrName,
                              url: newPosterizarrUrl,
                              api_key: newPosterizarrApiKey,
                            },
                          ]);
                          setNewPosterizarrName("");
                          setNewPosterizarrUrl("");
                          setNewPosterizarrApiKey("");
                          setShowAddPosterizarr(false);
                          setPendingChanges(true);
                        }}
                        disabled={
                          !newPosterizarrName ||
                          !newPosterizarrUrl ||
                          !newPosterizarrApiKey
                        }
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4 text-theme-primary" />
                        Add Instance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddPosterizarr(false);
                          setNewPosterizarrName("");
                          setNewPosterizarrUrl("");
                          setNewPosterizarrApiKey("");
                        }}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* NFS Mount Manager Settings (Multi-Instance) */}
          {activeTab === "nfs_mount" && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <HardDrive className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      NFS Mount Manager Instances
                    </h3>
                    <p className="text-sm text-theme-muted">
                      Connect to one or more NFS Mount Manager instances for
                      NFS, MergerFS and VPN monitoring
                    </p>
                  </div>
                </div>
                {!showAddNfsMount && nfsMountInstances.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddNfsMount(true);
                      setTimeout(
                        () =>
                          addNfsMountRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          }),
                        100,
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                  >
                    <Plus size={16} className="text-theme-primary" />
                    Add Instance
                  </button>
                )}
              </div>

              {/* Existing NFS Mount instances */}
              {nfsMountInstances.length > 0 && (
                <div className="space-y-3 mb-4">
                  {nfsMountInstances.map((inst, idx) => (
                    <div
                      key={inst.id}
                      className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-5 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                      <div className="relative space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <HardDrive className="w-4 h-4 text-theme-primary" />
                            <span className="font-semibold text-theme-text">
                              {inst.name || inst.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setNfsMountInstances, idx, -1)
                              }
                              disabled={idx === 0}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setNfsMountInstances, idx, 1)
                              }
                              disabled={idx === nfsMountInstances.length - 1}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNfsMountInstances((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                );
                                setPendingChanges(true);
                              }}
                              className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              Name
                            </label>
                            <input
                              type="text"
                              value={inst.name}
                              onChange={(e) => {
                                setNfsMountInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    name: e.target.value,
                                  };
                                  return next;
                                });
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="My NFS Manager"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              URL
                            </label>
                            <input
                              type="url"
                              value={inst.url}
                              onChange={(e) => {
                                setNfsMountInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    url: e.target.value,
                                  };
                                  return next;
                                });
                                setNfsMountTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="http://nfs-mount:8550"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-theme-text mb-2">
                            API Key
                          </label>
                          <div className="relative">
                            <input
                              type={
                                showNfsMountKeys[inst.id] ? "text" : "password"
                              }
                              value={inst.api_key}
                              onChange={(e) => {
                                setNfsMountInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    api_key: e.target.value,
                                  };
                                  return next;
                                });
                                setNfsMountTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="Paste your NFS Mount Manager API key"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowNfsMountKeys((prev) => ({
                                  ...prev,
                                  [inst.id]: !prev[inst.id],
                                }))
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-theme-muted hover:text-theme-text transition-colors"
                            >
                              {showNfsMountKeys[inst.id] ? (
                                <EyeOff size={14} />
                              ) : (
                                <Eye size={14} />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Test Connection Button */}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!inst.url || !inst.api_key) {
                              toast.error("Please enter URL and API Key");
                              return;
                            }
                            setNfsMountTestStatus((prev) => ({
                              ...prev,
                              [inst.id]: "loading",
                            }));
                            try {
                              const result = await api.post(
                                "/nfs-mount/test-connection",
                                {
                                  url: inst.url,
                                  api_key: inst.api_key,
                                },
                              );
                              if (result?.connected) {
                                setNfsMountTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "ok",
                                }));
                                toast.success(`${inst.name} connected`);
                              } else {
                                setNfsMountTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "fail",
                                }));
                                toast.error(
                                  result?.error || "Connection failed",
                                );
                              }
                            } catch (e) {
                              setNfsMountTestStatus((prev) => ({
                                ...prev,
                                [inst.id]: "fail",
                              }));
                              toast.error(
                                e.message ||
                                  "Cannot connect to NFS Mount Manager",
                              );
                            }
                          }}
                          disabled={
                            nfsMountTestStatus[inst.id] === "loading" ||
                            !inst.url ||
                            !inst.api_key
                          }
                          className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                            nfsMountTestStatus[inst.id] === "ok"
                              ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                              : nfsMountTestStatus[inst.id] === "fail"
                                ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                : ""
                          }`}
                        >
                          {nfsMountTestStatus[inst.id] === "loading" ? (
                            <span className="flex items-center justify-center gap-2">
                              <svg
                                className="animate-spin h-4 w-4"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Testing...
                            </span>
                          ) : nfsMountTestStatus[inst.id] === "ok" ? (
                            <span className="flex items-center justify-center gap-2">
                              <CheckCircle size={16} />
                              Connected
                            </span>
                          ) : (
                            "Test Connection"
                          )}
                        </button>

                        {nfsMountTestStatus[inst.id] === "fail" && (
                          <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3">
                            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                            <p>
                              Cannot connect to {inst.name}. Check the URL and
                              API key are correct.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new NFS Mount instance */}
              {showAddNfsMount || nfsMountInstances.length === 0 ? (
                <div
                  ref={addNfsMountRef}
                  className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden mb-4"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                  <div className="relative space-y-3">
                    <h4 className="text-sm font-semibold text-theme-text">
                      Add NFS Mount Manager Instance
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          Name
                        </label>
                        <input
                          type="text"
                          value={newNfsMountName}
                          onChange={(e) => setNewNfsMountName(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="My NFS Manager"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          URL
                        </label>
                        <input
                          type="url"
                          value={newNfsMountUrl}
                          onChange={(e) => setNewNfsMountUrl(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="http://nfs-mount:8550"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-theme-text mb-2">
                        API Key
                      </label>
                      <input
                        type="password"
                        value={newNfsMountApiKey}
                        onChange={(e) => setNewNfsMountApiKey(e.target.value)}
                        className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="Paste your NFS Mount Manager API key"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            !newNfsMountName ||
                            !newNfsMountUrl ||
                            !newNfsMountApiKey
                          )
                            return;
                          const id = `nfs-${newNfsMountName
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
                          setNfsMountInstances((prev) => [
                            ...prev,
                            {
                              id,
                              name: newNfsMountName,
                              url: newNfsMountUrl,
                              api_key: newNfsMountApiKey,
                            },
                          ]);
                          setNewNfsMountName("");
                          setNewNfsMountUrl("");
                          setNewNfsMountApiKey("");
                          setShowAddNfsMount(false);
                          setPendingChanges(true);
                        }}
                        disabled={
                          !newNfsMountName ||
                          !newNfsMountUrl ||
                          !newNfsMountApiKey
                        }
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4 text-theme-primary" />
                        Add Instance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddNfsMount(false);
                          setNewNfsMountName("");
                          setNewNfsMountUrl("");
                          setNewNfsMountApiKey("");
                        }}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Autoscan Settings (Multi-Instance, optional Basic Auth) */}
          {activeTab === "autoscan" && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Webhook className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      Autoscan Instances
                    </h3>
                    <p className="text-sm text-theme-muted">
                      Connect to one or more docker-autoscan instances for scan
                      triggers, queue and target monitoring (optional Basic
                      Auth).
                    </p>
                  </div>
                </div>
                {!showAddAutoscan && autoscanInstances.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddAutoscan(true);
                      setTimeout(
                        () =>
                          addAutoscanRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          }),
                        100,
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                  >
                    <Plus size={16} className="text-theme-primary" />
                    Add Instance
                  </button>
                )}
              </div>

              {/* Existing Autoscan instances */}
              {autoscanInstances.length > 0 && (
                <div className="space-y-3 mb-4">
                  {autoscanInstances.map((inst, idx) => (
                    <div
                      key={inst.id}
                      className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-5 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                      <div className="relative space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Webhook className="w-4 h-4 text-theme-primary" />
                            <span className="font-semibold text-theme-text">
                              {inst.name || inst.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setAutoscanInstances, idx, -1)
                              }
                              disabled={idx === 0}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                moveInstance(setAutoscanInstances, idx, 1)
                              }
                              disabled={idx === autoscanInstances.length - 1}
                              className="p-1.5 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Move down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAutoscanInstances((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                );
                                setPendingChanges(true);
                              }}
                              className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              Name
                            </label>
                            <input
                              type="text"
                              value={inst.name}
                              onChange={(e) => {
                                setAutoscanInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    name: e.target.value,
                                  };
                                  return next;
                                });
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="My Autoscan"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              URL
                            </label>
                            <input
                              type="url"
                              value={inst.url}
                              onChange={(e) => {
                                setAutoscanInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    url: e.target.value,
                                  };
                                  return next;
                                });
                                setAutoscanTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="http://autoscan:3030"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              Username{" "}
                              <span className="text-xs text-theme-muted font-normal">
                                (optional)
                              </span>
                            </label>
                            <input
                              type="text"
                              value={inst.username || ""}
                              onChange={(e) => {
                                setAutoscanInstances((prev) => {
                                  const next = [...prev];
                                  next[idx] = {
                                    ...next[idx],
                                    username: e.target.value,
                                  };
                                  return next;
                                });
                                setAutoscanTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: null,
                                }));
                                setPendingChanges(true);
                              }}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="admin"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              Password{" "}
                              <span className="text-xs text-theme-muted font-normal">
                                (optional)
                              </span>
                            </label>
                            <div className="relative">
                              <input
                                type={
                                  showAutoscanPasswords[inst.id]
                                    ? "text"
                                    : "password"
                                }
                                value={inst.password || ""}
                                onChange={(e) => {
                                  setAutoscanInstances((prev) => {
                                    const next = [...prev];
                                    next[idx] = {
                                      ...next[idx],
                                      password: e.target.value,
                                    };
                                    return next;
                                  });
                                  setAutoscanTestStatus((prev) => ({
                                    ...prev,
                                    [inst.id]: null,
                                  }));
                                  setPendingChanges(true);
                                }}
                                className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="Basic Auth password"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setShowAutoscanPasswords((prev) => ({
                                    ...prev,
                                    [inst.id]: !prev[inst.id],
                                  }))
                                }
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-theme-muted hover:text-theme-text transition-colors"
                              >
                                {showAutoscanPasswords[inst.id] ? (
                                  <EyeOff size={14} />
                                ) : (
                                  <Eye size={14} />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Test Connection Button */}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!inst.url) {
                              toast.error("Please enter a URL");
                              return;
                            }
                            setAutoscanTestStatus((prev) => ({
                              ...prev,
                              [inst.id]: "loading",
                            }));
                            try {
                              const result = await api.post(
                                "/autoscan/test-connection",
                                {
                                  url: inst.url,
                                  username: inst.username || "",
                                  password: inst.password || "",
                                },
                              );
                              if (result?.connected) {
                                setAutoscanTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "ok",
                                }));
                                toast.success(`${inst.name} connected`);
                              } else {
                                setAutoscanTestStatus((prev) => ({
                                  ...prev,
                                  [inst.id]: "fail",
                                }));
                                toast.error(
                                  result?.error || "Connection failed",
                                );
                              }
                            } catch (e) {
                              setAutoscanTestStatus((prev) => ({
                                ...prev,
                                [inst.id]: "fail",
                              }));
                              toast.error(
                                e.message || "Cannot connect to Autoscan",
                              );
                            }
                          }}
                          disabled={
                            autoscanTestStatus[inst.id] === "loading" ||
                            !inst.url
                          }
                          className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                            autoscanTestStatus[inst.id] === "ok"
                              ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                              : autoscanTestStatus[inst.id] === "fail"
                                ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                : ""
                          }`}
                        >
                          {autoscanTestStatus[inst.id] === "loading" ? (
                            <span className="flex items-center justify-center gap-2">
                              <svg
                                className="animate-spin h-4 w-4"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                ></circle>
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                              </svg>
                              Testing...
                            </span>
                          ) : autoscanTestStatus[inst.id] === "ok" ? (
                            <span className="flex items-center justify-center gap-2">
                              <CheckCircle size={16} />
                              Connected
                            </span>
                          ) : (
                            "Test Connection"
                          )}
                        </button>

                        {autoscanTestStatus[inst.id] === "fail" && (
                          <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3">
                            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                            <p>
                              Cannot connect to {inst.name}. Check URL and Basic
                              Auth credentials.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new Autoscan instance */}
              {showAddAutoscan || autoscanInstances.length === 0 ? (
                <div
                  ref={addAutoscanRef}
                  className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden mb-4"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                  <div className="relative space-y-3">
                    <h4 className="text-sm font-semibold text-theme-text">
                      Add Autoscan Instance
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          Name
                        </label>
                        <input
                          type="text"
                          value={newAutoscanName}
                          onChange={(e) => setNewAutoscanName(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="My Autoscan"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          URL
                        </label>
                        <input
                          type="url"
                          value={newAutoscanUrl}
                          onChange={(e) => setNewAutoscanUrl(e.target.value)}
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="http://autoscan:3030"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          Username{" "}
                          <span className="text-xs text-theme-muted font-normal">
                            (optional)
                          </span>
                        </label>
                        <input
                          type="text"
                          value={newAutoscanUsername}
                          onChange={(e) =>
                            setNewAutoscanUsername(e.target.value)
                          }
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="admin"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-theme-text mb-2">
                          Password{" "}
                          <span className="text-xs text-theme-muted font-normal">
                            (optional)
                          </span>
                        </label>
                        <input
                          type="password"
                          value={newAutoscanPassword}
                          onChange={(e) =>
                            setNewAutoscanPassword(e.target.value)
                          }
                          className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text font-mono text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="Basic Auth password"
                        />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newAutoscanName || !newAutoscanUrl) return;
                          const id = `autoscan-${newAutoscanName
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
                          setAutoscanInstances((prev) => [
                            ...prev,
                            {
                              id,
                              name: newAutoscanName,
                              url: newAutoscanUrl,
                              username: newAutoscanUsername,
                              password: newAutoscanPassword,
                            },
                          ]);
                          setNewAutoscanName("");
                          setNewAutoscanUrl("");
                          setNewAutoscanUsername("");
                          setNewAutoscanPassword("");
                          setShowAddAutoscan(false);
                          setPendingChanges(true);
                        }}
                        disabled={!newAutoscanName || !newAutoscanUrl}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4 text-theme-primary" />
                        Add Instance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddAutoscan(false);
                          setNewAutoscanName("");
                          setNewAutoscanUrl("");
                          setNewAutoscanUsername("");
                          setNewAutoscanPassword("");
                        }}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* External Apps */}
          {activeTab === "external_apps" && (
            <div>
              {/* Group suggestions datalist - always rendered so both edit and add forms can use it */}
              <datalist id="app-groups-list">
                {[
                  ...new Set(externalApps.map((a) => a.group).filter(Boolean)),
                ].map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      External Apps
                    </h3>
                    <p className="text-sm text-theme-muted">
                      Add links to external panels and apps that will appear on
                      the External Apps page
                    </p>
                  </div>
                </div>
                {!showAddApp && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddApp(true);
                      setTimeout(
                        () =>
                          addAppRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          }),
                        100,
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                  >
                    <Plus size={16} className="text-theme-primary" />
                    Add App
                  </button>
                )}
              </div>

              {/* Existing apps list — grouped */}
              {externalApps.length > 0
                ? (() => {
                    const groups = [
                      ...new Set(
                        externalApps.map((a) => a.group || "").filter(Boolean),
                      ),
                    ];
                    const ungrouped = externalApps
                      .map((a, i) => ({ app: a, idx: i }))
                      .filter((x) => !x.app.group);
                    const sections = groups.map((g) => ({
                      name: g,
                      items: externalApps
                        .map((a, i) => ({ app: a, idx: i }))
                        .filter((x) => x.app.group === g),
                    }));
                    if (ungrouped.length > 0)
                      sections.push({ name: null, items: ungrouped });

                    const renderRow = ({ app, idx }) => (
                      <div
                        key={app.id}
                        className="group bg-theme-card border border-theme rounded-xl shadow-sm hover:shadow-md hover:border-theme-primary/50 transition-all"
                      >
                        {/* Compact row */}
                        <div className="flex items-center gap-3 p-3">
                          <div className="flex-shrink-0">
                            {app.icon &&
                            (app.icon.startsWith("/") ||
                              app.icon.startsWith("http")) ? (
                              <img
                                src={app.icon}
                                alt=""
                                className="w-10 h-10 rounded-lg object-contain bg-theme-hover border border-theme"
                                onError={(e) => {
                                  e.target.style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-theme-hover border border-theme flex items-center justify-center">
                                <Globe className="w-4 h-4 text-theme-text-muted" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-theme-text truncate">
                              {app.name || "Unnamed App"}
                            </p>
                            <p className="text-xs text-theme-text-muted truncate">
                              {app.url || "No URL"}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const input = document.createElement("input");
                                input.type = "file";
                                input.accept = "image/*";
                                input.onchange = (e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    handleAppIconUpload(
                                      file,
                                      (path) => {
                                        const updated = [...externalApps];
                                        updated[idx] = {
                                          ...updated[idx],
                                          icon: path,
                                        };
                                        setExternalApps(updated);
                                        setPendingChanges(true);
                                      },
                                      (path) => {
                                        const updated = [...externalApps];
                                        updated[idx] = {
                                          ...updated[idx],
                                          icon: path,
                                        };
                                        return updated;
                                      },
                                    );
                                  }
                                };
                                input.click();
                              }}
                              className="p-2 bg-theme-hover hover:bg-theme-primary/10 border border-theme hover:border-theme-primary text-theme-text-muted hover:text-theme-primary rounded-lg transition-all"
                              title="Upload icon"
                            >
                              <Upload className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingAppIdx(
                                  editingAppIdx === idx ? null : idx,
                                )
                              }
                              className={`p-2 border rounded-lg transition-all ${
                                editingAppIdx === idx
                                  ? "bg-theme-primary/15 border-theme-primary text-theme-primary"
                                  : "bg-theme-hover hover:bg-theme-primary/10 border-theme hover:border-theme-primary text-theme-text-muted hover:text-theme-primary"
                              }`}
                              title={
                                editingAppIdx === idx ? "Close" : "Edit app"
                              }
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExternalApps(
                                  externalApps.filter((_, i) => i !== idx),
                                );
                                if (editingAppIdx === idx)
                                  setEditingAppIdx(null);
                                setPendingChanges(true);
                              }}
                              className="p-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 hover:border-red-500/50 text-red-400 rounded-lg transition-all"
                              title="Remove app"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Expanded edit view */}
                        {editingAppIdx === idx && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 pb-4 pt-1 border-t border-theme">
                            <div>
                              <label className="block text-xs font-medium text-theme-text-muted mb-1">
                                App Name
                              </label>
                              <input
                                type="text"
                                value={app.name}
                                onChange={(e) => {
                                  const updated = [...externalApps];
                                  updated[idx] = {
                                    ...updated[idx],
                                    name: e.target.value,
                                  };
                                  setExternalApps(updated);
                                  setPendingChanges(true);
                                }}
                                className="w-full px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="App name"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-theme-text-muted mb-1">
                                URL
                              </label>
                              <input
                                type="url"
                                value={app.url}
                                onChange={(e) => {
                                  const updated = [...externalApps];
                                  updated[idx] = {
                                    ...updated[idx],
                                    url: e.target.value,
                                  };
                                  setExternalApps(updated);
                                  setPendingChanges(true);
                                }}
                                className="w-full px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="https://app.example.com"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-theme-text-muted mb-1">
                                Icon (name, URL or upload)
                              </label>
                              <input
                                type="text"
                                value={app.icon}
                                onChange={(e) => {
                                  const updated = [...externalApps];
                                  updated[idx] = {
                                    ...updated[idx],
                                    icon: e.target.value,
                                  };
                                  setExternalApps(updated);
                                  setPendingChanges(true);
                                }}
                                className="w-full px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="globe, server, or https://..."
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-theme-text-muted mb-1">
                                Group
                              </label>
                              <input
                                type="text"
                                value={app.group || ""}
                                onChange={(e) => {
                                  const updated = [...externalApps];
                                  updated[idx] = {
                                    ...updated[idx],
                                    group: e.target.value,
                                  };
                                  setExternalApps(updated);
                                  setPendingChanges(true);
                                }}
                                list="app-groups-list"
                                className="w-full px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="e.g. Media, Tools..."
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );

                    return (
                      <div className="space-y-5 mb-4">
                        {sections.map((section) => (
                          <div key={section.name || "__ungrouped"}>
                            <div className="flex items-center gap-2 mb-2">
                              {section.name ? (
                                <>
                                  <FolderOpen
                                    size={14}
                                    className="text-theme-primary"
                                  />
                                  <h4 className="text-xs font-semibold text-theme-text uppercase tracking-wider">
                                    {section.name}
                                  </h4>
                                </>
                              ) : (
                                <>
                                  <Globe
                                    size={14}
                                    className="text-theme-text-muted"
                                  />
                                  <h4 className="text-xs font-semibold text-theme-text-muted uppercase tracking-wider">
                                    Ungrouped
                                  </h4>
                                </>
                              )}
                              <span className="text-xs text-theme-text-muted">
                                ({section.items.length})
                              </span>
                              <div className="flex-1 border-t border-theme/60 ml-1" />
                            </div>
                            <div className="space-y-2">
                              {section.items.map(renderRow)}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()
                : !showAddApp && (
                    <div className="bg-theme-card border border-theme border-dashed rounded-xl p-8 text-center mb-4">
                      <Globe className="w-10 h-10 mx-auto text-theme-text-muted/50 mb-3" />
                      <p className="text-sm font-medium text-theme-text mb-1">
                        No external apps yet
                      </p>
                      <p className="text-xs text-theme-text-muted">
                        Click "Add App" above to get started.
                      </p>
                    </div>
                  )}

              {/* Add new app */}
              {showAddApp ? (
                <div
                  ref={addAppRef}
                  className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-5 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />
                  <div className="relative space-y-4">
                    <h4 className="text-sm font-semibold text-theme-text">
                      Add New App
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-theme-text-muted mb-1">
                          App Name
                        </label>
                        <input
                          type="text"
                          value={newAppName}
                          onChange={(e) => setNewAppName(e.target.value)}
                          className="w-full px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="e.g. Portainer"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-theme-text-muted mb-1">
                          URL
                        </label>
                        <input
                          type="url"
                          value={newAppUrl}
                          onChange={(e) => setNewAppUrl(e.target.value)}
                          className="w-full px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="https://portainer.example.com"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-theme-text-muted mb-1">
                          Icon (name, URL or upload)
                        </label>
                        <div className="flex gap-2">
                          {newAppIcon &&
                            (newAppIcon.startsWith("/") ||
                              newAppIcon.startsWith("http")) && (
                              <img
                                src={newAppIcon}
                                alt=""
                                className="w-9 h-9 rounded-lg object-contain bg-theme-hover border border-theme flex-shrink-0"
                                onError={(e) => {
                                  e.target.style.display = "none";
                                }}
                              />
                            )}
                          <input
                            type="text"
                            value={newAppIcon}
                            onChange={(e) => setNewAppIcon(e.target.value)}
                            className="flex-1 min-w-0 px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder="server, database, or https://..."
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const input = document.createElement("input");
                              input.type = "file";
                              input.accept = "image/*";
                              input.onchange = (e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  handleAppIconUpload(file, (path) => {
                                    setNewAppIcon(path);
                                  });
                                }
                              };
                              input.click();
                            }}
                            className="flex-shrink-0 p-2 bg-theme-primary/10 hover:bg-theme border border-theme hover:border-theme-primary text-theme-primary rounded transition-all"
                            title="Upload icon"
                          >
                            <Upload className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-theme-text-muted mb-1">
                          Group
                        </label>
                        <input
                          type="text"
                          value={newAppGroup}
                          onChange={(e) => setNewAppGroup(e.target.value)}
                          list="app-groups-list"
                          className="w-full px-3 py-2 bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-theme-text text-sm focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                          placeholder="e.g. Media, Tools..."
                        />
                      </div>
                    </div>
                    <p className="text-xs text-theme-muted">
                      Available icons: globe, server, shield, database, monitor,
                      cloud, tv, film, music, download, upload, harddrive, wifi,
                      terminal, image, mail, message, git, box, layers, zap,
                      book, app — or paste an image URL / upload a custom icon
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (newAppName && newAppUrl) {
                            const id = `app-${newAppName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
                            setExternalApps([
                              ...externalApps,
                              {
                                id,
                                name: newAppName,
                                url: newAppUrl,
                                icon: newAppIcon || "app",
                                group: newAppGroup || "",
                              },
                            ]);
                            setNewAppName("");
                            setNewAppUrl("");
                            setNewAppIcon("");
                            setNewAppGroup("");
                            setShowAddApp(false);
                            setPendingChanges(true);
                          }
                        }}
                        disabled={!newAppName || !newAppUrl}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus size={16} className="text-theme-primary" />
                        Add App
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddApp(false);
                          setNewAppName("");
                          setNewAppUrl("");
                          setNewAppIcon("");
                          setNewAppGroup("");
                        }}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Telegram Notifications */}
          {activeTab === "notifications" && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-theme-text">
                    {t("settings.telegramNotifications") ||
                      "Telegram Notifications"}
                  </h3>
                  <p className="text-sm text-theme-muted">
                    {t("settings.telegramDescription") ||
                      "Get notified about services, invites, users, storage and more"}
                  </p>
                </div>
              </div>
              <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-5 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                <div className="relative space-y-5">
                  {/* Enable Toggle */}
                  <div className="flex items-center justify-between p-3 bg-theme-hover border border-theme rounded-lg">
                    <div>
                      <span className="text-sm font-medium text-theme-text">
                        {t("settings.enableTelegram") ||
                          "Enable Telegram Notifications"}
                      </span>
                      <p className="text-xs text-theme-muted mt-1">
                        {t("settings.enableTelegramHelp") ||
                          "Send alerts to Telegram for various events"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTelegramEnabled(!telegramEnabled);
                        setPendingChanges(true);
                      }}
                      className={`relative w-12 h-6 rounded-full transition-colors ${
                        telegramEnabled ? "bg-green-500" : "bg-gray-600"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                          telegramEnabled ? "translate-x-6" : ""
                        }`}
                      />
                    </button>
                  </div>

                  {/* Bot Token */}
                  <div>
                    <label className="block text-sm font-medium text-theme-text mb-2">
                      {t("settings.telegramBotToken") || "Bot Token"}
                    </label>
                    <div className="relative">
                      <input
                        type={showTelegramToken ? "text" : "password"}
                        value={telegramBotToken}
                        onChange={(e) => {
                          setTelegramBotToken(e.target.value);
                          setPendingChanges(true);
                        }}
                        className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                        placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                      />
                      <button
                        type="button"
                        onClick={() => setShowTelegramToken(!showTelegramToken)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-primary transition-colors"
                      >
                        {showTelegramToken ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-theme-muted">
                      {t("settings.telegramBotTokenHelp") ||
                        "Create a bot via @BotFather on Telegram to get your token"}
                    </p>
                  </div>

                  {/* ── Chat Targets ── */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-theme-text">
                        {t("settings.chatTargets") || "Chat Targets"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const id = `t-${Date.now()}`;
                          setTelegramTargets([
                            ...telegramTargets,
                            { id, label: "", chat_id: "", topic_id: null },
                          ]);
                          setPendingChanges(true);
                        }}
                        className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                      >
                        <Plus size={16} className="text-theme-primary" />
                        {t("settings.addTarget") || "Add Target"}
                      </button>
                    </div>
                    <p className="text-xs text-theme-muted">
                      {t("settings.chatTargetsHelp") ||
                        "Add multiple chat IDs with optional topic IDs for forum groups"}
                    </p>

                    {telegramTargets.length === 0 && (
                      <div className="text-xs text-theme-muted text-center py-4 bg-theme-hover/30 border border-dashed border-theme rounded-lg">
                        {t("settings.noTargets") ||
                          "No targets configured. Add one to start receiving notifications."}
                      </div>
                    )}

                    {telegramTargets.map((target, idx) => (
                      <div
                        key={target.id}
                        className="p-3 bg-theme-hover border border-theme rounded-lg space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-theme-muted uppercase tracking-wide">
                            Target {idx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleTestTelegram(target.id)}
                              disabled={
                                telegramTesting ||
                                !telegramEnabled ||
                                !telegramBotToken ||
                                !target.chat_id
                              }
                              className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                                telegramTestingTarget === target.id &&
                                telegramTestStatus === "ok"
                                  ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                                  : telegramTestingTarget === target.id &&
                                      telegramTestStatus === "fail"
                                    ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                    : ""
                              }`}
                            >
                              {telegramTesting &&
                              telegramTestingTarget === target.id ? (
                                <span className="flex items-center justify-center gap-2">
                                  <svg
                                    className="animate-spin h-4 w-4"
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                  >
                                    <circle
                                      className="opacity-25"
                                      cx="12"
                                      cy="12"
                                      r="10"
                                      stroke="currentColor"
                                      strokeWidth="4"
                                    ></circle>
                                    <path
                                      className="opacity-75"
                                      fill="currentColor"
                                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                    ></path>
                                  </svg>
                                  {t("settings.testing") || "Testing..."}
                                </span>
                              ) : telegramTestingTarget === target.id &&
                                telegramTestStatus === "ok" ? (
                                <span className="flex items-center justify-center gap-2">
                                  <CheckCircle size={16} />
                                  {t("settings.testSuccess") || "Test Sent!"}
                                </span>
                              ) : (
                                <span className="flex items-center justify-center gap-2">
                                  <Send
                                    size={16}
                                    className="text-theme-primary"
                                  />
                                  {t("settings.testTelegram") || "Send Test"}
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = telegramTargets.filter(
                                  (_, i) => i !== idx,
                                );
                                setTelegramTargets(updated);
                                // Also remove this target from any events
                                const updatedEvents = { ...telegramEvents };
                                for (const key of Object.keys(updatedEvents)) {
                                  if (updatedEvents[key]?.targets) {
                                    updatedEvents[key] = {
                                      ...updatedEvents[key],
                                      targets: updatedEvents[
                                        key
                                      ].targets.filter(
                                        (tid) => tid !== target.id,
                                      ),
                                    };
                                  }
                                }
                                setTelegramEvents(updatedEvents);
                                setPendingChanges(true);
                              }}
                              className="text-red-400 hover:text-red-300 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={target.label}
                            onChange={(e) => {
                              const updated = [...telegramTargets];
                              updated[idx] = {
                                ...updated[idx],
                                label: e.target.value,
                              };
                              setTelegramTargets(updated);
                              setPendingChanges(true);
                            }}
                            className="px-3 py-1.5 bg-theme-hover border border-theme rounded-lg text-sm text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder="Label (e.g. Alerts)"
                          />
                          <input
                            type="text"
                            value={target.chat_id}
                            onChange={(e) => {
                              const updated = [...telegramTargets];
                              updated[idx] = {
                                ...updated[idx],
                                chat_id: e.target.value,
                              };
                              setTelegramTargets(updated);
                              setPendingChanges(true);
                            }}
                            className="px-3 py-1.5 bg-theme-hover border border-theme rounded-lg text-sm text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder="Chat ID"
                          />
                          <input
                            type="number"
                            value={target.topic_id || ""}
                            onChange={(e) => {
                              const updated = [...telegramTargets];
                              updated[idx] = {
                                ...updated[idx],
                                topic_id: e.target.value
                                  ? parseInt(e.target.value)
                                  : null,
                              };
                              setTelegramTargets(updated);
                              setPendingChanges(true);
                            }}
                            className="px-3 py-1.5 bg-theme-hover border border-theme rounded-lg text-sm text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            placeholder="Topic ID (optional)"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* ── Cooldown ── */}
                  <div className="pt-2">
                    <label className="block text-sm font-medium text-theme-text mb-2">
                      {t("settings.cooldownMinutes") ||
                        "Notification Cooldown (minutes)"}
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min="0"
                        max="1440"
                        value={telegramCooldown}
                        onChange={(e) => {
                          setTelegramCooldown(
                            Math.max(0, parseInt(e.target.value) || 0),
                          );
                          setPendingChanges(true);
                        }}
                        className="w-28 px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                      />
                      <span className="text-xs text-theme-muted">
                        {t("settings.cooldownHelp") ||
                          "Time between duplicate error notifications (0 = no cooldown)"}
                      </span>
                    </div>
                  </div>

                  {/* ── Event Routing ── */}
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <span className="text-sm font-medium text-theme-text">
                          {t("settings.eventRouting") || "Event Routing"}
                        </span>
                        <p className="text-xs text-theme-muted mt-0.5">
                          {t("settings.eventRoutingHelp") ||
                            "Enable events and choose which targets receive them"}
                        </p>
                      </div>
                      {telegramEventTypes.length > 0 && (
                        <div className="flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = { ...telegramEvents };
                              const allTargetIds = telegramTargets.map(
                                (t) => t.id,
                              );
                              telegramEventTypes.forEach((evt) => {
                                updated[evt.id] = {
                                  enabled: true,
                                  targets: allTargetIds,
                                };
                              });
                              setTelegramEvents(updated);
                              setPendingChanges(true);
                            }}
                            className="flex items-center justify-center gap-2 px-3 py-1.5 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary text-theme-text-muted hover:text-theme-primary rounded-lg text-xs font-medium transition-all shadow-sm"
                          >
                            {t("settings.enableAll", "Enable all")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = { ...telegramEvents };
                              telegramEventTypes.forEach((evt) => {
                                updated[evt.id] = {
                                  enabled: false,
                                  targets: [],
                                };
                              });
                              setTelegramEvents(updated);
                              setPendingChanges(true);
                            }}
                            className="flex items-center justify-center gap-2 px-3 py-1.5 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary text-theme-text-muted hover:text-theme-primary rounded-lg text-xs font-medium transition-all shadow-sm"
                          >
                            {t("settings.disableAll", "Disable all")}
                          </button>
                        </div>
                      )}
                    </div>

                    {(() => {
                      const dotColors = {
                        service_offline: "bg-red-500",
                        service_problem: "bg-yellow-500",
                        service_recovery: "bg-green-500",
                        invite_created: "bg-blue-500",
                        invite_redeemed: "bg-purple-500",
                        user_added: "bg-emerald-500",
                        user_removed: "bg-orange-500",
                        storage_warning: "bg-amber-500",
                        vpn_error: "bg-red-400",
                        vpn_recovery: "bg-green-400",
                        nfs_error: "bg-rose-500",
                        nfs_recovery: "bg-teal-400",
                        traffic_high: "bg-orange-400",
                        traffic_recovery: "bg-cyan-400",
                        uploader_failed: "bg-pink-500",
                        posterizarr_error: "bg-violet-500",
                        autoscan_error: "bg-red-300",
                        autoscan_recovery: "bg-lime-400",
                      };
                      return (
                        <div className="flex flex-col gap-2">
                          {telegramEventTypes.map((evt) => {
                            const evtCfg = telegramEvents[evt.id] || {
                              enabled: false,
                              targets: [],
                            };
                            const dot = dotColors[evt.id] || "bg-gray-400";
                            return (
                              <div
                                key={evt.id}
                                className={`bg-theme-card border rounded-xl px-3 sm:px-4 py-3 transition-all ${
                                  evtCfg.enabled
                                    ? "border-theme hover:border-theme-primary/40 shadow-sm"
                                    : "border-theme/60 opacity-60 hover:opacity-80"
                                }`}
                              >
                                {/* Header row: dot + label + toggle */}
                                <div className="flex items-center gap-3">
                                  <span
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                      evtCfg.enabled ? dot : "bg-gray-600"
                                    }`}
                                  />
                                  <span className="flex-1 min-w-0 text-sm font-semibold text-theme-text truncate">
                                    {evt.label}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = { ...telegramEvents };
                                      const currentTargets =
                                        evtCfg.targets || [];
                                      const allTargetIds = telegramTargets.map(
                                        (t) => t.id,
                                      );
                                      updated[evt.id] = {
                                        ...evtCfg,
                                        enabled: !evtCfg.enabled,
                                        targets:
                                          !evtCfg.enabled &&
                                          currentTargets.length === 0
                                            ? allTargetIds
                                            : currentTargets,
                                      };
                                      setTelegramEvents(updated);
                                      setPendingChanges(true);
                                    }}
                                    className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                                      evtCfg.enabled
                                        ? "bg-emerald-500/80"
                                        : "bg-gray-600/60"
                                    }`}
                                    aria-label={`Toggle ${evt.label}`}
                                  >
                                    <span
                                      className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                                        evtCfg.enabled ? "translate-x-4" : ""
                                      }`}
                                    />
                                  </button>
                                </div>

                                {/* Target chips row (only when enabled) */}
                                {evtCfg.enabled && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {telegramTargets.length > 0 ? (
                                      telegramTargets.map((tgt) => {
                                        const selected = (
                                          evtCfg.targets || []
                                        ).includes(tgt.id);
                                        return (
                                          <button
                                            key={tgt.id}
                                            type="button"
                                            onClick={() => {
                                              const updated = {
                                                ...telegramEvents,
                                              };
                                              const currentTargets =
                                                evtCfg.targets || [];
                                              updated[evt.id] = {
                                                ...evtCfg,
                                                targets: selected
                                                  ? currentTargets.filter(
                                                      (tid) => tid !== tgt.id,
                                                    )
                                                  : [...currentTargets, tgt.id],
                                              };
                                              setTelegramEvents(updated);
                                              setPendingChanges(true);
                                            }}
                                            className={`px-2 py-0.5 text-[11px] rounded-md border transition-all ${
                                              selected
                                                ? "bg-theme-primary/20 border-theme-primary text-theme-primary font-medium"
                                                : "bg-theme-hover border-theme/60 text-theme-text-muted hover:border-theme-primary/50"
                                            }`}
                                          >
                                            {tgt.label || tgt.chat_id}
                                          </button>
                                        );
                                      })
                                    ) : (
                                      <span className="text-[11px] text-theme-text-muted italic">
                                        {t(
                                          "settings.noTargetsConfigured",
                                          "No targets configured",
                                        )}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Global Test */}
                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => handleTestTelegram()}
                      disabled={
                        telegramTesting ||
                        !telegramEnabled ||
                        !telegramBotToken ||
                        telegramTargets.length === 0
                      }
                      className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                        !telegramTestingTarget && telegramTestStatus === "ok"
                          ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                          : !telegramTestingTarget &&
                              telegramTestStatus === "fail"
                            ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                            : ""
                      }`}
                    >
                      {telegramTesting && !telegramTestingTarget ? (
                        <span className="flex items-center justify-center gap-2">
                          <svg
                            className="animate-spin h-4 w-4"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                            ></circle>
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            ></path>
                          </svg>
                          {t("settings.testing") || "Testing..."}
                        </span>
                      ) : !telegramTestingTarget &&
                        telegramTestStatus === "ok" ? (
                        <span className="flex items-center justify-center gap-2">
                          <CheckCircle size={16} />
                          {t("settings.testSuccess") || "Test Sent!"}
                        </span>
                      ) : (
                        <span className="flex items-center justify-center gap-2">
                          <Send size={16} className="text-theme-primary" />
                          {t("settings.testAllTargets") || "Test All Targets"}
                        </span>
                      )}
                    </button>
                  </div>

                  {telegramTestStatus === "fail" && (
                    <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <p>
                        {t("settings.telegramTestFailed") ||
                          "Failed to send test notification. Check your bot token and chat ID."}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sonarr/Radarr Instances */}
          {activeTab === "arr" && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-theme-hover text-theme-primary">
                    <Film className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-text">
                      {t("arr.instancesTitle", {
                        defaultValue: "Sonarr/Radarr Instances",
                      })}
                    </h3>
                    <p className="text-sm text-theme-muted">
                      {t("arr.instancesSubtitle", {
                        defaultValue:
                          "Configure multiple Sonarr and Radarr instances (e.g., 1080p and 4K).",
                      })}
                    </p>
                  </div>
                </div>
                {!showAddArr && arrInstances.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddArr(true);
                      setTimeout(
                        () =>
                          addArrRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          }),
                        100,
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 border border-theme hover:border-theme-primary rounded-lg text-sm font-medium text-theme-muted transition-all whitespace-nowrap"
                  >
                    <Plus size={16} className="text-theme-primary" />
                    {t("arr.addInstance", { defaultValue: "Add Instance" })}
                  </button>
                )}
              </div>
              <div className="group bg-theme-card border border-theme rounded-xl p-4 sm:p-6 space-y-4 shadow-lg hover:shadow-xl hover:border-theme-primary/50 transition-all duration-300 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-theme-primary/5 to-transparent rounded-full blur-2xl -mr-16 -mt-16 group-hover:from-theme-primary/10 transition-all duration-300" />

                <div className="relative space-y-6">
                  {/* Existing instances */}
                  {arrInstances.length === 0 ? (
                    <div className="text-sm text-theme-muted">
                      {t("arr.noInstances", {
                        defaultValue: "No instances configured yet.",
                      })}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {arrInstances.map((inst, idx) => (
                        <div
                          key={inst.id || idx}
                          className="p-4 bg-theme-hover border border-theme rounded-lg"
                        >
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-1 text-xs rounded bg-theme-hover border border-theme text-theme-text">
                                {inst.type?.toUpperCase()}
                              </span>
                              <span className="text-sm text-theme-text font-medium">
                                {inst.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  moveInstance(setArrInstances, idx, -1)
                                }
                                disabled={idx === 0}
                                className="p-1 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Move up"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  moveInstance(setArrInstances, idx, 1)
                                }
                                disabled={idx === arrInstances.length - 1}
                                className="p-1 text-theme-muted hover:text-theme-primary hover:bg-theme-hover rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Move down"
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeArrInstance(idx)}
                                className="text-red-400 hover:text-red-300 transition-colors p-1"
                                title={t("arr.remove", {
                                  defaultValue: "Remove",
                                })}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-theme-text mb-2">
                                {t("arr.instanceName", {
                                  defaultValue: "Instance Name",
                                })}
                              </label>
                              <input
                                type="text"
                                value={inst.name || ""}
                                onChange={(e) =>
                                  updateArrInstanceField(
                                    idx,
                                    "name",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="Sonarr 4K"
                              />
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-theme-text mb-2">
                                {t("arr.instanceType", {
                                  defaultValue: "Type",
                                })}
                              </label>
                              <select
                                value={inst.type || "sonarr"}
                                onChange={(e) =>
                                  updateArrInstanceField(
                                    idx,
                                    "type",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              >
                                <option value="sonarr">Sonarr</option>
                                <option value="radarr">Radarr</option>
                              </select>
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-sm font-medium text-theme-text mb-2">
                                {t("arr.instanceUrl", {
                                  defaultValue: "Base URL",
                                })}
                              </label>
                              <input
                                type="url"
                                value={inst.url || ""}
                                onChange={(e) =>
                                  updateArrInstanceField(
                                    idx,
                                    "url",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="http://localhost:8989"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-sm font-medium text-theme-text mb-2">
                                {t("arr.accessUrl", {
                                  defaultValue: "Access URL",
                                })}
                              </label>
                              <input
                                type="url"
                                value={inst.access_url || ""}
                                onChange={(e) =>
                                  updateArrInstanceField(
                                    idx,
                                    "access_url",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                placeholder="https://radarr.example.com"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-sm font-medium text-theme-text mb-2">
                                {t("arr.instanceApiKey", {
                                  defaultValue: "API Key",
                                })}
                              </label>
                              <div className="relative">
                                <input
                                  type={
                                    showArrKeys[inst.id] ? "text" : "password"
                                  }
                                  value={inst.api_key || ""}
                                  onChange={(e) =>
                                    updateArrInstanceField(
                                      idx,
                                      "api_key",
                                      e.target.value,
                                    )
                                  }
                                  className="w-full px-4 py-2 pr-10 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                                  placeholder="XXXXXXXXXXXXXXXXXXXX"
                                />
                                <button
                                  type="button"
                                  onClick={() => toggleShowInstanceKey(inst.id)}
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-primary transition-colors"
                                >
                                  {showArrKeys[inst.id] ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                              <div className="flex gap-3 mt-3">
                                <button
                                  type="button"
                                  onClick={() => testArrInstance(inst)}
                                  disabled={
                                    arrTestStatus[inst.id] === "loading" ||
                                    !inst.url ||
                                    !inst.api_key
                                  }
                                  className={`flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                                    arrTestStatus[inst.id] === "ok"
                                      ? "!bg-emerald-500/15 hover:!bg-emerald-500/25 !text-emerald-400 !border-emerald-500/30"
                                      : arrTestStatus[inst.id] === "fail"
                                        ? "!bg-red-500/15 hover:!bg-red-500/25 !text-red-400 !border-red-500/30"
                                        : ""
                                  }`}
                                >
                                  {arrTestStatus[inst.id] === "loading" ? (
                                    <span className="flex items-center justify-center gap-2">
                                      <svg
                                        className="animate-spin h-4 w-4"
                                        xmlns="http://www.w3.org/2000/svg"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                      >
                                        <circle
                                          className="opacity-25"
                                          cx="12"
                                          cy="12"
                                          r="10"
                                          stroke="currentColor"
                                          strokeWidth="4"
                                        ></circle>
                                        <path
                                          className="opacity-75"
                                          fill="currentColor"
                                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                      </svg>
                                      {t("arr.testing", {
                                        defaultValue: "Testing...",
                                      })}
                                    </span>
                                  ) : arrTestStatus[inst.id] === "ok" ? (
                                    <span className="flex items-center justify-center gap-2">
                                      <CheckCircle size={16} />
                                      {t("arr.connectionOk", {
                                        defaultValue: "Connected",
                                      })}
                                    </span>
                                  ) : (
                                    t("arr.testConnection", {
                                      defaultValue: "Test Connection",
                                    })
                                  )}
                                </button>
                              </div>
                              {arrTestStatus[inst.id] === "fail" && (
                                <div className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-lg p-3 mt-3">
                                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                                  <p>
                                    Cannot connect to {inst.name}. Check the URL
                                    and API key are correct.
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add new instance */}
                  <div className="pt-2">
                    {showAddArr || arrInstances.length === 0 ? (
                      <div
                        ref={addArrRef}
                        className="p-4 bg-theme-hover border border-theme rounded-lg space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              {t("arr.instanceName", {
                                defaultValue: "Instance Name",
                              })}
                            </label>
                            <input
                              type="text"
                              value={newArrName}
                              onChange={(e) => setNewArrName(e.target.value)}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="Radarr 4K"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              {t("arr.instanceType", { defaultValue: "Type" })}
                            </label>
                            <select
                              value={newArrType}
                              onChange={(e) => setNewArrType(e.target.value)}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                            >
                              <option value="sonarr">Sonarr</option>
                              <option value="radarr">Radarr</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              {t("arr.instanceUrl", {
                                defaultValue: "Base URL",
                              })}
                            </label>
                            <input
                              type="url"
                              value={newArrUrl}
                              onChange={(e) => setNewArrUrl(e.target.value)}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="http://localhost:7878"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              {t("arr.accessUrl", {
                                defaultValue: "Access URL",
                              })}
                            </label>
                            <input
                              type="url"
                              value={newArrAccessUrl}
                              onChange={(e) =>
                                setNewArrAccessUrl(e.target.value)
                              }
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="https://radarr.example.com"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-sm font-medium text-theme-text mb-2">
                              {t("arr.instanceApiKey", {
                                defaultValue: "API Key",
                              })}
                            </label>
                            <input
                              type="text"
                              value={newArrApiKey}
                              onChange={(e) => setNewArrApiKey(e.target.value)}
                              className="w-full px-4 py-2 bg-theme-hover backdrop-blur-sm border border-theme hover:border-theme-primary rounded-lg text-theme-text focus:ring-2 focus:ring-theme-primary focus:border-theme-primary transition-all"
                              placeholder="XXXXXXXXXXXXXXXXXXXX"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={addArrInstance}
                            className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm flex-1 sm:flex-initial"
                          >
                            <Plus className="w-4 h-4 text-theme-primary" />
                            {t("arr.add", { defaultValue: "Add" })}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddArr(false)}
                            className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm flex-1 sm:flex-initial"
                          >
                            {t("arr.cancel", { defaultValue: "Cancel" })}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Unsaved changes dialog — tab switch & navigation */}
      <ConfirmDialog
        isOpen={showUnsavedDialog}
        onClose={() => {
          setShowUnsavedDialog(false);
          setPendingTab(null);
          setPendingNavUrl(null);
        }}
        onConfirm={() => {
          setPendingChanges(false);
          if (pendingNavUrl) {
            const url = pendingNavUrl;
            setPendingNavUrl(null);
            setShowUnsavedDialog(false);
            // Use the original pushState to navigate
            if (url === "__back__") {
              window.history.back();
            } else if (originalPushStateRef.current) {
              originalPushStateRef.current.call(window.history, null, "", url);
              window.dispatchEvent(new PopStateEvent("popstate"));
            }
          } else if (pendingTab) {
            setActiveTab(pendingTab);
            setPendingTab(null);
          }
        }}
        title="Unsaved Changes"
        message="You have unsaved changes. If you leave now, your changes will be lost. Do you want to continue?"
        confirmText="Discard Changes"
        cancelText="Stay"
        variant="warning"
      />
    </div>
  );
}
