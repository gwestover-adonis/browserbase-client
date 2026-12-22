import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KNOWN_REGIONS, defaultFilters } from "./property-filters";
import { deleteSavedView, getSavedViews, saveView, viewFilters } from "./saved-views";

const KEY = "browserbase-saved-views";
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("saves, lists newest first and deletes", () => {
  saveView("a", "ALL", undefined, {});
  saveView("b", "ERROR", "q", {});
  expect(getSavedViews().map((v) => v.name)).toEqual(["b", "a"]);
  deleteSavedView(getSavedViews()[0].id);
  expect(getSavedViews().map((v) => v.name)).toEqual(["a"]);
});

it.each(["null", "{}", "[]", "not json", '{"views":{}}', '{"views":[null,{"id":1}]}'])(
  "ignores corrupt storage: %s",
  (raw) => {
    store.set(KEY, raw);
    expect(getSavedViews()).toEqual([]);
  },
);

it("reports a refused write", () => {
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem: () => {
      throw new DOMException("full", "QuotaExceededError");
    },
  });
  expect(() => saveView("a", "ALL", undefined, {})).toThrow();
});

it("moves the default window with today but keeps chosen dates", () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 1, 12) });
  saveView("rolling", "ALL", undefined, defaultFilters());
  saveView("fixed", "ALL", undefined, { createdAfter: "2026-11-01" });
  vi.setSystemTime(new Date(2026, 11, 22, 12));
  const [fixed, rolling] = getSavedViews();
  expect(viewFilters(rolling).createdAfter).toBe("2026-12-15");
  expect(viewFilters(fixed).createdAfter).toBe("2026-11-01");
});

it("reads older views' region lists as every region", () => {
  for (const regions of [[], [...KNOWN_REGIONS]]) {
    saveView("old", "ALL", undefined, { regions });
    expect(viewFilters(getSavedViews()[0]).regions).toBeUndefined();
  }
});
