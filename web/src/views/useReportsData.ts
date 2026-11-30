import { useEffect, useMemo, useState } from "react";
import {
  api,
  type TrafficSummary,
  type PeakHourItem,
  type DailyTrendItem,
  type UnauthorizedStatItem,
  type AccessLogItem,
} from "../lib/api";

export type DatePreset = "today" | "7d" | "30d" | "all";

const dateOnly = (date: Date) => date.toISOString().split("T")[0];

export function useReportsData() {
  const [preset, setPreset] = useState<DatePreset>("today");
  const [dateFrom, setDateFrom] = useState(() => dateOnly(new Date()));
  const [dateTo, setDateTo] = useState(() => dateOnly(new Date()));
  const [channelFilter, setChannelFilter] = useState("");
  const [decisionFilter, setDecisionFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [summary, setSummary] = useState<TrafficSummary>({
    totalEntries: 0,
    totalGranted: 0,
    totalDenied: 0,
    qrCount: 0,
    anprCount: 0,
    manualCount: 0,
    peakHour: null,
    peakHourCount: 0,
  });
  const [peakHours, setPeakHours] = useState<PeakHourItem[]>([]);
  const [dailyTrends, setDailyTrends] = useState<DailyTrendItem[]>([]);
  const [unauthorizedStats, setUnauthorizedStats] = useState<UnauthorizedStatItem[]>([]);
  const [logs, setLogs] = useState<AccessLogItem[]>([]);
  const [totalLogsCount, setTotalLogsCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [chartViewMode, setChartViewMode] = useState<"decision" | "channel">("decision");
  const [error, setError] = useState<string | null>(null);
  const pageSize = 15;

  const handlePresetChange = (selected: DatePreset) => {
    setPreset(selected);
    setCurrentPage(1);
    const now = new Date();
    if (selected === "today") {
      setDateFrom(dateOnly(now));
      setDateTo(dateOnly(now));
    } else if (selected === "7d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 7);
      setDateFrom(dateOnly(start));
      setDateTo(dateOnly(now));
    } else if (selected === "30d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 30);
      setDateFrom(dateOnly(start));
      setDateTo(dateOnly(now));
    } else {
      setDateFrom("");
      setDateTo("");
    }
  };

  const fetchReports = async () => {
    setLoading(true);
    setError(null);
    try {
      const fromParam = dateFrom ? `${dateFrom}T00:00:00.000Z` : undefined;
      const toParam = dateTo ? `${dateTo}T23:59:59.999Z` : undefined;
      const [sumRes, peakRes, trendRes, unauthRes, logRes] = await Promise.all([
        api.getSummary(fromParam, toParam),
        api.getPeakHours(fromParam, toParam),
        api.getDailyTrends(fromParam, toParam),
        api.getUnauthorizedStats(fromParam, toParam),
        api.getAccessLog({
          from: fromParam,
          to: toParam,
          channel: channelFilter || undefined,
          decision: decisionFilter || undefined,
          page: currentPage,
          limit: pageSize,
        }),
      ]);
      setSummary(sumRes.data);
      setPeakHours(peakRes.data || []);
      setDailyTrends(trendRes.data || []);
      setUnauthorizedStats(unauthRes.data || []);
      setLogs(logRes.data || []);
      setTotalLogsCount(logRes.total ?? logRes.data?.length ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load telemetry and reporting data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchReports();
  }, [dateFrom, dateTo, channelFilter, decisionFilter, currentPage]);

  const filteredLogs = useMemo(() => {
    if (!searchQuery.trim()) return logs;
    const query = searchQuery.toLowerCase().trim();
    return logs.filter((item) =>
      item.log.plateNumber?.toLowerCase().includes(query) ||
      item.vehicle?.ownerName?.toLowerCase().includes(query) ||
      item.officerName?.toLowerCase().includes(query) ||
      item.log.overrideReason?.toLowerCase().includes(query)
    );
  }, [logs, searchQuery]);

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const fromParam = dateFrom ? `${dateFrom}T00:00:00.000Z` : undefined;
      const toParam = dateTo ? `${dateTo}T23:59:59.999Z` : undefined;
      const exportRes = await api.getAccessLog({
        from: fromParam,
        to: toParam,
        channel: channelFilter || undefined,
        decision: decisionFilter || undefined,
        page: 1,
        limit: 1000,
      });
      const rows = exportRes.data || [];
      if (rows.length === 0) {
        alert("No records available to export for the selected filters.");
        return;
      }

      const csvEscape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
      const headers = ["Timestamp", "Plate Number", "Decision", "Channel", "Vehicle Category", "Owner Name", "Officer Name", "Reason / Notes"];
      const csvRows = rows.map((row) => [
        row.log.timestamp,
        row.log.plateNumber,
        row.log.decision,
        row.log.channel,
        row.vehicle?.category,
        row.vehicle?.ownerName,
        row.officerName,
        row.log.overrideReason,
      ].map(csvEscape).join(","));
      const blob = new Blob([[headers.map(csvEscape).join(","), ...csvRows].join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `gate-report-${dateOnly(new Date())}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export report");
    } finally {
      setExporting(false);
    }
  };

  return {
    preset, dateFrom, dateTo, channelFilter, decisionFilter, searchQuery, pageSize,
    setPreset, setDateFrom, setDateTo, setChannelFilter, setDecisionFilter, setSearchQuery,
    loading, exporting, summary, peakHours, dailyTrends, unauthorizedStats,
    logs, filteredLogs, totalLogsCount, currentPage, setCurrentPage,
    chartViewMode, setChartViewMode, error, handlePresetChange, fetchReports,
    handleExportCSV,
  };
}
