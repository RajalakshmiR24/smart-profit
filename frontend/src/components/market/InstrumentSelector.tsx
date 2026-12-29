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
  const indices = instruments.filter((i) => i.instrument_type === "INDEX");
  const stocks = onlyIndices ? [] : instruments.filter((i) => i.instrument_type === "EQUITY");

  const fallback = [
    { symbol: "BANKNIFTY", name: "NIFTY BANK" },
    { symbol: "NIFTY", name: "NIFTY 50" },
    { symbol: "FINNIFTY", name: "NIFTY FIN SERVICE" },
    { symbol: "MIDCPNIFTY", name: "NIFTY MIDCAP SELECT" },
  ];

  const indexOptions = indices.length > 0 ? indices : fallback;

  return (
    <Select
      value={instrument}
      onChange={(e) => setInstrument(e.target.value)}
      aria-label="Select instrument"
      className={className}
    >
      <optgroup label="Index" className="bg-[#0e1628] font-semibold">
        {indexOptions.map((item) => (
          <option key={item.symbol} value={item.symbol} className="bg-[#0e1628] font-normal">
            {item.symbol}
          </option>
        ))}
      </optgroup>
      {stocks.length > 0 && (
        <optgroup label="Stocks" className="bg-[#0e1628] font-semibold">
          {stocks.map((item) => (
            <option key={item.symbol} value={item.symbol} className="bg-[#0e1628] font-normal">
              {item.symbol}
            </option>
          ))}
        </optgroup>
      )}
    </Select>
  );
}

