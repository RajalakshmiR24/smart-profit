"use client";

import React from "react";
import { Select } from "@/components/ui/select";
import { useMarket } from "@/context/MarketContext";

const FALLBACK_INDICES = [
  "BANKNIFTY",
  "NIFTY",
  "FINNIFTY",
  "MIDCPNIFTY",
  "NIFTYNXT50",
  "BANKEX",
  "FOCIT",
  "SENSEX",
  "SENSEX50",
];

/**
 * Grouped Futures underlying selector backed by the full Dhan F&O universe
 * (`Index` + all active F&O `Stocks`).
 */
export function FuturesNameSelect({
  id,
  value,
  onChange,
  className = "w-full",
  placeholder = "Please select a name",
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const { instruments } = useMarket();
  const indices = instruments.filter((i) => i.instrument_type === "INDEX");
  const stocks = instruments.filter((i) => i.instrument_type === "EQUITY");

  const indexOptions = indices.length > 0 ? indices.map((i) => i.symbol) : FALLBACK_INDICES;
  const stockOptions = stocks.map((i) => i.symbol);

  return (
    <Select
      id={id}
      className={className}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="" disabled className="bg-[#0e1628]">
        {placeholder}
      </option>
      <optgroup label="Index" className="bg-[#0e1628] font-semibold">
        {indexOptions.map((sym) => (
          <option key={sym} value={sym} className="bg-[#0e1628] font-normal">
            {sym}
          </option>
        ))}
      </optgroup>
      {stockOptions.length > 0 && (
        <optgroup label="Stocks" className="bg-[#0e1628] font-semibold">
          {stockOptions.map((sym) => (
            <option key={sym} value={sym} className="bg-[#0e1628] font-normal">
              {sym}
            </option>
          ))}
        </optgroup>
      )}
    </Select>
  );
}

