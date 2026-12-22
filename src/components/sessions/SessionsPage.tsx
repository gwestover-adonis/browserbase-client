import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search, TableProperties, BarChart3 } from "lucide-react";
import { listSessions } from "@/lib/api";
import type { Session, SessionsQueryParams } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SessionFilters, type SessionFiltersHandle } from "./SessionFilters";
import { SessionTable } from "./SessionTable";
import { MetricsStrip } from "./MetricsStrip";
import { columns } from "./columns";
import { filterSessions } from "@/lib/filter-sessions";
import { defaultFilters, type PropertyFilters } from "@/lib/property-filters";
import { useMetadataSchema } from "@/lib/metadata-schema";
import { isCapped } from "@/lib/session-count";
import { cn } from "@/lib/utils";

const SessionDetail = lazy(() => import("./SessionDetail").then((m) => ({ default: m.SessionDetail })));
const AnalyticsDashboard = lazy(() =>
  import("@/components/analytics/AnalyticsDashboard").then((m) => ({ default: m.AnalyticsDashboard })),
);

/** Sessions together with the query that produced them, so they can't disagree. */
interface LoadedSessions {
  sessions: Session[];
  query: SessionsQueryParams;
}

const NO_SESSIONS: Session[] = [];

export function SessionsPage() {
  const [loaded, setLoaded] = useState<LoadedSessions | null>(null);
  const [requested, setRequested] = useState<SessionsQueryParams>({});
  const [draftQuery, setDraftQuery] = useState<string | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [propertyFilters, setPropertyFilters] = useState<PropertyFilters>(defaultFilters);
  const [activeTab, setActiveTab] = useState("table");
  const filtersRef = useRef<SessionFiltersHandle>(null);
  const inFlight = useRef<AbortController | null>(null);

  const load = useCallback((query: SessionsQueryParams) => {
    // Only the latest request may update the page.
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;

    listSessions(query, controller.signal).then(
      (sessions) => {
        if (controller.signal.aborted) return;
        setLoaded({ sessions, query });
        setIsLoading(false);
      },
      (err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Failed to fetch sessions");
        setIsLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    load({});
    return () => inFlight.current?.abort();
  }, [load]);

  function fetchSessions(query: SessionsQueryParams) {
    setRequested(query);
    setIsLoading(true);
    setError(null);
    load(query);
  }

  const sessions = loaded?.sessions ?? NO_SESSIONS;
  const statusFilter = loaded?.query.status ?? "ALL";
  const metadataSchema = useMetadataSchema(sessions);

  const visible = useMemo(
    () => filterSessions(sessions, statusFilter, propertyFilters),
    [sessions, statusFilter, propertyFilters],
  );
  // The volume chart's brush sets the date filter, so it must see every date.
  const visibleAnyDate = useMemo(
    () =>
      filterSessions(sessions, statusFilter, {
        ...propertyFilters,
        createdAfter: undefined,
        createdBefore: undefined,
      }),
    [sessions, statusFilter, propertyFilters],
  );

  const needsSearch = draftQuery !== requested.q || error !== null;

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      <div className="flex items-start justify-between gap-4 shrink-0">
        <div className="flex-1">
          <SessionFilters
            ref={filtersRef}
            requested={requested}
            applied={loaded?.query}
            onSearch={fetchSessions}
            onDraftQueryChange={setDraftQuery}
            propertyFilters={propertyFilters}
            onPropertyFiltersChange={setPropertyFilters}
            metadataSchema={metadataSchema}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => filtersRef.current?.search()}
            variant={needsSearch ? "default" : "outline"}
            className={needsSearch ? "ring-2 ring-primary/40" : ""}
          >
            <Search className="mr-1.5 size-4" />
            Search
            {needsSearch && <span className="ml-1.5 size-1.5 rounded-full bg-primary-foreground/70 inline-block" />}
          </Button>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Refresh"
                  onClick={() => fetchSessions(requested)}
                  disabled={isLoading}
                >
                  <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
                </Button>
              }
            />
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive shrink-0">
          {error}
          {loaded && " Still showing the previous results."}
        </div>
      )}

      {loaded ? (
        <div
          aria-busy={isLoading}
          className={cn(
            "flex-1 min-h-0 flex flex-col gap-4 transition-opacity",
            isLoading && "opacity-50",
          )}
        >
          <MetricsStrip sessions={visible} capped={isCapped(sessions.length)} />
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden min-h-0">
            <TabsList variant="line" className="shrink-0">
              <TabsTrigger value="table">
                <TableProperties className="size-3.5" />
                Sessions
              </TabsTrigger>
              <TabsTrigger value="analytics">
                <BarChart3 className="size-3.5" />
                Analytics
              </TabsTrigger>
            </TabsList>

            {/* Kept mounted so sorting and page survive a visit to Analytics. */}
            <TabsContent value="table" keepMounted className="flex-1 overflow-hidden min-h-0">
              <SessionTable
                columns={columns}
                data={visible}
                total={sessions.length}
                onRowClick={(session) => {
                  setSelectedSession(session);
                  setDetailOpen(true);
                }}
              />
            </TabsContent>

            <TabsContent value="analytics" className="flex-1 overflow-hidden min-h-0">
              <ScrollArea className="h-full overflow-hidden">
                <Suspense fallback={<div className="flex justify-center p-8"><Spinner className="size-6" /></div>}>
                  <AnalyticsDashboard
                    sessions={visible}
                    sessionsAnyDate={visibleAnyDate}
                    dateRange={propertyFilters}
                    onDateRangeChange={(range) =>
                      setPropertyFilters((prev) => ({ ...prev, ...range }))
                    }
                  />
                </Suspense>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      ) : (
        isLoading && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
            <Spinner className="size-6" />
            <span className="text-sm">Loading sessions...</span>
          </div>
        )
      )}

      {selectedSession && (
        <Suspense fallback={null}>
          <SessionDetail
            key={selectedSession.id}
            session={selectedSession}
            open={detailOpen}
            onClose={() => setDetailOpen(false)}
            onClosed={() => setSelectedSession(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
