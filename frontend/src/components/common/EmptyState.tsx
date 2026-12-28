import React from "react";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title = "No matching records",
  description = "Try adjusting your filters, symbol, or threshold settings.",
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#243456] bg-[#0b1222]/60 px-4 py-10 text-center">
      <div className="mb-3 rounded-full border border-[#243456] bg-[#141f38] p-2.5 text-slate-400">
        <Inbox className="h-5 w-5" />
      </div>
      <h4 className="text-sm font-medium text-slate-200">{title}</h4>
      <p className="mt-1 max-w-sm text-xs text-slate-400">{description}</p>
      {actionLabel && onAction && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

