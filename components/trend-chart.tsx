"use client"

import { useEffect, useRef, useState } from "react"
import { Bar, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from "recharts"
import { formatMoney, formatUkDate } from "@/lib/format"

export function TrendChart({
  points,
}: {
  points: { weekEnding: string; varianceValue: number | null; variancePct: number | null; theoretical: number }[]
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const measure = () => setWidth(Math.max(element.clientWidth, 280))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const data = points.map((point) => ({
    label: formatUkDate(point.weekEnding).slice(0, 5),
    value: point.varianceValue == null ? null : Number(point.varianceValue.toFixed(2)),
    pct: point.variancePct == null ? null : Number(point.variancePct.toFixed(1)),
  }))
  const money = data.map((point) => point.value).filter((value): value is number => value != null)
  const lowest = Math.min(0, ...money)
  const highest = Math.max(0, ...money)
  const pad = Math.max((highest - lowest) * 0.12, 1)
  return (
    <div ref={frame} className="h-72 w-full">
      <ComposedChart width={width} height={280} data={data} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="oklch(0.88 0.016 82)" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 12, fill: "oklch(0.48 0.02 70)" }} />
        <YAxis
          yAxisId="money"
          domain={[lowest - pad, highest + pad]}
          tick={{ fontSize: 12, fill: "oklch(0.48 0.02 70)" }}
          tickFormatter={(value) => `£${Math.round(Number(value))}`}
          width={56}
        />
        <YAxis yAxisId="pct" orientation="right" tick={{ fontSize: 12, fill: "oklch(0.48 0.02 70)" }} width={40} />
        <Tooltip
          formatter={(value, name) => {
            const number = Number(value ?? 0)
            if (name === "pct") return [`${number.toFixed(1)}%`, "Gap"]
            return [formatMoney(number), "Variance"]
          }}
        />
        <Bar yAxisId="money" dataKey="value" fill="oklch(0.58 0.13 48)" radius={4} name="value" />
        <Line yAxisId="pct" dataKey="pct" stroke="oklch(0.34 0.04 168)" strokeWidth={2} dot={{ r: 3 }} name="pct" />
      </ComposedChart>
    </div>
  )
}
