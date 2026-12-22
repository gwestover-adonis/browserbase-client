import { describe, expect, it } from "vitest";
import { analyzeFrequency } from "./fft";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const DAY = 1440;

function arrivals(minutes: number, times: number[]): number[] {
  const out = new Array<number>(minutes).fill(0);
  for (const t of times) out[Math.floor(t)]++;
  return out;
}

function every(period: number, minutes: number, offset = 7): number[] {
  const out: number[] = [];
  for (let t = offset; t < minutes; t += period) out.push(t);
  return out;
}

function periods(signal: number[]): number[] {
  return analyzeFrequency(signal)!.dominantPeriods.map((p) => p.periodMinutes);
}

function expectNear(actual: number, expected: number) {
  expect(Math.abs(actual - expected) / expected).toBeLessThan(0.05);
}

describe("analyzeFrequency", () => {
  it("finds nothing in random arrivals", () => {
    let hits = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const next = rng(seed * 7919);
      const times = Array.from({ length: 40 + seed * 5 }, () => next() * 7 * DAY);
      if (periods(arrivals(7 * DAY, times)).length > 0) hits++;
    }
    expect(hits).toBeLessThanOrEqual(3);
  });

  it("finds nothing in randomly timed bursts", () => {
    let hits = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const next = rng(seed * 104729);
      const times: number[] = [];
      for (let b = 0; b < 20; b++) {
        const start = next() * (7 * DAY - 60);
        for (let i = 0; i < 15; i++) times.push(start + next() * 45);
      }
      if (periods(arrivals(7 * DAY, times)).length > 0) hits++;
    }
    expect(hits).toBeLessThanOrEqual(4);
  });

  it.each([
    ["15 min", 15, 2],
    ["hourly", 60, 7],
    ["6-hourly", 360, 7],
    ["daily", DAY, 7],
  ])("reports a %s job at its true period first", (_name, period, days) => {
    expectNear(periods(arrivals(days * DAY, every(period, days * DAY)))[0], period);
  });

  it("tolerates jitter and background traffic", () => {
    const next = rng(5);
    const times = every(60, 7 * DAY).map((t) => Math.min(t + next() * 4, 7 * DAY - 1));
    for (let i = 0; i < 100; i++) times.push(next() * 7 * DAY);
    expectNear(periods(arrivals(7 * DAY, times))[0], 60);
  });

  it("finds a business-hours rhythm", () => {
    const next = rng(11);
    const times: number[] = [];
    for (let d = 0; d < 14; d++)
      for (let i = 0; i < 40; i++) times.push(d * DAY + 540 + next() * 480);
    expectNear(periods(arrivals(14 * DAY, times))[0], DAY);
  });

  it("separates two unrelated jobs", () => {
    const times = [...every(37, 14 * DAY), ...every(300, 14 * DAY, 20)];
    const found = periods(arrivals(14 * DAY, times));
    expect(found.some((p) => Math.abs(p - 37) < 1)).toBe(true);
    expect(found.some((p) => Math.abs(p - 300) < 10)).toBe(true);
  });

  it("returns null when there is too little data", () => {
    expect(analyzeFrequency([])).toBeNull();
    expect(analyzeFrequency(arrivals(600, [1, 599]))).toBeNull();
  });
});
