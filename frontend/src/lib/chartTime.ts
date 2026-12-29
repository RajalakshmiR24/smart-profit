import { TickMarkType, type Time } from "lightweight-charts";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const IST_PARTS_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "numeric",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

interface IstParts {
  year: string;
  yy: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
}

function getIstPartsFromTime(time: Time): IstParts | null {
  if (typeof time === "number") {
    const parts = IST_PARTS_FORMATTER.formatToParts(new Date(time * 1000));
    const map: Record<string, string> = {};
    for (const part of parts) {
      map[part.type] = part.value;
    }
    const year = map.year ?? "1970";
    const monthNum = Number(map.month ?? "1");
    const month = MONTHS[Math.max(0, Math.min(11, monthNum - 1))];
    const hour = map.hour === "24" ? "00" : (map.hour ?? "00").padStart(2, "0");
    return {
      year,
      yy: year.slice(-2),
      month,
      day: (map.day ?? "01").padStart(2, "0"),
      hour,
      minute: (map.minute ?? "00").padStart(2, "0"),
      second: (map.second ?? "00").padStart(2, "0"),
    };
  }

  if (typeof time === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(time);
    if (!match) return null;
    const [, year, mStr, day] = match;
    const month = MONTHS[Math.max(0, Math.min(11, Number(mStr) - 1))];
    return { year, yy: year.slice(-2), month, day, hour: "00", minute: "00", second: "00" };
  }

  if (time && typeof time === "object" && "year" in time) {
    const year = String(time.year);
    const month = MONTHS[Math.max(0, Math.min(11, time.month - 1))];
    const day = String(time.day).padStart(2, "0");
    return { year, yy: year.slice(-2), month, day, hour: "00", minute: "00", second: "00" };
  }

  return null;
}

/**
 * TradingView-style crosshair X-axis label in IST:
 * - Intraday: `28 Dec '26  14:24`
 * - Daily:    `28 Dec '26`
 */
export function formatChartCrosshairTime(time: Time, isDaily = false): string {
  const parts = getIstPartsFromTime(time);
  if (!parts) return "";
  const datePart = `${parts.day} ${parts.month} '${parts.yy}`;
  if (isDaily) return datePart;
  return `${datePart}  ${parts.hour}:${parts.minute}`;
}

/**
 * TradingView-style X-axis tick label in IST:
 * - Year boundary:  `2026`
 * - Month boundary: `Dec`
 * - Day boundary:   `28` (or `28 Dec` on daily if needed)
 * - Intraday tick:  `14:00`
 */
export function formatChartTickMark(
  time: Time,
  tickMarkType: TickMarkType,
  isDaily = false
): string {
  const parts = getIstPartsFromTime(time);
  if (!parts) return "";

  if (tickMarkType === TickMarkType.Year) {
    return parts.year;
  }
  if (tickMarkType === TickMarkType.Month) {
    return parts.month;
  }
  if (tickMarkType === TickMarkType.DayOfMonth) {
    return String(Number(parts.day));
  }
  if (isDaily) {
    return `${parts.day} ${parts.month}`;
  }
  if (tickMarkType === TickMarkType.TimeWithSeconds) {
    return `${parts.hour}:${parts.minute}:${parts.second}`;
  }
  return `${parts.hour}:${parts.minute}`;
}

export function createIstChartLocalization(isDaily = false) {
  return {
    timeFormatter: (time: Time) => formatChartCrosshairTime(time, isDaily),
  };
}

