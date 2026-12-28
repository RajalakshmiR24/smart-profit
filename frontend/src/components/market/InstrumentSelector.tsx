"use client";

import React from "react";
import { Select } from "@/components/ui/select";
import { useMarket } from "@/context/MarketContext";

export function InstrumentSelector({
  onlyIndices = false,
  className,
}: {
  onlyIndices?: boolean;
  className?: string;
}) {
  const { instruments, instrument, setInstrument } = useMarket();
  const list = onlyIndices
    ? instruments.filter((i) => i.instrument_type === "INDEX")
    : instruments;

  const fallback = [
    { symbol: "NIFTY", name: "NIFTY 50" },
    { symbol: "BANKNIFTY", name: "NIFTY BANK" },
    { symbol: "FINNIFTY", name: "NIFTY FIN SERVICE" },
  ];

  const options = list.length > 0 ? list : fallback;

  return (
    <Select
      value={instrument}
      onChange={(e) => setInstrument(e.target.value)}
      aria-label="Select instrument"
      className={className}
    >
      {options.map((item) => (
        <option key={item.symbol} value={item.symbol} className="bg-[#0e1628]">
          {item.symbol}
        </option>
      ))}
    </Select>
  );
}

