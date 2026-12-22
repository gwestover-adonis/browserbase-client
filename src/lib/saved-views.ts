import { defaultFilters, normalizeRegions, type PropertyFilters } from "./property-filters";

export interface SavedView {
  id: string;
  name: string;
  status: string;
  q?: string;
  propertyFilters: PropertyFilters;
  /** Saved with the default "last 7 days" window, so it moves with today. */
  rollingDates?: boolean;
  savedAt: string;
}

const STORAGE_KEY = "browserbase-saved-views";

function isSavedView(v: unknown): v is SavedView {
  if (typeof v !== "object" || v === null) return false;
  const view = v as Partial<SavedView>;
  return (
    typeof view.id === "string" &&
    typeof view.name === "string" &&
    typeof view.status === "string" &&
    (view.q === undefined || typeof view.q === "string") &&
    typeof view.propertyFilters === "object" &&
    view.propertyFilters !== null
  );
}

export function getSavedViews(): SavedView[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      views?: unknown;
    } | null;
    return Array.isArray(parsed?.views) ? parsed.views.filter(isSavedView) : [];
  } catch {
    return [];
  }
}

/** Throws when the browser refuses the write (storage full or disabled). */
function save(views: SavedView[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ views }));
}

/** Throws when the browser refuses the write. */
export function saveView(
  name: string,
  status: string,
  q: string | undefined,
  propertyFilters: PropertyFilters,
): void {
  const rollingDates =
    propertyFilters.createdBefore === undefined &&
    propertyFilters.createdAfter === defaultFilters().createdAfter;
  save([
    {
      id: crypto.randomUUID(),
      name,
      status,
      q,
      propertyFilters,
      rollingDates,
      savedAt: new Date().toISOString(),
    },
    ...getSavedViews(),
  ]);
}

export function deleteSavedView(id: string): void {
  save(getSavedViews().filter((v) => v.id !== id));
}

/** The filters a view stands for today. */
export function viewFilters(view: SavedView): PropertyFilters {
  const { regions } = view.propertyFilters;
  return {
    ...view.propertyFilters,
    // Views saved before "[] = none" stored [] or all four regions for "every region".
    regions: regions?.length ? normalizeRegions(regions) : undefined,
    ...(view.rollingDates ? { createdAfter: defaultFilters().createdAfter } : {}),
  };
}
