import { useImperativeHandle, useState, type ReactNode, type Ref } from "react";
import { Bookmark, BookmarkCheck, ChevronDown, Code, Filter, LayoutGrid, Trash2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { SessionsQueryParams, SessionStatus } from "@/lib/types";
import { MetadataQueryBuilder } from "./MetadataQueryBuilder";
import { SessionPropertyFilters } from "./SessionPropertyFilters";
import type { MetadataCondition } from "@/lib/metadata-query";
import {
  conditionError,
  createCondition,
  conditionsToQuery,
  queryToConditions,
} from "@/lib/metadata-query";
import type { PropertyFilters } from "@/lib/property-filters";
import { defaultFilters } from "@/lib/property-filters";
import type { MetadataSchema } from "@/lib/metadata-schema";
import { STATUS_OPTIONS, getStatusConfig } from "@/lib/status";
import {
  getSavedViews,
  saveView,
  deleteSavedView,
  viewFilters,
  type SavedView,
} from "@/lib/saved-views";

export interface SessionFiltersHandle {
  search: () => void;
}

interface SessionFiltersProps {
  ref?: Ref<SessionFiltersHandle>;
  /** The latest query sent to the server. */
  requested: SessionsQueryParams;
  /** The query behind the sessions on screen; undefined until the first load. */
  applied?: SessionsQueryParams;
  onSearch: (params: SessionsQueryParams) => void;
  /** Reports the metadata query as edited, before it is searched. */
  onDraftQueryChange: (q: string | undefined) => void;
  propertyFilters: PropertyFilters;
  onPropertyFiltersChange: (filters: PropertyFilters) => void;
  metadataSchema: MetadataSchema;
}

type QueryMode = "builder" | "raw";

/** Derive human-readable labels for active property filter pills */
function getActivePropertyPills(
  filters: PropertyFilters,
): Array<{ key: string; label: string; onRemove: (f: PropertyFilters) => PropertyFilters }> {
  const pills: Array<{ key: string; label: string; onRemove: (f: PropertyFilters) => PropertyFilters }> = [];

  if (filters.createdAfter || filters.createdBefore) {
    const after = filters.createdAfter ?? "";
    const before = filters.createdBefore ?? "";
    const label = after && before
      ? `${after} – ${before}`
      : after
      ? `After ${after}`
      : `Before ${before}`;
    pills.push({
      key: "date",
      label,
      onRemove: (f) => ({ ...f, createdAfter: undefined, createdBefore: undefined }),
    });
  }

  if (filters.durationMin != null || filters.durationMax != null) {
    const min = filters.durationMin ?? "0";
    const max = filters.durationMax ?? "∞";
    pills.push({
      key: "duration",
      label: `Duration ${min}–${max}s`,
      onRemove: (f) => ({ ...f, durationMin: undefined, durationMax: undefined }),
    });
  }

  if (filters.regions != null) {
    pills.push({
      key: "region",
      label: filters.regions.join(", ") || "No regions",
      onRemove: (f) => ({ ...f, regions: undefined }),
    });
  }

  if (filters.proxyBytesMin != null || filters.proxyBytesMax != null) {
    pills.push({
      key: "proxy",
      label: "Proxy filtered",
      onRemove: (f) => ({ ...f, proxyBytesMin: undefined, proxyBytesMax: undefined }),
    });
  }

  return pills;
}

function toQuery(
  mode: QueryMode,
  conditions: MetadataCondition[],
  rawQuery: string,
): string | undefined {
  return (mode === "builder" ? conditionsToQuery(conditions) : rawQuery.trim()) || undefined;
}

/** A filter with a remove button. `pending` marks one the results don't reflect yet. */
function FilterPill({
  name,
  pending = false,
  className,
  onRemove,
  children,
}: {
  name: string;
  pending?: boolean;
  className?: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <span
      title={pending ? "Not applied to these results yet" : undefined}
      className={cn("flex items-center gap-1", className, pending && "border border-dashed border-current opacity-60")}
    >
      {children}
      {pending && <span className="sr-only">(not applied yet)</span>}
      <button
        type="button"
        aria-label={`Remove ${name} filter`}
        className="hover:opacity-70"
        onClick={onRemove}
      >
        <X className="size-2.5" />
      </button>
    </span>
  );
}

export function SessionFilters({
  ref,
  requested,
  applied,
  onSearch,
  onDraftQueryChange,
  propertyFilters,
  onPropertyFiltersChange,
  metadataSchema,
}: SessionFiltersProps) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<QueryMode>("builder");
  const [conditions, setConditions] = useState<MetadataCondition[]>([
    createCondition(),
  ]);
  const [rawQuery, setRawQuery] = useState("");
  const [builderBlocked, setBuilderBlocked] = useState(false);
  const [savedViews, setSavedViews] = useState<SavedView[]>(() => getSavedViews());
  const [saveViewName, setSaveViewName] = useState("");
  const [viewError, setViewError] = useState<string | null>(null);

  const status = requested.status ?? "ALL";
  const queryString = toQuery(mode, conditions, rawQuery);

  /** Every edit to the metadata query goes through here. */
  function editQuery(next: {
    mode?: QueryMode;
    conditions?: MetadataCondition[];
    rawQuery?: string;
  }): string | undefined {
    const merged = { mode, conditions, rawQuery, ...next };
    setMode(merged.mode);
    setConditions(merged.conditions);
    setRawQuery(merged.rawQuery);
    setBuilderBlocked(false);
    const q = toQuery(merged.mode, merged.conditions, merged.rawQuery);
    onDraftQueryChange(q);
    return q;
  }

  function clearQuery() {
    editQuery({ conditions: [createCondition()], rawQuery: "" });
  }

  function handleSearch() {
    if (mode === "builder" && conditions.some((c) => conditionError(c) !== null)) {
      setExpanded(true); // the builder shows what is wrong
      return;
    }
    onSearch({ status: requested.status, q: queryString });
  }

  useImperativeHandle(ref, () => ({ search: handleSearch }));

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") handleSearch();
  }

  /** Status applies at once; a half-edited metadata query stays a draft. */
  function handleStatusChange(val: string) {
    onSearch({
      status: val === "ALL" ? undefined : (val as SessionStatus),
      q: requested.q,
    });
  }

  function handleModeChange(newMode: string | null) {
    if (newMode === "raw") {
      editQuery({ mode: "raw", rawQuery: conditionsToQuery(conditions) });
    } else if (newMode === "builder") {
      const parsed = queryToConditions(rawQuery);
      if (parsed === null) {
        setBuilderBlocked(true); // switching would lose the query
        return;
      }
      editQuery({
        mode: "builder",
        conditions: parsed.length > 0 ? parsed : [createCondition()],
      });
    }
  }

  function handleSaveView() {
    const name = saveViewName.trim();
    if (!name) return;
    try {
      saveView(name, status, queryString, propertyFilters);
      setSaveViewName("");
      setViewError(null);
    } catch {
      setViewError("Couldn't save: browser storage is full or turned off.");
    }
    setSavedViews(getSavedViews());
  }

  function handleLoadView(view: SavedView) {
    const parsed = queryToConditions(view.q ?? "");
    const q =
      parsed === null
        ? editQuery({ mode: "raw", rawQuery: view.q })
        : editQuery({
            mode: "builder",
            conditions: parsed.length > 0 ? parsed : [createCondition()],
            rawQuery: "",
          });
    onPropertyFiltersChange(viewFilters(view));
    onSearch({
      status: view.status === "ALL" ? undefined : (view.status as SessionStatus),
      q,
    });
  }

  function handleDeleteView(id: string) {
    try {
      deleteSavedView(id);
      setViewError(null);
    } catch {
      setViewError("Couldn't delete: browser storage is turned off.");
    }
    setSavedViews(getSavedViews());
  }

  const pills = getActivePropertyPills(propertyFilters);
  const statusCfg = requested.status ? getStatusConfig(requested.status) : null;
  const totalCount = pills.length + (queryString ? 1 : 0) + (statusCfg ? 1 : 0);

  return (
    <div className="space-y-2">
      {/* Compact summary bar — always visible */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 text-xs"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          <Filter className="size-3" />
          Filters
          {totalCount > 0 && (
            <Badge className="ml-0.5 h-4 min-w-4 px-1 text-[10px]">{totalCount}</Badge>
          )}
          <ChevronDown
            className={cn(
              "size-3 opacity-50 transition-transform",
              expanded && "rotate-180"
            )}
          />
        </Button>

        {statusCfg && (
          <FilterPill
            name="status"
            pending={requested.status !== applied?.status}
            className={cn(
              badgeVariants({ variant: statusCfg.badgeVariant }),
              "border",
              statusCfg.className
            )}
            onRemove={() => handleStatusChange("ALL")}
          >
            {statusCfg.label}
          </FilterPill>
        )}

        {queryString && (
          <FilterPill
            name="metadata"
            pending={queryString !== applied?.q}
            className={cn(badgeVariants({ variant: "secondary" }), "font-mono text-xs")}
            onRemove={() => {
              clearQuery();
              onSearch({ status: requested.status });
            }}
          >
            q:{queryString.slice(0, 30)}{queryString.length > 30 ? "…" : ""}
          </FilterPill>
        )}

        {pills.map((pill) => (
          <FilterPill
            key={pill.key}
            name={pill.key}
            className={badgeVariants({ variant: "secondary" })}
            onRemove={() => onPropertyFiltersChange(pill.onRemove(propertyFilters))}
          >
            {pill.label}
          </FilterPill>
        ))}

        {totalCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-xs text-muted-foreground"
            onClick={() => {
              clearQuery();
              onPropertyFiltersChange(defaultFilters());
              onSearch({});
            }}
          >
            <X className="size-3" />
            Clear all
          </Button>
        )}

        {/* Saved views */}
        <Popover>
          <PopoverTrigger
            render={
              <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs text-muted-foreground ml-auto">
                <Bookmark className="size-3" />
                Views
                {savedViews.length > 0 && (
                  <Badge className="h-4 min-w-4 px-1 text-[10px]">{savedViews.length}</Badge>
                )}
              </Button>
            }
          />
          <PopoverContent align="end" className="w-72">
            <div className="space-y-2">
              <p className="text-xs font-medium">Saved views</p>
              {savedViews.length === 0 && (
                <p className="text-xs text-muted-foreground">No saved views yet.</p>
              )}
              {savedViews.map((view) => (
                <div key={view.id} className="flex items-center gap-2 group">
                  <button
                    type="button"
                    className="flex-1 text-left text-xs truncate rounded px-1.5 py-1 hover:bg-muted transition-colors"
                    onClick={() => handleLoadView(view)}
                  >
                    <span className="font-medium">{view.name}</span>
                    {view.status !== "ALL" && (
                      <span className="ml-1 text-muted-foreground">· {view.status}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete view ${view.name}`}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
                    onClick={() => handleDeleteView(view.id)}
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
              <div className="border-t pt-2 flex gap-1.5">
                <Input
                  placeholder="View name…"
                  value={saveViewName}
                  onChange={(e) => setSaveViewName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveView()}
                  className="h-7 text-xs flex-1"
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  aria-label="Save view"
                  onClick={handleSaveView}
                  disabled={!saveViewName.trim()}
                >
                  <BookmarkCheck className="size-3" />
                </Button>
              </div>
              {viewError && <p role="alert" className="text-xs text-destructive">{viewError}</p>}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* Expandable filter panel */}
      {expanded && (
        <div className="rounded-lg border bg-card p-3 space-y-3">
          {/* Status chips */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</label>
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_OPTIONS.map((opt) => {
                const isActive = status === opt.value;
                const cfg = opt.value !== "ALL" ? getStatusConfig(opt.value) : null;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleStatusChange(opt.value)}
                    className={cn(
                      badgeVariants({ variant: isActive ? (cfg?.badgeVariant ?? "default") : "outline" }),
                      "cursor-pointer select-none",
                      isActive && cfg && cn("border", cfg.className),
                      isActive && "ring-2 ring-ring ring-offset-1 ring-offset-background"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Property filters */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Property Filters</label>
            <SessionPropertyFilters
              filters={propertyFilters}
              onChange={onPropertyFiltersChange}
            />
          </div>

          {/* Metadata query */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Metadata Query</label>
            <Tabs value={mode} onValueChange={handleModeChange}>
              <TabsList>
                <TabsTrigger value="builder">
                  <LayoutGrid className="size-3.5" />
                  Builder
                </TabsTrigger>
                <TabsTrigger value="raw">
                  <Code className="size-3.5" />
                  Raw Query
                </TabsTrigger>
              </TabsList>

              <TabsContent value="builder">
                <MetadataQueryBuilder
                  conditions={conditions}
                  onChange={(next) => editQuery({ conditions: next })}
                  onSearch={handleSearch}
                  schema={metadataSchema}
                />
              </TabsContent>

              <TabsContent value="raw">
                <div className="space-y-1.5">
                  <Input
                    id="raw-query"
                    placeholder="user_metadata['key']:'value'"
                    value={rawQuery}
                    onChange={(e) => editQuery({ rawQuery: e.target.value })}
                    onKeyDown={handleKeyDown}
                    className="font-mono text-sm"
                  />
                  {builderBlocked && (
                    <p role="alert" className="text-xs text-destructive">
                      The builder can't show this query, so it stays here. Change or clear it to switch.
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Example:{" "}
                    <code className="rounded bg-muted px-1 py-0.5">
                      user_metadata['order']['status']:'shipped'
                    </code>
                  </p>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      )}
    </div>
  );
}
