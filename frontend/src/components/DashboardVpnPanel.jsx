import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, Shield } from "lucide-react";
import DashboardVpnMap from "@/components/DashboardVpnMap";
import { VpnCard } from "@/components/DashboardPageCharts";

/** One dashboard panel: the connection map on the left, the VPN proxy numbers on the right. */
export default function DashboardVpnPanel({ containers, vpnInfoMap }) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div className="group adm-panel bg-theme-card border border-theme rounded-xl overflow-hidden h-full flex flex-col">
      <div className="flex items-center justify-between gap-2 mx-4 mt-3.5 pb-2.5 border-b border-theme shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Shield className="w-[18px] h-[18px] shrink-0 text-theme-primary" />
          <h3 className="text-[15px] font-semibold text-theme-text truncate">
            {t("dashboard.charts.vpn", "VPN Proxy")}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => navigate("/vpn-proxy")}
          className="p-1 rounded text-theme-text-muted hover:text-theme-primary transition-colors shrink-0"
          title={t("dashboard.charts.vpn", "VPN Proxy")}
          aria-label={t("dashboard.charts.vpn", "VPN Proxy")}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 lg:h-[360px] 2xl:h-[400px] mt-3.5">
        <div className="lg:col-span-7 min-h-0 h-[260px] sm:h-[320px] lg:h-full">
          <DashboardVpnMap
            embedded
            containers={containers}
            vpnInfoMap={vpnInfoMap}
          />
        </div>
        <div className="lg:col-span-5 min-h-0 lg:h-full border-t lg:border-t-0 lg:border-l border-theme">
          <VpnCard embedded />
        </div>
      </div>
    </div>
  );
}
