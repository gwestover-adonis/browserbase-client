import { useEffect, useRef } from "react";
import {
  BarChart,
  Bar,
  Brush,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { VolumeDataPoint } from "@/lib/analytics";
import { STATUS_CONFIG } from "@/lib/status";
import { formatDateLabel } from "@/lib/format";

/** Local days, inclusive; an undefined side is open. */
export interface DateRange {
  createdAfter?: string;
  createdBefore?: string;
}

interface VolumeChartProps {
  /** Every day, not just those in `range`: the brush needs somewhere to go. */
  data: VolumeDataPoint[];
  range: DateRange;
  onRangeChange: (range: DateRange) => void;
}

const COMMIT_DELAY_MS = 150;

export function VolumeChart({ data, range, onRangeChange }: VolumeChartProps) {
  const commitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(commitTimer.current), []);

  const { createdAfter, createdBefore } = range;
  const startIndex = data.findIndex((p) => !createdAfter || p.date >= createdAfter);
  const endIndex = data.findLastIndex((p) => !createdBefore || p.date <= createdBefore);
  const isEmpty = startIndex === -1 || endIndex === -1 || startIndex > endIndex;

  // The brush reports every step of a drag; refilter once it settles.
  function handleBrushChange(next: { startIndex?: number; endIndex?: number }) {
    clearTimeout(commitTimer.current);
    const { startIndex: start, endIndex: end } = next;
    if (start == null || end == null) return;
    if (start === startIndex && end === endIndex) return;
    commitTimer.current = setTimeout(() => {
      onRangeChange({
        createdAfter: start === 0 ? undefined : data[start].date,
        createdBefore: end === data.length - 1 ? undefined : data[end].date,
      });
    }, COMMIT_DELAY_MS);
  }

  if (isEmpty) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Session Volume</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            No data
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Session Volume</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={290}>
          <BarChart data={data} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDateLabel}
              className="text-xs fill-muted-foreground"
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              allowDecimals={false}
              className="text-xs fill-muted-foreground"
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              labelFormatter={(label) => formatDateLabel(String(label))}
              contentStyle={{
                backgroundColor: "var(--popover)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius)",
                color: "var(--popover-foreground)",
                fontSize: "0.75rem",
              }}
            />
            <Legend
              iconSize={10}
              wrapperStyle={{ fontSize: "0.75rem" }}
            />
            <Bar dataKey="PENDING" stackId="a" fill={STATUS_CONFIG.PENDING.chartColor} name="Pending" />
            <Bar dataKey="COMPLETED" stackId="a" fill={STATUS_CONFIG.COMPLETED.chartColor} name="Completed" />
            <Bar dataKey="RUNNING" stackId="a" fill={STATUS_CONFIG.RUNNING.chartColor} name="Running" />
            <Bar dataKey="TIMED_OUT" stackId="a" fill={STATUS_CONFIG.TIMED_OUT.chartColor} name="Timed Out" />
            <Bar dataKey="ERROR" stackId="a" fill={STATUS_CONFIG.ERROR.chartColor} name="Error" radius={[2, 2, 0, 0]} />
            <Brush
              dataKey="date"
              height={20}
              startIndex={startIndex}
              endIndex={endIndex}
              tickFormatter={formatDateLabel}
              onChange={handleBrushChange}
              fill="var(--muted)"
              stroke="var(--border)"
            />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
