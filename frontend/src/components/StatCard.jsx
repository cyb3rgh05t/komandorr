import React from "react";
import { Link } from "react-router-dom";

/**
 * Unified status / summary card used across all pages.
 *
 * Layout: admin-panel "metric" card. Icon tile on the left, muted label above a
 * monospace value, accent gradient wash and a corner detail.
 *  - rounded-lg, hairline accent border, lifts 2px on hover (`adm-metric`)
 *  - label: `adm-label` (small muted)
 *  - value: `adm-num` in the color variant
 *  - icon: 18px in a 34px tinted tile in the color variant
 *
 * Props:
 *  - label, value      content
 *  - icon              lucide-react icon component
 *  - color             one of STAT_COLORS keys (default "theme-primary")
 *  - valueClass        override the value text color (otherwise color variant)
 *  - to                if set → renders a <Link> wrapper
 *  - onClick           if set (and no `to`) → renders a <button>
 *  - active            adds a colored ring to indicate the card represents the current view
 *  - className         extra classes appended to the wrapper
 */

const STAT_COLORS = {
  "theme-primary": {
    text: "text-theme-primary",
    hover: "hover:border-theme-primary/50 hover:bg-theme-primary/10",
    ring: "border-theme-primary/60 ring-1 ring-theme-primary/40",
  },
  "emerald-500": {
    text: "text-emerald-500",
    hover: "hover:border-emerald-500/50 hover:bg-emerald-500/10",
    ring: "border-emerald-500/60 ring-1 ring-emerald-500/40",
  },
  "emerald-400": {
    text: "text-emerald-400",
    hover: "hover:border-emerald-400/50 hover:bg-emerald-400/10",
    ring: "border-emerald-400/60 ring-1 ring-emerald-400/40",
  },
  "blue-500": {
    text: "text-blue-500",
    hover: "hover:border-blue-500/50 hover:bg-blue-500/10",
    ring: "border-blue-500/60 ring-1 ring-blue-500/40",
  },
  "cyan-400": {
    text: "text-cyan-400",
    hover: "hover:border-cyan-400/50 hover:bg-cyan-400/10",
    ring: "border-cyan-400/60 ring-1 ring-cyan-400/40",
  },
  "purple-500": {
    text: "text-purple-500",
    hover: "hover:border-purple-500/50 hover:bg-purple-500/10",
    ring: "border-purple-500/60 ring-1 ring-purple-500/40",
  },
  "purple-400": {
    text: "text-purple-400",
    hover: "hover:border-purple-400/50 hover:bg-purple-400/10",
    ring: "border-purple-400/60 ring-1 ring-purple-400/40",
  },
  "amber-500": {
    text: "text-amber-500",
    hover: "hover:border-amber-500/50 hover:bg-amber-500/10",
    ring: "border-amber-500/60 ring-1 ring-amber-500/40",
  },
  "amber-400": {
    text: "text-amber-400",
    hover: "hover:border-amber-400/50 hover:bg-amber-400/10",
    ring: "border-amber-400/60 ring-1 ring-amber-400/40",
  },
  "green-500": {
    text: "text-green-500",
    hover: "hover:border-green-500/50 hover:bg-green-500/10",
    ring: "border-green-500/60 ring-1 ring-green-500/40",
  },
  "orange-500": {
    text: "text-orange-500",
    hover: "hover:border-orange-500/50 hover:bg-orange-500/10",
    ring: "border-orange-500/60 ring-1 ring-orange-500/40",
  },
  "red-500": {
    text: "text-red-500",
    hover: "hover:border-red-500/50 hover:bg-red-500/10",
    ring: "border-red-500/60 ring-1 ring-red-500/40",
  },
  "cyan-500": {
    text: "text-cyan-500",
    hover: "hover:border-cyan-500/50 hover:bg-cyan-500/10",
    ring: "border-cyan-500/60 ring-1 ring-cyan-500/40",
  },
  "indigo-500": {
    text: "text-indigo-500",
    hover: "hover:border-indigo-500/50 hover:bg-indigo-500/10",
    ring: "border-indigo-500/60 ring-1 ring-indigo-500/40",
  },
  "indigo-400": {
    text: "text-indigo-400",
    hover: "hover:border-indigo-400/50 hover:bg-indigo-400/10",
    ring: "border-indigo-400/60 ring-1 ring-indigo-400/40",
  },
  "yellow-500": {
    text: "text-yellow-500",
    hover: "hover:border-yellow-500/50 hover:bg-yellow-500/10",
    ring: "border-yellow-500/60 ring-1 ring-yellow-500/40",
  },
  "blue-400": {
    text: "text-blue-400",
    hover: "hover:border-blue-400/50 hover:bg-blue-400/10",
    ring: "border-blue-400/60 ring-1 ring-blue-400/40",
  },
  "green-400": {
    text: "text-green-400",
    hover: "hover:border-green-400/50 hover:bg-green-400/10",
    ring: "border-green-400/60 ring-1 ring-green-400/40",
  },
  "red-400": {
    text: "text-red-400",
    hover: "hover:border-red-400/50 hover:bg-red-400/10",
    ring: "border-red-400/60 ring-1 ring-red-400/40",
  },
  "orange-400": {
    text: "text-orange-400",
    hover: "hover:border-orange-400/50 hover:bg-orange-400/10",
    ring: "border-orange-400/60 ring-1 ring-orange-400/40",
  },
  "pink-500": {
    text: "text-pink-500",
    hover: "hover:border-pink-500/50 hover:bg-pink-500/10",
    ring: "border-pink-500/60 ring-1 ring-pink-500/40",
  },
};

function StatCard({
  label,
  value,
  icon: Icon,
  color = "theme-primary",
  valueClass,
  to,
  onClick,
  active = false,
  className = "",
}) {
  const c = STAT_COLORS[color] || STAT_COLORS["theme-primary"];
  const base = `adm-metric relative overflow-hidden bg-theme-card border rounded-lg px-4 py-3.5 transition-all ${c.hover} ${
    active ? c.ring : ""
  } ${className}`;

  const inner = (
    <>
      <span aria-hidden className={`adm-metric-bg ${c.text}`} />
      <span aria-hidden className={`adm-metric-corner ${c.text}`} />
      <div className="relative flex items-center gap-3 text-left">
        {Icon ? (
          <span className={`adm-metric-icon ${c.text}`}>
            <Icon className="w-[18px] h-[18px]" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          {/* One line each, fixed heights: label and value sit at the same place in every card. */}
          <p className="adm-label truncate whitespace-nowrap h-4 leading-4">
            {label}
          </p>
          <p
            className={`adm-num text-xl sm:text-2xl font-semibold h-8 leading-8 mt-0.5 ${valueClass || c.text} truncate whitespace-nowrap`}
            title={
              typeof value === "string" || typeof value === "number"
                ? String(value)
                : undefined
            }
          >
            {value}
          </p>
        </div>
      </div>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={`block ${base}`}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`block w-full ${base}`}
      >
        {inner}
      </button>
    );
  }
  return <div className={base}>{inner}</div>;
}

export default StatCard;
export { STAT_COLORS };
