import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Film,
  HardDrive,
  Loader2,
  Palette,
  RefreshCw,
  Send,
  Server,
  Shield,
  Tv,
  Upload,
  Webhook,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import { useToast } from "@/context/ToastContext";
import { api } from "@/services/api";

const fmtDate = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const shortDate = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
const weekday = (d) =>
  new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });

// Sizes arrive in GB
function fmtGb(gb) {
  if (gb == null) return "—";
  if (gb >= 1024) return `${(gb / 1024).toFixed(2)} TB`;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${Math.round(gb * 1024)} MB`;
}

const dash = (v) => (v === null || v === undefined ? "—" : v);

const ERROR_MODULES = [
  { id: "services", icon: Server, label: ["dailyStats.errorServices", "Servers"] },
  { id: "vpn", icon: Shield, label: ["dailyStats.errorVpn", "VPN"] },
  { id: "nfs", icon: HardDrive, label: ["dailyStats.errorNfs", "NFS"] },
  {
    id: "posterizarr",
    icon: Palette,
    label: ["dailyStats.errorPosterizarr", "Posterizarr"],
  },
];

function Section({ icon: Icon, title, right, children, className = "" }) {
  return (
    <section
      className={`adm-panel bg-theme-card border border-theme rounded-xl ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mx-4 mt-3.5 pb-2.5 border-b border-theme">
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-[18px] h-[18px] shrink-0 text-theme-primary" />
          <h3 className="text-[15px] font-semibold text-theme-text truncate">
            {title}
          </h3>
        </div>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function totalErrors(report) {
  return ERROR_MODULES.reduce(
    (sum, m) => sum + (report.errors?.[m.id]?.count || 0),
    0,
  );
}

function ErrorsSection({ report, t }) {
  const shown = ERROR_MODULES.filter(
    (m) =>
      report.modules?.[m.id] || (report.errors?.[m.id]?.count || 0) > 0,
  );
  const total = totalErrors(report);

  return (
    <Section
      icon={AlertTriangle}
      title={t("dailyStats.errorsTitle", "Errors")}
      right={
        <span
          className={`adm-num text-xs px-2 py-0.5 rounded-full border ${
            total > 0
              ? "text-red-400 border-red-500/40 bg-red-500/10"
              : "text-emerald-400 border-emerald-500/40 bg-emerald-500/10"
          }`}
        >
          {total}
        </span>
      }
    >
      {total === 0 ? (
        <div className="flex items-center gap-2 text-sm text-emerald-400">
          <CheckCircle2 className="w-4 h-4" />
          {t("dailyStats.noErrors", "No errors")}
        </div>
      ) : (
        <div className="space-y-4">
          {shown.map(({ id, icon: Icon, label }) => {
            const entry = report.errors?.[id] || { count: 0, groups: [] };
            return (
              <div key={id}>
                <div className="flex items-center gap-2 mb-2">
                  <Icon className="w-4 h-4 text-theme-text-muted" />
                  <span className="text-sm font-semibold text-theme-text">
                    {t(label[0], label[1])}
                  </span>
                  <span
                    className={`adm-num text-[11px] px-1.5 py-0.5 rounded-full ${
                      entry.count > 0
                        ? "bg-red-500/15 text-red-400"
                        : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    {entry.count}
                  </span>
                </div>
                {entry.groups.length === 0 ? (
                  entry.count === 0 && (
                    <p className="text-xs text-theme-text-muted pl-6">
                      {t("dailyStats.noErrors", "No errors")}
                    </p>
                  )
                ) : (
                  <ul className="space-y-1.5 pl-6">
                    {entry.groups.map((g) => (
                      <li
                        key={`${g.name}|${g.info}`}
                        className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg bg-theme-hover/40 border border-theme px-3 py-2"
                      >
                        <span className="text-sm font-medium text-theme-text">
                          {g.name}
                        </span>
                        {g.info && (
                          <span className="text-xs text-theme-text-muted">
                            {g.info}
                          </span>
                        )}
                        {g.count > 1 && (
                          <span className="adm-num text-[11px] text-red-400">
                            ×{g.count}
                          </span>
                        )}
                        <span className="adm-num text-[11px] text-theme-text-muted ml-auto">
                          {g.times.slice(0, 8).join(" · ")}
                          {g.times.length > 8 ? " …" : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

function UnionfsSection({ report, t }) {
  if (!report.unionfs?.length) return null;
  return (
    <Section icon={Database} title={t("dailyStats.unionfsTitle", "UnionFS")}>
      <div className="space-y-4">
        {report.unionfs.map((m) => {
          const color =
            m.used_percent >= 95
              ? "bg-red-500"
              : m.used_percent >= 85
                ? "bg-amber-500"
                : "bg-emerald-500";
          return (
            <div key={m.name}>
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <span className="text-sm font-medium text-theme-text truncate">
                  {m.name}
                </span>
                <span className="adm-num text-xs text-theme-text-muted whitespace-nowrap">
                  {fmtGb(m.free_gb)} {t("dailyStats.free", "free")} ·{" "}
                  {fmtGb(m.total_gb)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-theme-hover overflow-hidden">
                <div
                  className={`h-full rounded-full ${color}`}
                  style={{ width: `${Math.min(100, m.used_percent)}%` }}
                />
              </div>
              <div className="adm-num text-[11px] text-theme-text-muted mt-1">
                {m.used_percent.toFixed(1)}% {t("dailyStats.used", "used")}
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function ServicesSection({ report, t }) {
  const s = report.services;
  if (!s || !s.total) return null;
  const cells = [
    ["online", s.online, "text-emerald-400", t("dailyStats.online", "Online")],
    ["problem", s.problem, "text-amber-400", t("dailyStats.problem", "Problem")],
    ["offline", s.offline, "text-red-400", t("dailyStats.offline", "Offline")],
  ];
  return (
    <Section icon={Activity} title={t("dailyStats.servicesTitle", "Servers now")}>
      <div className="grid grid-cols-3 gap-2">
        {cells.map(([id, value, color, label]) => (
          <div
            key={id}
            className="rounded-lg border border-theme bg-theme-hover/40 px-3 py-2 text-center"
          >
            <div className={`adm-num text-2xl font-semibold ${color}`}>
              {value}
            </div>
            <div className="text-[10px] uppercase tracking-wide text-theme-text-muted">
              {label}
            </div>
          </div>
        ))}
      </div>
      {s.avg_ms != null && (
        <div className="flex items-center justify-between text-sm mt-3">
          <span className="text-theme-text-muted">
            {t("dailyStats.avgResponse", "Avg response today")}
          </span>
          <span className="adm-num text-theme-text">{s.avg_ms} ms</span>
        </div>
      )}
      {s.not_online?.length > 0 && (
        <div className="mt-3">
          <div className="text-[11px] uppercase tracking-wide text-theme-text-muted mb-1.5">
            {t("dailyStats.notOnline", "Not online")}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {s.not_online.map((name) => (
              <span
                key={name}
                className="text-xs px-2 py-0.5 rounded-md border border-theme bg-theme-hover/40 text-theme-text"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}

function ScheduleSection({ schedule, t }) {
  if (!schedule) return null;
  return (
    <Section icon={Clock} title={t("dailyStats.scheduleTitle", "Telegram report")}>
      <div className="space-y-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-theme-text-muted">
            {t("dailyStats.scheduleAt", "Sent daily at")}
          </span>
          <span className="adm-num text-theme-text">
            {schedule.time} · {schedule.timezone}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-theme-text-muted">
            {t("dailyStats.lastSent", "Last report")}
          </span>
          <span className="adm-num text-theme-text">
            {schedule.last_sent
              ? fmtDate(schedule.last_sent)
              : t("dailyStats.never", "not yet")}
          </span>
        </div>
        {!schedule.has_target && (
          <p className="text-xs text-amber-400 pt-1">
            {t(
              "dailyStats.noTarget",
              "No Telegram target is set for the Daily Stats event.",
            )}{" "}
            <Link to="/settings" className="underline hover:text-theme-primary">
              {t("dailyStats.setupTelegram", "Settings → Notifications")}
            </Link>
          </p>
        )}
      </div>
    </Section>
  );
}

// Hand-rolled bar chart: VOD and live TV peak per day
function PeaksChart({ days, t }) {
  const [box, setBox] = useState(null);
  const [width0, setWidth0] = useState(0);
  useEffect(() => {
    if (!box) return undefined;
    const observer = new ResizeObserver(([entry]) =>
      setWidth0(entry.contentRect.width),
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const height = 190;
  const pad = { top: 22, right: 12, bottom: 34, left: 34 };
  // Use the available width; below ~44 px per day the chart scrolls sideways instead
  const slot = Math.max(44, Math.min(150, (width0 - pad.left - pad.right) / Math.max(1, days.length)));
  const innerW = days.length * slot;
  const width = innerW + pad.left + pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...days.flatMap((d) => [d.vod, d.live]));
  const barW = Math.min(26, slot * 0.32);
  const y = (v) => pad.top + innerH - (v / max) * innerH;

  return (
    <div className="overflow-x-auto" ref={setBox}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width, height }}
        role="img"
        aria-label={t("dailyStats.chartTitle", "Peak streams")}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={pad.top + innerH - f * innerH}
              y2={pad.top + innerH - f * innerH}
              stroke="var(--theme-border)"
              strokeDasharray={f === 0 ? "0" : "3 4"}
              strokeWidth="1"
            />
            <text
              x={pad.left - 6}
              y={pad.top + innerH - f * innerH + 3}
              textAnchor="end"
              fontSize="10"
              fill="var(--theme-text-muted)"
            >
              {Math.round(max * f)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const cx = pad.left + i * slot + slot / 2;
          return (
            <g key={d.date}>
              {[
                { v: d.vod, x: cx - barW - 1, c: "#22d3ee" },
                { v: d.live, x: cx + 1, c: "#a78bfa" },
              ].map(({ v, x, c }) => (
                <g key={c}>
                  <rect
                    x={x}
                    y={y(v)}
                    width={barW}
                    height={Math.max(0, pad.top + innerH - y(v))}
                    rx="3"
                    fill={c}
                    opacity={d.selected ? 1 : 0.75}
                  />
                  {v > 0 && (
                    <text
                      x={x + barW / 2}
                      y={y(v) - 4}
                      textAnchor="middle"
                      fontSize="9"
                      fill="var(--theme-text-muted)"
                    >
                      {v}
                    </text>
                  )}
                </g>
              ))}
              <text
                x={cx}
                y={height - 18}
                textAnchor="middle"
                fontSize="10"
                fill={d.selected ? "var(--theme-primary)" : "var(--theme-text-muted)"}
                fontWeight={d.selected ? 700 : 400}
              >
                {shortDate(d.date)}
              </text>
              <text
                x={cx}
                y={height - 6}
                textAnchor="middle"
                fontSize="9"
                fill="var(--theme-text-muted)"
              >
                {weekday(d.date)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex items-center gap-4 text-[11px] text-theme-text-muted mt-1 pl-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" />
          {t("dailyStats.vod", "VOD peak")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-violet-400" />
          {t("dailyStats.liveTv", "Live TV peak")}
        </span>
      </div>
    </div>
  );
}

function HistoryTable({ rows, selected, onSelect, t }) {
  const cols = [
    ["dailyStats.table.date", "Date"],
    ["dailyStats.liveTv", "Live TV"],
    ["dailyStats.vod", "VOD"],
    ["dailyStats.table.errors", "Errors"],
    ["dailyStats.table.created", "Posterizarr"],
    ["dailyStats.table.traffic", "Traffic ↑ / ↓"],
    ["dailyStats.uploads", "Uploads"],
    ["dailyStats.autoscans", "Autoscans"],
    ["dailyStats.table.imported", "Imported (M / E)"],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left">
            {cols.map(([key, fallback]) => (
              <th key={key} className="px-3 py-2 whitespace-nowrap">
                {t(key, fallback)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, report, label }) => {
            const errs = totalErrors(report);
            return (
              <tr
                key={key}
                onClick={() => onSelect(key)}
                className={`cursor-pointer border-t border-theme transition-colors ${
                  selected === key ? "bg-theme-primary/10" : "hover:bg-theme-hover/50"
                }`}
              >
                <td className="px-3 py-2 whitespace-nowrap text-theme-text">
                  <span className="font-medium">{label}</span>
                  {report.partial && (
                    <span
                      className="ml-2 text-[10px] text-theme-text-muted"
                      title={t(
                        "dailyStats.partial",
                        "Partial data: this day has no stored report",
                      )}
                    >
                      *
                    </span>
                  )}
                </td>
                <td className="adm-num px-3 py-2">{report.streams?.live_peak ?? "—"}</td>
                <td className="adm-num px-3 py-2">{report.streams?.vod_peak ?? "—"}</td>
                <td
                  className={`adm-num px-3 py-2 ${
                    errs > 0 ? "text-red-400" : "text-emerald-400"
                  }`}
                >
                  {errs}
                </td>
                <td className="adm-num px-3 py-2 whitespace-nowrap">
                  {report.posterizarr_created}
                </td>
                <td className="adm-num px-3 py-2 whitespace-nowrap">
                  {report.traffic
                    ? `${fmtGb(report.traffic.up_gb)} / ${fmtGb(report.traffic.down_gb)}`
                    : "—"}
                </td>
                <td className="adm-num px-3 py-2">{dash(report.uploads)}</td>
                <td className="adm-num px-3 py-2">{dash(report.autoscans)}</td>
                <td className="adm-num px-3 py-2 whitespace-nowrap">
                  {report.downloads
                    ? `${report.downloads.movies} / ${report.downloads.episodes}`
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function DailyStats() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState("today");
  const [sending, setSending] = useState(false);

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["daily-stats"],
    queryFn: () => api.get("/daily-stats?days=14"),
    staleTime: 30000,
    refetchInterval: 60000,
    placeholderData: (previous) => previous,
  });

  const rows = useMemo(() => {
    if (!data) return [];
    return [
      {
        key: "today",
        report: data.today,
        label: `${t("dailyStats.today", "Today")} · ${shortDate(data.today.date)}`,
      },
      ...data.history.map((report) => ({
        key: report.date,
        report,
        label: `${weekday(report.date)} ${shortDate(report.date)}`,
      })),
    ];
  }, [data, t]);

  const current = rows.find((r) => r.key === selected) || rows[0];
  const report = current?.report;

  const chartDays = useMemo(
    () =>
      [...rows].reverse().map((r) => ({
        date: r.report.date,
        vod: r.report.streams?.vod_peak || 0,
        live: r.report.streams?.live_peak || 0,
        selected: r.key === current?.key,
      })),
    [rows, current],
  );

  const handleSend = async () => {
    setSending(true);
    try {
      await api.post("/daily-stats/send");
      toast.success(t("dailyStats.sendDone", "Report sent to Telegram"));
    } catch (error) {
      toast.error(
        error?.message || t("dailyStats.sendFailed", "Sending the report failed"),
      );
    } finally {
      setSending(false);
    }
  };

  const handleRefresh = () =>
    queryClient.fetchQuery({
      queryKey: ["daily-stats"],
      queryFn: () => api.get("/daily-stats?days=14&refresh=true"),
      staleTime: 0,
    });

  const isToday = current?.key === "today";
  const showCard = (module) => report.partial || report.modules?.[module];
  const total = report ? totalErrors(report) : 0;

  return (
    <div className="px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6 min-w-0">
      <PageHeader
        icon={CalendarDays}
        title={t("dailyStats.title", "Daily Stats")}
        actions={
          <>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isFetching}
              className="flex items-center justify-center p-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg transition-all disabled:opacity-50"
              title={t("dailyStats.refresh", "Refresh")}
              aria-label={t("dailyStats.refresh", "Refresh")}
            >
              <RefreshCw
                size={18}
                className={`text-theme-primary ${isFetching ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || !data?.schedule?.has_target}
              className="flex items-center gap-2 px-3 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              title={
                data?.schedule?.has_target
                  ? t("dailyStats.sendNowHint", "Send today's report to Telegram now")
                  : t(
                      "dailyStats.noTarget",
                      "No Telegram target is set for the Daily Stats event.",
                    )
              }
            >
              {sending ? (
                <Loader2 size={16} className="animate-spin text-theme-primary" />
              ) : (
                <Send size={16} className="text-theme-primary" />
              )}
              <span className="hidden sm:inline">
                {t("dailyStats.sendNow", "Send to Telegram")}
              </span>
            </button>
          </>
        }
      />

      {isLoading && (
        <div className="flex items-center justify-center py-20 text-theme-text-muted">
          <Loader2 className="w-6 h-6 animate-spin text-theme-primary" />
        </div>
      )}

      {isError && !data && (
        <div className="adm-panel bg-theme-card border border-theme rounded-xl p-6 text-center text-theme-text-muted">
          {t("dailyStats.loadFailed", "The daily stats could not be loaded.")}
        </div>
      )}

      {report && (
        <>
          <div className="flex flex-wrap gap-2">
            {rows.map(({ key, label, report: r }) => (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                  current.key === key
                    ? "bg-theme-primary/15 border-theme-primary/40 text-theme-primary"
                    : "bg-theme-card border-theme text-theme-text-muted hover:border-theme-primary/50"
                }`}
              >
                {label}
                {totalErrors(r) > 0 && (
                  <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-red-500 align-middle" />
                )}
              </button>
            ))}
          </div>

          {!isToday && (
            <p className="text-xs text-theme-text-muted -mt-2">
              {fmtDate(report.date)}
              {report.partial &&
                ` · ${t(
                  "dailyStats.partial",
                  "Partial data: this day has no stored report",
                )}`}
            </p>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {(report.partial || report.modules?.streams) && (
              <StatCard
                label={t("dailyStats.liveTv", "Live TV peak")}
                value={report.streams.live_peak}
                icon={Tv}
                color="purple-400"
              />
            )}
            {(report.partial || report.modules?.streams) && (
              <StatCard
                label={t("dailyStats.vod", "VOD peak")}
                value={report.streams.vod_peak}
                icon={Film}
                color="cyan-400"
              />
            )}
            <StatCard
              label={t("dailyStats.errors", "Errors")}
              value={total}
              icon={AlertTriangle}
              color={total > 0 ? "red-500" : "emerald-500"}
            />
            {report.traffic && (
              <StatCard
                label={t("dailyStats.traffic", "Traffic ↑ / ↓")}
                value={`${fmtGb(report.traffic.up_gb)} / ${fmtGb(report.traffic.down_gb)}`}
                icon={ArrowUpDown}
                color="blue-500"
                valueClass="text-base sm:text-lg"
              />
            )}
            {report.uploads !== null && report.uploads !== undefined && (
              <StatCard
                label={t("dailyStats.uploads", "Uploads")}
                value={report.uploads}
                icon={Upload}
                color="green-500"
              />
            )}
            {report.autoscans !== null && report.autoscans !== undefined && (
              <StatCard
                label={t("dailyStats.autoscans", "Autoscans")}
                value={report.autoscans}
                icon={Webhook}
                color="amber-500"
              />
            )}
            {report.downloads && (
              <StatCard
                label={t("dailyStats.movies", "Movies imported")}
                value={report.downloads.movies}
                icon={Download}
                color="orange-500"
              />
            )}
            {report.downloads && (
              <StatCard
                label={t("dailyStats.episodes", "Episodes imported")}
                value={report.downloads.episodes}
                icon={Download}
                color="pink-500"
              />
            )}
            {showCard("posterizarr") && (
              <StatCard
                label={t("dailyStats.posterizarrCreated", "Posterizarr created")}
                value={report.posterizarr_created}
                icon={Palette}
                color="indigo-400"
              />
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2 space-y-4">
              <ErrorsSection report={report} t={t} />
              <UnionfsSection report={report} t={t} />
            </div>
            <div className="space-y-4">
              {isToday && <ServicesSection report={report} t={t} />}
              <ScheduleSection schedule={data.schedule} t={t} />
            </div>
          </div>

          <Section
            icon={BarChart3}
            title={t("dailyStats.historyTitle", "Last days")}
          >
            {rows.length < 2 ? (
              <p className="text-sm text-theme-text-muted">
                {t(
                  "dailyStats.noHistory",
                  "No finished days yet. The first report is stored at {{time}}.",
                  { time: data.schedule?.time },
                )}
              </p>
            ) : (
              <div className="space-y-5">
                <PeaksChart days={chartDays} t={t} />
                <HistoryTable
                  rows={rows}
                  selected={current.key}
                  onSelect={setSelected}
                  t={t}
                />
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
