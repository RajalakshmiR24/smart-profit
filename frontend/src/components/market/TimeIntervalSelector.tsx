"use client";

import React from "react";
import { Select } from "@/components/ui/select";
import { useMarket } from "@/context/MarketContext";

const INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "1d"];

export function TimeIntervalSelector({ className }: { className?: string }) {
  const { interval, setInterval } = useMarket();

  return (
    <Select
      value={interval}
      onChange={(e) => setInterval(e.target.value)}
      aria-label="Select time interval"
      className={className}
    >
      {INTERVALS.map((iv) => (
        <option key={iv} value={iv} className="bg-[#0e1628]">
          {iv}
        </option>
      ))}
    </Select>
  );
}

