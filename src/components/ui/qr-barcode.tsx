"use client";

import { useMemo } from "react";

import { generateCode128Bits, generateQrMatrix } from "@/lib/qrcode";
import { cn } from "@/lib/utils";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
  title?: string;
}

export function QrCodeSvg({ value, size = 128, className, title }: QrCodeSvgProps) {
  const matrix = useMemo(() => generateQrMatrix(value || "MINIGEST"), [value]);
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;

  const pathData = useMemo(() => {
    let d = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r]![c]) {
          d += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return d;
  }, [matrix, n]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      role="img"
      aria-label={title ?? `QR Code: ${value}`}
      className={cn("rounded-lg border border-border bg-white p-1 text-slate-950 shadow-2xs", className)}
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="#ffffff" />
      <path d={pathData} fill="#0f172a" />
    </svg>
  );
}

interface BarcodeSvgProps {
  value: string;
  height?: number;
  showValue?: boolean;
  className?: string;
}

export function BarcodeSvg({ value, height = 44, showValue = true, className }: BarcodeSvgProps) {
  const bits = useMemo(() => generateCode128Bits(value || "0000000000000"), [value]);
  const quiet = 8;
  const totalWidth = bits.length + quiet * 2;

  const bars = useMemo(() => {
    const rects: { x: number; w: number }[] = [];
    let i = 0;
    while (i < bits.length) {
      if (bits[i] === "1") {
        let w = 0;
        const start = i;
        while (i < bits.length && bits[i] === "1") {
          w++;
          i++;
        }
        rects.push({ x: start + quiet, w });
      } else {
        i++;
      }
    }
    return rects;
  }, [bits]);

  return (
    <div
      className={cn(
        "inline-flex flex-col items-center rounded-lg border border-border bg-white px-2.5 py-1.5 text-slate-950",
        className,
      )}
    >
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${totalWidth} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Barcode ${value}`}
        shapeRendering="crispEdges"
        className="max-w-[220px] min-w-[130px]"
      >
        <rect width={totalWidth} height={height} fill="#ffffff" />
        {bars.map((bar) => (
          <rect key={bar.x} x={bar.x} y={2} width={bar.w} height={height - 4} fill="#0f172a" />
        ))}
      </svg>
      {showValue ? (
        <span className="mt-0.5 font-mono text-[11px] font-semibold tracking-widest text-slate-800">{value}</span>
      ) : null}
    </div>
  );
}
