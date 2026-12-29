import { describe, expect, it } from "vitest";
import { INDICATORS_CATALOG, computeExtraIndicator } from "@/lib/indicatorCatalog";
import type { OHLCVBar } from "@/lib/indicators";

function makeSampleBars(count = 160): OHLCVBar[] {
  const start = Math.floor(new Date("2026-12-28T03:45:00Z").getTime() / 1000);
  const bars: OHLCVBar[] = [];
  let price = 25000;
  let oi = 1200000;
  for (let i = 0; i < count; i++) {
    const dayOffset = Math.floor(i / 75) * 86400;
    const intraIdx = i % 75;
    const time = start + dayOffset + intraIdx * 300;
    const drift = Math.sin(i / 8) * 18 + (i % 3 === 0 ? 6 : -4);
    const open = price;
    const close = Number((open + drift).toFixed(2));
    const high = Number((Math.max(open, close) + 12 + (i % 5) * 3).toFixed(2));
    const low = Number((Math.min(open, close) - 11 - (i % 4) * 3).toFixed(2));
    const volume = 100000 + (i % 13) * 25000;
    oi += (i % 2 === 0 ? 1500 : -900);
    bars.push({ time, open, high, low, close, volume, oi });
    price = close;
  }
  return bars;
}

describe("indicatorCatalog", () => {
  it("contains unique indicator ids including Dhan Custom indicators", () => {
    const ids = INDICATORS_CATALOG.map((x) => x.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
    const dhanCount = INDICATORS_CATALOG.filter((x) => x.category === "Dhan Custom").length;
    expect(dhanCount).toBeGreaterThanOrEqual(25);
    expect(INDICATORS_CATALOG.length).toBeGreaterThanOrEqual(120);
  });

  it("computes every non-core indicator with finite values", () => {
    const bars = makeSampleBars(160);
    const nonCore = INDICATORS_CATALOG.filter((x) => x.kind !== "core");
    for (const def of nonCore) {
      const res = computeExtraIndicator(def.id, bars);
      expect(res, `indicator ${def.id} returned null`).not.toBeNull();
      expect(res!.lines.length, `indicator ${def.id} has no lines`).toBeGreaterThan(0);
      for (const line of res!.lines) {
        expect(line.data.length, `${def.id}/${line.label} empty`).toBeGreaterThanOrEqual(bars.length - 1);
        for (const pt of line.data) {
          expect(Number.isFinite(pt.value), `${def.id}/${line.label} NaN/Inf`).toBe(true);
        }
      }
    }
  });
});

