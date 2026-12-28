"use client";

import React from "react";
import { Select } from "@/components/ui/select";
import { useMarket } from "@/context/MarketContext";

export function ExpirySelector({ className }: { className?: string }) {
  const { availableExpiries, expiry, setExpiry } = useMarket();

  return (
    <Select
      value={expiry}
      onChange={(e) => setExpiry(e.target.value)}
      aria-label="Select expiry"
      className={className}
    >
      {availableExpiries.length === 0 ? (
        <option value="" className="bg-[#0e1628]">
          Nearest Expiry
        </option>
      ) : (
        availableExpiries.map((exp, idx) => (
          <option key={exp} value={exp} className="bg-[#0e1628]">
            {exp} {idx === 0 ? "(Cur)" : idx === 1 ? "(Nxt)" : ""}
          </option>
        ))
      )}
    </Select>
  );
}

