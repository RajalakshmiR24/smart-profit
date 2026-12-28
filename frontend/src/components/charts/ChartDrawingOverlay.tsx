"use client";

import React, { useRef, useState } from "react";

export type DrawingItem =
  | { id: string; kind: "trendline"; x1: number; y1: number; x2: number; y2: number }
  | { id: string; kind: "fib"; x1: number; y1: number; x2: number; y2: number }
  | { id: string; kind: "measure"; x1: number; y1: number; x2: number; y2: number }
  | { id: string; kind: "brush"; points: Array<{ x: number; y: number }> }
  | { id: string; kind: "text"; x: number; y: number; text: string }
  | { id: string; kind: "favorite"; x: number; y: number };

const FIB_LEVELS = [
  { ratio: 0, label: "0%", color: "#94a3b8" },
  { ratio: 0.236, label: "23.6%", color: "#ef4444" },
  { ratio: 0.382, label: "38.2%", color: "#f59e0b" },
  { ratio: 0.5, label: "50%", color: "#22c55e" },
  { ratio: 0.618, label: "61.8%", color: "#0ea5e9" },
  { ratio: 0.786, label: "78.6%", color: "#8b5cf6" },
  { ratio: 1, label: "100%", color: "#94a3b8" },
];

export function ChartDrawingOverlay({
  activeTool,
  locked,
  hidden,
  drawings,
  priceMin,
  priceMax,
  onAddDrawing,
  onRemoveDrawing,
}: {
  activeTool: string;
  locked: boolean;
  hidden: boolean;
  drawings: DrawingItem[];
  priceMin: number;
  priceMax: number;
  onAddDrawing: (item: DrawingItem) => void;
  onRemoveDrawing: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const idCounterRef = useRef(1);
  const [draftPoint, setDraftPoint] = useState<{ x: number; y: number } | null>(null);
  const [hoverPt, setHoverPt] = useState<{ x: number; y: number } | null>(null);
  const [brushPoints, setBrushPoints] = useState<Array<{ x: number; y: number }> | null>(null);
  const [textDraft, setTextDraft] = useState<{ x: number; y: number; value: string } | null>(null);

  const isDrawMode =
    !locked &&
    ["trendline", "fib", "brush", "text", "favorite", "measure"].includes(activeTool);

  const getPct = (e: React.MouseEvent | React.PointerEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const nextId = (prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}-${idCounterRef.current}`;
  };

  const priceAtY = (yPct: number) => {
    const span = priceMax - priceMin || 1;
    return priceMax - (yPct / 100) * span;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!isDrawMode) return;
    if (e.button !== 0) return;
    const pt = getPct(e);

    if (activeTool === "brush") {
      setBrushPoints([pt]);
      return;
    }
    if (activeTool === "text") {
      setTextDraft({ x: pt.x, y: pt.y, value: "" });
      return;
    }
    if (activeTool === "favorite") {
      onAddDrawing({ id: nextId("fav"), kind: "favorite", x: pt.x, y: pt.y });
      return;
    }
    if (activeTool === "trendline" || activeTool === "fib" || activeTool === "measure") {
      if (!draftPoint) {
        setDraftPoint(pt);
        setHoverPt(pt);
      } else {
        onAddDrawing({
          id: nextId(activeTool),
          kind: activeTool,
          x1: draftPoint.x,
          y1: draftPoint.y,
          x2: pt.x,
          y2: pt.y,
        });
        setDraftPoint(null);
        setHoverPt(null);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawMode) return;
    const pt = getPct(e);
    if (brushPoints) {
      setBrushPoints((prev) => (prev ? [...prev, pt] : [pt]));
    } else if (draftPoint) {
      setHoverPt(pt);
    }
  };

  const handlePointerUp = () => {
    if (brushPoints && brushPoints.length > 1) {
      onAddDrawing({ id: nextId("brush"), kind: "brush", points: brushPoints });
    }
    setBrushPoints(null);
  };

  const commitText = () => {
    if (textDraft && textDraft.value.trim()) {
      onAddDrawing({
        id: nextId("txt"),
        kind: "text",
        x: textDraft.x,
        y: textDraft.y,
        text: textDraft.value.trim(),
      });
    }
    setTextDraft(null);
  };

  const renderShape = (d: DrawingItem, isPreview = false) => {
    const key = isPreview ? "preview" : d.id;
    const removeProps =
      isPreview || locked
        ? {}
        : {
            onDoubleClick: (e: React.MouseEvent) => {
              e.stopPropagation();
              onRemoveDrawing(d.id);
            },
            style: { cursor: "pointer" as const },
          };

    if (d.kind === "trendline") {
      return (
        <g key={key} {...removeProps}>
          <line
            x1={d.x1}
            y1={d.y1}
            x2={d.x2}
            y2={d.y2}
            stroke="#2962ff"
            strokeWidth="0.6"
            strokeDasharray={isPreview ? "1.5 1" : undefined}
          />
          <circle cx={d.x1} cy={d.y1} r="1" fill="#2962ff" />
          <circle cx={d.x2} cy={d.y2} r="1" fill="#2962ff" />
        </g>
      );
    }

    if (d.kind === "fib") {
      const left = Math.min(d.x1, d.x2);
      const right = Math.max(d.x1, d.x2, left + 12);
      const yDiff = d.y2 - d.y1;
      return (
        <g key={key} {...removeProps}>
          <rect
            x={left}
            y={Math.min(d.y1, d.y2)}
            width={Math.max(12, right - left)}
            height={Math.abs(yDiff)}
            fill="rgba(41, 98, 255, 0.08)"
          />
          {FIB_LEVELS.map((lvl) => {
            const y = d.y1 + yDiff * lvl.ratio;
            const p = priceAtY(y);
            return (
              <g key={lvl.label}>
                <line
                  x1={left}
                  y1={y}
                  x2={right}
                  y2={y}
                  stroke={lvl.color}
                  strokeWidth="0.35"
                  strokeDasharray="1 0.8"
                />
                <text
                  x={left + 0.6}
                  y={Math.max(3, y - 0.8)}
                  fill={lvl.color}
                  fontSize="2.3"
                  fontWeight="600"
                >
                  {lvl.label} ({p.toFixed(0)})
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    if (d.kind === "measure") {
      const x = Math.min(d.x1, d.x2);
      const y = Math.min(d.y1, d.y2);
      const w = Math.abs(d.x2 - d.x1);
      const h = Math.abs(d.y2 - d.y1);
      const pStart = priceAtY(d.y1);
      const pEnd = priceAtY(d.y2);
      const delta = pEnd - pStart;
      const pct = pStart !== 0 ? (delta / pStart) * 100 : 0;
      const isUp = delta >= 0;
      const fill = isUp ? "rgba(34, 160, 60, 0.16)" : "rgba(229, 57, 36, 0.16)";
      const stroke = isUp ? "#22a03c" : "#e53924";
      return (
        <g key={key} {...removeProps}>
          <rect x={x} y={y} width={w} height={h} fill={fill} stroke={stroke} strokeWidth="0.4" strokeDasharray="1 0.8" />
          <rect x={x + w / 2 - 12} y={Math.max(1, y - 5.5)} width={24} height={5} rx="1" fill={stroke} />
          <text
            x={x + w / 2}
            y={Math.max(4.4, y - 2.1)}
            fill="#ffffff"
            fontSize="2.1"
            fontWeight="700"
            textAnchor="middle"
          >
            {isUp ? "+" : ""}{delta.toFixed(1)} ({isUp ? "+" : ""}{pct.toFixed(2)}%)
          </text>
        </g>
      );
    }

    if (d.kind === "brush") {
      const dAttr = d.points
        .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
        .join(" ");
      return (
        <path
          key={key}
          d={dAttr}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="0.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          {...removeProps}
        />
      );
    }

    if (d.kind === "text") {
      return (
        <g key={key} {...removeProps}>
          <rect
            x={d.x - 0.5}
            y={d.y - 3.2}
            width={Math.max(12, d.text.length * 1.45 + 2)}
            height={4.4}
            rx="0.8"
            fill="rgba(15, 23, 42, 0.85)"
            stroke="#38bdf8"
            strokeWidth="0.25"
          />
          <text x={d.x + 0.5} y={d.y} fill="#f8fafc" fontSize="2.2" fontWeight="600">
            {d.text}
          </text>
        </g>
      );
    }

    if (d.kind === "favorite") {
      return (
        <g key={key} {...removeProps}>
          <circle cx={d.x} cy={d.y} r="2.2" fill="#e53924" opacity="0.92" />
          <text x={d.x} y={d.y + 0.85} fill="#ffffff" fontSize="2.6" textAnchor="middle" fontWeight="700">
            ★
          </text>
        </g>
      );
    }

    return null;
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className={`absolute inset-0 z-20 ${
        isDrawMode ? "pointer-events-auto cursor-crosshair" : "pointer-events-none"
      }`}
    >
      {!hidden && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
          {drawings.map((d) => renderShape(d))}
          {draftPoint && hoverPt && (activeTool === "trendline" || activeTool === "fib" || activeTool === "measure") &&
            renderShape(
              {
                id: "preview",
                kind: activeTool,
                x1: draftPoint.x,
                y1: draftPoint.y,
                x2: hoverPt.x,
                y2: hoverPt.y,
              },
              true
            )}
          {brushPoints && brushPoints.length > 1 &&
            renderShape({ id: "brush-preview", kind: "brush", points: brushPoints }, true)}
        </svg>
      )}

      {/* Inline Floating Text Input when Text Tool is clicked */}
      {textDraft && (
        <div
          style={{ left: `${Math.min(72, textDraft.x)}%`, top: `${Math.min(82, textDraft.y)}%` }}
          className="pointer-events-auto absolute z-30 flex items-center gap-1 rounded border border-sky-500 bg-[#0e1628] p-1 shadow-xl"
        >
          <input
            type="text"
            autoFocus
            value={textDraft.value}
            onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitText();
              if (e.key === "Escape") setTextDraft(null);
            }}
            placeholder="Note..."
            className="h-6 w-32 rounded bg-[#0a1222] px-1.5 text-[11px] text-white outline-none"
          />
          <button
            type="button"
            onClick={commitText}
            className="h-6 rounded bg-sky-600 px-2 text-[10px] font-semibold text-white cursor-pointer"
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
}

