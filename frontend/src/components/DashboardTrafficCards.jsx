import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowUp,
  ArrowDown,
  Activity,
  RefreshCw,
  Server,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Cpu,
  MemoryStick,
} from "lucide-react";
import {
  applyOrder,
  useDashboardLayout,
  useSortDrag,
} from "@/components/DashboardLayout";

const CircularProgress = ({
  percentage,
  color,
  size = 120,
  label,
  strokeWidth: sw,
  children,
}) => {
  const strokeWidth = sw || (size > 100 ? 8 : 5);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;
  const isSmall = size <= 80;
  const isTiny = size <= 55;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg
        className="transform -rotate-90"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
      >
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.05)"
          strokeWidth={strokeWidth}
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {children ? (
          children
        ) : (
          <>
            {label && (
              <span
                className={`font-medium text-theme-text-muted ${isTiny ? "text-[8px]" : isSmall ? "text-[9px]" : "text-xs"} uppercase tracking-wider`}
              >
                {label}
              </span>
            )}
            <div
              className={`font-bold text-theme-text ${isTiny ? "text-xs" : isSmall ? "text-sm" : "text-3xl"}`}
            >
              {percentage}%
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const DashboardTrafficCards = ({ trafficData, onRefresh, refreshing }) => {
  const { t } = useTranslation();
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [panelNode, setPanelNode] = useState(null);
  const [panelWidth, setPanelWidth] = useState(0);
  const [baseSize, setBaseSize] = useState({ main: 140, side: 60 });

  // The cards can be dragged into a new order (saved with the dashboard layout).
  const { trafficOrder, moveTrafficCard } = useDashboardLayout();
  const [cardsNode, setCardsNode] = useState(null);
  const cardsRef = useMemo(() => ({ current: cardsNode }), [cardsNode]);
  const serviceIdsRef = useRef([]);
  const onMoveCard = useCallback(
    (id, targetId, before) =>
      moveTrafficCard(serviceIdsRef.current, id, targetId, before),
    [moveTrafficCard],
  );
  useSortDrag(cardsRef, { onMove: onMoveCard });

  // Circle sizes follow the screen width
  useEffect(() => {
    const calculateLayout = () => {
      const width = window.innerWidth;
      let main, side;

      if (width < 640) {
        main = 150;
        side = 64;
      } else if (width < 768) {
        main = 125;
        side = 54;
      } else if (width < 1024) {
        main = 135;
        side = 58;
      } else if (width < 1536) {
        main = 125;
        side = 54;
      } else if (width < 1920) {
        main = 130;
        side = 56;
      } else if (width < 2560) {
        main = 140;
        side = 60;
      } else if (width < 3440) {
        main = 155;
        side = 66;
      } else if (width < 3840) {
        main = 160;
        side = 68;
      } else if (width < 5120) {
        main = 165;
        side = 70;
      } else if (width < 6016) {
        main = 170;
        side = 74;
      } else {
        main = 175;
        side = 76;
      }

      return { main, side };
    };

    const apply = () => {
      const layout = calculateLayout();
      setBaseSize({ main: layout.main, side: layout.side });
    };

    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);

  // The number of cards per page follows the width of the panel itself
  // (sidebar and the content column limit it, not just the window).
  useEffect(() => {
    if (!panelNode) return;
    const observer = new ResizeObserver(([entry]) => {
      setPanelWidth(entry.contentRect.width);
      setCarouselIndex(0);
    });
    observer.observe(panelNode);
    return () => observer.disconnect();
  }, [panelNode]);

  // Panel padding (48) and, when paging is needed, the two chevron buttons (~104)
  const panelInner = panelWidth > 0 ? panelWidth - 48 : 0;
  const WANTED_CARDS = 6;
  const COMPACT = { main: 125, side: 54, gap: 20 };

  // Picks circle size, gap and cards per page for the measured panel width. Up to
  // WANTED_CARDS cards stay on one page by switching to compact cards when needed.
  const layoutFor = (total) => {
    const roomy = {
      main: baseSize.main,
      side: baseSize.side,
      gap: window.innerWidth >= 1280 ? 36 : window.innerWidth >= 1024 ? 28 : 20,
    };
    const fits = (size, available) => {
      const cardWidth = size.main + size.side * 2 + 58;
      return Math.max(
        1,
        Math.floor((available + size.gap) / (cardWidth + size.gap)),
      );
    };
    const pageSize = (size) => {
      const all = fits(size, panelInner);
      return total <= all ? all : fits(size, panelInner - 104);
    };

    if (panelInner <= 0) return { ...roomy, cards: Math.max(1, total) };

    const wanted = Math.min(total, WANTED_CARDS);
    const compact = {
      main: Math.min(roomy.main, COMPACT.main),
      side: Math.min(roomy.side, COMPACT.side),
      gap: Math.min(roomy.gap, COMPACT.gap),
    };
    // Shrink step by step from the roomy size down to the compact size until the wanted cards fit
    let size = compact;
    for (let step = 0; step <= 10; step++) {
      const k = step / 10;
      const candidate = {
        main: Math.round(roomy.main + (compact.main - roomy.main) * k),
        side: Math.round(roomy.side + (compact.side - roomy.side) * k),
        gap: Math.round(roomy.gap + (compact.gap - roomy.gap) * k),
      };
      if (pageSize(candidate) >= wanted) {
        size = candidate;
        break;
      }
    }
    return { ...size, cards: pageSize(size) };
  };

  if (
    !trafficData ||
    !trafficData.services ||
    trafficData.services.length === 0
  ) {
    return (
      <div className="adm-panel w-full bg-theme-card border border-theme rounded-xl overflow-hidden">
        <div className="flex items-center justify-between mx-4 mt-3.5 pb-2.5 border-b border-theme">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-[18px] h-[18px] text-theme-primary" />
            <span className="text-[15px] font-semibold text-theme-text">
              {t("dashboard.trafficChart") || "Traffic Overview"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={refreshing}
                className="p-1.5 bg-theme-hover hover:bg-theme-primary/20 border border-theme hover:border-theme-primary/50 rounded-lg transition-all duration-200 disabled:opacity-50 shadow-sm hover:shadow-md group"
                title={t("traffic.refreshData")}
              >
                <RefreshCw
                  size={14}
                  className={`text-theme-primary transition-transform duration-300 ${
                    refreshing ? "animate-spin" : "group-hover:rotate-180"
                  }`}
                />
              </button>
            )}
          </div>
        </div>
        <div className="p-6">
          <div className="bg-theme-card border border-theme rounded-xl p-12 text-center shadow-lg">
            <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
              <Activity size={40} className="" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-xl font-bold text-theme-text mb-3">
                {t("traffic.emptyState.title", "No Traffic Agents Connected")}
              </h3>
              <p className="text-theme-text-muted mb-6 max-w-md mx-auto">
                {t(
                  "traffic.emptyState.description",
                  "Install the Traffic Agent on your servers to monitor real-time bandwidth usage, upload/download speeds, and network statistics.",
                )}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href="https://github.com/cyb3rgh05t/komandorr/blob/main/traffic/README.md"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-theme-primary hover:bg-theme-primary-hover text-black rounded-lg text-sm font-semibold transition-all shadow-md hover:shadow-lg hover:scale-105"
              >
                <Activity size={16} />
                {t("traffic.emptyState.setupGuide", "Setup Traffic Agent")}
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Show all configured services that have a history array (even if currently idle)
  const activeServices = trafficData.services.filter(
    (service) => service.traffic_history && service.traffic_history.length > 0,
  );

  // Calculate totals
  const totalUpload = activeServices.reduce(
    (sum, s) => sum + (s.bandwidth_up || 0),
    0,
  );
  const totalDownload = activeServices.reduce(
    (sum, s) => sum + (s.bandwidth_down || 0),
    0,
  );
  const totalBandwidth = totalUpload + totalDownload;

  // Get max bandwidth from service configuration or fallback to relative calculation
  // If all services have max_bandwidth set, use that. Otherwise fall back to relative.
  const servicesWithMaxBandwidth = activeServices.filter(
    (s) => s.max_bandwidth,
  );
  const useAbsolutePercentage = servicesWithMaxBandwidth.length > 0;

  // For fallback: Find max bandwidth for relative percentage calculation
  const maxBandwidth = Math.max(
    ...activeServices.map(
      (s) => (s.bandwidth_up || 0) + (s.bandwidth_down || 0),
    ),
    1,
  );

  const formatBandwidth = (mbps) => {
    if (!mbps || mbps === 0) return "0 KB/s";
    if (mbps < 1) {
      return `${(mbps * 1024).toFixed(1)} KB/s`;
    }
    return `${mbps.toFixed(1)} MB/s`;
  };

  const formatData = (gb) => {
    if (!gb || gb === 0) return "0 GB";
    if (gb >= 1000) {
      return `${(gb / 1024).toFixed(2)} TB`;
    }
    if (gb < 1) {
      return `${(gb * 1024).toFixed(1)} MB`;
    }
    return `${gb.toFixed(2)} GB`;
  };

  // Color schemes for each service
  const colors = [
    { primary: "#ec4899", shadow: "rgba(236, 72, 153, 0.4)" }, // pink
    { primary: "#8b5cf6", shadow: "rgba(139, 92, 246, 0.4)" }, // violet
    { primary: "#06b6d4", shadow: "rgba(6, 182, 212, 0.4)" }, // cyan
    { primary: "#10b981", shadow: "rgba(16, 185, 129, 0.4)" }, // emerald
    { primary: "#f59e0b", shadow: "rgba(245, 158, 11, 0.4)" }, // amber
  ];

  // Services in the saved order (drag and drop); new ones follow alphabetically
  const alphabetical = [...activeServices].sort((a, b) => {
    const nameA = (a.name || "").toLowerCase();
    const nameB = (b.name || "").toLowerCase();
    return nameA.localeCompare(nameB);
  });
  const alphabeticalIds = alphabetical.map((s) => String(s.id));
  serviceIdsRef.current = alphabeticalIds;
  const servicesById = new Map(alphabetical.map((s) => [String(s.id), s]));
  const allServices = applyOrder(alphabeticalIds, trafficOrder).map((id) =>
    servicesById.get(id),
  );

  const layout = layoutFor(allServices.length);
  const circleSize = layout;
  const itemsPerPage = layout.cards;
  const hasMoreCards = allServices.length > itemsPerPage;
  const maxIndex = Math.ceil(allServices.length / itemsPerPage) - 1;

  // Get current visible services based on carousel index
  const startIdx = carouselIndex * itemsPerPage;
  const topServices = allServices.slice(startIdx, startIdx + itemsPerPage);

  const handlePrevious = () => {
    setCarouselIndex((prev) => (prev > 0 ? prev - 1 : maxIndex));
  };

  const handleNext = () => {
    setCarouselIndex((prev) => (prev < maxIndex ? prev + 1 : 0));
  };

  return topServices.length > 0 ? (
    <div
      ref={setPanelNode}
      className="adm-panel w-full bg-theme-card border border-theme rounded-xl overflow-hidden"
    >
      <div className="flex items-center justify-between mx-4 mt-3.5 pb-2.5 border-b border-theme">
        <div className="flex items-center gap-2.5">
          <TrendingUp className="w-[18px] h-[18px] text-theme-primary" />
          <span className="text-[15px] font-semibold text-theme-text">
            {t("dashboard.trafficChart") || "Traffic Overview"}
          </span>
          <span className="adm-num text-xs text-theme-text-muted">
            ({allServices.length})
          </span>
        </div>
        <div className="flex items-center gap-2">
          {hasMoreCards && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 bg-theme-hover rounded-full">
              <span className="text-[10px] text-theme-text-muted font-medium">
                {carouselIndex + 1}/{maxIndex + 1}
              </span>
            </div>
          )}
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="p-1.5 bg-theme-hover hover:bg-theme-primary/20 border border-theme hover:border-theme-primary/50 rounded-lg transition-all duration-200 disabled:opacity-50 shadow-sm hover:shadow-md group"
              title={t("traffic.refreshData")}
            >
              <RefreshCw
                size={14}
                className={`text-theme-primary transition-transform duration-300 ${
                  refreshing ? "animate-spin" : "group-hover:rotate-180"
                }`}
              />
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 sm:gap-4 p-4 sm:p-6">
        {/* Left Chevron */}
        {hasMoreCards && (
          <button
            onClick={handlePrevious}
            className="p-1.5 sm:p-2 bg-theme-hover hover:bg-theme-primary/20 border border-theme hover:border-theme-primary/50 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md flex-shrink-0"
            title={t("common.previous") || "Previous"}
          >
            <ChevronLeft size={18} className="text-theme-primary" />
          </button>
        )}

        {/* Cards Container */}
        <div
          ref={setCardsNode}
          className="flex justify-center flex-1 overflow-hidden"
          style={{ gap: layout.gap }}
        >
          {topServices.map((service, index) => {
            const serviceBandwidth =
              (service.bandwidth_up || 0) + (service.bandwidth_down || 0);

            // Calculate percentage based on configured max_bandwidth or relative to highest
            let percentage;
            const maxBandwidthValue =
              service.traffic?.max_bandwidth || service.max_bandwidth;

            if (maxBandwidthValue && maxBandwidthValue > 0) {
              // Absolute percentage based on configured maximum
              percentage = Math.round(
                (serviceBandwidth / maxBandwidthValue) * 100,
              );
            } else {
              // Relative percentage (fallback)
              percentage = Math.round((serviceBandwidth / maxBandwidth) * 100);
            }

            // Cap at 100% for display
            percentage = Math.min(percentage, 100);

            const colorScheme =
              colors[
                Math.max(0, alphabeticalIds.indexOf(String(service.id))) %
                  colors.length
              ];

            const cpuPercent = Math.min(
              Math.round(
                service.traffic?.cpu_percent ?? service.cpu_percent ?? 0,
              ),
              100,
            );
            const memPercent = Math.min(
              Math.round(
                service.traffic?.memory_percent ?? service.memory_percent ?? 0,
              ),
              100,
            );

            return (
              <div
                key={service.id || index}
                data-sort-id={String(service.id)}
                data-sort-self="true"
                className="relative group transition-all duration-300 rounded-xl border border-theme bg-theme-hover/30 px-3 sm:px-4 py-3 sm:py-4 cursor-grab"
              >
                <span className="sort-grip" aria-hidden="true" />
                {/* Circles row: CPU - Traffic - RAM (each with label above) */}
                <div className="flex items-end justify-center gap-2 sm:gap-3 mb-3 sm:mb-4">
                  {/* CPU column */}
                  <div className="flex flex-col items-center flex-shrink-0 mb-2">
                    <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-amber-400 mb-1">
                      CPU
                    </span>
                    <CircularProgress
                      percentage={cpuPercent}
                      color="#f59e0b"
                      size={circleSize.side}
                    />
                  </div>

                  {/* Main Traffic column (center) */}
                  <div className="flex flex-col items-center">
                    <span
                      className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider mb-1"
                      style={{ color: colorScheme.primary }}
                    >
                      Traffic
                    </span>
                    <CircularProgress
                      percentage={percentage}
                      color={colorScheme.primary}
                      size={circleSize.main}
                    >
                      <div className="text-lg sm:text-xl lg:text-2xl font-bold text-theme-text leading-tight">
                        {percentage}%
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <ArrowUp className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-blue-400" />
                        <span className="font-mono font-semibold text-[8px] sm:text-[9px] text-blue-400">
                          {formatBandwidth(service.bandwidth_up || 0)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <ArrowDown className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-green-400" />
                        <span className="font-mono font-semibold text-[8px] sm:text-[9px] text-green-400">
                          {formatBandwidth(service.bandwidth_down || 0)}
                        </span>
                      </div>
                    </CircularProgress>
                  </div>

                  {/* RAM column */}
                  <div className="flex flex-col items-center flex-shrink-0 mb-2">
                    <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-cyan-400 mb-1">
                      RAM
                    </span>
                    <CircularProgress
                      percentage={memPercent}
                      color="#06b6d4"
                      size={circleSize.side}
                    />
                  </div>
                </div>

                {/* Service Name */}
                <div className="text-center mb-1">
                  <div className="text-xs sm:text-sm lg:text-base font-semibold text-theme-text truncate group-hover:text-theme-primary transition-colors max-w-[180px] mx-auto">
                    {service.name}
                  </div>
                </div>

                {/* Total Traffic */}
                <div className="flex items-center justify-center gap-1">
                  <Activity className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-purple-400" />
                  <span className="font-mono font-semibold text-[10px] sm:text-xs text-purple-400">
                    {formatBandwidth(serviceBandwidth)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Chevron */}
        {hasMoreCards && (
          <button
            onClick={handleNext}
            className="p-1.5 sm:p-2 bg-theme-hover hover:bg-theme-primary/20 border border-theme hover:border-theme-primary/50 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md flex-shrink-0"
            title={t("common.next") || "Next"}
          >
            <ChevronRight size={18} className="text-theme-primary" />
          </button>
        )}
      </div>
    </div>
  ) : null;
};

export default DashboardTrafficCards;
