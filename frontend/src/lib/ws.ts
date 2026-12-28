export function getWsUrl(symbol: string, token?: string | null): string {
  const base = process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "") || "ws://localhost:8000/ws/market";
  const params = new URLSearchParams({ symbol });
  if (token) params.set("token", token);
  return `${base}?${params.toString()}`;
}

