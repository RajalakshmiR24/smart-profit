import { describe, expect, it } from "vitest";
import {
  getDefaultMarketMode,
  getDefaultTradingDate,
  isMarketOpenNow,
} from "@/lib/marketMode";

describe("marketMode IST defaults", () => {
  it("selects live mode during NSE market hours (Mon-Fri 09:15-15:30 IST)", () => {
    const tuesdayOpen = new Date("2026-12-29T11:00:00+05:30");
    expect(isMarketOpenNow(tuesdayOpen)).toBe(true);
    expect(getDefaultMarketMode(tuesdayOpen)).toBe("live");
    expect(getDefaultTradingDate(tuesdayOpen)).toBe("2026-12-29");
  });

  it("selects historical mode after market close on same trading date", () => {
    const tuesdayNight = new Date("2026-12-29T23:30:00+05:30");
    expect(isMarketOpenNow(tuesdayNight)).toBe(false);
    expect(getDefaultMarketMode(tuesdayNight)).toBe("historical");
    expect(getDefaultTradingDate(tuesdayNight)).toBe("2026-12-29");
  });

  it("uses previous trading day after midnight before 09:15 IST", () => {
    const wednesdayEarly = new Date("2026-12-30T00:34:00+05:30");
    expect(getDefaultMarketMode(wednesdayEarly)).toBe("historical");
    expect(getDefaultTradingDate(wednesdayEarly)).toBe("2026-12-29");
  });

  it("rolls back to Friday on weekends and Monday pre-open", () => {
    const saturday = new Date("2026-12-26T12:00:00+05:30");
    const sunday = new Date("2026-12-27T12:00:00+05:30");
    const mondayPreOpen = new Date("2026-12-28T08:30:00+05:30");

    expect(getDefaultMarketMode(saturday)).toBe("historical");
    expect(getDefaultTradingDate(saturday)).toBe("2026-12-25");
    expect(getDefaultTradingDate(sunday)).toBe("2026-12-25");
    expect(getDefaultTradingDate(mondayPreOpen)).toBe("2026-12-25");
  });
});

