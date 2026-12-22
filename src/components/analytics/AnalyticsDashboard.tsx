import { useMemo } from "react";
import { Clock, AlertTriangle, Activity, ArrowDownUp } from "lucide-react";
import type { Session } from "@/lib/types";
import {
  averageDuration,
  computeArrivalsPerMinute,
  computeVolumeByDay,
  computeStatusBreakdown,
  computeDurationDistribution,
  computeConcurrency,
} from "@/lib/analytics";
import { analyzeFrequency } from "@/lib/fft";
import { formatBytes, formatSeconds } from "@/lib/format";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { VolumeChart, type DateRange } from "./VolumeChart";
import { StatusChart } from "./StatusChart";
import { DurationChart } from "./DurationChart";
import { MetadataGrouping } from "./MetadataGrouping";
import { ConcurrencyChart } from "./ConcurrencyChart";
import { FrequencyChart } from "./FrequencyChart";

interface AnalyticsDashboardProps {
  sessions: Session[];
  /** The same sessions without the date filter, for the volume chart's brush. */
  sessionsAnyDate: Session[];
  dateRange: DateRange;
  onDateRangeChange: (range: DateRange) => void;
}

export function AnalyticsDashboard({
  sessions,
  sessionsAnyDate,
  dateRange,
  onDateRangeChange,
}: AnalyticsDashboardProps) {
  const volume = useMemo(() => computeVolumeByDay(sessionsAnyDate), [sessionsAnyDate]);
  const statusBreakdown = useMemo(() => computeStatusBreakdown(sessions), [sessions]);
  const duration = useMemo(() => computeDurationDistribution(sessions), [sessions]);
  const concurrency = useMemo(() => computeConcurrency(sessions), [sessions]);
  const frequencyAnalysis = useMemo(
    () => analyzeFrequency(computeArrivalsPerMinute(sessions)),
    [sessions],
  );

  const errorRate =
    sessions.length === 0
      ? 0
      : (sessions.filter((s) => s.status === "ERROR").length / sessions.length) * 100;
  const totalProxy = sessions.reduce((sum, s) => sum + (s.proxyBytes ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <VolumeChart data={volume} range={dateRange} onRangeChange={onDateRangeChange} />
        <StatusChart data={statusBreakdown} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <DurationChart data={duration} />
        <Card>
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <StatItem
                icon={<Activity className="size-4" />}
                label="Total Sessions"
                value={String(sessions.length)}
              />
              <StatItem
                icon={<Clock className="size-4" />}
                label="Avg Duration"
                value={formatSeconds(averageDuration(sessions))}
              />
              <StatItem
                icon={<AlertTriangle className="size-4" />}
                label="Error Rate"
                value={`${errorRate.toFixed(1)}%`}
              />
              <StatItem
                icon={<ArrowDownUp className="size-4" />}
                label="Total Proxy"
                value={formatBytes(totalProxy)}
              />
            </div>
          </CardContent>
        </Card>
      </div>
      <ConcurrencyChart data={concurrency.data} summary={concurrency.summary} />
      <FrequencyChart analysis={frequencyAnalysis} />
      <MetadataGrouping sessions={sessions} />
    </div>
  );
}

function StatItem({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className="text-2xl font-semibold">{value}</p>
    </div>
  );
}
