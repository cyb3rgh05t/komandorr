import { api } from "@/services/api";

/**
 * VOD Panel (Nimbus Admin API) service used by VOD Sync.
 *
 * `fetchVodConnections()` resolves to
 *   { connections: [{ id, user, title, stream_type, ip, country, isp, server,
 *                     container, user_agent, started_at, duration_seconds, raw }],
 *     total, notConfigured }
 * and rejects with an Error when the panel is unreachable.
 */
export const fetchVodConnections = async () => {
  const data = await api.get("/vodpanel/connections");
  if (data?.not_configured) {
    return { connections: [], total: 0, notConfigured: true };
  }
  if (data?.error) {
    throw new Error(data.message || "Failed to fetch VOD panel connections");
  }
  return {
    connections: Array.isArray(data?.connections) ? data.connections : [],
    total: Number(data?.total) || 0,
    notConfigured: false,
  };
};

/** All-time peak of concurrent live connections: { configured, peak_concurrent, last_updated } */
export const getVodPeakStats = () => api.get("/vodpanel/stats");

export const resetVodPeak = () => api.post("/vodpanel/stats/reset");

export const testVodPanel = (url, accessCode, apiKey) =>
  api.post("/vodpanel/test-connection", {
    url,
    access_code: accessCode,
    api_key: apiKey,
  });
