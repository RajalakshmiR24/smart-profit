export function formatNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "0.00";
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 10_000_000) return `${sign}${(abs / 10_000_000).toFixed(2)} Cr`;
  if (abs >= 100_000) return `${sign}${(abs / 100_000).toFixed(2)} L`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)} K`;
  return `${sign}${Math.round(abs)}`;
}

export function formatSigned(value: number, decimals = 2): string {
  const formatted = formatNumber(Math.abs(value), decimals);
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return formatted;
}

export function formatSignedCompact(value: number): string {
  if (value > 0) return `+${formatCompact(value)}`;
  return formatCompact(value);
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return "0.00%";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function trendColorClass(value: number): string {
  if (value > 0) return "text-emerald-400";
  if (value < 0) return "text-rose-400";
  return "text-slate-400";
}

export function buildupBadgeClass(buildup: string): string {
  const b = buildup.toLowerCase();
  if (b.includes("long build")) return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  if (b.includes("short build")) return "bg-rose-500/15 text-rose-300 border-rose-500/30";
  if (b.includes("short covering")) return "bg-sky-500/15 text-sky-300 border-sky-500/30";
  if (b.includes("long unwind")) return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  return "bg-slate-500/15 text-slate-300 border-slate-500/30";
}

export function sentimentColorClass(sentiment: string): string {
  const s = sentiment.toLowerCase();
  if (s.includes("bull")) return "text-emerald-400";
  if (s.includes("bear")) return "text-rose-400";
  return "text-amber-300";
}

