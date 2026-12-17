import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Database,
  Download,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  HardDrive,
  Palette,
  RotateCcw,
  Server,
  Settings,
  Shield,
  Tv,
  TrendingUp,
  Upload,
  Webhook,
  X,
} from "lucide-react";
import { useToast } from "@/context/ToastContext";

/*
 * Dashboard layout: every block of the dashboard can be dragged to a new place and hidden.
 * The order and the hidden blocks are kept in this browser. Dragging is pointer based (like the
 * StreamNet admin panel), so it works on cards that are buttons or links as well; on touch only
 * the grip starts a drag so the page keeps scrolling.
 */

const STORAGE_KEY = "dashboardLayout.v2";
const LEGACY_KEYS = ["dashboardCardOrder", "dashboardCardHidden", "dashboardVisibility"];

const CARD_SPAN = "xl:col-span-4 2xl:col-span-3";

// Default order of the dashboard. `span` decides how wide a block is in the 12 column grid.
export const DASHBOARD_BLOCKS = [
  { id: "traffic", icon: TrendingUp, label: "Traffic Overview", span: "col-span-full" },
  { id: "vpn", icon: Shield, label: "VPN Proxy", span: "col-span-full" },
  { id: "servers", icon: Server, label: "Servers", span: CARD_SPAN },
  { id: "plex", icon: Activity, label: "Plex", span: CARD_SPAN },
  { id: "vodSync", icon: Film, label: "VoD Sync", span: CARD_SPAN },
  { id: "nfs", icon: HardDrive, label: "NFS", span: CARD_SPAN },
  { id: "storage", icon: Database, label: "Storage", span: CARD_SPAN },
  { id: "downloads", icon: Download, label: "Downloads", span: CARD_SPAN },
  { id: "uploads", icon: Upload, label: "Uploads", span: CARD_SPAN },
  { id: "posterizarr", icon: Palette, label: "Posterizarr", span: CARD_SPAN },
  { id: "autoscan", icon: Webhook, label: "Autoscan", span: CARD_SPAN },
  { id: "vodPortal", icon: Tv, label: "VoD Portal", span: CARD_SPAN },
];

const BLOCKS_BY_ID = Object.fromEntries(DASHBOARD_BLOCKS.map((b) => [b.id, b]));
const DEFAULT_ORDER = DASHBOARD_BLOCKS.map((b) => b.id);
const PAGE_CARD_IDS = DEFAULT_ORDER.filter(
  (id) => !["traffic", "vpn"].includes(id),
);

// The VPN map and the VPN proxy card used to be two blocks; they are one panel now ("vpn", at the map's place).
// Of the old pair the map decides whether the panel was hidden.
function upgradeSaved(saved) {
  const order = Array.isArray(saved.order) ? saved.order : [];
  const hidden = Array.isArray(saved.hidden) ? saved.hidden : [];
  if (!order.includes("vpnMap")) return { order, hidden };
  return {
    order: order.filter((id) => id !== "vpn").map((id) => (id === "vpnMap" ? "vpn" : id)),
    hidden: hidden.includes("vpnMap")
      ? [...hidden.filter((id) => id !== "vpnMap" && id !== "vpn"), "vpn"]
      : hidden.filter((id) => id !== "vpn"),
  };
}

// Saved order first; blocks that are new since then go behind their predecessor of the default order.
function mergeOrder(saved) {
  const result = (Array.isArray(saved) ? saved : []).filter(
    (id, index, all) => BLOCKS_BY_ID[id] && all.indexOf(id) === index,
  );
  DEFAULT_ORDER.forEach((id, index) => {
    if (result.includes(id)) return;
    const previous = DEFAULT_ORDER.slice(0, index)
      .reverse()
      .find((p) => result.includes(p));
    result.splice(previous ? result.indexOf(previous) + 1 : 0, 0, id);
  });
  return result;
}

// Puts `ids` in the order of `saved`; ids that are not in `saved` follow in their given order.
export function applyOrder(ids, saved) {
  const known = (Array.isArray(saved) ? saved : []).filter((id) =>
    ids.includes(id),
  );
  return [...known, ...ids.filter((id) => !known.includes(id))];
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadLayout() {
  const saved = readJson(STORAGE_KEY);
  if (saved && typeof saved === "object") {
    const upgraded = upgradeSaved(saved);
    return {
      order: mergeOrder(upgraded.order),
      hidden: upgraded.hidden.filter(
        (id, index, all) => BLOCKS_BY_ID[id] && all.indexOf(id) === index,
      ),
      traffic: Array.isArray(saved.traffic)
        ? saved.traffic.filter((id) => typeof id === "string")
        : [],
    };
  }

  // Settings of the earlier dashboard: card order, hidden cards and the old visibility switches.
  const hidden = new Set(
    (Array.isArray(readJson("dashboardCardHidden"))
      ? readJson("dashboardCardHidden")
      : []
    ).filter((id) => BLOCKS_BY_ID[id]),
  );
  const visibility = readJson("dashboardVisibility") || {};
  if (visibility.trafficChart === false) hidden.add("traffic");
  if (visibility.vpnMap === false) hidden.add("vpn");
  if (visibility.pageCharts === false) PAGE_CARD_IDS.forEach((id) => hidden.add(id));
  return {
    order: mergeOrder(readJson("dashboardCardOrder")),
    hidden: [...hidden],
    traffic: [],
  };
}

const DashboardLayoutContext = createContext(null);

export function DashboardLayoutProvider({ children }) {
  const [layout, setLayout] = useState(loadLayout);
  const [emptyIds, setEmptyIds] = useState([]);
  const { order, hidden, traffic } = layout;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
      LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
    } catch {
      /* storage can be blocked; the layout then lasts until the page is reloaded */
    }
  }, [layout]);

  // Moves a block next to another one; hidden blocks keep their place in the order.
  const moveBlock = useCallback((id, targetId, before) => {
    setLayout((prev) => {
      if (id === targetId) return prev;
      const rest = prev.order.filter((value) => value !== id);
      const at = rest.indexOf(targetId);
      if (at < 0) return prev;
      rest.splice(before ? at : at + 1, 0, id);
      return rest.every((value, i) => value === prev.order[i])
        ? prev
        : { ...prev, order: rest };
    });
  }, []);

  // Order of the cards in the Traffic Overview (service ids). `defaultIds` is the unsorted list of the
  // services on screen; the current order is derived from the saved one, so services without a saved place
  // (new ones) keep a stable position and fast pointer moves never work with an outdated order.
  const moveTrafficCard = useCallback((defaultIds, id, targetId, before) => {
    setLayout((prev) => {
      if (id === targetId) return prev;
      const rest = applyOrder(defaultIds, prev.traffic).filter(
        (value) => value !== id,
      );
      const at = rest.indexOf(targetId);
      if (at < 0) return prev;
      rest.splice(before ? at : at + 1, 0, id);
      return rest.length === prev.traffic.length &&
        rest.every((value, i) => value === prev.traffic[i])
        ? prev
        : { ...prev, traffic: rest };
    });
  }, []);

  const toggleHidden = useCallback((id) => {
    setLayout((prev) => ({
      ...prev,
      hidden: prev.hidden.includes(id)
        ? prev.hidden.filter((value) => value !== id)
        : [...prev.hidden, id],
    }));
  }, []);

  const resetLayout = useCallback(
    () => setLayout({ order: DEFAULT_ORDER, hidden: [], traffic: [] }),
    [],
  );

  const isCustomized =
    hidden.length > 0 ||
    traffic.length > 0 ||
    order.some((id, index) => id !== DEFAULT_ORDER[index]);

  const value = useMemo(
    () => ({
      order,
      hidden,
      trafficOrder: traffic,
      moveBlock,
      moveTrafficCard,
      toggleHidden,
      resetLayout,
      isCustomized,
      emptyIds,
      setEmptyIds,
    }),
    [
      order,
      hidden,
      traffic,
      moveBlock,
      moveTrafficCard,
      toggleHidden,
      resetLayout,
      isCustomized,
      emptyIds,
    ],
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

const GRIP = ".sort-grip, [data-sort-grip]";
const INTERACTIVE = "button, a, input, select, textarea, label";

function scrollParent(start) {
  for (let el = start; el && el !== document.body; el = el.parentElement) {
    const overflowY = getComputedStyle(el).overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight) {
      return el;
    }
  }
  return null;
}

// Drag and drop of the direct children of `containerRef` that carry `data-sort-id`.
// A drag starts at a grip, or (mouse and pen) at the element's header / the whole element.
// `onMove(id, targetId, before)` applies the new place; by default it reorders the dashboard blocks.
export function useSortDrag(
  containerRef,
  { headerSelector = null, enabled = true, onMove = null } = {},
) {
  const { moveBlock } = useDashboardLayout();
  const moveRef = useRef(onMove || moveBlock);
  moveRef.current = onMove || moveBlock;

  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return undefined;
    let drag = null;

    // Lets the dragged element float at the pointer, wherever its slot is now.
    const float = () => {
      const { item, x, y, grabX, grabY } = drag;
      item.style.transform = "none";
      const slot = item.getBoundingClientRect();
      item.style.transform = `translate(${x - grabX - slot.left}px, ${y - grabY - slot.top}px)`;
    };

    // Moves the dragged block to the slot under the pointer.
    const place = () => {
      const { item, x, y } = drag;
      item.style.transform = "none";
      const base = item.getBoundingClientRect();
      for (const element of document.elementsFromPoint(x, y)) {
        const target = element.closest("[data-sort-id]");
        if (!target || target === item || target.parentElement !== container) continue;
        const box = target.getBoundingClientRect();
        const sameRow = Math.abs(box.top - base.top) < 8;
        const before = sameRow
          ? x < box.left + box.width / 2
          : y < box.top + box.height / 2;
        moveRef.current(item.dataset.sortId, target.dataset.sortId, before);
        break;
      }
      float();
    };

    // The page scrolls while the pointer is held near the top or bottom edge.
    const tick = () => {
      if (!drag?.active) return;
      const scroller = scrollParent(container);
      const bounds = scroller
        ? scroller.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight };
      const edge = 80;
      const speed =
        drag.y < bounds.top + edge
          ? -Math.min(40, Math.ceil((bounds.top + edge - drag.y) / 4))
          : drag.y > bounds.bottom - edge
            ? Math.min(40, Math.ceil((drag.y - (bounds.bottom - edge)) / 4))
            : 0;
      if (speed) {
        (scroller || window).scrollBy(0, speed);
        place();
      } else {
        float();
      }
      drag.frame = requestAnimationFrame(tick);
    };

    const onMove = (event) => {
      if (!drag) return;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (!drag.active) {
        if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
        drag.active = true;
        const rect = drag.item.getBoundingClientRect();
        drag.grabX = drag.startX - rect.left;
        drag.grabY = drag.startY - rect.top;
        drag.item.classList.add("is-sorting");
        document.body.classList.add("is-sorting-active");
        drag.frame = requestAnimationFrame(tick);
      }
      event.preventDefault();
      place();
    };

    const onEnd = () => {
      const finished = drag;
      drag = null;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onEnd);
      document.removeEventListener("pointercancel", onEnd);
      if (!finished?.active) return;
      cancelAnimationFrame(finished.frame);
      finished.item.classList.remove("is-sorting");
      finished.item.style.transform = "";
      document.body.classList.remove("is-sorting-active");
      // The click that ends the drag must not open the card.
      const stop = (clickEvent) => {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
      };
      window.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 50);
    };

    const onDown = (event) => {
      if (event.button !== 0 || drag) return;
      const item = event.target.closest?.("[data-sort-id]");
      if (!item || item.parentElement !== container) return;
      const touch = event.pointerType === "touch";
      const grip = event.target.closest(GRIP);
      let allowed = !!grip && item.contains(grip);
      if (!allowed && !touch && !event.target.closest(INTERACTIVE)) {
        if (item.dataset.sortSelf) {
          allowed = true;
        } else if (headerSelector) {
          const header = event.target.closest(headerSelector);
          allowed = !!header && item.contains(header);
        }
      }
      if (!allowed) return;
      drag = {
        item,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        active: false,
        grabX: 0,
        grabY: 0,
        frame: 0,
      };
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onEnd);
      document.addEventListener("pointercancel", onEnd);
    };

    const blockNative = (event) => {
      if (drag) event.preventDefault();
    };

    container.addEventListener("pointerdown", onDown);
    container.addEventListener("dragstart", blockNative);
    container.addEventListener("selectstart", blockNative);
    return () => {
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("dragstart", blockNative);
      container.removeEventListener("selectstart", blockNative);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onEnd);
      document.removeEventListener("pointercancel", onEnd);
      if (drag?.active) {
        cancelAnimationFrame(drag.frame);
        drag.item.classList.remove("is-sorting");
        drag.item.style.transform = "";
        document.body.classList.remove("is-sorting-active");
      }
    };
  }, [containerRef, enabled, headerSelector]);
}

function useBlockLabel() {
  const { t } = useTranslation();
  return (block) => t(`dashboard.cards.${block.id}`, block.label);
}

/** All dashboard blocks in one grid. `blocks` maps a block id to its content (null = nothing to show). */
export function DashboardGrid({ blocks }) {
  const { t } = useTranslation();
  const { order, hidden, setEmptyIds } = useDashboardLayout();
  const gridRef = useRef(null);

  useSortDrag(gridRef, { headerSelector: ".adm-panel > div:first-child" });

  // Blocks that render nothing (module not configured) are noted so the customize dialog can say so.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;
    const scan = () => {
      const empty = Array.from(grid.querySelectorAll(":scope > [data-sort-id]"))
        .filter((slot) => {
          const content = slot.querySelector(":scope > .dashboard-card-content");
          return content && content.childNodes.length === 0;
        })
        .map((slot) => slot.dataset.sortId)
        .sort();
      setEmptyIds((prev) =>
        prev.length === empty.length && prev.every((id, i) => id === empty[i])
          ? prev
          : empty,
      );
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(grid, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [setEmptyIds]);

  return (
    <div
      ref={gridRef}
      className="dashboard-sort-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-3 sm:gap-4 items-stretch"
    >
      {order.map((id) => {
        const block = BLOCKS_BY_ID[id];
        if (!block || hidden.includes(id) || blocks[id] === undefined) return null;
        return (
          <div
            key={id}
            data-sort-id={id}
            className={`dashboard-card-slot relative flex flex-col h-full ${block.span}`}
          >
            <span
              className="sort-grip"
              aria-hidden="true"
              title={t("dashboard.layout.drag", "Drag to move")}
            />
            <div className="dashboard-card-content flex-1 h-full">{blocks[id]}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Icon button that puts the dashboard back to its default layout; only shown once it was changed. */
export function DashboardResetButton() {
  const { t } = useTranslation();
  const toast = useToast();
  const { isCustomized, resetLayout } = useDashboardLayout();
  if (!isCustomized) return null;
  const label = t("dashboard.layout.reset", "Reset layout");
  return (
    <button
      type="button"
      onClick={() => {
        resetLayout();
        toast.success(t("dashboard.layout.resetDone", "Layout reset."));
      }}
      className="relative flex items-center justify-center p-2 bg-theme-card hover:bg-theme-hover border border-theme hover:border-theme-primary rounded-lg transition-all"
      title={t(
        "dashboard.layout.resetHint",
        "Reset layout: show all blocks again in the default order",
      )}
      aria-label={label}
    >
      <RotateCcw size={18} className="text-theme-primary" />
      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-theme-primary" />
    </button>
  );
}

/** Dialog to show / hide blocks and to change their order. */
export function DashboardCustomizeDialog({ open, onClose }) {
  const { t } = useTranslation();
  const { order, hidden, toggleHidden, resetLayout, isCustomized, emptyIds } =
    useDashboardLayout();
  const labelOf = useBlockLabel();
  const listRef = useRef(null);

  useSortDrag(listRef, { enabled: open });

  if (!open) return null;

  const visibleCount = order.filter((id) => !hidden.includes(id)).length;

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-theme-card border border-theme rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] flex flex-col"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-theme">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-theme-text flex items-center gap-2">
              <Settings size={18} className="text-theme-primary shrink-0" />
              {t("dashboard.layout.title", "Customize dashboard")}
            </h3>
            <p className="text-xs text-theme-text-muted mt-1">
              {t(
                "dashboard.layout.hint",
                "Drag to change the order, use the eye to show or hide a block.",
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-theme-text-muted hover:text-theme-text transition-colors p-1 hover:bg-theme-hover rounded shrink-0"
            aria-label={t("dashboard.close", "Close")}
          >
            <X size={18} />
          </button>
        </div>

        <ul
          ref={listRef}
          className="p-4 space-y-2 overflow-y-auto min-h-0 flex-1"
        >
          {order.map((id) => {
            const block = BLOCKS_BY_ID[id];
            if (!block) return null;
            const Icon = block.icon;
            const isHidden = hidden.includes(id);
            return (
              <li
                key={id}
                data-sort-id={id}
                data-sort-self="true"
                className="flex items-center gap-3 p-3 bg-theme-hover border border-theme rounded-lg cursor-grab select-none"
              >
                <span
                  data-sort-grip
                  className="text-theme-text-muted touch-none cursor-grab shrink-0"
                  aria-hidden="true"
                >
                  <GripVertical size={16} />
                </span>
                <Icon
                  size={16}
                  className={`shrink-0 ${isHidden ? "text-theme-text-muted" : "text-theme-primary"}`}
                />
                <span
                  className={`flex-1 min-w-0 truncate text-sm font-medium ${
                    isHidden ? "text-theme-text-muted line-through" : "text-theme-text"
                  }`}
                >
                  {labelOf(block)}
                </span>
                {emptyIds.includes(id) && !isHidden && (
                  <span
                    className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border border-theme text-theme-text-muted shrink-0"
                    title={t(
                      "dashboard.layout.notConfiguredHint",
                      "Nothing to show yet: this module is not configured.",
                    )}
                  >
                    {t("dashboard.layout.notConfigured", "Not configured")}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => toggleHidden(id)}
                  className="p-1.5 rounded hover:bg-theme-card transition-colors shrink-0"
                  title={
                    isHidden
                      ? t("dashboard.layout.show", "Show block")
                      : t("dashboard.layout.hide", "Hide block")
                  }
                  aria-label={
                    isHidden
                      ? t("dashboard.layout.show", "Show block")
                      : t("dashboard.layout.hide", "Hide block")
                  }
                >
                  {isHidden ? (
                    <EyeOff size={16} className="text-theme-text-muted" />
                  ) : (
                    <Eye size={16} className="text-green-500" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between gap-3 p-4 border-t border-theme">
          <span className="text-xs text-theme-text-muted">
            {t("dashboard.layout.visibleCount", "{{count}} of {{total}} shown", {
              count: visibleCount,
              total: order.length,
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetLayout}
              disabled={!isCustomized}
              className="flex items-center gap-1.5 px-3 py-2 bg-theme-hover hover:bg-theme-primary/10 border border-theme hover:border-theme-primary/50 rounded-lg text-sm font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw size={14} />
              {t("dashboard.layout.resetShort", "Reset")}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-theme-primary hover:bg-theme-primary/80 text-black rounded-lg text-sm font-semibold transition-all"
            >
              {t("dashboard.close", "Close")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
