export interface NavSubItem {
  label: string;
  href: string;
  badge?: "New";
}

export interface NavGroupItem {
  id: string;
  label: string;
  icon:
    | "gauge"
    | "connecting-dots"
    | "advance-chart"
    | "futures"
    | "options"
    | "strategies"
    | "equity"
    | "fii-dii"
    | "world-indices"
    | "vix-index"
    | "multiple-window"
    | "risk-calculator"
    | "paper-trading"
    | "plans"
    | "event-days"
    | "market-holidays"
    | "update-logs";
  href?: string;
  badge?: "New";
  children?: NavSubItem[];
}

/**
 * Exact Smart Profit sidebar taxonomy mirroring every requested section,
 * item order, collapsible group, and "New" badge. Uses Smart Profit branding.
 */
export const SIDEBAR_NAV: NavGroupItem[] = [
  { id: "dashboard", label: "Dashboard", icon: "gauge", href: "/" },
  {
    id: "connecting-dots",
    label: "Connecting Dots",
    icon: "connecting-dots",
    href: "/connecting-dots",
  },
  {
    id: "advance-chart",
    label: "Advance Chart",
    icon: "advance-chart",
    children: [
      { label: "Advance Chart", href: "/oi-charts" },
      { label: "Multiframe Chart", href: "/advance-chart/multiframe" },
    ],
  },
  {
    id: "futures",
    label: "Futures",
    icon: "futures",
    children: [
      { label: "SP Analysis", href: "/futures-oi" },
      { label: "SP Chart", href: "/futures/oi-chart" },
      { label: "SP Spurt", href: "/futures/oi-spurt" },
      { label: "SP Buzz", href: "/futures/oi-buzz" },
      { label: "Pre-open market", href: "/futures/pre-open-market", badge: "New" },
      { label: "Market Movers", href: "/futures/market-movers" },
      { label: "Banks Analysis", href: "/futures/banks-analysis" },
      { label: "EOD SP Analyzer", href: "/futures/eod-oi-analyzer" },
    ],
  },
  {
    id: "options",
    label: "Options",
    icon: "options",
    children: [
      { label: "SP Analysis", href: "/options/oi-analysis" },
      { label: "SP Chart", href: "/options/oi-chart" },
      { label: "Options Chain", href: "/option-chain" },
      { label: "Options Chart", href: "/options/options-chart" },
      { label: "SP Spurt", href: "/options/oi-spurt" },
      { label: "SP Statistics", href: "/oi-statistics" },
      { label: "Options Premium", href: "/options-premium" },
      { label: "Trending SP", href: "/trending-oi" },
      { label: "Trending SP - PA", href: "/options/trending-oi-pa" },
      { label: "Big SP Movement", href: "/big-oi-movement" },
      { label: "Active Strikes SP", href: "/options/active-strikes-oi" },
      { label: "Active Strikes IV", href: "/options/active-strikes-iv" },
      { label: "Interval wise SP", href: "/options/interval-wise-oi" },
      { label: "Multiple SP Chart", href: "/options/multiple-oi-chart" },
    ],
  },
  {
    id: "strategies",
    label: "Strategies",
    icon: "strategies",
    children: [
      { label: "Straddle Chart", href: "/strategies/straddle-chart" },
      { label: "Strangle Chart", href: "/strategies/strangle-chart" },
      { label: "Open & High Strategy", href: "/strategies/open-high-strategy" },
      { label: "SP Expiry Strategy", href: "/strategies/oi-expiry-strategy" },
      { label: "Strategy Builder", href: "/strategies/strategy-builder" },
      { label: "Calendar Spread", href: "/strategies/calendar-spread" },
      { label: "Multi Leg Price", href: "/strategies/multi-leg-price" },
    ],
  },
  {
    id: "equity",
    label: "Equity",
    icon: "equity",
    children: [
      { label: "Pre open market", href: "/equity/pre-open-market" },
      { label: "Open & High-low", href: "/equity/open-high-low" },
      { label: "Index Contribution", href: "/equity/index-contribution" },
      { label: "Sector Stats", href: "/equity/sector-stats", badge: "New" },
      { label: "Sector Heatmap", href: "/equity/sector-heatmap" },
      { label: "Equity Returns", href: "/equity/equity-returns" },
      { label: "Delivery Data", href: "/equity/delivery-data" },
      { label: "Announcement", href: "/equity/announcement" },
    ],
  },
  {
    id: "fii-dii",
    label: "FII/DII Activity",
    icon: "fii-dii",
    children: [
      { label: "Capital Market", href: "/fii-dii/capital-market" },
      { label: "FII Derivative Stats", href: "/fii-dii/derivative-stats" },
      { label: "Participant wise Sp", href: "/fii-dii/participant-wise-oi" },
      { label: "FII Long Short Ratio", href: "/fii-dii/long-short-ratio" },
    ],
  },
  {
    id: "world-indices",
    label: "World Indices",
    icon: "world-indices",
    href: "/world-indices",
  },
  {
    id: "vix-index",
    label: "Vix & Index",
    icon: "vix-index",
    href: "/vix-index",
  },
  {
    id: "multiple-window",
    label: "Multiple Window",
    icon: "multiple-window",
    href: "/multiple-window",
  },
  {
    id: "risk-calculator",
    label: "Risk Calculator",
    icon: "risk-calculator",
    href: "/risk-calculator",
  },
  {
    id: "paper-trading",
    label: "Paper Trading",
    icon: "paper-trading",
    href: "/paper-trading",
    badge: "New",
  },
  {
    id: "plans",
    label: "Smart Profit Plans",
    icon: "plans",
    href: "/plans",
    badge: "New",
  },
  {
    id: "event-days",
    label: "Event days",
    icon: "event-days",
    href: "/event-days",
  },
  {
    id: "market-holidays",
    label: "Market Holidays",
    icon: "market-holidays",
    href: "/market-holidays",
  },
  {
    id: "update-logs",
    label: "Update Logs",
    icon: "update-logs",
    href: "/update-logs",
  },
];

