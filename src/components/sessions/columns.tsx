import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpDown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Session } from "@/lib/types";
import { formatBytes, formatDuration, formatRelativeTime, sessionDurationSec } from "@/lib/format";
import { getSessionReplayUrl } from "@/lib/api";
import { getStatusConfig } from "@/lib/status";
import {
  matchesCreatedAt,
  matchesDuration,
  matchesProxyBytes,
  matchesRegion,
  matchesStatus,
} from "@/lib/filter-sessions";
import { cn } from "@/lib/utils";
import { CopyableId } from "./CopyableId";

export const columns: ColumnDef<Session>[] = [
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = row.getValue<string>("status");
      const cfg = getStatusConfig(status);
      return (
        <div className="flex items-center gap-2">
          <div className={cn("w-1 self-stretch rounded-full shrink-0", cfg.accentClass)} />
          <Badge variant={cfg.badgeVariant} className={cn("border", cfg.className)}>
            {cfg.label}
          </Badge>
        </div>
      );
    },
    filterFn: (row, _columnId, filterValue) =>
      matchesStatus(row.getValue<string>("status"), filterValue as string),
  },
  {
    accessorKey: "id",
    header: "Session ID",
    cell: ({ row }) => <CopyableId id={row.getValue<string>("id")} truncate={8} />,
  },
  {
    accessorKey: "createdAt",
    header: ({ column }) => (
      <Button
        variant="ghost"
        className="-ml-2.5"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      >
        Created
        <ArrowUpDown className="ml-1 size-3" />
      </Button>
    ),
    cell: ({ row }) => <span className="font-mono">{formatRelativeTime(row.getValue("createdAt"))}</span>,
    sortingFn: "datetime",
    filterFn: (row, _columnId, filterValue) => {
      const { after, before } = filterValue as { after?: string; before?: string };
      return matchesCreatedAt(row.getValue<string>("createdAt"), after, before);
    },
  },
  {
    id: "duration",
    accessorFn: (row) => sessionDurationSec(row),
    header: ({ column }) => (
      <Button
        variant="ghost"
        className="-ml-2.5"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      >
        Duration
        <ArrowUpDown className="ml-1 size-3" />
      </Button>
    ),
    cell: ({ row }) => (
      <span className="font-mono">{formatDuration(row.original.startedAt, row.original.endedAt)}</span>
    ),
    sortingFn: (rowA, rowB) => {
      const a = rowA.getValue<number | null>("duration") ?? 0;
      const b = rowB.getValue<number | null>("duration") ?? 0;
      return a - b;
    },
    filterFn: (row, _columnId, filterValue) => {
      const { min, max } = filterValue as { min?: number; max?: number };
      return matchesDuration(row.getValue<number | null>("duration"), min, max);
    },
  },
  {
    accessorKey: "region",
    header: "Region",
    cell: ({ row }) => (
      <span className="font-mono text-xs">{row.getValue<string>("region") || "-"}</span>
    ),
    filterFn: (row, _columnId, filterValue) =>
      matchesRegion(row.getValue<string>("region"), filterValue as string[]),
  },
  {
    accessorKey: "proxyBytes",
    header: ({ column }) => (
      <Button
        variant="ghost"
        className="-ml-2.5"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      >
        Proxy
        <ArrowUpDown className="ml-1 size-3" />
      </Button>
    ),
    cell: ({ row }) => <span className="font-mono">{formatBytes(row.getValue<number>("proxyBytes") ?? 0)}</span>,
    filterFn: (row, _columnId, filterValue) => {
      const { min, max } = filterValue as { min?: number; max?: number };
      return matchesProxyBytes(row.getValue<number>("proxyBytes") ?? 0, min, max);
    },
  },
  {
    id: "actions",
    header: "",
    cell: ({ row }) => (
      <a
        href={getSessionReplayUrl(row.original.id)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
      >
        <Button variant="ghost" size="icon-xs">
          <ExternalLink className="size-3.5" />
          <span className="sr-only">View replay</span>
        </Button>
      </a>
    ),
  },
];
