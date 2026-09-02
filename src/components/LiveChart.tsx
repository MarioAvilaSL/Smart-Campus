import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MeasurementSnapshot } from "@/lib/measurement-types";

interface Props {
  history: MeasurementSnapshot[];
  metric: "voltage" | "current" | "power";
  unit: string;
  colorVar: string; // e.g. "--chart-1"
  height?: number;
}

export function LiveChart({ history, metric, unit, colorVar, height = 240 }: Props) {
  const data = history.map((s) => ({
    t: new Date(s.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    value: Number(s[metric].toFixed(3)),
  }));
  const color = `var(${colorVar})`;
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`g-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="t" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} minTickGap={40} />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            width={48}
            domain={["auto", "auto"]}
            tickFormatter={(v) => `${v}`}
          />
          <Tooltip
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 12,
            }}
            formatter={(v: number) => [`${v} ${unit}`, ""]}
          />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#g-${metric})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}