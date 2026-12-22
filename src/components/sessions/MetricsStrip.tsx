import { useMemo } from "react";
import type { Session } from "@/lib/types";
import { finishedDurations, median } from "@/lib/analytics";
import { formatBytes, formatSeconds } from "@/lib/format";

interface Metric {
  label: string;
  value: string;
  sub?: string;
}

function computeMetrics(sessions: Session[]): Metric[] {
  const total = sessions.length;
  const errors = sessions.filter((s) => s.status === "ERROR").length;
  const totalProxy = sessions.reduce((sum, s) => sum + (s.proxyBytes ?? 0), 0);

  return [
    { label: "Total", value: String(total) },
    {
      label: "Error rate",
      value: total > 0 ? `${((errors / total) * 100).toFixed(1)}%` : "—",
      sub: total > 0 ? `${errors} errors` : undefined,
    },
    { label: "p50 duration", value: formatSeconds(median(finishedDurations(sessions))) },
    { label: "Total proxy", value: formatBytes(totalProxy) },
  ];
}

export function MetricsStrip({ sessions }: { sessions: Session[] }) {
  const metrics = useMemo(() => computeMetrics(sessions), [sessions]);

  return (
    <div className="flex items-center gap-4 rounded-md border bg-muted/40 px-3 py-1.5 shrink-0 text-xs">
      {metrics.map((m) => (
        <span key={m.label} className="flex items-baseline gap-1.5">
          <span className="text-muted-foreground">{m.label}</span>
          <span className="font-mono font-medium tabular-nums">{m.value}</span>
          {m.sub && (
            <span className="text-muted-foreground/70">({m.sub})</span>
          )}
        </span>
      ))}
    </div>
  );
}
