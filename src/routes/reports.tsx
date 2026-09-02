import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { RefreshCw, Zap, AlertTriangle, Activity, Gauge, Database } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useMeasurements } from "@/contexts/MeasurementsContext";

export const Route = createFileRoute("/reports")({ component: ReportsPage });

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface DbBucket {
  minute: string;
  channel_id: number;
  avg_v: number;
  min_v: number;
  max_v: number;
  n: number;
}

interface DbAlert {
  id: number;
  ts: string;
  level: "warning" | "critical";
  metric: string;
  value: number;
  message: string;
  ack: boolean;
}

type Period = "day" | "week" | "month" | "year";

const PERIOD_MINUTES: Record<Period, number> = {
  day: 24 * 60,
  week: 7 * 24 * 60,
  month: 30 * 24 * 60,
  year: 365 * 24 * 60,
};

const PERIOD_LABEL: Record<Period, string> = {
  day: "Diario (24h)",
  week: "Semanal (7d)",
  month: "Mensual (30d)",
  year: "Anual (12m)",
};

const TC_COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#ef4444",
  "#8b5cf6", "#ec4899", "#06b6d4",
];

// ─────────────────────────────────────────────────────────────
// Bucket-key helpers (group minute buckets into hour/day/month)
// ─────────────────────────────────────────────────────────────

function bucketKey(iso: string, granularity: "hour" | "day" | "month"): string {
  const d = new Date(iso);
  if (granularity === "hour") {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:00`;
  }
  if (granularity === "day") {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function bucketLabel(key: string, granularity: "hour" | "day" | "month"): string {
  if (granularity === "hour") return key.slice(11, 16);
  if (granularity === "day") return key.slice(5);
  return key;
}

function granForPeriod(p: Period): "hour" | "day" | "month" {
  if (p === "day") return "hour";
  if (p === "year") return "month";
  return "day";
}

// ─────────────────────────────────────────────────────────────
// Energy computation
// Power_i(min) = V(min) * I_i(min)   (W, asumiendo cos φ = 1)
// Energy_i(min) = Power_i / 60       (Wh por minuto)
// ─────────────────────────────────────────────────────────────

function computeEnergyByTC(
  buckets: DbBucket[],
  voltageChId: number,
  tcChannelIds: number[],
  granularity: "hour" | "day" | "month",
): { bucketRows: Array<Record<string, number | string>>; totalsByTC: Record<number, number>; totalWh: number } {
  // Index voltage by minute
  const vByMinute = new Map<string, number>();
  for (const b of buckets) {
    if (b.channel_id === voltageChId) vByMinute.set(b.minute, b.avg_v);
  }

  // group key -> { tcId -> Wh }
  const grouped = new Map<string, Record<number, number>>();
  const totalsByTC: Record<number, number> = {};
  let totalWh = 0;

  for (const b of buckets) {
    if (!tcChannelIds.includes(b.channel_id)) continue;
    const v = vByMinute.get(b.minute) ?? 0;
    const wh = (v * b.avg_v) / 60; // 1 min sample → Wh
    const key = bucketKey(b.minute, granularity);
    if (!grouped.has(key)) grouped.set(key, {});
    const row = grouped.get(key)!;
    row[b.channel_id] = (row[b.channel_id] ?? 0) + wh;
    totalsByTC[b.channel_id] = (totalsByTC[b.channel_id] ?? 0) + wh;
    totalWh += wh;
  }

  const bucketRows = Array.from(grouped.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, byTc]) => {
      const row: Record<string, number | string> = { key, label: bucketLabel(key, granularity) };
      let total = 0;
      for (const id of tcChannelIds) {
        const v = byTc[id] ?? 0;
        row[`tc_${id}`] = +v.toFixed(3);
        total += v;
      }
      row.total = +total.toFixed(3);
      return row;
    });

  return { bucketRows, totalsByTC, totalWh };
}

// ─────────────────────────────────────────────────────────────
// Alerts grouping
// ─────────────────────────────────────────────────────────────

function classifyAlert(a: DbAlert): string {
  const msg = (a.message || "").toLowerCase();
  const m = (a.metric || "").toLowerCase();
  if (msg.includes("bajo") || (m.includes("voltaje") && a.value < 200)) return "Voltaje bajo";
  if (msg.includes("alto") && m.includes("voltaje")) return "Voltaje alto";
  if (m.includes("corriente") || m.includes("current")) return "Corriente alta";
  if (m.includes("potencia") || m.includes("power")) return "Consumo alto";
  return a.metric || "Otra";
}

const ALERT_COLORS: Record<string, string> = {
  "Voltaje bajo": "#3b82f6",
  "Voltaje alto": "#ef4444",
  "Corriente alta": "#f59e0b",
  "Consumo alto": "#8b5cf6",
  "Otra": "#6b7280",
};

// ─────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────

function ReportsPage() {
  const { config } = useMeasurements();
  const baseUrl = config.apiUrl.replace("/api/measurement", "");

  const [tab, setTab] = useState<"today" | "period">("today");
  const [period, setPeriod] = useState<Period>("week");

  const [buckets, setBuckets] = useState<DbBucket[]>([]);
  const [alerts, setAlerts] = useState<DbAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const minutes = tab === "today" ? PERIOD_MINUTES.day : PERIOD_MINUTES[period];
  const granularity = tab === "today" ? "hour" : granForPeriod(period);

  const voltageCh = config.channels.find((c) => c.type === "voltage");
  const tcChannels = config.channels.filter((c) => c.type === "current" && c.enabled);
  const tcIds = tcChannels.map((c) => c.id);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, aRes] = await Promise.all([
        fetch(`${baseUrl}/api/history?minutes=${minutes}`),
        fetch(`${baseUrl}/api/alerts?limit=2000`),
      ]);
      if (!hRes.ok) throw new Error(`history HTTP ${hRes.status}`);
      if (!aRes.ok) throw new Error(`alerts HTTP ${aRes.status}`);
      const h: DbBucket[] = await hRes.json();
      const a: DbAlert[] = await aRes.json();
      setBuckets(h);
      setAlerts(a);
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, period, baseUrl]);

  // ── Energy aggregation ──────────────────────────────────
  const { bucketRows, totalsByTC, totalWh } = useMemo(
    () => computeEnergyByTC(buckets, voltageCh?.id ?? 0, tcIds, granularity),
    [buckets, voltageCh, tcIds, granularity],
  );

  // ── Alerts in period ────────────────────────────────────
  const sinceMs = Date.now() - minutes * 60_000;
  const alertsInRange = alerts.filter((a) => new Date(a.ts).getTime() >= sinceMs);

  const alertCountsByType = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of alertsInRange) {
      const k = classifyAlert(a);
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return Array.from(m.entries()).map(([name, value]) => ({ name, value }));
  }, [alertsInRange]);

  const criticalCount = alertsInRange.filter((a) => a.level === "critical").length;
  const warningCount = alertsInRange.filter((a) => a.level === "warning").length;

  // TC share data for pie
  const tcShare = tcChannels.map((c) => ({
    name: c.label.replace(/^CH\d+\s*[—-]\s*/, ""),
    value: +(totalsByTC[c.id] ?? 0).toFixed(2),
    id: c.id,
  })).filter((x) => x.value > 0);

  const peak = bucketRows.reduce<{ label: string; v: number } | null>((acc, r) => {
    const v = Number(r.total ?? 0);
    if (!acc || v > acc.v) return { label: String(r.label), v };
    return acc;
  }, null);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Informes</h1>
          <p className="text-sm text-muted-foreground">
            Consumo energético y resumen de alertas por período. Datos provenientes de la base de datos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {error && (
            <Badge variant="destructive" className="gap-1">
              <AlertTriangle className="h-3 w-3" /> {error}
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={fetchAll} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>
      </header>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="today">Hoy</TabsTrigger>
          <TabsTrigger value="period">Períodos</TabsTrigger>
        </TabsList>

        <TabsContent value="period" className="mt-3">
          <Tabs value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <TabsList>
              <TabsTrigger value="day">Diario</TabsTrigger>
              <TabsTrigger value="week">Semanal</TabsTrigger>
              <TabsTrigger value="month">Mensual</TabsTrigger>
              <TabsTrigger value="year">Anual</TabsTrigger>
            </TabsList>
          </Tabs>
        </TabsContent>
      </Tabs>

      {/* Summary cards */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SummaryCard
          icon={<Zap className="h-4 w-4" />}
          label="Energía total"
          value={`${(totalWh / 1000).toFixed(2)} kWh`}
          hint={tab === "today" ? "Hoy (24h)" : PERIOD_LABEL[period]}
        />
        <SummaryCard
          icon={<Activity className="h-4 w-4" />}
          label="Pico de consumo"
          value={peak ? `${(peak.v / 1000).toFixed(2)} kWh` : "—"}
          hint={peak ? `en ${peak.label}` : "Sin datos"}
        />
        <SummaryCard
          icon={<AlertTriangle className="h-4 w-4" />}
          label="Alertas críticas"
          value={String(criticalCount)}
          hint={`${warningCount} advertencias`}
          tone={criticalCount > 0 ? "danger" : "default"}
        />
        <SummaryCard
          icon={<Database className="h-4 w-4" />}
          label="Muestras BD"
          value={String(buckets.length)}
          hint={`${tcChannels.length} TC activos`}
        />
      </section>

      {/* Energy bar chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Gauge className="h-4 w-4 text-primary" />
            Consumo por {granularity === "hour" ? "hora" : granularity === "day" ? "día" : "mes"} (Wh)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {bucketRows.length === 0 ? (
            <EmptyState />
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={bucketRows}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                  formatter={(v: number) => `${Number(v).toFixed(2)} Wh`}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {tcChannels.map((c, i) => (
                  <Bar
                    key={c.id}
                    dataKey={`tc_${c.id}`}
                    stackId="energy"
                    name={c.label.replace(/^CH\d+\s*[—-]\s*/, "")}
                    fill={TC_COLORS[i % TC_COLORS.length]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Pie row */}
      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Distribución de consumo por TC</CardTitle>
          </CardHeader>
          <CardContent>
            {tcShare.length === 0 ? (
              <EmptyState />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={tcShare}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={(e: any) => `${e.name}: ${(e.percent * 100).toFixed(0)}%`}
                  >
                    {tcShare.map((s, i) => (
                      <Cell key={s.id} fill={TC_COLORS[tcIds.indexOf(s.id) % TC_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => `${Number(v).toFixed(2)} Wh`} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Alertas por tipo</CardTitle>
          </CardHeader>
          <CardContent>
            {alertCountsByType.length === 0 ? (
              <EmptyState message="Sin alertas en este período" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={alertCountsByType}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={(e: any) => `${e.name}: ${e.value}`}
                  >
                    {alertCountsByType.map((s) => (
                      <Cell key={s.name} fill={ALERT_COLORS[s.name] ?? "#6b7280"} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Alerts breakdown table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resumen de alertas</CardTitle>
        </CardHeader>
        <CardContent>
          {alertCountsByType.length === 0 ? (
            <p className="text-sm text-muted-foreground">No se registraron alertas en este período.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {alertCountsByType.map((a) => (
                <div key={a.name} className="rounded-md border border-border p-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: ALERT_COLORS[a.name] ?? "#6b7280" }} />
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{a.name}</p>
                  </div>
                  <p className="mt-1 text-xl font-semibold tabular-nums">{a.value}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Energía estimada como V × I por minuto (cos φ = 1). Para mediciones reales de potencia activa
        se requeriría medir desfase entre voltaje y corriente.
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Subcomponents
// ─────────────────────────────────────────────────────────────

function SummaryCard({
  icon, label, value, hint, tone = "default",
}: {
  icon: React.ReactNode; label: string; value: string; hint?: string;
  tone?: "default" | "danger";
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-muted-foreground">
          {icon}
          <p className="text-xs uppercase tracking-wide">{label}</p>
        </div>
        <p className={`mt-2 text-2xl font-semibold tabular-nums ${tone === "danger" ? "text-destructive" : ""}`}>
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function EmptyState({ message = "Sin datos en este período" }: { message?: string }) {
  return (
    <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}