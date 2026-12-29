export type MarketMode = "live" | "historical";

const IST_DATE_TIME_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getIstClockParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  weekday: string;
  minutesOfDay: number;
} {
  const parts = IST_DATE_TIME_PARTS.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const hourRaw = Number(map.hour ?? "0");
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(map.minute ?? "0");
  return {
    year: Number(map.year ?? "1970"),
    month: Number(map.month ?? "1"),
    day: Number(map.day ?? "1"),
    weekday: map.weekday ?? "Mon",
    minutesOfDay: hour * 60 + minute,
  };
}

function formatIsoDate(dateUtc: Date): string {
  const y = dateUtc.getUTCFullYear();
  const m = String(dateUtc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dateUtc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns true during regular NSE/BSE equity derivatives market hours
 * (Mon–Fri, 09:15–15:30 IST).
 */
export function isMarketOpenNow(now: Date = new Date()): boolean {
  const { weekday, minutesOfDay } = getIstClockParts(now);
  if (weekday === "Sat" || weekday === "Sun") return false;
  const openMinutes = 9 * 60 + 15; // 09:15 IST
  const closeMinutes = 15 * 60 + 30; // 15:30 IST
  return minutesOfDay >= openMinutes && minutesOfDay < closeMinutes;
}

/**
 * Automatically selects `"live"` when market is open, else `"historical"`.
 */
export function getDefaultMarketMode(now: Date = new Date()): MarketMode {
  return isMarketOpenNow(now) ? "live" : "historical";
}

/**
 * Returns the latest trading date in YYYY-MM-DD (IST):
 * - Mon–Fri at/after 09:15 IST: today
 * - Mon–Fri before 09:15 IST: previous weekday (Friday if Monday)
 * - Sat/Sun: previous Friday
 */
export function getDefaultTradingDate(now: Date = new Date()): string {
  const { year, month, day, weekday, minutesOfDay } = getIstClockParts(now);
  const cursor = new Date(Date.UTC(year, month - 1, day));
  const openMinutes = 9 * 60 + 15;

  if (weekday === "Sat") {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  } else if (weekday === "Sun") {
    cursor.setUTCDate(cursor.getUTCDate() - 2);
  } else if (minutesOfDay < openMinutes) {
    cursor.setUTCDate(cursor.getUTCDate() - (weekday === "Mon" ? 3 : 1));
  }

  return formatIsoDate(cursor);
}

