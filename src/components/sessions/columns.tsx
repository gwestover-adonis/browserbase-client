import type { Column, ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink, PanelRightOpen } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Session } from "@/lib/types";
import { formatBytes, formatDuration, formatRelativeTime, sessionDurationSec } from "@/lib/format";
import { getSessionReplayUrl } from "@/lib/api";
import { getStatusConfig } from "@/lib/status";
import { cn } from "@/lib/utils";
import { CopyableId } from "./CopyableId";

function sortableHeader(label: string) {
  return function SortableHeader({ column }: { column: Column<Session> }) {
    const sorted = column.getIsSorted();
    const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
    return (
      <Button
        variant="ghost"
        className="-ml-2.5"
        onClick={() => column.toggleSorting(sorted === "asc")}
      >
        {label}
        <Icon className={cn("ml-1 size-3", !sorted && "opacity-50")} />
      </Button>
    );
  };
}

export const columns: ColumnDef<Session>[] = [
  {
    accessorKey: "status",
    header: "Status",
    enableSorting: false,
    cell: ({ row }) => {
      const cfg = getStatusConfig(row.original.status);
      return (
        <div className="flex items-center gap-2">
          <div className={cn("w-1 self-stretch rounded-full shrink-0", cfg.accentClass)} />
          <Badge variant={cfg.badgeVariant} className={cn("border", cfg.className)}>
            {cfg.label}
          </Badge>
        </div>
      );
    },
  },
  {
    accessorKey: "id",
    header: "Session ID",
    enableSorting: false,
    cell: ({ row }) => <CopyableId id={row.original.id} truncate={8} />,
  },
  {
    accessorKey: "createdAt",
    header: sortableHeader("Created"),
    cell: ({ row }) => <span className="font-mono">{formatRelativeTime(row.original.createdAt)}</span>,
    sortingFn: "datetime",
  },
  {
    id: "duration",
    accessorFn: (row) => sessionDurationSec(row) ?? 0,
    header: sortableHeader("Duration"),
    cell: ({ row }) => (
      <span className="font-mono">{formatDuration(row.original.startedAt, row.original.endedAt)}</span>
    ),
    sortingFn: "basic",
  },
  {
    accessorKey: "region",
    header: "Region",
    enableSorting: false,
    cell: ({ row }) => (
      <span className="font-mono text-xs">{row.original.region || "-"}</span>
    ),
  },
  {
    id: "proxyBytes",
    accessorFn: (row) => row.proxyBytes ?? 0,
    header: sortableHeader("Proxy"),
    cell: ({ row }) => <span className="font-mono">{formatBytes(row.original.proxyBytes ?? 0)}</span>,
    sortingFn: "basic",
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex justify-end gap-1">
        {/* No handler: the click bubbles to the row, which opens the detail.
            This button is what makes that reachable by keyboard. */}
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Open details for session ${row.original.id.slice(0, 8)}`}
        >
          <PanelRightOpen className="size-3.5" />
        </Button>
        <a
          href={getSessionReplayUrl(row.original.id)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View replay of session ${row.original.id.slice(0, 8)}`}
          className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
          onClick={(e) => e.stopPropagation()}
        >
          <ExternalLink className="size-3.5" />
        </a>
      </div>
    ),
  },
];
