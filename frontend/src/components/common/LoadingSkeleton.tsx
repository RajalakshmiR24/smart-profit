import React from "react";
import { cn } from "@/lib/utils";

export function LoadingSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2 animate-pulse", className)} role="status" aria-label="Loading data">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-lg border border-[#1e2a45] bg-[#0e1628]" />
        ))}
      </div>
      <div className="rounded-lg border border-[#1e2a45] bg-[#0e1628] p-3.5 space-y-2.5">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-7 w-full rounded bg-[#141f38]" />
        ))}
      </div>
    </div>
  );
}

