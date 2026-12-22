import { expect, it } from "vitest";
import { isCapped, sessionCountLabel } from "./session-count";

const label = (shown: number, loaded: number, pageIndex = 0) =>
  sessionCountLabel({ pageIndex, pageSize: 25, shown, loaded });

it("marks the list as capped only at the cap", () => {
  expect([14_999, 15_000, 15_001].map(isCapped)).toEqual([false, true, false]);
});

it("adds a plus when Browserbase may have more sessions", () => {
  expect(label(15_000, 15_000)).toBe("Viewing 1–25 of 15,000+ sessions");
  expect(label(14_999, 14_999)).toBe("Viewing 1–25 of 14,999 sessions");
  expect(label(6321, 15_000)).toBe("Viewing 1–25 of 6,321 sessions (filtered from 15,000+)");
});

it("follows the page and stops at the last row", () => {
  expect(label(60, 60, 1)).toBe("Viewing 26–50 of 60 sessions");
  expect(label(60, 60, 2)).toBe("Viewing 51–60 of 60 sessions");
});

it("handles no rows", () => {
  expect(label(0, 0)).toBe("0 sessions");
  expect(label(0, 120)).toBe("0 sessions (filtered from 120)");
});
