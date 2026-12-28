import { describe, expect, it } from "vitest";
import {
  buildupBadgeClass,
  formatCompact,
  formatNumber,
  formatPercent,
  formatSigned,
  trendColorClass,
} from "@/lib/format";

describe("Financial format utilities", () => {
  it("formats Indian compact OI numbers accurately", () => {
    expect(formatCompact(24_500_000)).toBe("2.45 Cr");
    expect(formatCompact(1_250_000)).toBe("12.50 L");
    expect(formatCompact(4_500)).toBe("4.5 K");
    expect(formatCompact(-350_000)).toBe("-3.50 L");
  });

  it("formats prices, signed deltas, and percentages", () => {
    expect(formatNumber(24685.4)).toBe("24,685.40");
    expect(formatSigned(142.6)).toBe("+142.60");
    expect(formatSigned(-52.8)).toBe("-52.80");
    expect(formatPercent(1.234)).toBe("+1.23%");
    expect(formatPercent(-0.75)).toBe("-0.75%");
  });

  it("maps directional trend and build-up classes", () => {
    expect(trendColorClass(10)).toContain("emerald");
    expect(trendColorClass(-10)).toContain("rose");
    expect(trendColorClass(0)).toContain("slate");
    expect(buildupBadgeClass("Long Build-up")).toContain("emerald");
    expect(buildupBadgeClass("Short Build-up")).toContain("rose");
    expect(buildupBadgeClass("Short Covering")).toContain("sky");
    expect(buildupBadgeClass("Long Unwinding")).toContain("amber");
  });
});

