import { useState, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../context/ToastContext";
import { useItemsPerPage } from "../utils/usePersistedState";
import {
  Video,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Search,
  Server,
  Activity,
  Tv,
  Film,
  Clapperboard,
  Users,
} from "lucide-react";
import { api } from "@/services/api";
import {
  fetchVodConnections,
  getVodPeakStats,
  resetVodPeak,
} from "@/services/vodPanelService";
import { Link } from "react-router-dom";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";

const formatDuration = (seconds) => {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0)
    return "—";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

const getDurationSeconds = (connection) => {
  if (typeof connection.duration_seconds === "number")
    return connection.duration_seconds;
  if (typeof connection.started_at === "number")
    return Math.max(0, Math.floor(Date.now() / 1000 - connection.started_at));
  return null;
};

const TYPE_BADGES = {
  live: {
    key: "live",
    fallback: "Live",
    className: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  },
  movie: {
    key: "movie",
    fallback: "Movie",
    className: "bg-green-500/10 text-green-400 border-green-500/30",
  },
  series: {
    key: "series",
    fallback: "Series",
    className: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
  },
};

const StreamTypeBadge = ({ type, t }) => {
  const badge = TYPE_BADGES[type];
  if (!badge) return null;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${badge.className}`}
    >
      {t(`vodStreams.type.${badge.key}`, badge.fallback)}
    </span>
  );
};

const LoadingItem = () => (
  <div className="bg-theme-card border border-theme rounded-lg p-4">
    <div className="space-y-3 animate-pulse">
      <div className="flex items-start justify-between">
        <div className="space-y-2 flex-1">
          <div className="h-5 bg-theme-hover rounded w-2/3" />
          <div className="h-4 bg-theme-hover rounded w-1/2" />
        </div>
        <div className="h-6 w-24 bg-theme-hover rounded-full" />
      </div>
      <div className="h-2 bg-theme-hover rounded-full" />
    </div>
  </div>
);

const Pagination = ({
  currentPage,
  totalPages,
  onPageChange,
  startIndex,
  endIndex,
  totalItems,
  itemsPerPage,
  onItemsPerPageChange,
  t,
}) => {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-theme-card border border-theme rounded-xl p-5 shadow-sm">
      <div className="flex items-center gap-4">
        <div className="text-sm font-medium text-theme-text-muted">
          {t("vodStreams.pagination.showing")}{" "}
          <span className="text-theme-text font-semibold">
            {startIndex + 1}
          </span>{" "}
          {t("vodStreams.pagination.to")}{" "}
          <span className="text-theme-text font-semibold">
            {Math.min(endIndex, totalItems)}
          </span>{" "}
          {t("vodStreams.pagination.of")}{" "}
          <span className="text-theme-text font-semibold">{totalItems}</span>{" "}
          {t("vodStreams.pagination.streams", "streams")}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-theme-text-muted">
            {t("vodStreams.pagination.itemsPerPage", "Items per page:")}
          </span>
          <select
            value={itemsPerPage}
            onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
            className="px-3 py-1.5 bg-theme-card border border-theme rounded-lg text-sm text-theme-text hover:border-theme-primary focus:outline-none focus:border-theme-primary transition-colors"
          >
            <option value="10">10</option>
            <option value="25">25</option>
            <option value="50">50</option>
            <option value="100">100</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="p-2.5 bg-theme hover:bg-theme border border-theme hover:border-theme-primary rounded-lg text-theme-text hover:text-white disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-theme-hover disabled:hover:text-theme-text transition-all shadow-sm hover:shadow active:scale-95"
          title={t("vodStreams.pagination.previous")}
        >
          <ChevronLeft size={20} />
        </button>

        <div className="flex items-center gap-1.5">
          {[...Array(totalPages)].map((_, index) => {
            const page = index + 1;
            // Show first page, last page, current page, and pages around current
            if (
              page === 1 ||
              page === totalPages ||
              (page >= currentPage - 1 && page <= currentPage + 1)
            ) {
              return (
                <button
                  key={page}
                  onClick={() => onPageChange(page)}
                  className={`min-w-[40px] px-3 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm active:scale-95 ${
                    currentPage === page
                      ? "bg-theme border border-theme-primary text-white shadow-md scale-105"
                      : "bg-theme-hover hover:bg-theme border border-theme text-theme-text hover:text-theme-primary hover:border-theme-primary"
                  }`}
                >
                  {page}
                </button>
              );
            } else if (page === currentPage - 2 || page === currentPage + 2) {
              return (
                <span key={page} className="text-theme-text-muted px-2">
                  •••
                </span>
              );
            }
            return null;
          })}
        </div>

        <button
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="p-2.5 bg-theme-hover hover:bg-theme border border-theme hover:border-theme-primary rounded-lg text-theme-text hover:text-white disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-theme-hover disabled:hover:text-theme-text transition-all shadow-sm hover:shadow active:scale-95"
          title={t("vodStreams.pagination.next")}
        >
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  );
};

const FILTERS = ["all", "live", "movie", "series"];

export default function VODStreams() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data: settingsData, isLoading: settingsLoading } = useQuery({
    queryKey: ["settings-vod-panel"],
    queryFn: () => api.get("/settings"),
    staleTime: 60000,
  });
  const vodPanel = settingsData?.vod_panel;
  const panelConfigured = Boolean(
    vodPanel?.url && vodPanel?.access_code && vodPanel?.api_key,
  );

  const {
    data: connectionsData,
    isLoading: loading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["vodConnections"],
    queryFn: () => fetchVodConnections(),
    refetchInterval: 5000,
    staleTime: 3000,
    placeholderData: (previousData) => previousData,
    enabled: panelConfigured,
  });

  const { data: peakData } = useQuery({
    queryKey: ["vodPeak"],
    queryFn: () => getVodPeakStats(),
    refetchInterval: 30000,
    enabled: panelConfigured,
  });
  const peakConcurrent = peakData?.peak_concurrent ?? 0;

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useItemsPerPage("vodStreams");

  const connections = useMemo(
    () => connectionsData?.connections ?? [],
    [connectionsData],
  );

  const counts = useMemo(
    () => ({
      all: connections.length,
      live: connections.filter((c) => c.stream_type === "live").length,
      movie: connections.filter((c) => c.stream_type === "movie").length,
      series: connections.filter((c) => c.stream_type === "series").length,
    }),
    [connections],
  );

  const uniqueUsers = useMemo(
    () => new Set(connections.map((c) => c.user).filter(Boolean)).size,
    [connections],
  );

  const filteredConnections = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return connections
      .filter((c) => {
        if (activeFilter !== "all" && c.stream_type !== activeFilter)
          return false;
        if (!query) return true;
        return [c.user, c.title, c.ip, c.country, c.server].some((value) =>
          (value || "").toString().toLowerCase().includes(query),
        );
      })
      .sort(
        (a, b) => (getDurationSeconds(b) ?? -1) - (getDurationSeconds(a) ?? -1),
      );
  }, [connections, searchQuery, activeFilter]);

  const totalItems = filteredConnections.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = currentPage * itemsPerPage;
  const currentItems = filteredConnections.slice(startIndex, endIndex);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeFilter, itemsPerPage]);

  const handleRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refetch();
      toast.success("Refreshed successfully!");
    } finally {
      setManualRefreshing(false);
    }
  };

  const handleResetPeak = async () => {
    try {
      await resetVodPeak();
      queryClient.invalidateQueries({ queryKey: ["vodPeak"] });
    } catch (err) {
      console.error("Error resetting peak:", err);
    }
  };

  const handlePageChange = (pageNumber) => {
    setCurrentPage(pageNumber);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filterLabels = {
    all: t("vodStreams.filter.all", "All"),
    live: t("vodStreams.filter.live", "Live TV"),
    movie: t("vodStreams.filter.movie", "Movies"),
    series: t("vodStreams.filter.series", "Series"),
  };

  if (settingsLoading) {
    return (
      <div className="px-3 sm:px-4 py-4 sm:py-6">
        <LoadingItem />
      </div>
    );
  }

  if (!panelConfigured || connectionsData?.notConfigured) {
    return (
      <div className="px-3 sm:px-4 py-4 sm:py-6 space-y-6">
        <Link
          to="/settings?tab=plex_sync"
          className="block p-4 rounded-xl border shadow-lg bg-yellow-500/10 border-yellow-500/30 hover:bg-yellow-500/20 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg backdrop-blur-sm bg-yellow-500/10">
              <Server className="w-5 h-5 text-yellow-500" />
            </div>
            <div>
              <p className="font-medium text-yellow-400">
                {t(
                  "vodStreams.noPanel.title",
                  "VOD panel is not configured",
                )}
              </p>
            </div>
          </div>
        </Link>
        <div className="bg-theme-card rounded-xl border border-theme shadow-lg p-12 text-center">
          <Server className="w-16 h-16 mx-auto text-theme-text-muted mb-4" />
          <h3 className="text-lg font-semibold text-theme-text mb-2">
            {t("vodStreams.noPanel.title", "VOD panel is not configured")}
          </h3>
          <p className="text-theme-text-muted max-w-md mx-auto">
            {t(
              "vodStreams.noPanel.description",
              "Enter the VOD panel URL, access code and API key in the settings to monitor live streams.",
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6">
      <PageHeader
        icon={Video}
        title={t("vodStreams.tabs.live", "Live")}
        actions={
          <>
            <div className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-theme-card border border-theme rounded-lg">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
              </span>
              <span className="text-xs sm:text-sm font-medium text-theme-text">
                {t("vodStreams.live")}
              </span>
            </div>
            <button
              onClick={handleRefresh}
              disabled={manualRefreshing}
              className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw
                size={16}
                className={`text-theme-primary transition-transform duration-500 ${
                  manualRefreshing ? "animate-spin" : ""
                }`}
              />
              <span className="text-xs sm:text-sm">
                {manualRefreshing
                  ? t("common.refreshing", "Refreshing")
                  : t("common.refresh")}
              </span>
            </button>
            <div className="relative w-full sm:w-64">
              <Search
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-theme-text-muted"
                size={18}
              />
              <input
                type="text"
                placeholder={t(
                  "vodStreams.searchPlaceholder",
                  "Search streams...",
                )}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-sm bg-theme-card border-2 border-theme rounded-lg text-theme-text placeholder-theme-text-muted transition-colors focus:outline-none focus:border-theme-primary"
              />
            </div>
          </>
        }
      />

      {/* Stats Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard
          onClick={() => setActiveFilter("all")}
          active={activeFilter === "all"}
          label={t("vodStreams.stats.total", "Total Streams")}
          value={counts.all}
          icon={Server}
          color="theme-primary"
          valueClass="text-theme-text"
        />
        <StatCard
          onClick={() => setActiveFilter("live")}
          active={activeFilter === "live"}
          label={t("vodStreams.stats.liveTv", "Live TV")}
          value={counts.live}
          icon={Tv}
          color="blue-500"
        />
        <StatCard
          onClick={() => setActiveFilter("movie")}
          active={activeFilter === "movie"}
          label={t("vodStreams.stats.movies", "Movies")}
          value={counts.movie}
          icon={Film}
          color="green-500"
        />
        <StatCard
          onClick={() => setActiveFilter("series")}
          active={activeFilter === "series"}
          label={t("vodStreams.stats.series", "Series")}
          value={counts.series}
          icon={Clapperboard}
          color="cyan-500"
        />
        <StatCard
          label={t("vodStreams.stats.uniqueUsers", "Unique Users")}
          value={uniqueUsers}
          icon={Users}
          color="orange-500"
        />
        <StatCard
          label={
            <>
              {t("vodStreams.stats.peakConcurrent")}
              <span
                role="button"
                tabIndex={0}
                onClick={handleResetPeak}
                className="ml-2 inline-flex items-center gap-1 cursor-pointer hover:text-purple-500 transition-colors"
                title={t("vodStreams.stats.resetPeak")}
              >
                <RefreshCw size={10} />
                {t("vodStreams.stats.resetPeak")}
              </span>
            </>
          }
          value={peakConcurrent}
          icon={Activity}
          color="purple-500"
        />
      </div>

      {/* Filter Tabs */}
      <div className="bg-theme-card border border-theme rounded-lg p-2 overflow-x-auto">
        <div className="flex gap-2 min-w-max">
          {FILTERS.map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
                activeFilter === filter
                  ? "bg-theme-primary text-black shadow-md"
                  : "bg-theme-hover/50 text-theme-text-muted hover:bg-theme-primary/20 hover:text-theme-primary"
              }`}
            >
              {filterLabels[filter]}
              <span
                className={`ml-2 text-xs ${
                  activeFilter === filter
                    ? "text-black/70"
                    : "text-theme-text-muted"
                }`}
              >
                ({counts[filter]})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Streams Table */}
      <div className="bg-theme-card border border-theme rounded-xl overflow-hidden">
        <div className="bg-theme-primary/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Video className="w-5 h-5 text-theme-primary" />
            <h3 className="text-lg font-semibold text-theme-text">
              {t("vodStreams.liveStreams.title", "Live Streams")}
            </h3>
            <span className="ml-2 px-2 py-0.5 bg-theme-primary/20 text-theme-primary text-xs font-medium rounded-full adm-num">
              {counts.all}
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-theme-primary">
                {[
                  ["user", "User", "text-left", ""],
                  ["stream", "Stream", "text-left", ""],
                  ["ip", "IP", "text-left", ""],
                  ["server", "Server", "text-left", ""],
                  ["format", "Format", "text-left", ""],
                  ["duration", "Duration", "text-right", ""],
                  ["userAgent", "User Agent", "text-left", "hidden lg:table-cell"],
                ].map(([key, fallback, align, visibility]) => (
                  <th
                    key={key}
                    className={`${align} ${visibility} py-3 px-4`}
                  >
                    <span className="text-xs font-semibold text-theme-primary uppercase tracking-wider">
                      {t(`vodStreams.table.${key}`, fallback)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-12 px-4">
                    <LoadingItem />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="7" className="py-12 px-4">
                    <div className="max-w-xl mx-auto bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
                      <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-3">
                        <AlertCircle size={28} className="text-red-400" />
                      </div>
                      <h3 className="text-lg font-bold text-red-400 mb-1">
                        {t("vodStreams.loadError", "Failed to load streams")}
                      </h3>
                      <p className="text-sm text-theme-text-muted break-words">
                        {error.message}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : !filteredConnections.length ? (
                <tr>
                  <td colSpan="7" className="py-12">
                    <div className="text-center">
                      {searchQuery ? (
                        <>
                          <div className="w-16 h-16 bg-theme-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Search size={32} className="text-theme-primary" />
                          </div>
                          <h3 className="text-xl font-bold text-theme-text mb-2">
                            {t("vodStreams.noMatching", "No matching streams")}
                          </h3>
                          <p className="text-theme-text-muted mb-6">
                            {`${t(
                              "vodStreams.noMatchingDescription",
                              "No streams found matching",
                            )} "${searchQuery}"`}
                          </p>
                          <button
                            onClick={() => setSearchQuery("")}
                            className="inline-flex items-center gap-2 px-6 py-3 bg-theme-primary hover:bg-theme-primary-hover text-white rounded-lg text-sm font-semibold transition-all"
                          >
                            {t("vodStreams.clearSearch", "Clear Search")}
                          </button>
                        </>
                      ) : activeFilter === "all" ? (
                        <>
                          <div className="w-16 h-16 bg-theme-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Server size={32} className="text-theme-primary" />
                          </div>
                          <h3 className="text-xl font-bold text-theme-text mb-2">
                            {t("vodStreams.noActiveStreams", "No Active Streams")}
                          </h3>
                          <p className="text-theme-text-muted">
                            {t(
                              "vodStreams.noActiveStreamsDescription",
                              "Nobody is watching on the VOD panel right now",
                            )}
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="w-16 h-16 bg-theme-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Video size={32} className="text-theme-primary" />
                          </div>
                          <h3 className="text-xl font-bold text-theme-text mb-2">
                            {t("vodStreams.noFilterStreams", "No {{type}} streams", {
                              type: filterLabels[activeFilter],
                            })}
                          </h3>
                          <p className="text-theme-text-muted">
                            {t(
                              "vodStreams.noFilterStreamsDescription",
                              "There are no active streams in this category at the moment",
                            )}
                          </p>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                currentItems.map((connection, index) => (
                  <tr
                    key={connection.id ?? `connection-${startIndex + index}`}
                    className="group border-b border-theme last:border-b-0 hover:bg-theme-primary-10 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <span className="text-sm font-medium text-theme-text truncate max-w-[180px] block">
                        {connection.user || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-1 min-w-0 max-w-xs">
                        <span
                          className="text-sm text-theme-text truncate"
                          title={connection.title || ""}
                        >
                          {connection.title || "—"}
                        </span>
                        <div>
                          <StreamTypeBadge type={connection.stream_type} t={t} />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm text-theme-text adm-num">
                          {connection.ip || "—"}
                        </span>
                        {(connection.country || connection.isp) && (
                          <span
                            className="text-xs text-theme-text-muted truncate max-w-[200px]"
                            title={[connection.country, connection.isp]
                              .filter(Boolean)
                              .join(" · ")}
                          >
                            {connection.country || connection.isp}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-sm text-theme-text-muted truncate max-w-[160px] block">
                        {connection.server || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-sm text-theme-text-muted uppercase">
                        {connection.container || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-sm text-theme-text adm-num whitespace-nowrap">
                        {formatDuration(getDurationSeconds(connection))}
                      </span>
                    </td>
                    <td className="hidden lg:table-cell py-3 px-4">
                      <span
                        className="text-xs text-theme-text-muted truncate max-w-[220px] block"
                        title={connection.user_agent || ""}
                      >
                        {connection.user_agent || "—"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {!loading && !error && totalItems > 0 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={handlePageChange}
          startIndex={startIndex}
          endIndex={endIndex}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={setItemsPerPage}
          t={t}
        />
      )}
    </div>
  );
}
