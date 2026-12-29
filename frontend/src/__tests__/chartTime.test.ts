import { describe, expect, it } from "vitest";
import { TickMarkType, type Time } from "lightweight-charts";
import {
  formatChartCrosshairTime,
  formatChartTickMark,
} from "@/lib/chartTime";

describe("chartTime IST formatters", () => {
  // 2026-12-28 14:24:00 IST === 2026-12-28 08:54:00 UTC
  const dec28Ist1424 = Math.floor(Date.parse("2026-12-28T14:24:00+05:30") / 1000) as Time;
  // 2026-12-29 00:00:00 IST === 2026-12-28 18:30:00 UTC
  const dec29Midnight = Math.floor(Date.parse("2026-12-29T00:00:00+05:30") / 1000) as Time;

  it("formats intraday crosshair labels matching TradingView style", () => {
    expect(formatChartCrosshairTime(dec28Ist1424, false)).toBe("28 Dec '26  14:24");
    expect(formatChartCrosshairTime(dec29Midnight, false)).toBe("29 Dec '26  00:00");
  });

  it("formats daily crosshair labels with date and 2-digit year", () => {
    expect(formatChartCrosshairTime(dec28Ist1424, true)).toBe("28 Dec '26");
    expect(formatChartCrosshairTime("2026-12-28" as Time, true)).toBe("28 Dec '26");
    expect(formatChartCrosshairTime({ year: 2026, month: 12, day: 28 } as Time, true)).toBe("28 Dec '26");
  });

  it("formats X-axis tick marks for year, month, day boundaries, and intraday times", () => {
    expect(formatChartTickMark(dec28Ist1424, TickMarkType.Year, false)).toBe("2026");
    expect(formatChartTickMark(dec28Ist1424, TickMarkType.Month, false)).toBe("Dec");
    expect(formatChartTickMark(dec28Ist1424, TickMarkType.DayOfMonth, false)).toBe("28");
    expect(formatChartTickMark(dec28Ist1424, TickMarkType.Time, false)).toBe("14:24");
    expect(formatChartTickMark(dec28Ist1424, TickMarkType.TimeWithSeconds, false)).toBe("14:24:00");
    expect(formatChartTickMark(dec28Ist1424, TickMarkType.Time, true)).toBe("28 Dec");
  });
});

