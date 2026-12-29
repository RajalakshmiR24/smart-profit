export interface MarketSessionInfo {
  status: "OPEN" | "PRE_OPEN" | "POST_CLOSE" | "CLOSED" | string;
  label: string;
  is_open: boolean;
  timezone: string;
  exchange_time: string;
  regular_hours: string;
}

export interface DataMeta {
  is_mock: boolean;
  data_source: string;
  data_label: string;
  provider_status: string;
  is_stale: boolean;
  timestamp: string;
  market_session: MarketSessionInfo;
}

export interface InstrumentItem {
  symbol: string;
  name: string;
  exchange: string;
  instrument_type: "INDEX" | "EQUITY";
  sector?: string;
  lot_size: number;
  strike_step: number;
  expiries: string[];
  current_expiry: string;
  next_expiry: string;
}

export interface IndexQuote {
  symbol: string;
  name: string;
  spot_price: number;
  prev_close: number;
  open_price: number;
  high_price: number;
  low_price: number;
  change: number;
  change_pct: number;
  volume: number;
  pcr: number;
  total_call_oi: number;
  total_put_oi: number;
  sentiment: string;
  sparkline: number[];
}

export interface GlobalIndicator {
  symbol: string;
  name: string;
  region: string;
  price: number;
  change: number;
  change_pct: number;
  status: string;
}

export interface MoverItem {
  symbol: string;
  name: string;
  ltp: number;
  change_pct: number;
  oi_change_pct: number;
  buildup_type: string;
  volume: number;
}

export interface DashboardSummary {
  indices: IndexQuote[];
  global_markets: GlobalIndicator[];
  india_vix: {
    value: number;
    change: number;
    change_pct: number;
    prev_close: number;
    regime: string;
  };
  market_sentiment: {
    score: number;
    label: string;
    pcr_contribution: number;
    breadth_contribution: number;
    vix_regime: string;
    advances: number;
    declines: number;
    unchanged: number;
    ad_ratio: number;
  };
  top_gainers: MoverItem[];
  top_losers: MoverItem[];
  activity_summary: {
    total_contracts_traded: number;
    total_turnover_cr: number;
    long_buildup_count: number;
    short_buildup_count: number;
    short_covering_count: number;
    long_unwinding_count: number;
  };
  intraday_chart: Array<{
    time: string;
    spot: number;
    call_oi: number;
    put_oi: number;
    diff_oi: number;
    pcr: number;
  }>;
  meta: DataMeta;
}

export interface FuturesOIRow {
  symbol: string;
  name: string;
  instrument_type: "INDEX" | "EQUITY";
  sector: string;
  expiry: string;
  lot_size: number;
  spot_price: number;
  ltp: number;
  prev_close: number;
  price_change: number;
  price_change_pct: number;
  basis: number;
  oi: number;
  prev_oi: number;
  oi_change: number;
  oi_change_pct: number;
  volume: number;
  rollover_pct: number;
  buildup_type: string;
  buildup_signal: string;
  historical_oi_5d: number[];
}

export interface FuturesOIResponse {
  rows: FuturesOIRow[];
  summary: {
    total: number;
    long_buildup: number;
    short_buildup: number;
    short_covering: number;
    long_unwinding: number;
    avg_oi_change_pct: number;
  };
  meta: DataMeta;
}

export interface TrendingOIPoint {
  time: string;
  timestamp: string;
  spot_price: number;
  call_oi: number;
  put_oi: number;
  call_oi_change: number;
  put_oi_change: number;
  diff_oi: number;
  diff_oi_pct: number;
  pcr: number;
  call_writing: string;
  put_writing: string;
  sentiment: string;
  interpretation: string;
}

export interface TrendingOIResponse {
  symbol: string;
  expiry: string;
  interval: string;
  latest: TrendingOIPoint;
  series: TrendingOIPoint[];
  summary: {
    net_oi_diff: number;
    current_pcr: number;
    current_sentiment: string;
    bullish_bars: number;
    bearish_bars: number;
    neutral_bars: number;
    call_oi_total_change: number;
    put_oi_total_change: number;
  };
  meta: DataMeta;
}

export interface BigOIMovementItem {
  id: string;
  symbol: string;
  expiry: string;
  strike_price: number;
  option_type: "CE" | "PE";
  ltp: number;
  price_change_pct: number;
  oi: number;
  oi_change: number;
  oi_change_pct: number;
  volume: number;
  volume_change_pct: number;
  iv: number;
  significance: "EXTREME" | "HIGH" | "MODERATE";
  interpretation: string;
  detected_at: string;
  history: Array<{ t: string; oi: number }>;
}

export interface BigOIMovementResponse {
  symbol: string;
  expiry: string;
  threshold_pct: number;
  movements: BigOIMovementItem[];
  summary: {
    total_alerts: number;
    call_alerts: number;
    put_alerts: number;
    extreme_alerts: number;
    high_alerts: number;
  };
  meta: DataMeta;
}

export interface OptionSide {
  ltp: number;
  change: number;
  change_pct: number;
  volume: number;
  oi: number;
  oi_change: number;
  oi_change_pct: number;
  iv: number;
  bid: number;
  ask: number;
  delta: number;
  buildup: string;
}

export interface OptionChainStrike {
  strike_price: number;
  is_atm: boolean;
  is_itm_call: boolean;
  is_itm_put: boolean;
  call: OptionSide;
  put: OptionSide;
  strike_pcr: number;
}

export interface OptionChainResponse {
  symbol: string;
  expiry: string;
  spot_price: number;
  atm_strike: number;
  max_pain: number;
  pcr: number;
  total_call_oi: number;
  total_put_oi: number;
  total_call_oi_change: number;
  total_put_oi_change: number;
  total_call_volume: number;
  total_put_volume: number;
  strikes: OptionChainStrike[];
  meta: DataMeta;
}

export interface OIStatsResponse {
  symbol: string;
  expiry: string;
  spot_price: number;
  atm_strike: number;
  max_pain: number;
  total_call_oi: number;
  total_put_oi: number;
  total_call_oi_change: number;
  total_put_oi_change: number;
  pcr_oi: number;
  pcr_volume: number;
  pcr_oi_change: number;
  atm_call_oi: number;
  atm_put_oi: number;
  highest_call_oi_strike: number;
  highest_put_oi_strike: number;
  support_zones: number[];
  resistance_zones: number[];
  participation: {
    call_share_pct: number;
    put_share_pct: number;
    volume_to_oi_ratio: number;
    bias: string;
  };
  strike_distribution: Array<{
    strike: string;
    strike_price: number;
    call_oi: number;
    put_oi: number;
    call_oi_change: number;
    put_oi_change: number;
    is_atm: boolean;
  }>;
  meta: DataMeta;
}

export interface OIChartsResponse {
  symbol: string;
  expiry: string;
  interval: string;
  candles: Array<{
    time: number;
    label: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>;
  strike_oi: Array<{
    strike: string;
    call_oi: number;
    put_oi: number;
    call_oi_change: number;
    put_oi_change: number;
  }>;
  price_vs_oi: Array<{
    time: string;
    price: number;
    total_oi: number;
    futures_oi: number;
    pcr: number;
  }>;
  call_vs_put_trend: Array<{
    time: string;
    spot_price: number;
    call_oi: number;
    put_oi: number;
    call_oi_change: number;
    put_oi_change: number;
    diff_oi: number;
    pcr: number;
  }>;
  meta: DataMeta;
}

export interface PremiumAnalysisResponse {
  symbol: string;
  expiry: string;
  spot_price: number;
  atm_strike: number;
  atm_straddle_premium: number;
  rows: Array<{
    strike: number;
    is_atm: boolean;
    ce_ltp: number;
    pe_ltp: number;
    ce_change_pct: number;
    pe_change_pct: number;
    combined_premium: number;
    premium_diff: number;
    ce_iv: number;
    pe_iv: number;
  }>;
  historical_premium: Array<{
    time: string;
    spot: number;
    atm_straddle: number;
    atm_iv: number;
  }>;
  summary: {
    highest_ce_premium: number;
    highest_pe_premium: number;
    avg_ce_iv: number;
    avg_pe_iv: number;
  };
  meta: DataMeta;
}

export interface HistoricalDataResponse {
  symbol: string;
  dataset_type: string;
  selected_date: string;
  interval: string;
  records: Array<{
    time: string;
    timestamp: string;
    unix_time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    call_oi: number;
    put_oi: number;
    futures_oi: number;
    oi_diff: number;
    pcr: number;
    atm_iv: number;
    atm_straddle: number;
  }>;
  summary: {
    records_count: number;
    period_high: number;
    period_low: number;
    average_pcr: number;
    closing_price: number;
  };
  meta: DataMeta;
}

export interface AnalyticsSuiteResponse {
  symbol: string;
  expiry: string;
  participant_oi: Array<{
    participant: string;
    fut_idx_long: number;
    fut_idx_short: number;
    fut_idx_net: number;
    opt_idx_call_net: number;
    opt_idx_put_net: number;
    fut_stk_net: number;
    bias: string;
  }>;
  fii_dii_activity: Array<{
    date: string;
    fii_cash_cr: number;
    dii_cash_cr: number;
    net_cash_cr: number;
    fii_fno_cr: number;
  }>;
  eod_oi_analysis: Array<{
    symbol: string;
    price_change_pct: number;
    oi_change_pct: number;
    buildup_type: string;
    volume: number;
    rollover_pct: number;
    buzz_score: number;
  }>;
  active_strikes_iv: Array<{
    strike_price: number;
    is_atm: boolean;
    ce_oi: number;
    pe_oi: number;
    ce_iv: number;
    pe_iv: number;
    total_oi: number;
    iv_spread: number;
  }>;
  market_breadth: {
    advances: number;
    declines: number;
    unchanged: number;
    ad_ratio: number;
    above_20dma_pct: number;
    above_50dma_pct: number;
    sector_breadth: Array<{
      sector: string;
      advances: number;
      declines: number;
      change_pct: number;
    }>;
  };
  straddle_strangle: {
    atm_strike: number;
    spot_price: number;
    straddle_premium: number;
    strangle_strikes: [number, number];
    strangle_premium: number;
    upper_breakeven: number;
    lower_breakeven: number;
    expected_move_pct: number;
    intraday_curve: Array<{
      time: string;
      spot: number;
      straddle: number;
      strangle: number;
      vwap: number;
    }>;
    payoff_curve: Array<{
      price: number;
      short_straddle_pnl: number;
      short_strangle_pnl: number;
    }>;
  };
  meta: DataMeta;
}

export interface UserProfile {
  id: number;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface UserPreference {
  default_instrument: string;
  default_interval: string;
  auto_refresh_seconds: number;
  theme: string;
  oi_alert_threshold_pct: number;
  compact_tables: boolean;
  updated_at: string;
}

export interface Watchlist {
  id: number;
  name: string;
  description?: string | null;
  symbols: string[];
  created_at: string;
  updated_at: string;
}

export interface ProviderHealth {
  provider: string;
  is_mock: boolean;
  configured: boolean;
  client_id_masked?: string;
  auto_login_configured?: boolean;
  last_token_refresh_at?: string | null;
  last_token_refresh_mode?: string | null;
  status: string;
  is_stale: boolean;
  note?: string;
  last_success_at?: string | null;
  last_error?: string | null;
  consecutive_failures: number;
  stale_threshold_seconds: number;
}

export type SignalDirection = "UP" | "DOWN" | "NEUTRAL";

export interface ConnectingDotsRow {
  index: number;
  date_time: string;
  timestamp: string;
  trend: "Ext. Bullish" | "Bullish" | "Neutral" | "Bearish" | "Ext. Bearish";
  bull_count: number;
  bear_count: number;
  dow_jones: SignalDirection;
  vix: SignalDirection;
  volume: SignalDirection;
  active_strike_iv: SignalDirection;
  active_strike_oi: SignalDirection;
  oi_inter: SignalDirection;
  vwap: SignalDirection;
  supertrend: SignalDirection;
  rsi: SignalDirection;
  price: SignalDirection;
  daily_trend: SignalDirection;
  spot_price: number;
  rsi_value: number;
  notes: Record<string, string>;
}

export interface ConnectingDotsResponse {
  mode: "live" | "historical";
  symbol: string;
  selected_date: string;
  interval: string;
  total_rows: number;
  rows: ConnectingDotsRow[];
  summary: {
    ext_bullish: number;
    bullish: number;
    neutral: number;
    bearish: number;
    ext_bearish: number;
    latest_trend: string;
  };
  min_date?: string | null;
  max_date?: string | null;
  available_dates?: string[];
  meta: DataMeta;
}

