import {
  useMemo,
  useState,
  useEffect,
  useRef,
  createContext,
  useContext,
  useCallback,
} from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Shield,
  HardDrive,
  Database,
  Download,
  Upload,
  Image as ImageIcon,
  Scan,
  Server,
  Clapperboard,
  ArrowUp,
  ArrowDown,
  RefreshCcw,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  GripVertical,
  Pencil,
  Check,
  RotateCcw,
  Crown,
  Tv2,
  Eye,
  EyeOff,
} from "lucide-react";
import { api } from "@/services/api";
import { uploaderApi } from "@/services/uploaderApi";
import { arrActivityApi } from "@/services/arrActivityApi";
import { fetchVodConnections } from "@/services/vodPanelService";

/* -------------------------------------------------------------------------- */
/*  Shared chart helpers (custom SVG, project convention)                     */
/* -------------------------------------------------------------------------- */

// Determine if a date is weekend - handles both ISO format and German format "DD.MM."
function isWeekendDate(dateStr) {
  if (!dateStr) return false;
  try {
    // Try German format "DD.MM." first to avoid locale-dependent parsing.
    const match = String(dateStr).match(/^(\d{1,2})\.(\d{1,2})\./);
    if (match) {
      const day = parseInt(match[1], 10);
      const month = parseInt(match[2], 10);
      const d = new Date(new Date().getFullYear(), month - 1, day);
      if (!isNaN(d.getTime())) {
        const dayOfWeek = d.getDay();
        return dayOfWeek === 0 || dayOfWeek === 6;
      }
    }

    // Try strict ISO format (YYYY-MM-DD)
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) {
      const d = new Date(`${String(dateStr).trim()}T00:00:00`);
      if (!isNaN(d.getTime())) {
        const dayOfWeek = d.getDay();
        return dayOfWeek === 0 || dayOfWeek === 6;
      }
    }

    // Last fallback for other formats.
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const dayOfWeek = d.getDay();
      return dayOfWeek === 0 || dayOfWeek === 6;
    }
  } catch {
    // ignore
  }
  return false;
}

// Extract weekday abbreviation from date string - handles both ISO and German format
function getWeekdayLabel(dateStr) {
  if (!dateStr) return "";
  try {
    // Try German format "DD.MM." first to avoid locale-dependent parsing.
    let match = String(dateStr).match(/^(\d{1,2})\.(\d{1,2})\./);
    if (match) {
      const day = parseInt(match[1], 10);
      const month = parseInt(match[2], 10);
      const d = new Date(new Date().getFullYear(), month - 1, day);
      if (!isNaN(d.getTime())) {
        return d
          .toLocaleDateString(undefined, { weekday: "short" })
          .slice(0, 2);
      }
    }

    // Try strict ISO format.
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) {
      const d = new Date(`${String(dateStr).trim()}T00:00:00`);
      if (!isNaN(d.getTime())) {
        return d
          .toLocaleDateString(undefined, { weekday: "short" })
          .slice(0, 2);
      }
    }

    match = String(dateStr).match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
    if (match) {
      const day = parseInt(match[1], 10);
      const month = parseInt(match[2], 10);
      const year = parseInt(match[3], 10);
      const d = new Date(year < 100 ? 2000 + year : year, month - 1, day);
      if (!isNaN(d.getTime())) {
        return d
          .toLocaleDateString(undefined, { weekday: "short" })
          .slice(0, 2);
      }
    }

    // Last fallback for other formats.
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2);
    }
  } catch {
    // ignore
  }
  return String(dateStr).slice(0, 2);
}

function parsePeakDateValue(dateStr) {
  if (!dateStr) return null;

  const text = String(dateStr).trim();

  // Values like "9" or "14" are peak values/labels, not date strings.
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const parsed = new Date(`${text}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
  }

  let match = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    const parsed = new Date(year < 100 ? 2000 + year : year, month - 1, day);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
  }

  match = text.match(/^(\d{1,2})\.(\d{1,2})\./);
  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const parsed = new Date(new Date().getFullYear(), month - 1, day);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

function getRelativeWeekdayLabel(offsetFromToday) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - offsetFromToday);
  return date.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2);
}

function toFiniteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function getPathValue(source, path) {
  if (!source || !path) return undefined;
  return path.split(".").reduce((acc, key) => {
    if (acc == null || typeof acc !== "object") return undefined;
    return acc[key];
  }, source);
}

function pickNumberFromPaths(source, paths, fallback = 0) {
  for (const path of paths) {
    const value = toFiniteNumber(getPathValue(source, path), Number.NaN);
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

// Ring stroke scales with the ring size (~7%, like the Traffic Overview rings)
// so every donut looks thin and consistent; callers may only make it thinner.
function ringThickness(size, requested) {
  const scaled = Math.max(3, Math.round(size * 0.07));
  return Math.min(Number(requested) || scaled, scaled);
}

function DonutChart({
  size = 130,
  thickness: thicknessProp = 16,
  segments,
  centerLabel,
  centerSub,
}) {
  const thickness = ringThickness(size, thicknessProp);
  // segments: [{ value, color }]
  const total = segments.reduce((acc, s) => acc + (s.value || 0), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* background ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeWidth={thickness}
        />
        {total > 0 &&
          segments.map((seg, i) => {
            const value = seg.value || 0;
            if (value <= 0) return null;
            const len = (value / total) * circumference;
            const dasharray = `${len} ${circumference - len}`;
            const el = (
              <circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={thickness}
                strokeDasharray={dasharray}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-2xl font-bold text-theme-text leading-none">
          {centerLabel}
        </span>
        {centerSub && (
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted mt-1">
            {centerSub}
          </span>
        )}
      </div>
    </div>
  );
}

function ProgressBar({ value, max = 100, color = "#22d3ee", label, right }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-theme-text truncate">{label}</span>
        <span className="text-theme-text-muted shrink-0 ml-2">{right}</span>
      </div>
      <div className="h-2 rounded-full bg-theme-hover overflow-hidden">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function ChartCard({
  icon: Icon,
  title,
  onClick,
  footer,
  children,
  tabs,
  iconColor = "text-theme-primary",
}) {
  return (
    <div
      className={`group adm-panel bg-theme-card border border-theme rounded-xl flex flex-col h-full transition-all ${
        onClick ? "cursor-pointer hover:border-theme-primary/50" : ""
      }`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between gap-2 mx-4 mt-3.5 pb-2.5 border-b border-theme">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && <Icon className={`w-[18px] h-[18px] shrink-0 ${iconColor}`} />}
          <h3 className="text-[15px] font-semibold text-theme-text truncate">
            {title}
          </h3>
        </div>
        {onClick && (
          <ChevronRight className="w-4 h-4 text-theme-text-muted group-hover:text-theme-primary transition-colors shrink-0" />
        )}
      </div>
      <div className="flex-1 flex flex-col gap-3 p-4">
        {tabs}
        <div className="flex-1 min-h-[110px] flex flex-col items-center justify-start gap-2.5">
          {children}
        </div>
      </div>
      {footer && (
        <div className="adm-num mx-4 mb-3 -mt-1 pt-2.5 border-t border-theme text-[11px] text-theme-text-muted text-center">
          {footer}
        </div>
      )}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px]">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ backgroundColor: it.color }}
          />
          <span className="text-theme-text-muted">{it.label}</span>
          <span className="text-theme-text font-medium">{it.value}</span>
        </span>
      ))}
    </div>
  );
}

function EmptyHint({ text }) {
  return (
    <p className="text-xs text-theme-text-muted italic text-center">{text}</p>
  );
}

function StatTile({
  label,
  value,
  color,
  tooltip,
  subLabelText,
  subLabelTitle,
  className = "",
}) {
  const hasTooltip = !!tooltip;
  return (
    <div
      className={`relative rounded-lg px-3 py-2 flex flex-col items-start border ${
        className || "bg-theme-hover/40 border-theme"
      } ${hasTooltip ? "group/tile cursor-help" : ""}`}
      style={
        className
          ? undefined
          : {
              backgroundImage: `linear-gradient(135deg, color-mix(in srgb, ${color || "var(--theme-text)"} 13%, transparent), transparent 70%)`,
              borderTopColor: `color-mix(in srgb, ${color || "var(--theme-text)"} 40%, transparent)`,
            }
      }
    >
      <span
        className="adm-num text-lg font-semibold leading-none"
        style={{ color: color || "var(--theme-text)" }}
      >
        {value}
      </span>
      <span className="text-[10px] uppercase tracking-wide text-theme-text-muted mt-0.5">
        {label}
      </span>
      {subLabelText && (
        <span
          className="text-[9px] leading-tight text-theme-text-muted/90 mt-0.5 w-full truncate"
          title={subLabelTitle || subLabelText}
        >
          {subLabelText}
        </span>
      )}
      {hasTooltip && (
        <div className="pointer-events-none absolute z-50 bottom-full right-0 mb-2 hidden group-hover/tile:block w-max min-w-[220px] max-w-[min(440px,86vw)] p-3 rounded-xl bg-theme-card border border-theme shadow-[0_16px_40px_rgba(0,0,0,0.55)]">
          <div className="adm-eyebrow mb-2 pb-1.5 border-b border-theme">
            {label}
          </div>
          {tooltip}
          <div className="absolute top-full right-6 w-2.5 h-2.5 -mt-[5px] rotate-45 bg-theme-card border-r border-b border-theme" />
        </div>
      )}
    </div>
  );
}

function StatGrid({ tiles }) {
  if (!tiles || tiles.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-1.5 w-full">
      {tiles.map((tile) => (
        <StatTile key={tile.label} {...tile} />
      ))}
    </div>
  );
}

function InstanceToggle({ instances, value, onChange, allLabel = "All" }) {
  if (!Array.isArray(instances) || instances.length < 2) return null;
  const btn = (active) =>
    `px-2.5 py-1 rounded-lg text-xs font-medium border transition-all truncate max-w-[140px] ${
      active
        ? "bg-theme-primary/15 border-theme-primary text-theme-primary"
        : "bg-theme-card border-theme text-theme-text-muted hover:text-theme-text hover:border-theme-primary"
    }`;
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2 w-full"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={btn(value === null || value === undefined)}
        onClick={() => onChange(null)}
      >
        {allLabel}
      </button>
      {instances.map((inst) => (
        <button
          key={inst.id ?? inst.name}
          type="button"
          className={btn(value === (inst.id ?? inst.name))}
          onClick={() => onChange(inst.id ?? inst.name)}
          title={inst.name || inst.id}
        >
          {inst.name || inst.id}
        </button>
      ))}
    </div>
  );
}

function MiniRing({
  percent,
  color = "#22d3ee",
  size = 62,
  thickness: thicknessProp = 8,
  centerLabel,
}) {
  const thickness = ringThickness(size, thicknessProp);
  const radius = (size - thickness) / 2;
  const c = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  const len = (pct / 100) * c;
  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeWidth={thickness}
        />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeDasharray={`${len} ${c - len}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      {centerLabel != null && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span
            className={`font-bold text-theme-text leading-none ${(() => {
              const isShort =
                typeof centerLabel === "number" ||
                (typeof centerLabel === "string" && centerLabel.length <= 4);
              if (isShort) {
                return size >= 100
                  ? "text-2xl"
                  : size >= 80
                    ? "text-base"
                    : "text-[11px]";
              }
              return size >= 100
                ? "text-sm"
                : size >= 80
                  ? "text-xs"
                  : "text-[10px]";
            })()}`}
          >
            {centerLabel}
          </span>
        </div>
      )}
    </div>
  );
}

function MiniMulti({
  segments,
  size = 62,
  thickness: thicknessProp = 8,
  centerLabel,
}) {
  const thickness = ringThickness(size, thicknessProp);
  const radius = (size - thickness) / 2;
  const c = 2 * Math.PI * radius;
  const total = segments.reduce((a, s) => a + (Number(s.value) || 0), 0);
  let offset = 0;
  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeWidth={thickness}
        />
        {total > 0 &&
          segments.map((s, i) => {
            const v = Number(s.value) || 0;
            if (v <= 0) return null;
            const len = (v / total) * c;
            const el = (
              <circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      {centerLabel != null && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span
            className={`font-bold text-theme-text leading-none ${(() => {
              const isShort =
                typeof centerLabel === "number" ||
                (typeof centerLabel === "string" && centerLabel.length <= 4);
              if (isShort) {
                return size >= 100
                  ? "text-2xl"
                  : size >= 80
                    ? "text-base"
                    : "text-[11px]";
              }
              return size >= 100
                ? "text-sm"
                : size >= 80
                  ? "text-xs"
                  : "text-[10px]";
            })()}`}
          >
            {centerLabel}
          </span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Per-page chart cards                                                      */
/* -------------------------------------------------------------------------- */

function PlexCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState(null);

  const { data: instancesData } = useQuery({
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
  });
  const instances = instancesData?.instances || [];

  const { data: sessionsAgg } = useQuery({
    queryKey: ["dash-plex-sessions", instances.map((i) => i.id).join(",")],
    queryFn: async () => {
      if (instances.length === 0) {
        try {
          const res = await api.get("/plex/sessions");
          return { byInstance: { _default: res?.sessions || [] } };
        } catch {
          return { byInstance: {} };
        }
      }
      const results = await Promise.all(
        instances.map(async (inst) => {
          try {
            const res = await api.get(
              `/plex/sessions?instance_id=${encodeURIComponent(inst.id)}`,
            );
            return [inst.id, res?.sessions || []];
          } catch {
            return [inst.id, []];
          }
        }),
      );
      return { byInstance: Object.fromEntries(results) };
    },
    refetchInterval: 5000,
    staleTime: 3000,
  });

  const byInstance = sessionsAgg?.byInstance || {};
  const sessions =
    selectedId == null
      ? Object.values(byInstance).flat()
      : byInstance[selectedId] || [];
  const transcoding = sessions.filter(
    (s) =>
      s?.transcoding ||
      s?.transcodeDecision === "transcode" ||
      s?.TranscodeSession,
  ).length;
  const direct = sessions.length - transcoding;
  const users = new Set(
    sessions
      .map((s) => s?.user || s?.user_title || s?.username)
      .filter(Boolean),
  ).size;

  // Per-instance library stats (movies / shows / episodes)
  const { data: libraryAgg } = useQuery({
    queryKey: ["dash-plex-library", instances.map((i) => i.id).join(",")],
    queryFn: async () => {
      if (instances.length === 0) {
        try {
          const res = await api.get("/plex/stats/live");
          return { byInstance: { _default: res || {} } };
        } catch {
          return { byInstance: {} };
        }
      }
      const results = await Promise.all(
        instances.map(async (inst) => {
          try {
            const res = await api.get(
              `/plex/stats/live?instance_id=${encodeURIComponent(inst.id)}`,
            );
            return [inst.id, res || null];
          } catch {
            return [inst.id, null];
          }
        }),
      );
      return { byInstance: Object.fromEntries(results) };
    },
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const libByInst = libraryAgg?.byInstance || {};
  const libraryEntries =
    selectedId == null
      ? Object.values(libByInst)
      : [libByInst[selectedId] || {}];
  const movies = libraryEntries.reduce(
    (a, l) => a + (Number(l?.total_movies) || 0),
    0,
  );
  const shows = libraryEntries.reduce(
    (a, l) => a + (Number(l?.total_tv_shows) || 0),
    0,
  );
  const episodes = libraryEntries.reduce(
    (a, l) => a + (Number(l?.total_episodes) || 0),
    0,
  );

  // Per-instance breakdown for donuts
  const instanceList =
    instances.length > 0
      ? instances
      : [{ id: "_default", name: t("dashboard.charts.plex", "Plex") }];
  const perInstance = instanceList.map((inst) => {
    const sess = byInstance[inst.id] || [];
    const trans = sess.filter(
      (s) =>
        s?.transcoding ||
        s?.transcodeDecision === "transcode" ||
        s?.TranscodeSession,
    ).length;
    const dir = sess.length - trans;
    const usrs = new Set(
      sess.map((s) => s?.user || s?.user_title || s?.username).filter(Boolean),
    ).size;
    return {
      id: inst.id,
      name: inst.name || inst.id,
      total: sess.length,
      direct: dir,
      transcoding: trans,
      users: usrs,
    };
  });

  if (instancesData !== undefined && instances.length === 0) return null;

  // Online = instance returned non-null library data, Offline = the rest.
  const onlineCount = instances.filter((inst) => libByInst[inst.id]).length;
  const offlineCount = Math.max(0, instances.length - onlineCount);

  return (
    <ChartCard
      icon={Activity}
      title={t("dashboard.charts.plex", "Plex Activity")}
      onClick={() => navigate("/vod-activity")}
      footer={`${instances.length} ${t(
        "dashboard.charts.instances",
        "instance(s)",
      )} \u2022 ${onlineCount} ${t("dashboard.charts.online", "online")}${
        offlineCount > 0
          ? ` \u2022 ${offlineCount} ${t("dashboard.charts.offline", "offline")}`
          : ""
      }`}
    >
      <div className="flex items-center justify-around w-full px-2 sm:px-4 flex-wrap gap-4 sm:gap-6 xl:gap-8">
        {perInstance.map((inst) => {
          const isActive = selectedId === inst.id;
          return (
            <button
              key={inst.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedId(isActive ? null : inst.id);
              }}
              className={`flex flex-col items-center gap-2 min-w-0 rounded-lg p-1 transition-all cursor-pointer ${
                isActive
                  ? "ring-2 ring-theme-primary bg-theme-primary/5"
                  : "hover:ring-2 hover:ring-theme-primary hover:bg-theme-hover"
              }`}
            >
              <MiniMulti
                segments={[
                  { value: inst.direct, color: "#22c55e" },
                  { value: inst.transcoding, color: "#f59e0b" },
                ]}
                size={86}
                thickness={9}
                centerLabel={
                  <span className="flex flex-col items-center leading-tight">
                    <span className="text-2xl font-bold text-theme-text">
                      {inst.total}
                    </span>
                    <span className="text-[10px] font-medium text-theme-text-muted">
                      {inst.users}{" "}
                      {t("dashboard.charts.users", "Users").toLowerCase()}
                    </span>
                  </span>
                }
              />
              <span className="text-[10px] uppercase tracking-wide text-theme-text-muted truncate max-w-[140px] text-center">
                {inst.name}
              </span>
              <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium">
                <span
                  style={{ color: "#22c55e" }}
                  title={t("dashboard.charts.direct", "Direct")}
                >
                  {inst.direct}
                </span>
                <span className="text-theme-text-muted">·</span>
                <span
                  style={{ color: "#f59e0b" }}
                  title={t("dashboard.charts.transcode", "Transcode")}
                >
                  {inst.transcoding}
                </span>
              </div>
            </button>
          );
        })}
      </div>
      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.sessions", "Sessions"),
            value: sessions.length,
            color: "var(--theme-primary)",
          },
          {
            label: t("dashboard.charts.users", "Users"),
            value: users,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.direct", "Direct"),
            value: direct,
            color: "#22c55e",
          },
          {
            label: t("dashboard.charts.transcode", "Transcode"),
            value: transcoding,
            color: "#f59e0b",
          },
          {
            label: t("dashboard.charts.movies", "Movies"),
            value: movies,
            color: "#a78bfa",
          },
          {
            label: t("dashboard.charts.shows", "Shows"),
            value: shows,
            color: "#f472b6",
          },
          {
            label: t("dashboard.charts.episodes", "Episodes"),
            value: episodes,
            color: "#22d3ee",
          },
        ]}
      />
    </ChartCard>
  );
}

const isVpnRunning = (s) => {
  const lower = (typeof s === "string" ? s : String(s || "")).toLowerCase();
  return lower === "running" || lower === "healthy" || lower === "starting";
};
const isVpnStopped = (s) => {
  const lower = (typeof s === "string" ? s : String(s || "")).toLowerCase();
  return ["stopped", "exited", "dead", "removed"].includes(lower);
};
const isVpnInfoConnected = (info) => {
  const st = (
    typeof info?.vpn_status === "string"
      ? info.vpn_status
      : String(info?.vpn_status || "")
  ).toLowerCase();
  return (
    ["running", "healthy", "connected"].includes(st) && Boolean(info?.public_ip)
  );
};

export function VpnCard({
  containers: containersProp,
  vpnInfoMap: vpnInfoMapProp,
  depsMap: depsMapProp,
  instances: instancesProp,
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState(null);

  const hasProps = Array.isArray(containersProp);

  // Self-fetch fallback (used when card is rendered inside the chart grid)
  const { data: instData } = useQuery({
    queryKey: ["vpn-proxy-instances"],
    queryFn: async () => {
      try {
        return await api.get("/vpn-proxy/instances");
      } catch {
        return [];
      }
    },
    staleTime: 60000,
    refetchInterval: 60000,
    enabled: !hasProps,
  });
  const fetchedInstances = Array.isArray(instData)
    ? instData
    : instData?.instances || [];

  const { data: agg } = useQuery({
    queryKey: [
      "dash-vpn-containers",
      fetchedInstances.map((i) => i.id).join(","),
    ],
    queryFn: async () => {
      const ids =
        fetchedInstances.length > 0
          ? fetchedInstances.map((i) => i.id)
          : [null];
      const results = await Promise.all(
        ids.map(async (id) => {
          try {
            const url = id
              ? `/vpn-proxy/containers?vpn_id=${encodeURIComponent(id)}`
              : "/vpn-proxy/containers";
            const res = await api.get(url);
            const list = Array.isArray(res) ? res : res?.containers || [];
            const taggedList = list.map((c) => ({ ...c, _instance_id: id }));
            const infoUrl = id
              ? `/vpn-proxy/containers/vpn-info-batch?vpn_id=${encodeURIComponent(id)}`
              : "/vpn-proxy/containers/vpn-info-batch";
            const depsUrl = id
              ? `/vpn-proxy/containers/dependents-batch?vpn_id=${encodeURIComponent(id)}`
              : "/vpn-proxy/containers/dependents-batch";
            const [info, depsBatch] = await Promise.all([
              api.get(infoUrl).catch(() => ({})),
              api.get(depsUrl).catch(() => ({})),
            ]);
            return {
              id,
              list: taggedList,
              info: info || {},
              depsBatch:
                depsBatch && typeof depsBatch === "object" ? depsBatch : {},
            };
          } catch {
            return { id, list: [], info: {}, depsBatch: {} };
          }
        }),
      );
      const containers = results.flatMap((r) => r.list);
      const infoMap = results.reduce(
        (acc, r) => Object.assign(acc, r.info || {}),
        {},
      );
      // Composite key `${instance_id}:${parent.id}` avoids collisions between
      // VPN proxy instances that share numeric container DB ids.
      const depsMap = {};
      results.forEach((r) => {
        Object.entries(r.depsBatch || {}).forEach(([cid, deps]) => {
          if (!Array.isArray(deps) || deps.length === 0) return;
          const key = `${r.id ?? "_"}:${cid}`;
          depsMap[key] = deps;
        });
      });
      return { containers, infoMap, depsMap };
    },
    refetchInterval: 15000,
    staleTime: 8000,
    enabled: !hasProps,
  });

  const allContainers = hasProps ? containersProp : agg?.containers || [];
  const vpnInfoMap = hasProps ? vpnInfoMapProp || {} : agg?.infoMap || {};
  const allDepsMap = hasProps ? depsMapProp || {} : agg?.depsMap || {};
  const instances = hasProps ? instancesProp || [] : fetchedInstances;

  const containers =
    selectedId == null
      ? allContainers
      : allContainers.filter((c) => c._instance_id === selectedId);

  // Filter depsMap: only keep entries whose parent container is in filtered list.
  // Keys are composite "<instance_id>:<container_id>".
  const containerKeys = new Set(
    containers.map((c) => `${c._instance_id ?? "_"}:${c.id}`),
  );
  const depsMap =
    selectedId == null
      ? allDepsMap
      : Object.fromEntries(
          Object.entries(allDepsMap).filter(([k]) => containerKeys.has(k)),
        );

  const countableContainers = containers.filter((c) => {
    const s = (c?.docker_status ?? c?.state ?? c?.status ?? "")
      .toString()
      .toLowerCase();
    return s !== "created";
  });
  const total = countableContainers.length;
  const running = containers.filter((c) =>
    isVpnRunning(c?.docker_status ?? c?.state ?? c?.status),
  ).length;
  const stopped = containers.filter((c) =>
    isVpnStopped(c?.docker_status ?? c?.state ?? c?.status),
  ).length;
  const connected = containers.filter((c) =>
    isVpnInfoConnected(vpnInfoMap?.[c.id] || {}),
  ).length;
  const providers = new Set(
    containers.map((c) => c?.vpn_provider).filter(Boolean),
  ).size;
  const clients = Object.values(depsMap || {}).reduce(
    (acc, deps) => acc + (Array.isArray(deps) ? deps.length : 0),
    0,
  );

  const perInstanceStats = useMemo(() => {
    return instances.map((inst) => {
      const instanceId = inst?.id ?? inst?.name;
      const instanceKey = String(instanceId ?? "");
      const instanceLabel = inst?.name || instanceKey;

      const instanceContainers = allContainers.filter(
        (c) => String(c?._instance_id ?? "") === instanceKey,
      );
      const instanceCountable = instanceContainers.filter((c) => {
        const s = (c?.docker_status ?? c?.state ?? c?.status ?? "")
          .toString()
          .toLowerCase();
        return s !== "created";
      });

      const instanceRunning = instanceContainers.filter((c) =>
        isVpnRunning(c?.docker_status ?? c?.state ?? c?.status),
      ).length;
      const instanceConnected = instanceContainers.filter((c) =>
        isVpnInfoConnected(vpnInfoMap?.[c.id] || {}),
      ).length;
      const instanceStopped = instanceContainers.filter((c) =>
        isVpnStopped(c?.docker_status ?? c?.state ?? c?.status),
      ).length;
      const instanceProviders = new Set(
        instanceContainers.map((c) => c?.vpn_provider).filter(Boolean),
      ).size;

      const instanceClients = Object.entries(allDepsMap || {}).reduce(
        (acc, [key, deps]) => {
          const [depInst] = String(key).split(":");
          if (depInst !== instanceKey || !Array.isArray(deps)) return acc;
          return acc + deps.length;
        },
        0,
      );

      return {
        id: instanceId,
        label: instanceLabel,
        total: instanceCountable.length,
        running: instanceRunning,
        connected: instanceConnected,
        stopped: instanceStopped,
        providers: instanceProviders,
        clients: instanceClients,
      };
    });
  }, [instances, allContainers, vpnInfoMap, allDepsMap]);

  const showPerInstanceMiniLabels =
    selectedId == null && perInstanceStats.length > 1;
  const buildPerInstanceMiniLabel = (key) =>
    perInstanceStats.map((s) => `${s.label}: ${s[key]}`).join(" • ");

  // Collect client labels (dependent container names) grouped by VPN parent
  const clientGroups = Object.entries(depsMap || {})
    .map(([key, deps]) => {
      // key = "<instance_id>:<container_id>"
      const [instId, rawId] = String(key).split(":");
      const cid = Number(rawId);
      const parent = containers.find(
        (c) =>
          (c._instance_id ?? "_") === instId &&
          (c.id === cid || String(c.id) === rawId),
      );
      const parentName =
        parent?.name || parent?.docker_name || parent?.vpn_provider || "VPN";
      const names = (Array.isArray(deps) ? deps : [])
        .map(
          (d) => d?.name || d?.docker_name || d?.container_name || d?.id || "",
        )
        .filter(Boolean);
      return { parentId: key, parentName, names };
    })
    .filter((g) => g.names.length > 0);

  const _vpnDataReady = hasProps || instData !== undefined;
  if (_vpnDataReady && instances.length === 0) return null;

  // Online instance = it has at least one container in the aggregated response
  // (we tag every container with _instance_id during fetching).
  const onlineInstanceIds = new Set(
    allContainers.map((c) => c?._instance_id).filter((v) => v != null),
  );
  const onlineInstances = instances.filter((i) =>
    onlineInstanceIds.has(i.id),
  ).length;
  const offlineInstances = Math.max(0, instances.length - onlineInstances);

  return (
    <div
      className="group bg-theme-card border border-theme rounded-xl p-4 flex flex-col gap-3 cursor-pointer hover:border-theme-primary/60 hover:shadow-md transition-all h-full min-h-0"
      onClick={() => navigate("/vpn-proxy")}
    >
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-5 h-5 text-theme-primary shrink-0" />
          <h3 className="text-sm font-semibold text-theme-text truncate">
            {t("dashboard.charts.vpn", "VPN Proxy")}
          </h3>
        </div>
        <ChevronRight className="w-4 h-4 text-theme-text-muted group-hover:text-theme-primary transition-colors shrink-0" />
      </div>

      <InstanceToggle
        instances={instances}
        value={selectedId}
        onChange={setSelectedId}
        allLabel={t("dashboard.charts.all", "All")}
      />

      <div className="flex items-center justify-around w-full px-2 sm:px-4 shrink-0">
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (running / total) * 100 : 0}
            color="#22c55e"
            size={80}
            thickness={10}
            centerLabel={running}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.running", "Running")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (connected / total) * 100 : 0}
            color="#22d3ee"
            size={80}
            thickness={10}
            centerLabel={connected}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.connected", "Connected")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (stopped / total) * 100 : 0}
            color="#ef4444"
            size={80}
            thickness={10}
            centerLabel={stopped}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.stopped", "Stopped")}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 shrink-0">
        <StatTile
          label={t("dashboard.charts.total", "Total")}
          value={total}
          color="var(--theme-primary)"
          subLabelText={
            showPerInstanceMiniLabels ? buildPerInstanceMiniLabel("total") : ""
          }
        />
        <StatTile
          label={t("dashboard.charts.running", "Running")}
          value={running}
          color="#22c55e"
          subLabelText={
            showPerInstanceMiniLabels
              ? buildPerInstanceMiniLabel("running")
              : ""
          }
        />
        <StatTile
          label={t("dashboard.charts.connected", "Connected")}
          value={connected}
          color="#22d3ee"
          subLabelText={
            showPerInstanceMiniLabels
              ? buildPerInstanceMiniLabel("connected")
              : ""
          }
        />
        <StatTile
          label={t("dashboard.charts.stopped", "Stopped")}
          value={stopped}
          color="#ef4444"
          subLabelText={
            showPerInstanceMiniLabels
              ? buildPerInstanceMiniLabel("stopped")
              : ""
          }
        />
        <StatTile
          label={t("dashboard.charts.providers", "Providers")}
          value={providers}
          color="#a78bfa"
          subLabelText={
            showPerInstanceMiniLabels
              ? buildPerInstanceMiniLabel("providers")
              : ""
          }
        />
        <StatTile
          label={t("dashboard.charts.clients", "Clients")}
          value={clients}
          color="#f59e0b"
          subLabelText={
            showPerInstanceMiniLabels
              ? buildPerInstanceMiniLabel("clients")
              : ""
          }
          tooltip={
            clientGroups.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <div
                  className={`grid gap-x-4 gap-y-1.5 ${
                    clientGroups.length > 6 ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {clientGroups.slice(0, 16).map((g) => (
                    <div
                      key={`vpn-tt-${g.parentId}`}
                      className="flex items-center gap-2 min-w-0"
                    >
                      <span className="text-[11px] font-semibold text-theme-text truncate shrink-0 max-w-[110px]">
                        {g.parentName}
                      </span>
                      <div className="flex flex-wrap items-center gap-1 min-w-0">
                        {g.names.slice(0, 3).map((n) => (
                          <span
                            key={`tt-${g.parentId}-${n}`}
                            className="adm-num text-[10px] px-1.5 py-0.5 rounded-md border border-theme bg-theme-hover text-theme-text truncate max-w-[130px]"
                            title={n}
                          >
                            {n}
                          </span>
                        ))}
                        {g.names.length > 3 && (
                          <span className="text-[10px] text-theme-text-muted">
                            +{g.names.length - 3}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {clientGroups.length > 16 && (
                  <p className="text-[10px] text-theme-text-muted text-center pt-1">
                    +{clientGroups.length - 16}{" "}
                    {t("dashboard.charts.more", "more")}
                  </p>
                )}
              </div>
            ) : null
          }
        />
      </div>

      <div className="text-[11px] text-theme-text-muted text-center border-t border-theme pt-2 mt-auto shrink-0">
        {instances.length || 1} {t("dashboard.charts.instances", "instance(s)")}
        {instances.length > 0 && (
          <>
            {" \u2022 "}
            {onlineInstances} {t("dashboard.charts.online", "online")}
            {offlineInstances > 0 && (
              <>
                {" \u2022 "}
                {offlineInstances} {t("dashboard.charts.offline", "offline")}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function NfsCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState(null);

  const { data } = useQuery({
    queryKey: ["dash-nfs"],
    queryFn: async () => {
      try {
        return await api.get("/nfs-mount/dashboard");
      } catch {
        return null;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  // Backend returns { managers: [{ nfs_mounts, nfs_mount_statuses: {id: {mounted}}, system_stats }] }
  const allManagers = Array.isArray(data?.managers) ? data.managers : [];
  const instances = allManagers.map((m, i) => ({
    id: m?.id ?? m?.instance_id ?? m?.name ?? `mgr-${i}`,
    name: m?.name || m?.id || `Manager ${i + 1}`,
  }));
  const managers =
    selectedId == null
      ? allManagers
      : allManagers.filter((m, i) => {
          const id = m?.id ?? m?.instance_id ?? m?.name ?? `mgr-${i}`;
          return id === selectedId;
        });

  let mountsUp = 0;
  let mountsDown = 0;
  let exportsActive = 0;
  let exportsTotal = 0;
  let mergerUp = 0;
  let mergerTotal = 0;
  let tunnelsUp = 0;
  let tunnelsTotal = 0;
  managers.forEach((mgr) => {
    const mounts = mgr?.nfs_mounts || [];
    const mountStatuses = mgr?.nfs_mount_statuses || {};
    mounts.forEach((m) => {
      const id = m?.id;
      const ok = id != null ? !!mountStatuses[id]?.mounted : !!m?.mounted;
      if (ok) mountsUp += 1;
      else mountsDown += 1;
    });
    const exports = mgr?.nfs_exports || [];
    const exportStatuses = mgr?.nfs_export_statuses || {};
    exports.forEach((e) => {
      exportsTotal += 1;
      if (exportStatuses[e.id]?.is_active || e.is_active) exportsActive += 1;
    });
    const mergerCfgs = mgr?.mergerfs_configs || [];
    const mergerStatuses = mgr?.mergerfs_statuses || {};
    mergerCfgs.forEach((c) => {
      mergerTotal += 1;
      if (mergerStatuses[c.id]?.mounted) mergerUp += 1;
    });
    const tunnels = mgr?.vpn_configs || [];
    const tunnelStatuses = mgr?.vpn_statuses || {};
    tunnels.forEach((v) => {
      tunnelsTotal += 1;
      if (tunnelStatuses[v.id]?.connected) tunnelsUp += 1;
    });
  });
  const total = mountsUp + mountsDown;
  const instanceCount = allManagers.length;

  // Per-instance breakdown for donuts
  const perInstance = allManagers.map((mgr, i) => {
    const id = mgr?.id ?? mgr?.instance_id ?? mgr?.name ?? `mgr-${i}`;
    const name = mgr?.name || mgr?.id || `Manager ${i + 1}`;
    const mounts = mgr?.nfs_mounts || [];
    const statuses = mgr?.nfs_mount_statuses || {};
    let up = 0;
    let down = 0;
    mounts.forEach((m) => {
      const mid = m?.id;
      const ok = mid != null ? !!statuses[mid]?.mounted : !!m?.mounted;
      if (ok) up += 1;
      else down += 1;
    });
    const mergerCfgs = mgr?.mergerfs_configs || [];
    const mergerStatusMap = mgr?.mergerfs_statuses || {};
    let mUp = 0;
    let mDown = 0;
    mergerCfgs.forEach((c) => {
      if (mergerStatusMap[c.id]?.mounted) mUp += 1;
      else mDown += 1;
    });
    return {
      id,
      name,
      up,
      down,
      total: up + down,
      mUp,
      mDown,
      mTotal: mUp + mDown,
    };
  });

  if (data !== undefined && allManagers.length === 0) return null;

  // The dashboard endpoint only returns managers that successfully responded,
  // so each entry in allManagers is considered online. Without a separate
  // "configured" list we cannot distinguish offline, so report total = online.
  const nfsOnline = allManagers.length;
  const nfsOffline = 0;

  return (
    <ChartCard
      icon={HardDrive}
      title={t("dashboard.charts.nfs", "NFS Manager")}
      onClick={() => navigate("/nfs-mount")}
      footer={`${instanceCount} ${t(
        "dashboard.charts.instances",
        "instance(s)",
      )} \u2022 ${nfsOnline} ${t("dashboard.charts.online", "online")}${
        nfsOffline > 0
          ? ` \u2022 ${nfsOffline} ${t("dashboard.charts.offline", "offline")}`
          : ""
      }`}
    >
      <div className="flex items-center justify-around w-full px-2 sm:px-4 flex-wrap gap-4 sm:gap-6 xl:gap-8">
        {perInstance.map((inst) => {
          const isActive = selectedId === inst.id;
          return (
            <button
              key={inst.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedId(isActive ? null : inst.id);
              }}
              className={`flex flex-col items-center gap-2 min-w-0 rounded-lg p-1 transition-all cursor-pointer ${
                isActive
                  ? "ring-2 ring-theme-primary bg-theme-primary/5"
                  : "hover:ring-2 hover:ring-theme-primary hover:bg-theme-hover"
              }`}
            >
              <div className="flex items-end gap-3">
                <div className="flex flex-col items-center gap-1">
                  <MiniMulti
                    segments={[
                      { value: inst.up, color: "#22c55e" },
                      { value: inst.down, color: "#ef4444" },
                    ]}
                    size={76}
                    thickness={10}
                    centerLabel={inst.total}
                  />
                  <span className="text-[9px] uppercase tracking-wide text-theme-text-muted">
                    {t("dashboard.charts.mounts", "Mounts")}
                  </span>
                  <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium">
                    <span
                      style={{ color: "#22c55e" }}
                      title={t("dashboard.charts.up", "Up")}
                    >
                      {inst.up}
                    </span>
                    <span className="text-theme-text-muted">·</span>
                    <span
                      style={{ color: "#ef4444" }}
                      title={t("dashboard.charts.down", "Down")}
                    >
                      {inst.down}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <MiniMulti
                    segments={[
                      { value: inst.mUp, color: "#a78bfa" },
                      { value: inst.mDown, color: "#ef4444" },
                    ]}
                    size={76}
                    thickness={10}
                    centerLabel={inst.mTotal}
                  />
                  <span className="text-[9px] uppercase tracking-wide text-theme-text-muted">
                    {t("dashboard.charts.mergerfs", "MergerFS")}
                  </span>
                  <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium">
                    <span
                      style={{ color: "#a78bfa" }}
                      title={t("dashboard.charts.up", "Up")}
                    >
                      {inst.mUp}
                    </span>
                    <span className="text-theme-text-muted">·</span>
                    <span
                      style={{ color: "#ef4444" }}
                      title={t("dashboard.charts.down", "Down")}
                    >
                      {inst.mDown}
                    </span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-wide text-theme-text-muted truncate max-w-[220px] text-center">
                {inst.name}
              </span>
            </button>
          );
        })}
      </div>
      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.managers", "Managers"),
            value: instanceCount,
            color: "var(--theme-primary)",
          },
          {
            label: t("dashboard.charts.mounts", "Mounts"),
            value: `${mountsUp}/${total}`,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.exports", "Exports"),
            value: `${exportsActive}/${exportsTotal}`,
            color: "#3b82f6",
          },
          {
            label: t("dashboard.charts.mergerfs", "MergerFS"),
            value: `${mergerUp}/${mergerTotal}`,
            color: "#a78bfa",
          },
          {
            label: t("dashboard.charts.tunnels", "Tunnels"),
            value: `${tunnelsUp}/${tunnelsTotal}`,
            color: "#f59e0b",
          },
          {
            label: t("dashboard.charts.down", "Down"),
            value: mountsDown,
            color: mountsDown > 0 ? "#ef4444" : "#22c55e",
          },
        ]}
      />
    </ChartCard>
  );
}

const STORAGE_CRITICAL_FREE_GB = 1024;
const STORAGE_WARNING_FREE_GB = 10 * 1024;

function StorageCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  // Summary for aggregate KPIs
  const { data: summary } = useQuery({
    queryKey: ["dash-storage-summary"],
    queryFn: async () => {
      try {
        return await api.get("/storage/summary");
      } catch {
        return null;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  // Per-service storage_paths for top pools list
  const { data: services } = useQuery({
    queryKey: ["dash-storage-services"],
    queryFn: async () => {
      try {
        const res = await api.get("/services/");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const pools = useMemo(() => {
    const list = [];
    (services || []).forEach((svc) => {
      const paths = svc?.storage?.storage_paths || [];
      paths.forEach((p) => {
        const pct = Number(p?.percent ?? 0);
        const free = Number(p?.free ?? 0);
        const total = Number(p?.total ?? 0);
        const fullPath = p?.path || "";
        const leaf = fullPath.split("/").filter(Boolean).pop() || fullPath;
        list.push({
          serviceName: svc?.name || "service",
          pathLeaf: leaf,
          fullLabel: `${svc?.name || "service"} • ${leaf}`,
          pct: isFinite(pct) ? pct : 0,
          free: isFinite(free) ? free : 0,
          total: isFinite(total) ? total : 0,
        });
      });
    });
    return list;
  }, [services]);

  const topPools = useMemo(
    () => [...pools].sort((a, b) => b.pct - a.pct).slice(0, 8),
    [pools],
  );

  // Storage values are reported in GB by the storage agent
  const formatGB = (gb) => {
    if (!gb || !isFinite(gb)) return "0 GB";
    if (gb >= 1024) return `${(gb / 1024).toFixed(1)} TB`;
    if (gb >= 1) return `${gb.toFixed(0)} GB`;
    return `${(gb * 1024).toFixed(0)} MB`;
  };

  const totalPaths = pools.length;
  const avgUsage = Number(summary?.average_usage_percent ?? 0);
  const critical = pools.filter((p) => p.free < STORAGE_CRITICAL_FREE_GB).length;
  const warning = pools.filter(
    (p) =>
      p.free >= STORAGE_CRITICAL_FREE_GB &&
      p.free <= STORAGE_WARNING_FREE_GB,
  ).length;
  const healthy = pools.filter((p) => p.free > STORAGE_WARNING_FREE_GB).length;
  const lowestFree = pools.length
    ? Math.min(...pools.map((pool) => pool.free))
    : Infinity;
  const storageStatusColor =
    lowestFree < STORAGE_CRITICAL_FREE_GB
      ? "#ef4444"
      : lowestFree <= STORAGE_WARNING_FREE_GB
        ? "#f59e0b"
        : "#22c55e";
  const servicesWithStorage = (services || []).filter(
    (svc) => (svc?.storage?.storage_paths || []).length > 0,
  ).length;
  const MAX_POOL_ROWS = 6;
  const hiddenPools = Math.max(0, pools.length - MAX_POOL_ROWS);
  const healthSegments = [
    { key: "healthy", value: healthy, color: "#22c55e" },
    { key: "warning", value: warning, color: "#f59e0b" },
    { key: "critical", value: critical, color: "#ef4444" },
  ];

  if (services !== undefined && pools.length === 0) return null;

  return (
    <ChartCard
      icon={Database}
      title={t("dashboard.charts.storage", "Storage")}
      onClick={() => navigate("/storage")}
      footer={`${totalPaths} ${t("dashboard.charts.paths", "path(s)")} • ${servicesWithStorage} ${t("dashboard.charts.services", "Services")} • ${avgUsage.toFixed(0)}% ${t("dashboard.charts.avg", "avg")}`}
    >
      {topPools.length === 0 ? (
        <EmptyHint text={t("dashboard.charts.noData", "No data available")} />
      ) : (
        <div className="flex flex-col gap-3 w-full">
          {/* Summary: average usage ring + health distribution */}
          <div className="flex items-center gap-4 rounded-xl bg-theme-hover/40 border border-theme px-3 py-3">
            <MiniRing
              percent={avgUsage}
              color={storageStatusColor}
              size={72}
              thickness={9}
              centerLabel={`${avgUsage.toFixed(0)}%`}
            />
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <div>
                <p className="adm-label">
                  {t("dashboard.charts.avgUsage", "Average usage")}
                </p>
                <p className="text-xs text-theme-text-muted">
                  {totalPaths} {t("dashboard.charts.paths", "path(s)")}
                </p>
              </div>
              <div className="flex h-2 w-full rounded-full overflow-hidden bg-theme-bg/60">
                {healthSegments.map(
                  (seg) =>
                    seg.value > 0 && (
                      <div
                        key={seg.key}
                        className="h-full"
                        style={{
                          width: `${(seg.value / totalPaths) * 100}%`,
                          backgroundColor: seg.color,
                        }}
                      />
                    ),
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                {[
                  [t("dashboard.charts.healthy", "Healthy"), healthy, "#22c55e"],
                  [t("dashboard.charts.warning", "Warning"), warning, "#f59e0b"],
                  [t("dashboard.charts.critical", "Critical"), critical, "#ef4444"],
                ].map(([label, count, color]) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 text-theme-text-muted"
                  >
                    <span
                      className="inline-block w-2 h-2 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    {label}
                    <span className="text-theme-text font-semibold adm-num">
                      {count}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Fullest pools */}
          <div className="flex flex-col gap-2">
            {topPools.slice(0, MAX_POOL_ROWS).map((p) => {
              const isCrit = p.free < STORAGE_CRITICAL_FREE_GB;
              const isWarn =
                p.free >= STORAGE_CRITICAL_FREE_GB &&
                p.free <= STORAGE_WARNING_FREE_GB;
              const freeCol = isCrit
                ? "text-red-400"
                : isWarn
                  ? "text-yellow-400"
                  : "text-emerald-400";
              const barCol = isCrit
                ? "bg-red-500"
                : isWarn
                  ? "bg-yellow-500"
                  : "bg-emerald-500";
              return (
                <div
                  key={p.fullLabel}
                  className="rounded-xl bg-theme-hover/40 border border-theme px-3 py-2 min-w-0 transition-colors hover:border-theme-primary/40"
                  title={p.fullLabel}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-theme-text truncate">
                        {p.pathLeaf}
                      </p>
                      <p className="text-[11px] text-theme-text-muted truncate">
                        {p.serviceName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-semibold adm-num leading-tight ${freeCol}`}
                      >
                        {formatGB(p.free)}{" "}
                        <span className="text-[10px] font-normal text-theme-text-muted">
                          {t("dashboard.charts.free", "free")}
                        </span>
                      </p>
                      <p className="text-[11px] text-theme-text-muted adm-num">
                        {formatGB(p.total)} {t("dashboard.charts.total", "total")}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-theme-bg/60 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barCol}`}
                        style={{ width: `${Math.min(100, p.pct)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-theme-text-muted adm-num w-9 text-right">
                      {p.pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              );
            })}
            {hiddenPools > 0 && (
              <p className="text-[11px] text-center text-theme-text-muted">
                +{hiddenPools} {t("dashboard.charts.more", "more")}
              </p>
            )}
          </div>
        </div>
      )}
    </ChartCard>
  );
}

function DownloadsCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data } = useQuery({
    queryKey: ["dash-arr-queue"],
    queryFn: () => arrActivityApi.getQueue().catch(() => null),
    refetchInterval: 10000,
    staleTime: 5000,
  });

  const { data: historyData } = useQuery({
    queryKey: ["dash-arr-history"],
    queryFn: () => arrActivityApi.getHistory(1, 100).catch(() => null),
    refetchInterval: 30000,
    staleTime: 15000,
  });

  // /api/arr-activity/queue returns { [instanceId]: { name, type, records, totalRecords, error } }
  const allRows = useMemo(() => {
    if (!data || typeof data !== "object") return [];
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
    return Object.entries(data)
      .filter(([, s]) => s && typeof s === "object")
      .map(([id, s]) => {
        const items = Array.isArray(s.records) ? s.records : [];
        let active = 0;
        let queued = 0;
        let completed = 0;
        let stuck = 0;
        items.forEach((i) => {
          const statusLower = (i?.status || "").toLowerCase();
          const trackedState = (i?.trackedDownloadState || "").toLowerCase();
          const trackedStatus = (i?.trackedDownloadStatus || "").toLowerCase();

          const isActive =
            statusLower.includes("download") || statusLower.includes("import");
          const isQueued =
            statusLower === "queued" ||
            statusLower === "delay" ||
            statusLower === "paused";
          const isCompletedBase =
            (statusLower.includes("complet") &&
              (i?.sizeleft === 0 || i?.sizeleft == null)) ||
            trackedState === "importpending";
          // Terminal stuck states — state alone is enough, regardless of trackedStatus.
          const isTerminalStuckState =
            trackedState === "importblocked" ||
            trackedState === "importfailed" ||
            trackedState === "failedpending";
          // statusMessages array populated on a completed item → import problem.
          const hasStatusMessages =
            Array.isArray(i?.statusMessages) && i.statusMessages.length > 0;
          const isImportBlocked =
            isTerminalStuckState ||
            ((trackedStatus === "warning" || trackedStatus === "error") &&
              trackedState === "importpending") ||
            (hasStatusMessages && isCompletedBase);

          if (isActive) active++;
          if (isQueued) queued++;

          if (isImportBlocked) {
            stuck++;
          } else if (isCompletedBase) {
            const addedTime = i?.added ? new Date(i.added).getTime() : 0;
            if (addedTime && addedTime < fiveMinutesAgo) {
              stuck++;
            } else {
              completed++;
            }
          }
        });
        return {
          id,
          name: s.name || s.type || id,
          active,
          queued,
          completed,
          stuck,
          total: items.length,
        };
      });
  }, [data]);

  const rows = allRows;
  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => b.total - a.total),
    [rows],
  );
  const visibleRows = sortedRows.slice(0, 6);

  // "Real" queue = currently downloading + waiting (excludes stuck/completed/idle).
  const totalActive = rows.reduce((a, r) => a + r.active, 0);
  const totalQueued = rows.reduce((a, r) => a + r.queued, 0);
  const totalStuck = rows.reduce((a, r) => a + r.stuck, 0);
  const totalItems = totalActive + totalQueued;
  const instanceCount = rows.length;

  // Per-instance recent history (latest record + counts for TODAY only)
  const historyRows = useMemo(() => {
    if (!historyData || typeof historyData !== "object") return [];
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfDayMs = startOfDay.getTime();
    return Object.entries(historyData)
      .filter(([, s]) => s && typeof s === "object")
      .map(([id, s]) => {
        const records = Array.isArray(s.records) ? s.records : [];
        let grabbed = 0;
        let imported = 0;
        let failed = 0;
        records.forEach((r) => {
          const ts = r?.date ? new Date(r.date).getTime() : 0;
          if (!ts || ts < startOfDayMs) return;
          const et = (r?.eventType || "").toLowerCase();
          if (et === "grabbed") grabbed++;
          else if (et.includes("imported")) imported++;
          else if (et.includes("failed") || et.includes("ignored")) failed++;
        });
        const latest = records[0] || null;
        return {
          id,
          name: s.name || s.type || id,
          total: Number(s.totalRecords || records.length),
          grabbed,
          imported,
          failed,
          latest,
        };
      })
      .filter((r) => r.total > 0 || r.latest);
  }, [historyData]);

  const totalCompletedToday = historyRows.reduce(
    (a, r) => a + (r.imported || 0),
    0,
  );

  const formatRelative = (iso) => {
    if (!iso) return "—";
    const t0 = new Date(iso).getTime();
    if (!t0 || isNaN(t0)) return "—";
    const diff = Date.now() - t0;
    const sec = Math.floor(diff / 1000);
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const d = Math.floor(hr / 24);
    return `${d}d`;
  };

  const eventBadge = (et) => {
    const e = (et || "").toLowerCase();
    if (e === "grabbed") return { label: "Grabbed", color: "#a78bfa" };
    if (e.includes("imported")) return { label: "Imported", color: "#22c55e" };
    if (e.includes("failed")) return { label: "Failed", color: "#ef4444" };
    if (e.includes("ignored")) return { label: "Ignored", color: "#94a3b8" };
    if (e.includes("deleted")) return { label: "Deleted", color: "#94a3b8" };
    return { label: et || "Event", color: "var(--theme-primary)" };
  };

  if (data !== undefined && instanceCount === 0) return null;

  // Per-arr instance: backend returns { error } when unreachable. Anything
  // without `error` is treated as online.
  const arrEntries =
    data && typeof data === "object" ? Object.values(data) : [];
  const arrOnline = arrEntries.filter((s) => s && !s.error).length;
  const arrOffline = Math.max(0, arrEntries.length - arrOnline);

  return (
    <ChartCard
      icon={Download}
      title={t("dashboard.charts.downloads", "Downloads")}
      onClick={() => navigate("/arr-activity")}
      footer={`${arrEntries.length} ${t(
        "dashboard.charts.instances",
        "instance(s)",
      )} • ${arrOnline} ${t("dashboard.charts.online", "online")}${
        arrOffline > 0
          ? ` • ${arrOffline} ${t("dashboard.charts.offline", "offline")}`
          : ""
      } • ${totalActive} ${t(
        "dashboard.charts.active",
        "active",
      )} • ${totalStuck} ${t("dashboard.charts.stuck", "stuck")}`}
    >
      {visibleRows.length === 0 ? (
        <EmptyHint text={t("dashboard.charts.noData", "No data available")} />
      ) : (
        <div className="grid grid-cols-3 gap-x-2 gap-y-3 w-full justify-items-center">
          {visibleRows.map((r) => {
            const idle = Math.max(0, r.total - r.active - r.queued - r.stuck);
            return (
              <div
                key={r.id}
                className="flex flex-col items-center gap-1 min-w-0 max-w-full"
              >
                <MiniMulti
                  segments={[
                    { value: r.active, color: "#22c55e" },
                    { value: r.queued, color: "#a78bfa" },
                    { value: r.stuck, color: "#ef4444" },
                    { value: idle, color: "#94a3b8" },
                  ]}
                  size={86}
                  thickness={10}
                  centerLabel={r.total}
                />
                <div className="min-w-0 w-full text-center">
                  <p className="text-[10px] text-theme-text truncate">
                    {r.name}
                  </p>
                  <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium">
                    <span
                      style={{ color: "#22c55e" }}
                      title={t("dashboard.charts.active", "Active")}
                    >
                      {r.active}
                    </span>
                    <span className="text-theme-text-muted">·</span>
                    <span
                      style={{ color: "#a78bfa" }}
                      title={t("dashboard.charts.queued", "Queued")}
                    >
                      {r.queued}
                    </span>
                    <span className="text-theme-text-muted">·</span>
                    <span
                      style={{ color: "#ef4444" }}
                      title={t("dashboard.charts.stuck", "Stuck")}
                    >
                      {r.stuck}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {historyRows.length > 0 && (
        <div className="w-full flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] uppercase tracking-wide text-theme-text-muted font-semibold">
              {t("dashboard.charts.recentHistory", "Recent History")}
            </span>
            <span className="text-[10px] text-theme-text-muted">
              {historyRows.reduce((a, r) => a + r.total, 0)}{" "}
              {t("dashboard.charts.records", "records")}
            </span>
          </div>
          <div
            className={`grid gap-1.5 ${historyRows.length <= 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}
          >
            {historyRows.slice(0, 6).map((h) => {
              const badge = h.latest ? eventBadge(h.latest.eventType) : null;
              const title =
                h.latest?.sourceTitle ||
                h.latest?.movie?.title ||
                h.latest?.series?.title ||
                "—";
              return (
                <div
                  key={`hist-${h.id}`}
                  className="flex flex-col gap-1 p-2 rounded-lg bg-theme-hover border border-theme min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="text-[11px] font-semibold text-theme-text truncate">
                      {h.name}
                    </span>
                    {badge && (
                      <span
                        className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0"
                        style={{
                          color: badge.color,
                          backgroundColor: `${badge.color}20`,
                        }}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>
                  {h.latest ? (
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span
                        className="text-[10px] text-theme-text-muted truncate"
                        title={title}
                      >
                        <span className="text-theme-text-muted/70 mr-1">
                          {t("dashboard.charts.lastItem", "Last")}:
                        </span>
                        <span className="text-theme-text">{title}</span>
                      </span>
                      <span className="text-[10px] text-theme-text-muted shrink-0">
                        {formatRelative(h.latest.date)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[10px] text-theme-text-muted">
                      {t("dashboard.charts.noData", "No data available")}
                    </span>
                  )}
                  <div className="flex items-center gap-2 text-[10px] font-medium">
                    <span style={{ color: "#a78bfa" }} title="Grabbed">
                      ↓ {h.grabbed}
                    </span>
                    <span style={{ color: "#22c55e" }} title="Imported">
                      ✓ {h.imported}
                    </span>
                    <span style={{ color: "#ef4444" }} title="Failed">
                      ✕ {h.failed}
                    </span>
                    <span className="text-theme-text-muted ml-auto">
                      {h.total}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.instances", "Instances"),
            value: instanceCount,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.total", "Total"),
            value: totalItems,
            color: "var(--theme-primary)",
          },
          {
            label: t("dashboard.charts.active", "Active"),
            value: totalActive,
            color: "#22c55e",
          },
          {
            label: t("dashboard.charts.queued", "Queued"),
            value: totalQueued,
            color: "#a78bfa",
          },
          {
            label: t("dashboard.charts.completedToday", "Completed Today"),
            value: totalCompletedToday,
            color: "#22c55e",
          },
          {
            label: t("dashboard.charts.stuck", "Stuck"),
            value: totalStuck,
            color: "#ef4444",
          },
        ]}
      />
    </ChartCard>
  );
}

function UploadsCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data: status } = useQuery({
    queryKey: ["dash-uploader-status"],
    queryFn: () => uploaderApi.getStatus().catch(() => null),
    refetchInterval: 30000,
    staleTime: 15000,
  });
  const { data: inProgress } = useQuery({
    queryKey: ["dash-uploader-inprogress"],
    queryFn: () => uploaderApi.getInProgress().catch(() => null),
    refetchInterval: 5000,
    staleTime: 2000,
  });
  const { data: failedCount } = useQuery({
    queryKey: ["dash-uploader-failed"],
    queryFn: () => uploaderApi.getFailedCount().catch(() => null),
    refetchInterval: 15000,
    staleTime: 10000,
  });
  const { data: queue } = useQuery({
    queryKey: ["dash-uploader-queue"],
    queryFn: () => uploaderApi.getQueue().catch(() => null),
    refetchInterval: 15000,
    staleTime: 10000,
  });
  const { data: completedToday } = useQuery({
    queryKey: ["dash-uploader-completed-today"],
    queryFn: () => uploaderApi.getCompletedTodayStats().catch(() => null),
    refetchInterval: 30000,
    staleTime: 15000,
  });
  const { data: lastCompleted } = useQuery({
    queryKey: ["dash-uploader-last-completed"],
    queryFn: () => uploaderApi.getCompleted(1, 1).catch(() => null),
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const active = Number(
    inProgress?.jobs?.length ??
      (Array.isArray(inProgress) ? inProgress.length : 0),
  );
  const failed = Number(failedCount?.count ?? 0);
  const queued = Number(queue?.files?.length ?? 0);
  const total = active + failed + queued;
  const todayCount = Number(completedToday?.count ?? 0);
  const lastJob = Array.isArray(lastCompleted?.jobs)
    ? lastCompleted.jobs[0]
    : null;
  const lastFile = lastJob?.file_name || "";
  const lastWhen = lastJob?.time_end_clean || lastJob?.time_end || "";

  // Hide entire card when uploader is not configured (backend marks responses
  // with `not_configured: true` when nothing is set up).
  const notConfigured = !!(
    inProgress?.not_configured ||
    queue?.not_configured ||
    failedCount?.not_configured ||
    completedToday?.not_configured ||
    (status && status.connected === false && status.error === "Not configured")
  );
  if (notConfigured) return null;

  // Status: Uploading (active>0) → Online (started, idle) → Offline (stopped/unreachable)
  const connected = status ? status.connected !== false : true;
  const rawStatus = (status?.status || "").toLowerCase();
  let statusLabel;
  let statusColor;
  if (!connected) {
    statusLabel = t("dashboard.charts.offline", "Offline");
    statusColor = "#ef4444";
  } else if (active > 0) {
    statusLabel = t("dashboard.charts.uploading", "Uploading");
    statusColor = "#22c55e";
  } else if (rawStatus.includes("stopped") || rawStatus.includes("error")) {
    statusLabel = t("dashboard.charts.offline", "Offline");
    statusColor = "#94a3b8";
  } else {
    statusLabel = t("dashboard.charts.online", "Online");
    statusColor = "#22d3ee";
  }

  return (
    <ChartCard
      icon={Upload}
      title={t("dashboard.charts.uploads", "Uploads")}
      onClick={() => navigate("/uploader")}
      footer={`1 ${t("dashboard.charts.instance", "instance")} • ${
        connected
          ? t("dashboard.charts.online", "online")
          : t("dashboard.charts.offline", "offline")
      } • ${total} ${t("dashboard.charts.items", "items")}`}
    >
      <div className="flex items-center justify-around w-full px-2 sm:px-4">
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (active / total) * 100 : 0}
            color="#22d3ee"
            size={80}
            thickness={10}
            centerLabel={active}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.active", "Active")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (queued / total) * 100 : 0}
            color="#a78bfa"
            size={80}
            thickness={10}
            centerLabel={queued}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.queued", "Queued")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (failed / total) * 100 : 0}
            color="#ef4444"
            size={80}
            thickness={10}
            centerLabel={failed}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.failed", "Failed")}
          </span>
        </div>
      </div>
      {lastFile && (
        <div className="w-full px-1">
          <div className="flex flex-col gap-1 p-2 rounded-lg bg-theme-hover border border-theme min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-theme-text truncate">
                {t("dashboard.charts.lastUpload", "Last Upload")}
              </span>
              <span
                className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0"
                style={{
                  color: "#22c55e",
                  backgroundColor: "#22c55e20",
                }}
              >
                {t("dashboard.charts.completed", "Completed")}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span
                className="text-[10px] text-theme-text-muted truncate"
                title={lastFile}
              >
                <span className="text-theme-text-muted/70 mr-1">
                  {t("dashboard.charts.lastItem", "Last")}:
                </span>
                <span className="text-theme-text">{lastFile}</span>
              </span>
              {lastWhen && (
                <span className="text-[10px] text-theme-text-muted shrink-0">
                  {lastWhen}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.total", "Total"),
            value: total,
            color: "var(--theme-primary)",
          },
          {
            label: t("dashboard.charts.active", "Active"),
            value: active,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.queued", "Queued"),
            value: queued,
            color: "#a78bfa",
          },
          {
            label: t("dashboard.charts.failed", "Failed"),
            value: failed,
            color: "#ef4444",
          },
          {
            label: t("dashboard.charts.uploadedToday", "Uploaded Today"),
            value: todayCount,
            color: "#22c55e",
          },
          {
            label: t("dashboard.charts.status", "Status"),
            value: statusLabel,
            color: statusColor,
          },
        ]}
      />
    </ChartCard>
  );
}

function PosterizarrCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState(null);

  const { data: instData } = useQuery({
    queryKey: ["posterizarr-instances"],
    queryFn: async () => {
      try {
        return await api.get("/posterizarr/instances");
      } catch {
        return { instances: [] };
      }
    },
    staleTime: 60000,
    refetchInterval: 60000,
  });
  const instances = instData?.instances || [];

  const { data: agg } = useQuery({
    queryKey: ["dash-posterizarr", instances.map((i) => i.id).join(",")],
    queryFn: async () => {
      const ids = instances.length > 0 ? instances.map((i) => i.id) : [null];
      const results = await Promise.all(
        ids.map(async (id) => {
          try {
            const url = id
              ? `/posterizarr/dashboard?instance_id=${encodeURIComponent(id)}`
              : "/posterizarr/dashboard";
            const histUrl = id
              ? `/posterizarr/runtime-history?instance_id=${encodeURIComponent(id)}&limit=1`
              : "/posterizarr/runtime-history?limit=1";
            const [res, hist] = await Promise.all([
              api.get(url).catch(() => null),
              api.get(histUrl).catch(() => null),
            ]);
            const latest = Array.isArray(hist?.history)
              ? hist.history[0]
              : null;
            return [id ?? "_default", { ...(res || {}), _latest: latest }];
          } catch {
            return [id ?? "_default", null];
          }
        }),
      );
      return { byInstance: Object.fromEntries(results) };
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  // /posterizarr/dashboard returns { status: { running, manual_running, scheduler_running }, ... }
  const byInstance = agg?.byInstance || {};
  const items =
    selectedId == null
      ? Object.values(byInstance).filter(Boolean)
      : byInstance[selectedId]
        ? [byInstance[selectedId]]
        : [];
  let running = 0;
  let idle = 0;
  let error = 0;
  let manual = 0;
  let scheduler = 0;
  let scriptErrors = 0;
  items.forEach((d) => {
    if (d?.success === false || d?.error) {
      error += 1;
      return;
    }
    const status = d?.status || {};
    if (status.manual_running === true) manual += 1;
    if (status.scheduler_running === true) scheduler += 1;
    const isRunning =
      status.running === true ||
      status.manual_running === true ||
      status.scheduler_running === true;
    if (isRunning) running += 1;
    else idle += 1;
    scriptErrors += Number(d?._latest?.errors) || 0;
  });
  const totalInst = running + idle + error;

  const formatLastRun = (ts) => {
    if (!ts) return "—";
    try {
      const d = new Date(ts);
      if (isNaN(d.getTime())) return "—";
      const dd = String(d.getDate()).padStart(2, "0");
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const yyyy = d.getFullYear();
      const hh = String(d.getHours()).padStart(2, "0");
      const mi = String(d.getMinutes()).padStart(2, "0");
      return `${dd}.${mm}.${yyyy} ${hh}:${mi}`;
    } catch {
      return "—";
    }
  };

  // Per-instance state for donuts
  const instanceList =
    instances.length > 0
      ? instances
      : [
          {
            id: "_default",
            name: t("dashboard.charts.posterizarr", "Posterizarr"),
          },
        ];
  const perInstance = instanceList.map((inst) => {
    const d = byInstance[inst.id];
    const status = d?.status || {};
    const hasError = !!d && (d?.success === false || d?.error);
    const manualOn = status.manual_running === true;
    const schedulerOn = status.scheduler_running === true;
    const runningOn = status.running === true && !manualOn && !schedulerOn;
    const isIdle = !hasError && !manualOn && !schedulerOn && !runningOn;
    let state = "idle";
    if (hasError) state = "error";
    else if (manualOn) state = "manual";
    else if (schedulerOn) state = "scheduler";
    else if (runningOn) state = "running";
    return {
      id: inst.id,
      name: inst.name || inst.id,
      state,
      isIdle,
      latest: d?._latest || null,
      scriptErrors: Number(d?._latest?.errors) || 0,
      segments: [
        { value: runningOn ? 1 : 0, color: "#22d3ee" },
        { value: manualOn ? 1 : 0, color: "#a78bfa" },
        { value: schedulerOn ? 1 : 0, color: "#f59e0b" },
        { value: hasError ? 1 : 0, color: "#ef4444" },
      ],
    };
  });

  if (instData !== undefined && instances.length === 0) return null;

  // byInstance[id] is null when the per-instance fetch failed.
  const postOnline = (
    instances.length > 0 ? instances : [{ id: "_default" }]
  ).filter((inst) => byInstance[inst.id]).length;
  const postTotal = instances.length || 1;
  const postOffline = Math.max(0, postTotal - postOnline);

  return (
    <ChartCard
      icon={ImageIcon}
      title={t("dashboard.charts.posterizarr", "Posterizarr")}
      onClick={() => navigate("/posterizarr")}
      footer={`${postTotal} ${t(
        "dashboard.charts.instances",
        "instance(s)",
      )} \u2022 ${postOnline} ${t("dashboard.charts.online", "online")}${
        postOffline > 0
          ? ` \u2022 ${postOffline} ${t("dashboard.charts.offline", "offline")}`
          : ""
      }`}
    >
      <div className="flex items-center justify-around w-full px-2 sm:px-4 flex-wrap gap-4 sm:gap-6 xl:gap-8">
        {perInstance.map((inst) => {
          const isActive = selectedId === inst.id;
          return (
            <button
              key={inst.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedId(isActive ? null : inst.id);
              }}
              className={`flex flex-col items-center gap-2 min-w-0 rounded-lg p-1 transition-all cursor-pointer ${
                isActive
                  ? "ring-2 ring-theme-primary bg-theme-primary/5"
                  : "hover:ring-2 hover:ring-theme-primary hover:bg-theme-hover"
              }`}
            >
              <MiniMulti
                segments={inst.segments}
                size={86}
                thickness={9}
                centerLabel={
                  inst.isIdle
                    ? "-"
                    : inst.state === "error"
                      ? t("dashboard.charts.error", "Error")
                      : inst.state === "manual"
                        ? t("dashboard.charts.manual", "Manual")
                        : inst.state === "scheduler"
                          ? t("dashboard.charts.scheduler", "Scheduler")
                          : t("dashboard.charts.running", "Running")
                }
              />
              <span className="text-[10px] uppercase tracking-wide text-theme-text-muted truncate max-w-[110px] text-center">
                {inst.name}
              </span>
            </button>
          );
        })}
      </div>
      {perInstance.some((i) => i.latest) && (
        <div
          className={`w-full grid gap-1.5 ${
            perInstance.filter((i) => selectedId == null || selectedId === i.id)
              .length <= 1
              ? "grid-cols-1"
              : "grid-cols-1 sm:grid-cols-2"
          }`}
        >
          {perInstance
            .filter((i) => selectedId == null || selectedId === i.id)
            .map((i) => (
              <div
                key={`pz-last-${i.id}`}
                className="flex flex-col gap-1 p-2 rounded-lg bg-theme-hover border border-theme min-w-0"
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="text-[11px] font-semibold text-theme-text truncate">
                    {i.name}
                  </span>
                  {i.latest?.mode && (
                    <span
                      className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0"
                      style={{
                        color: "var(--theme-primary)",
                        backgroundColor: "var(--theme-primary, #6366f1)20",
                      }}
                    >
                      {i.latest.mode}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="text-theme-text-muted">
                    {t("dashboard.charts.lastRun", "Last Run")}
                  </span>
                  <span className="font-semibold text-theme-text truncate">
                    {i.latest
                      ? formatLastRun(
                          i.latest.end_time ||
                            i.latest.start_time ||
                            i.latest.timestamp,
                        )
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="text-theme-text-muted">
                    {t("dashboard.charts.scriptErrors", "Script Errors")}
                  </span>
                  <span
                    className={`font-semibold ${i.scriptErrors > 0 ? "text-rose-400" : "text-emerald-400"}`}
                  >
                    {i.scriptErrors}
                  </span>
                </div>
              </div>
            ))}
        </div>
      )}
      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.instances", "Instances"),
            value: totalInst,
            color: "var(--theme-primary)",
          },
          {
            label: t("dashboard.charts.running", "Running"),
            value: running,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.idle", "Idle"),
            value: idle,
            color: "#94a3b8",
          },
          {
            label: t("dashboard.charts.scriptErrors", "Script Errors"),
            value: scriptErrors,
            color: scriptErrors > 0 ? "#fb7185" : "#22c55e",
          },
          {
            label: t("dashboard.charts.manual", "Manual"),
            value: manual,
            color: "#a78bfa",
          },
          {
            label: t("dashboard.charts.scheduler", "Scheduler"),
            value: scheduler,
            color: "#22c55e",
          },
        ]}
      />
    </ChartCard>
  );
}

function AutoscanCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState(null);

  const { data } = useQuery({
    queryKey: ["dash-autoscan"],
    queryFn: async () => {
      try {
        return await api.get("/autoscan/dashboard");
      } catch {
        return null;
      }
    },
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const allInstances = Array.isArray(data?.instances)
    ? data.instances
    : data
      ? [data]
      : [];
  const instanceList = allInstances.map((inst, i) => ({
    id: inst?.id ?? inst?.instance_id ?? inst?.name ?? `as-${i}`,
    name: inst?.name || inst?.id || `Instance ${i + 1}`,
  }));
  const instances =
    selectedId == null
      ? allInstances
      : allInstances.filter((inst, i) => {
          const id = inst?.id ?? inst?.instance_id ?? inst?.name ?? `as-${i}`;
          return id === selectedId;
        });

  let queue = 0;
  let processed = 0;
  let failed = 0;
  let targets = 0;
  let targetsUp = 0;
  instances.forEach((inst) => {
    const stats = inst?.stats || {};
    const config = inst?.config || {};
    const qLen = Array.isArray(inst?.queue) ? inst.queue.length : 0;
    queue += Number(stats.scans_remaining ?? qLen ?? 0) || 0;
    processed += Number(stats.scans_processed ?? 0) || 0;
    failed += Number(stats.scans_failed ?? stats.errors ?? 0) || 0;

    // Flatten config.targets (object keyed by type → array or object of configs)
    const targetsAvailable = stats.targets_available || {};
    const resolveAvailable = (displayName, type, url) => {
      if (!targetsAvailable || typeof targetsAvailable !== "object")
        return true;
      const candidates = [
        displayName,
        type,
        url,
        typeof displayName === "string" ? displayName.toLowerCase() : null,
        typeof type === "string" ? type.toLowerCase() : null,
      ].filter(Boolean);
      for (const key of candidates) {
        if (key in targetsAvailable) return targetsAvailable[key] !== false;
      }
      return true;
    };
    const configTargets = config.targets || {};
    Object.entries(configTargets).forEach(([type, items]) => {
      if (!items) return;
      const list = Array.isArray(items)
        ? items
        : typeof items === "object"
          ? Object.entries(items).map(([name, cfg]) => ({
              ...(cfg || {}),
              _name: name,
            }))
          : [];
      list.forEach((cfg, idx) => {
        const c = cfg || {};
        const displayName =
          c.name || c._name || (list.length > 1 ? `${type} ${idx + 1}` : type);
        targets += 1;
        if (resolveAvailable(displayName, type, c.url)) targetsUp += 1;
      });
    });
  });

  const max = Math.max(1, queue, processed, failed);

  // Latest scan record PER TARGET (across all selected instances)
  const recentScans = (() => {
    const byTarget = new Map();
    instances.forEach((inst, i) => {
      const id = inst?.id ?? inst?.instance_id ?? inst?.name ?? `as-${i}`;
      const name = inst?.name || inst?.id || `Instance ${i + 1}`;
      const hist = Array.isArray(inst?.history) ? inst.history : [];
      hist.forEach((h) => {
        const rawTarget =
          h?.target || h?.target_name || h?.targetType || "unknown";
        const m = String(rawTarget).match(/^[a-zA-Z0-9_\-]+/);
        const targetKey = (m ? m[0] : String(rawTarget)).toLowerCase();
        const ts = new Date(
          h?.completed_at ||
            h?.attempted_at ||
            h?.timestamp ||
            h?.time ||
            h?.date ||
            h?.created_at ||
            0,
        ).getTime();
        const prev = byTarget.get(targetKey);
        if (!prev || ts > prev._ts) {
          byTarget.set(targetKey, {
            target: targetKey,
            instanceId: id,
            instanceName: name,
            latest: h,
            _ts: ts,
          });
        }
      });
    });
    return Array.from(byTarget.values()).sort((a, b) => b._ts - a._ts);
  })();

  const formatScanRelative = (raw) => {
    if (!raw) return "—";
    const ts = new Date(raw).getTime();
    if (!ts || isNaN(ts)) return "—";
    const diff = Date.now() - ts;
    const sec = Math.floor(diff / 1000);
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const d = Math.floor(hr / 24);
    return `${d}d`;
  };

  if (data !== undefined && allInstances.length === 0) return null;

  // An instance is considered online when it contains a stats or config object.
  const autoscanOnline = allInstances.filter(
    (inst) => inst && (inst.stats || inst.config),
  ).length;
  const autoscanOffline = Math.max(0, allInstances.length - autoscanOnline);

  return (
    <ChartCard
      icon={Scan}
      title={t("dashboard.charts.autoscan", "Autoscan")}
      onClick={() => navigate("/autoscan")}
      tabs={
        <InstanceToggle
          instances={instanceList}
          value={selectedId}
          onChange={setSelectedId}
          allLabel={t("dashboard.charts.all", "All")}
        />
      }
      footer={`${allInstances.length} ${t(
        "dashboard.charts.instances",
        "instance(s)",
      )} \u2022 ${autoscanOnline} ${t("dashboard.charts.online", "online")}${
        autoscanOffline > 0
          ? ` \u2022 ${autoscanOffline} ${t("dashboard.charts.offline", "offline")}`
          : ""
      }`}
    >
      <div className="flex items-center justify-around w-full px-2 sm:px-4">
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={(queue / max) * 100}
            color="#a78bfa"
            size={80}
            thickness={10}
            centerLabel={queue}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.queue", "Queue")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={(processed / max) * 100}
            color="#22c55e"
            size={80}
            thickness={10}
            centerLabel={processed}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.processed", "Processed")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={(failed / max) * 100}
            color="#ef4444"
            size={80}
            thickness={10}
            centerLabel={failed}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.failed", "Failed")}
          </span>
        </div>
      </div>
      {recentScans.length > 0 && (
        <div className="w-full flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] uppercase tracking-wide text-theme-text-muted font-semibold">
              {t("dashboard.charts.recentScans", "Recent Scans")}
            </span>
            <span className="text-[10px] text-theme-text-muted">
              {recentScans.length} {t("dashboard.charts.targets", "target(s)")}
            </span>
          </div>
          <div
            className={`grid gap-1.5 ${recentScans.length <= 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}
          >
            {recentScans.slice(0, 6).map((r) => {
              const h = r.latest;
              const status = String(h.status || "").toLowerCase();
              const ok = status === "success" || status === "ok";
              const failedScan = status === "failed" || status === "error";
              const badgeColor = ok
                ? "#22c55e"
                : failedScan
                  ? "#ef4444"
                  : "#94a3b8";
              const badgeLabel = h.status || "—";
              const folder = h.folder || h.path || h.file || "—";
              const ts =
                h.completed_at ||
                h.attempted_at ||
                h.timestamp ||
                h.time ||
                h.date ||
                h.created_at;
              return (
                <div
                  key={`scan-${r.target}`}
                  className="flex flex-col gap-1 p-2 rounded-lg bg-theme-hover border border-theme min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span
                      className="text-[11px] font-semibold lowercase truncate"
                      style={{ color: "#a78bfa" }}
                    >
                      {r.target}
                    </span>
                    <span
                      className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0"
                      style={{
                        color: badgeColor,
                        backgroundColor: `${badgeColor}20`,
                      }}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                  <div
                    className="flex items-center justify-between gap-2 min-w-0"
                    title={folder}
                  >
                    <span className="text-[10px] text-theme-text-muted truncate">
                      <span className="text-theme-text-muted/70 mr-1">
                        {t("dashboard.charts.lastItem", "Last")}:
                      </span>
                      <span className="text-theme-text font-mono">
                        {folder}
                      </span>
                    </span>
                    <span className="text-[10px] text-theme-text-muted shrink-0">
                      {formatScanRelative(ts)}
                    </span>
                  </div>
                  {instances.length > 1 && (
                    <div className="flex items-center gap-1 text-[10px]">
                      <span className="text-theme-text-muted/70">
                        {t("dashboard.charts.instance", "Instance")}:
                      </span>
                      <span className="font-semibold text-theme-text truncate">
                        {r.instanceName}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.instances", "Instances"),
            value: allInstances.length,
            color: "var(--theme-primary)",
          },
          {
            label: t("dashboard.charts.targets", "Targets"),
            value: targets,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.queue", "Queue"),
            value: queue,
            color: "#a78bfa",
          },
          {
            label: t("dashboard.charts.processed", "Processed"),
            value: processed,
            color: "#22c55e",
          },
          {
            label: t("dashboard.charts.targetsUp", "Targets Up"),
            value: targetsUp,
            color: "#f59e0b",
          },
          {
            label: t("dashboard.charts.failed", "Failed"),
            value: failed,
            color: "#ef4444",
          },
        ]}
      />
    </ChartCard>
  );
}

/* -------------------------------------------------------------------------- */
/*  Grid wrapper                                                              */
/* -------------------------------------------------------------------------- */

function VodSyncCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data: stats, dataUpdatedAt: statsUpdatedAt } = useQuery({
    queryKey: ["dash-vodsync-stats"],
    queryFn: () => api.get("/vodpanel/stats"),
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const { data: peaks } = useQuery({
    queryKey: ["dash-vodsync-peaks"],
    queryFn: async () => {
      try {
        return await api.get("/plex/stats/daily-peaks?days=30");
      } catch {
        return null;
      }
    },
    refetchInterval: 60000,
    staleTime: 30000,
  });

  // VOD Sync reads live connections from the VOD panel (vod_panel settings)
  const { data: settingsData } = useQuery({
    queryKey: ["dash-vodsync-settings"],
    queryFn: async () => {
      try {
        return await api.get("/settings");
      } catch {
        return null;
      }
    },
    staleTime: 60000,
    refetchInterval: 60000,
  });
  const vodPanel = settingsData?.vod_panel;
  const configured =
    !!vodPanel?.url && !!vodPanel?.access_code && !!vodPanel?.api_key;
  const syncEnabled = settingsData?.plex_sync?.enabled !== false;

  const { data: liveCount } = useQuery({
    queryKey: ["vodConnections"],
    queryFn: () => fetchVodConnections(),
    // Only on-demand streams (movies + series), like the stored peak
    select: (data) =>
      (data?.connections || []).filter(
        (c) => c.stream_type === "movie" || c.stream_type === "series",
      ).length,
    refetchInterval: 10000,
    staleTime: 5000,
    retry: false,
    enabled: configured && syncEnabled,
    placeholderData: (previousData) => previousData,
  });
  const activeStreams = liveCount || 0;

  const allTimePeak = Number(stats?.peak_concurrent ?? 0) || 0;

  const peakRows = Array.isArray(peaks?.daily_peaks)
    ? peaks.daily_peaks
    : Array.isArray(peaks)
      ? peaks
      : [];
  const weeklyPeakRows = [...peakRows]
    .sort((a, b) =>
      String(a?.date || a?.fullLabel || a?.label || "").localeCompare(
        String(b?.date || b?.fullLabel || b?.label || ""),
      ),
    )
    .slice(-7);
  const todayIso = new Date().toISOString().split("T")[0];
  const todayPeak = Number(
    peakRows.find((p) => (p?.date || "").startsWith(todayIso))?.peak ?? 0,
  );
  const last7 = weeklyPeakRows;
  const last7Values = last7.map((p) => Number(p?.peak) || 0);
  const weekPeak = last7Values.length ? Math.max(...last7Values) : 0;
  const weekMin = last7Values.length ? Math.min(...last7Values) : 0;
  const weekAvg = last7Values.length
    ? Math.round(last7Values.reduce((a, b) => a + b, 0) / last7Values.length)
    : 0;
  const daysTracked = peakRows.slice(-30).length;
  const lastFetch = statsUpdatedAt
    ? new Date(statsUpdatedAt).toLocaleString()
    : "—";

  // Hide the card when VOD Sync is disabled or no panel is configured
  if (settingsData && (!syncEnabled || !configured)) return null;

  return (
    <ChartCard
      icon={RefreshCcw}
      title={t("dashboard.charts.vodSync", "VOD Sync")}
      onClick={() => navigate("/vod-streams-history")}
      footer={
        configured
          ? `${t("dashboard.charts.lastFetch", "Last data fetch")}: ${lastFetch}`
          : t("dashboard.charts.notConfigured", "Not configured")
      }
    >
      {/* Live streams on the VOD-Sync Plex instance */}
      <div className="flex items-start justify-center gap-6 sm:gap-10 w-full">
        <div className="flex flex-col items-center gap-2 min-w-0">
          <MiniRing
            percent={
              allTimePeak > 0
                ? Math.min(100, (activeStreams / allTimePeak) * 100)
                : activeStreams > 0
                  ? 100
                  : 0
            }
            color="#22c55e"
            size={86}
            thickness={9}
            centerLabel={activeStreams}
          />
          <div className="text-center min-w-0">
            <p className="text-xs uppercase tracking-wide text-theme-text-muted leading-tight">
              {t("dashboard.charts.vodStreams", "VOD Streams")}
            </p>
            <p className="text-xs text-theme-text-muted">
              {t("dashboard.charts.now", "now")}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 min-w-0">
          <MiniRing
            percent={allTimePeak > 0 ? 100 : 0}
            color="#fbbf24"
            size={86}
            thickness={9}
            centerLabel={
              <span className="flex flex-col items-center justify-center leading-none gap-0.5">
                <Crown
                  size={14}
                  style={{ color: "#fbbf24", fill: "#fbbf24" }}
                />
                <span className="text-2xl font-bold text-theme-text leading-none">
                  {allTimePeak}
                </span>
              </span>
            }
          />
          <div className="text-center min-w-0">
            <p className="text-xs uppercase tracking-wide text-theme-text-muted leading-tight">
              {t("dashboard.charts.highestPeak", "Highest Peak")}
            </p>
            <p className="text-xs text-theme-text-muted">
              {t("dashboard.charts.allTime", "all-time")}
            </p>
          </div>
        </div>
      </div>

      {/* 7-day peak trend mini bar chart */}
      {peakRows.length > 0 && (
        <div className="w-full">
          <div className="flex items-end justify-between gap-1 h-16 px-1">
            {weeklyPeakRows.map((p, i) => {
              const v = Number(p?.peak) || 0;
              const h = weekPeak > 0 ? (v / weekPeak) * 100 : 0;
              const date = p?.date || "";
              const isPeak = v === weekPeak && weekPeak > 0;
              const isMin =
                v === weekMin && weekMin > 0 && weekPeak !== weekMin;
              const isWeekend = isWeekendDate(date);
              const label = getWeekdayLabel(date);

              let backgroundColor = isWeekend ? "#4ade80" : "#06b6d4";
              if (isMin) backgroundColor = "#fb7185";
              if (isPeak) backgroundColor = "#fbbf24";

              return (
                <div
                  key={i}
                  className="flex-1 flex flex-col items-center gap-1 min-w-0"
                  title={`${date}: ${v}`}
                >
                  <div className="w-full flex items-end justify-center h-12 relative">
                    <div
                      className="w-full rounded-t transition-all relative flex items-start justify-center"
                      style={{
                        height: `${Math.max(2, h)}%`,
                        backgroundColor,
                      }}
                    >
                      {v > 0 && (
                        <span className="text-[10px] font-bold text-white leading-none mt-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
                          {v}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-[9px] text-theme-text-muted leading-none">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.allTimePeak", "All-Time Peak"),
            value: allTimePeak,
            color: "#a78bfa",
          },
          {
            label: t("dashboard.charts.weekPeak", "7-Day Peak"),
            value: weekPeak,
            color: "#f59e0b",
          },
          {
            label: t("dashboard.charts.weekAvg", "7-Day Avg"),
            value: weekAvg,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.todayPeak", "Today"),
            value: todayPeak,
            color: "#f472b6",
          },
          {
            label: t("dashboard.charts.daysTracked", "Days Tracked"),
            value: daysTracked,
            color: "#22c55e",
          },
        ]}
      />
    </ChartCard>
  );
}

function WebplayerCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data: stats } = useQuery({
    queryKey: ["dash-webplayer-stats"],
    queryFn: async () => {
      try {
        return await api.get("/webplayer/status");
      } catch {
        return null;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const { data: peaks } = useQuery({
    queryKey: ["dash-webplayer-peaks"],
    queryFn: async () => {
      try {
        return await api.get("/webplayer/peak-stats");
      } catch {
        return null;
      }
    },
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const { data: webplayerStats } = useQuery({
    queryKey: ["dash-webplayer-full-stats"],
    queryFn: async () => {
      try {
        return await api.get("/webplayer/stats");
      } catch {
        return null;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const { data: liveMetrics } = useQuery({
    queryKey: ["dash-webplayer-live"],
    queryFn: async () => {
      try {
        return await api.get("/webplayer/live-metrics");
      } catch {
        return null;
      }
    },
    refetchInterval: 10000,
    staleTime: 5000,
  });

  const activeSessions =
    pickNumberFromPaths(
      webplayerStats,
      [
        "transcode.sessionsRunning",
        "transcode.activeSessions",
        "transcode.currentSessions",
        "transcode.runningSessions",
      ],
      Number.NaN,
    ) ||
    pickNumberFromPaths(
      liveMetrics,
      [
        "current_sessions",
        "activeStreams",
        "streams",
        "sessionsRunning",
        "transcode.sessionsRunning",
        "transcode.activeSessions",
      ],
      0,
    );
  const allTimePeak = Number(peaks?.max_peak ?? 0) || 0;
  const configured = stats?.connected === true && !stats?.not_configured;
  const uptime = stats?.uptime ?? stats?.timestamp ?? 0;

  const peakRows = Array.isArray(peaks?.daily)
    ? peaks.daily
    : Array.isArray(peaks)
      ? peaks
      : [];
  const weeklyPeakRows = [...peakRows]
    .sort((a, b) => {
      const left = parsePeakDateValue(a?.date || a?.fullLabel || a?.label) ?? 0;
      const right =
        parsePeakDateValue(b?.date || b?.fullLabel || b?.label) ?? 0;
      return left - right;
    })
    .slice(-7);
  const todayIso = new Date().toISOString().split("T")[0];
  const todayValue = parsePeakDateValue(todayIso);
  const todayRow = peakRows.find(
    (p) =>
      (p?.date || p?.fullLabel || p?.label || "").startsWith(todayIso) ||
      parsePeakDateValue(p?.date || p?.fullLabel || p?.label) === todayValue,
  );
  const todayPeak = Number(
    todayRow?.value ?? weeklyPeakRows[weeklyPeakRows.length - 1]?.value ?? 0,
  );
  const last7 = weeklyPeakRows;
  const last7Values = last7.map((p) => Number(p?.value) || 0);
  const weekPeak = last7Values.length ? Math.max(...last7Values) : 0;
  const weekMin = last7Values.length ? Math.min(...last7Values) : 0;
  const weekMinIdx = last7Values.findIndex((v) => v === weekMin);
  const weekAvg = last7Values.length
    ? Math.round(last7Values.reduce((a, b) => a + b, 0) / last7Values.length)
    : 0;
  const daysTracked = peakRows.slice(-30).length;
  const lastUpdated =
    peaks?.timestamp || stats?.timestamp
      ? new Date(peaks?.timestamp || stats?.timestamp).toLocaleString()
      : "—";

  if (!configured) {
    return null;
  }

  return (
    <ChartCard
      icon={Tv2}
      title={t("dashboard.charts.webplayer", "Webplayer")}
      onClick={() => navigate("/webplayer")}
      footer={`${t("dashboard.charts.lastSync", "Last sync")}: ${lastUpdated}`}
    >
      {/* Current sessions and peak */}
      <div className="flex items-start justify-center gap-6 sm:gap-10 w-full">
        <div className="flex flex-col items-center gap-2 min-w-0">
          <MiniRing
            percent={
              allTimePeak > 0
                ? Math.min(100, (activeSessions / allTimePeak) * 100)
                : activeSessions > 0
                  ? 100
                  : 0
            }
            color="#06b6d4"
            size={86}
            thickness={9}
            centerLabel={activeSessions}
          />
          <div className="text-center min-w-0">
            <p className="text-xs uppercase tracking-wide text-theme-text-muted leading-tight">
              {t("dashboard.charts.currentSessions", "Current Sessions")}
            </p>
            <p className="text-xs text-theme-text-muted">
              {t("dashboard.charts.now", "now")}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 min-w-0">
          <MiniRing
            percent={allTimePeak > 0 ? 100 : 0}
            color="#fbbf24"
            size={86}
            thickness={9}
            centerLabel={
              <span className="flex flex-col items-center justify-center leading-none gap-0.5">
                <Crown
                  size={14}
                  style={{ color: "#fbbf24", fill: "#fbbf24" }}
                />
                <span className="text-2xl font-bold text-theme-text leading-none">
                  {allTimePeak}
                </span>
              </span>
            }
          />
          <div className="text-center min-w-0">
            <p className="text-xs uppercase tracking-wide text-theme-text-muted leading-tight">
              {t("dashboard.charts.peakSessions", "Peak Sessions")}
            </p>
            <p className="text-xs text-theme-text-muted">
              {t("dashboard.charts.allTime", "all-time")}
            </p>
          </div>
        </div>
      </div>

      {/* 7-day peak trend mini bar chart */}
      {peakRows.length > 0 && (
        <div className="w-full">
          <div className="flex items-end justify-between gap-1 h-16 px-1">
            {weeklyPeakRows.map((p, i) => {
              const v = Number(p?.value) || 0;
              const h = weekPeak > 0 ? (v / weekPeak) * 100 : 0;
              const isPeak = v === weekPeak && weekPeak > 0;
              const isMin = i === weekMinIdx && weekPeak !== weekMin;
              const rawDate = p?.date || p?.fullLabel || p?.label || "";
              const parsedDate = parsePeakDateValue(rawDate);
              const relativeOffset = weeklyPeakRows.length - 1 - i;
              const relativeDate = new Date();
              relativeDate.setDate(relativeDate.getDate() - relativeOffset);
              const isWeekend =
                parsedDate != null
                  ? isWeekendDate(rawDate)
                  : [0, 6].includes(relativeDate.getDay());
              const label =
                parsedDate != null
                  ? getWeekdayLabel(rawDate)
                  : getRelativeWeekdayLabel(relativeOffset);

              let backgroundColor = isWeekend ? "#4ade80" : "#06b6d4";
              if (isMin) backgroundColor = "#fb7185";
              if (isPeak) backgroundColor = "#fbbf24";

              return (
                <div
                  key={i}
                  className="flex-1 flex flex-col items-center gap-1 min-w-0"
                  title={`${p?.label || ""}: ${v}`}
                >
                  <div className="w-full flex items-end justify-center h-12 relative">
                    <div
                      className="w-full rounded-t transition-all relative flex items-start justify-center"
                      style={{
                        height: `${Math.max(2, h)}%`,
                        backgroundColor,
                      }}
                    >
                      {v > 0 && (
                        <span className="text-[10px] font-bold text-white leading-none mt-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
                          {v}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-[9px] text-theme-text-muted leading-none">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.peakSessions", "Peak Sessions"),
            value: allTimePeak,
            color: "#fbbf24",
          },
          {
            label: t("dashboard.charts.weekPeak", "7-Day Peak"),
            value: weekPeak,
            color: "#f97316",
          },
          {
            label: t("dashboard.charts.weekAvg", "7-Day Avg"),
            value: weekAvg,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.todayPeak", "Today"),
            value: todayPeak,
            color: "#06b6d4",
          },
          {
            label: t("dashboard.charts.daysTracked", "Days Tracked"),
            value: daysTracked,
            color: "#22c55e",
          },
        ]}
      />
    </ChartCard>
  );
}

function VodPortalCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data } = useQuery({
    queryKey: ["dash-vod-portal"],
    queryFn: async () => {
      try {
        return await api.get("/overseerr/dashboard");
      } catch {
        return null;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const configured = !!data?.configured;
  const reachable = !!data?.reachable;
  const requests = data?.requests || {};
  const issues = data?.issues || {};
  const usersTotal = Number(data?.users_total ?? 0) || 0;

  const reqTotal = Number(requests.total ?? 0) || 0;
  const reqPending = Number(requests.pending ?? 0) || 0;
  const reqApproved = Number(requests.approved ?? 0) || 0;
  const reqDeclined = Number(requests.declined ?? 0) || 0;
  const reqProcessing = Number(requests.processing ?? 0) || 0;
  const reqAvailable = Number(requests.available ?? 0) || 0;
  const reqMovie = Number(requests.movie ?? 0) || 0;
  const reqTv = Number(requests.tv ?? 0) || 0;

  const issTotal = Number(issues.total ?? 0) || 0;
  const issOpen = Number(issues.open ?? 0) || 0;
  const issClosed =
    Number(issues.closed ?? Math.max(0, issTotal - issOpen)) || 0;
  const issVideo = Number(issues.video ?? 0) || 0;
  const issAudio = Number(issues.audio ?? 0) || 0;
  const issSubs = Number(issues.subtitles ?? 0) || 0;
  const issOthers = Number(issues.others ?? 0) || 0;

  if (data !== undefined && !configured) return null;

  return (
    <ChartCard
      icon={Clapperboard}
      title={t("dashboard.charts.vodPortal", "VoD Portal")}
      onClick={() => navigate("/vod-portal")}
      footer={
        configured
          ? reachable
            ? `${reqTotal} ${t("dashboard.charts.requests", "requests")} • ${issOpen} ${t("dashboard.charts.openIssues", "open issues")}`
            : t("dashboard.charts.unreachable", "Unreachable")
          : t("dashboard.charts.notConfigured", "Not configured")
      }
    >
      {!configured ? (
        <EmptyHint
          text={t(
            "dashboard.charts.vodPortalNotConfigured",
            "VoDWisharr / Overseerr not configured",
          )}
        />
      ) : (
        <>
          <div className="flex items-center justify-around w-full px-2 sm:px-4">
            <div className="flex flex-col items-center gap-2">
              <MiniMulti
                segments={[
                  { value: reqPending, color: "#f59e0b" },
                  { value: reqApproved, color: "#22c55e" },
                  { value: reqProcessing, color: "#22d3ee" },
                  { value: reqAvailable, color: "#a78bfa" },
                  { value: reqDeclined, color: "#ef4444" },
                ]}
                size={80}
                thickness={10}
                centerLabel={reqTotal}
              />
              <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
                {t("dashboard.charts.requests", "Requests")}
              </span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <MiniMulti
                segments={[
                  { value: issOpen, color: "#ef4444" },
                  { value: issClosed, color: "#22c55e" },
                ]}
                size={80}
                thickness={10}
                centerLabel={issTotal}
              />
              <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
                {t("dashboard.charts.issues", "Issues")}
              </span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <MiniRing
                percent={usersTotal > 0 ? 100 : 0}
                color="#22d3ee"
                size={80}
                thickness={10}
                centerLabel={usersTotal}
              />
              <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
                {t("dashboard.charts.users", "Users")}
              </span>
            </div>
          </div>
          <Legend
            items={[
              {
                label: t("dashboard.charts.pending", "Pending"),
                value: reqPending,
                color: "#f59e0b",
              },
              {
                label: t("dashboard.charts.approved", "Approved"),
                value: reqApproved,
                color: "#22c55e",
              },
              {
                label: t("dashboard.charts.openIssues", "Open"),
                value: issOpen,
                color: "#ef4444",
              },
            ]}
          />
          <StatGrid
            tiles={[
              {
                label: t("dashboard.charts.movies", "Movies"),
                value: reqMovie,
                color: "var(--theme-primary)",
              },
              {
                label: t("dashboard.charts.tv", "TV"),
                value: reqTv,
                color: "#22d3ee",
              },
              {
                label: t("dashboard.charts.processing", "Processing"),
                value: reqProcessing,
                color: "#22d3ee",
              },
              {
                label: t("dashboard.charts.available", "Available"),
                value: reqAvailable,
                color: "#a78bfa",
              },
              {
                label: t("dashboard.charts.declined", "Declined"),
                value: reqDeclined,
                color: "#ef4444",
              },
              {
                label: t("dashboard.charts.closedIssues", "Closed"),
                value: issClosed,
                color: "#22c55e",
              },
              {
                label: t("dashboard.charts.videoIssues", "Video"),
                value: issVideo,
                color: "#a78bfa",
              },
              {
                label: t("dashboard.charts.audioIssues", "Audio"),
                value: issAudio,
                color: "#f59e0b",
              },
              {
                label: t("dashboard.charts.subtitleIssues", "Subs"),
                value: issSubs,
                color: "#22d3ee",
              },
              {
                label: t("dashboard.charts.otherIssues", "Other"),
                value: issOthers,
                color: "#94a3b8",
              },
            ]}
          />
        </>
      )}
    </ChartCard>
  );
}

function ServersCard() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data: services = [], isFetched: servicesFetched } = useQuery({
    queryKey: ["dash-services"],
    queryFn: async () => {
      try {
        const res = await api.get("/services/");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 15000,
    staleTime: 8000,
  });

  const { data: trafficSummary } = useQuery({
    queryKey: ["dash-services-traffic"],
    queryFn: async () => {
      try {
        return await api.get("/traffic/summary");
      } catch {
        return null;
      }
    },
    refetchInterval: 10000,
    staleTime: 5000,
  });

  const trafficTotals = useMemo(() => {
    const s = trafficSummary || {};
    return {
      bwUp: Number(s.total_bandwidth_up) || 0,
      bwDown: Number(s.total_bandwidth_down) || 0,
      totalUp: Number(s.total_traffic_up) || 0,
      totalDown: Number(s.total_traffic_down) || 0,
      services: Number(s.services_with_traffic) || 0,
    };
  }, [trafficSummary]);

  const formatBandwidth = (mbps) => {
    const v = Number(mbps) || 0;
    if (v < 1) return `${(v * 1024).toFixed(1)} KB/s`;
    return `${v.toFixed(1)} MB/s`;
  };

  const formatTotal = (gb) => {
    const v = Number(gb) || 0;
    if (v >= 1024) return `${(v / 1024).toFixed(2)} TB`;
    if (v < 1) return `${(v * 1024).toFixed(1)} MB`;
    return `${v.toFixed(2)} GB`;
  };

  const total = services.length;
  const online = services.filter((s) => s?.status === "online").length;
  const offline = services.filter((s) => s?.status === "offline").length;
  const problem = services.filter((s) => s?.status === "problem").length;
  const categories = new Set(services.map((s) => s?.category).filter(Boolean))
    .size;
  const avgRt =
    total > 0
      ? Math.round(
          services.reduce((a, s) => a + (Number(s?.response_time) || 0), 0) /
            total,
        )
      : 0;

  if (servicesFetched && services.length === 0) return null;

  return (
    <ChartCard
      icon={Server}
      title={t("dashboard.charts.servers", "Servers")}
      onClick={() => navigate("/services")}
      footer={`${total} ${t("dashboard.charts.services", "service(s)")}`}
    >
      <div className="flex items-center justify-around w-full px-2 sm:px-4">
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (online / total) * 100 : 0}
            color="#22c55e"
            size={80}
            thickness={10}
            centerLabel={online}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.online", "Online")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (problem / total) * 100 : 0}
            color="#f59e0b"
            size={80}
            thickness={10}
            centerLabel={problem}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.problem", "Problem")}
          </span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <MiniRing
            percent={total > 0 ? (offline / total) * 100 : 0}
            color="#ef4444"
            size={80}
            thickness={10}
            centerLabel={offline}
          />
          <span className="text-[10px] uppercase tracking-wide text-theme-text-muted">
            {t("dashboard.charts.offline", "Offline")}
          </span>
        </div>
      </div>
      {trafficTotals.services > 0 && (
        <div className="w-full flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] uppercase tracking-wide text-theme-text-muted font-semibold">
              {t("dashboard.charts.globalTraffic", "Global Traffic")}
            </span>
            <span className="text-[10px] text-theme-text-muted">
              {trafficTotals.services}{" "}
              {t("dashboard.charts.services", "service(s)")}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div
              className="flex flex-col gap-1 p-2 rounded-lg border min-w-0"
              style={{
                backgroundColor: "rgba(34, 197, 94, 0.12)",
                borderColor: "rgba(34, 197, 94, 0.35)",
              }}
            >
              <span className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-theme-text-muted">
                <ArrowUp size={11} style={{ color: "#22c55e" }} />
                {t("dashboard.charts.upload", "Upload")}
              </span>
              <span className="text-sm font-bold" style={{ color: "#22c55e" }}>
                {formatBandwidth(trafficTotals.bwUp)}
              </span>
              <span className="text-[10px] text-theme-text-muted">
                {t("dashboard.charts.totalSent", "Total")}{" "}
                {formatTotal(trafficTotals.totalUp)}
              </span>
            </div>
            <div
              className="flex flex-col gap-1 p-2 rounded-lg border min-w-0"
              style={{
                backgroundColor: "rgba(34, 211, 238, 0.12)",
                borderColor: "rgba(34, 211, 238, 0.35)",
              }}
            >
              <span className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-theme-text-muted">
                <ArrowDown size={11} style={{ color: "#22d3ee" }} />
                {t("dashboard.charts.download", "Download")}
              </span>
              <span className="text-sm font-bold" style={{ color: "#22d3ee" }}>
                {formatBandwidth(trafficTotals.bwDown)}
              </span>
              <span className="text-[10px] text-theme-text-muted">
                {t("dashboard.charts.totalReceived", "Total")}{" "}
                {formatTotal(trafficTotals.totalDown)}
              </span>
            </div>
          </div>
        </div>
      )}
      <StatGrid
        tiles={[
          {
            label: t("dashboard.charts.total", "Total"),
            value: total,
            color: "var(--theme-primary)",
          },
          {
            label: t("dashboard.charts.categories", "Categories"),
            value: categories,
            color: "#22d3ee",
          },
          {
            label: t("dashboard.charts.online", "Online"),
            value: online,
            color: "#22c55e",
          },
          {
            label: t("dashboard.charts.problem", "Problem"),
            value: problem,
            color: "#f59e0b",
          },
          {
            label: t("dashboard.charts.offline", "Offline"),
            value: offline,
            color: "#ef4444",
          },
          {
            label: t("dashboard.charts.avgRt", "Avg RT"),
            value: `${avgRt}ms`,
            color:
              avgRt >= 1000 ? "#ef4444" : avgRt >= 500 ? "#f59e0b" : "#22c55e",
          },
        ]}
      />
    </ChartCard>
  );
}

/* -------------------------------------------------------------------------- */
/*  Dashboard layout context (edit mode + card order, shared with toolbar)    */
/* -------------------------------------------------------------------------- */

const DEFAULT_DASHBOARD_CARD_ORDER = [
  "servers",
  "plex",
  "vodSync",
  "webplayer",
  "nfs",
  "storage",
  "downloads",
  "uploads",
  "posterizarr",
  "autoscan",
  "vodPortal",
];

const DashboardLayoutContext = createContext(null);

export function DashboardLayoutProvider({ children }) {
  const [order, setOrder] = useState(() => {
    try {
      const raw = localStorage.getItem("dashboardCardOrder");
      if (!raw) return DEFAULT_DASHBOARD_CARD_ORDER;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return DEFAULT_DASHBOARD_CARD_ORDER;
      const known = parsed.filter((id) =>
        DEFAULT_DASHBOARD_CARD_ORDER.includes(id),
      );
      const missing = DEFAULT_DASHBOARD_CARD_ORDER.filter(
        (id) => !known.includes(id),
      );
      return [...known, ...missing];
    } catch {
      return DEFAULT_DASHBOARD_CARD_ORDER;
    }
  });
  const [editMode, setEditMode] = useState(false);
  const [hidden, setHidden] = useState(() => {
    try {
      const raw = localStorage.getItem("dashboardCardHidden");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("dashboardCardOrder", JSON.stringify(order));
    } catch {
      /* ignore */
    }
  }, [order]);

  useEffect(() => {
    try {
      localStorage.setItem("dashboardCardHidden", JSON.stringify(hidden));
    } catch {
      /* ignore */
    }
  }, [hidden]);

  const resetOrder = useCallback(() => {
    setOrder(DEFAULT_DASHBOARD_CARD_ORDER);
    setHidden([]);
  }, []);

  // Cards that currently render nothing (e.g. their instance was removed).
  const [emptyIds, setEmptyIds] = useState([]);

  const toggleHidden = useCallback((id) => {
    setHidden((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  }, []);

  const value = useMemo(
    () => ({
      order,
      setOrder,
      editMode,
      setEditMode,
      resetOrder,
      hidden,
      toggleHidden,
      emptyIds,
      setEmptyIds,
    }),
    [order, editMode, resetOrder, hidden, toggleHidden, emptyIds],
  );

  return (
    <DashboardLayoutContext.Provider value={value}>
      {children}
    </DashboardLayoutContext.Provider>
  );
}

export function useDashboardLayout() {
  const ctx = useContext(DashboardLayoutContext);
  if (!ctx) {
    throw new Error(
      "useDashboardLayout must be used inside <DashboardLayoutProvider>",
    );
  }
  return ctx;
}

export function DashboardLayoutToolbar() {
  const { t } = useTranslation();
  const { editMode, setEditMode, resetOrder, hidden, emptyIds } =
    useDashboardLayout();
  const hiddenCount = hidden.filter((id) => !emptyIds.includes(id)).length;
  return (
    <>
      {editMode && (
        <button
          type="button"
          onClick={resetOrder}
          className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg text-sm font-medium transition-all shadow-sm"
          title={t("dashboard.layout.reset", "Reset order")}
        >
          <RotateCcw size={16} className="text-theme-primary" />
          <span className="text-xs sm:text-sm">
            {t("dashboard.layout.reset", "Reset")}
          </span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setEditMode((v) => !v)}
        className={`relative flex items-center justify-center gap-2 px-3 sm:px-4 py-2 border rounded-lg text-sm font-medium transition-all shadow-sm ${
          editMode
            ? "bg-theme-primary/15 border-theme-primary/40 text-theme-primary"
            : "bg-theme-card hover:bg-theme-hover border-theme hover:border-theme-primary"
        }`}
        title={
          editMode
            ? t("dashboard.layout.done", "Done")
            : t("dashboard.layout.edit", "Edit layout")
        }
      >
        {editMode ? (
          <>
            <Check size={16} className="text-theme-primary" />
            <span className="text-xs sm:text-sm">
              {t("dashboard.layout.done", "Done")}
            </span>
          </>
        ) : (
          <>
            <Pencil size={16} className="text-theme-primary" />
            <span className="text-xs sm:text-sm">
              {t("dashboard.layout.edit", "Edit layout")}
            </span>
            {hiddenCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-theme-primary text-[10px] font-bold text-white leading-none">
                {hiddenCount}
              </span>
            )}
          </>
        )}
      </button>
    </>
  );
}

export default function DashboardPageCharts() {
  const { t } = useTranslation();

  // Registry of all available cards. Order in this array = default order.
  const CARDS = useMemo(
    () => [
      {
        id: "servers",
        label: t("dashboard.cards.servers", "Servers"),
        Component: ServersCard,
      },
      {
        id: "plex",
        label: t("dashboard.cards.plex", "Plex"),
        Component: PlexCard,
      },
      {
        id: "vodSync",
        label: t("dashboard.cards.vodSync", "VOD Sync"),
        Component: VodSyncCard,
      },
      {
        id: "webplayer",
        label: t("dashboard.cards.webplayer", "Webplayer"),
        Component: WebplayerCard,
      },
      { id: "nfs", label: t("dashboard.cards.nfs", "NFS"), Component: NfsCard },
      {
        id: "storage",
        label: t("dashboard.cards.storage", "Storage"),
        Component: StorageCard,
      },
      {
        id: "downloads",
        label: t("dashboard.cards.downloads", "Downloads"),
        Component: DownloadsCard,
      },
      {
        id: "uploads",
        label: t("dashboard.cards.uploads", "Uploads"),
        Component: UploadsCard,
      },
      {
        id: "posterizarr",
        label: t("dashboard.cards.posterizarr", "Posterizarr"),
        Component: PosterizarrCard,
      },
      {
        id: "autoscan",
        label: t("dashboard.cards.autoscan", "Autoscan"),
        Component: AutoscanCard,
      },
      {
        id: "vodPortal",
        label: t("dashboard.cards.vodPortal", "VoD Portal"),
        Component: VodPortalCard,
      },
    ],
    [t],
  );

  const defaultOrder = useMemo(() => CARDS.map((c) => c.id), [CARDS]);

  const { editMode, order, setOrder, hidden, toggleHidden, setEmptyIds } =
    useDashboardLayout();
  const dragId = useRef(null);
  const gridRef = useRef(null);

  // Detect cards whose component rendered nothing (instance removed / not
  // configured) so stale "hidden" entries don't count or linger.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;
    const scan = () => {
      const empty = Array.from(grid.querySelectorAll("[data-card-id]"))
        .filter((slot) => {
          const content = slot.querySelector(":scope > .dashboard-card-content");
          return content && content.childNodes.length === 0;
        })
        .map((slot) => slot.getAttribute("data-card-id"))
        .sort();
      setEmptyIds((prev) =>
        prev.length === empty.length && prev.every((v, i) => v === empty[i])
          ? prev
          : empty,
      );
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(grid, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [setEmptyIds]);

  // Keep stored order in sync with default order if registry changes
  useEffect(() => {
    setOrder((prev) => {
      const known = prev.filter((id) => defaultOrder.includes(id));
      const missing = defaultOrder.filter((id) => !known.includes(id));
      const next = [...known, ...missing];
      const same =
        next.length === prev.length && next.every((v, i) => v === prev[i]);
      return same ? prev : next;
    });
  }, [defaultOrder, setOrder]);

  const moveCard = (id, dir) => {
    setOrder((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleDragStart = (id) => (e) => {
    dragId.current = id;
    e.dataTransfer.effectAllowed = "move";
    try {
      e.dataTransfer.setData("text/plain", id);
    } catch {
      /* ignore */
    }
  };
  const handleDragOver = (e) => {
    if (!editMode) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };
  const handleDrop = (targetId) => (e) => {
    if (!editMode) return;
    e.preventDefault();
    const sourceId = dragId.current;
    dragId.current = null;
    if (!sourceId || sourceId === targetId) return;
    setOrder((prev) => {
      const from = prev.indexOf(sourceId);
      const to = prev.indexOf(targetId);
      if (from < 0 || to < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const orderedCards = useMemo(
    () => order.map((id) => CARDS.find((c) => c.id === id)).filter(Boolean),
    [order, CARDS],
  );

  const visibleCards = orderedCards;

  return (
    <div className="flex flex-col gap-2">
      {/* Card grid */}
      <div
        ref={gridRef}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2 sm:gap-3 xl:gap-4 items-stretch"
      >
        {visibleCards.map(({ id, label, Component }, idx) => {
          const isHidden = hidden.includes(id);
          return (
            <div
              key={id}
              data-card-id={id}
              style={!editMode && isHidden ? { display: "none" } : undefined}
              draggable={editMode}
              onDragStart={editMode ? handleDragStart(id) : undefined}
              onDragOver={handleDragOver}
              onDrop={editMode ? handleDrop(id) : undefined}
              className={`dashboard-card-slot relative h-full flex flex-col ${
                editMode
                  ? "ring-2 ring-theme-primary/40 ring-offset-2 ring-offset-theme-bg rounded-2xl transition-all hover:ring-theme-primary/80 cursor-move"
                  : ""
              }`}
            >
              {editMode && (
                <div className="absolute inset-x-0 -top-2 z-20 flex items-center justify-between gap-1 px-2 pointer-events-none">
                  <div className="pointer-events-auto inline-flex items-center gap-1 px-2 py-1 bg-theme-card border border-theme-primary/40 rounded-md shadow-md">
                    <GripVertical className="w-3.5 h-3.5 text-theme-primary" />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-theme-text">
                      {label}
                    </span>
                  </div>
                  <div className="pointer-events-auto inline-flex items-center gap-1 bg-theme-card border border-theme-border rounded-md shadow-md overflow-hidden">
                    <button
                      type="button"
                      onClick={() => moveCard(id, -1)}
                      disabled={idx === 0}
                      className="p-1 text-theme-text-muted hover:text-theme-primary hover:bg-theme-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title={t("dashboard.layout.moveUp", "Move up")}
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveCard(id, 1)}
                      disabled={idx === visibleCards.length - 1}
                      className="p-1 text-theme-text-muted hover:text-theme-primary hover:bg-theme-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title={t("dashboard.layout.moveDown", "Move down")}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHidden(id)}
                      className="p-1 text-theme-text-muted hover:text-theme-primary hover:bg-theme-hover transition-colors border-l border-theme"
                      title={
                        isHidden
                          ? t("dashboard.layout.show", "Show card")
                          : t("dashboard.layout.hide", "Hide card")
                      }
                    >
                      {isHidden ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}
              <div
                className={`dashboard-card-content flex-1 h-full ${
                  editMode
                    ? `pointer-events-none ${isHidden ? "opacity-40" : "opacity-90"}`
                    : ""
                }`}
              >
                <Component />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
