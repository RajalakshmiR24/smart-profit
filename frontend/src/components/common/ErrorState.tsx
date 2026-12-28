import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Unable to load market data",
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/5 px-4 py-10 text-center"
    >
      <div className="mb-3 rounded-full border border-rose-500/30 bg-rose-500/15 p-2.5 text-rose-400">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h4 className="text-sm font-semibold text-rose-200">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-slate-300">{message}</p>
      <p className="mt-1 text-[11px] text-slate-500">
        Verify the Smart Profit FastAPI backend is running at http://localhost:8000.
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      )}
    </div>
  );
}

