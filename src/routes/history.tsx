import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Download, Database, Zap, RefreshCw, AlertTriangle,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useMeasurements } from "@/contexts/MeasurementsContext";
import { LiveChart } from "@/components/LiveChart";

export const Route = createFileRoute("/history")({ component: HistoryPage });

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

// ─────────────────────────────────────────────────────────────
// CSV helper
// ─────────────────────────────────────────────────────────────

function downloadCsv(rows: string[][], filename: string) {
  const csv = rows
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ─────────────────────────────────────────────────────────────
// Stats helper
// ─────────────────────────────────────────────────────────────

function calcStats(values: number[]) {
  if (!values.length) return null;
  return {
    avg: values.reduce((a, b) => a + b, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

// ─────────────────────────────────────────────────────────────
// DB chart — renders one channel directly from raw buckets
// No channel ID mapping required
// ─────────────────────────────────────────────────────────────

function DbChannelChart({
  buckets, channelId, label, unit, refMin, refMax, color = "#3b82f6", height = 260,
}: {
  buckets: DbBucket[];
  channelId: number;
  label: string;
  unit: string;
  refMin?: number;
  refMax?: number;
  color?: string;
  height?: number;
}) {
  const data = useMemo(() => {
    return buckets
      .filter((b) => b.channel_id === channelId)
      .map((b) => ({
        ts: new Date(b.minute).getTime(),
        label: new Date(b.minute).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        avg: parseFloat(b.avg_v.toFixed(3)),
        min: parseFloat(b.min_v.toFixed(3)),
        max: parseFloat(b.max_v.toFixed(3)),
      }))
      .sort((a, b) => a.ts - b.ts);
  }, [buckets, channelId]);

  if (!data.length) {
    return (
      <p className="text-center text-sm text-muted-foreground py-8">
        Sin datos para este canal en el período seleccionado.
      </p>
    );
  }

  const tickInterval = Math.max(1, Math.floor(data.length / 10));
  const allVals = data.flatMap((d) => [d.min, d.max]);
  const dataMin = Math.min(...allVals);
  const dataMax = Math.max(...allVals);
  const pad = (dataMax - dataMin) * 0.1 || 1;
  const yMin = parseFloat((dataMin - pad).toFixed(2));
  const yMax = parseFloat((dataMax + pad).toFixed(2));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`grad-${channelId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.25} />
            <stop offset="95%" stopColor={color} stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis
          dataKey="label"
          interval={tickInterval}
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
        />
        <YAxis
          domain={[yMin, yMax]}
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
          width={55}
          tickFormatter={(v) => `${v} ${unit}`}
        />
        <Tooltip
          contentStyle={{
            background: "hsl(var(--popover))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 6,
            fontSize: 12,
          }}
          formatter={(v: number) => [`${v} ${unit}`, label]}
          labelFormatter={(l) => `🕐 ${l}`}
        />
        {refMin !== undefined && (
          <ReferenceLine y={refMin} stroke="hsl(var(--destructive))" strokeDasharray="4 3"
            label={{ value: `mín ${refMin}`, position: "insideTopLeft", fontSize: 10, fill: "hsl(var(--destructive))" }} />
        )}
        {refMax !== undefined && (
          <ReferenceLine y={refMax} stroke="hsl(var(--destructive))" strokeDasharray="4 3"
            label={{ value: `máx ${refMax}`, position: "insideTopRight", fontSize: 10, fill: "hsl(var(--destructive))" }} />
        )}
        <Area type="monotone" dataKey="avg" stroke={color} strokeWidth={2}
          fill={`url(#grad-${channelId})`} dot={false} activeDot={{ r: 3 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────

function HistoryPage() {
  const { history, config } = useMeasurements();
  const t = config.thresholds;

  const [source, setSource] = useState<"live" | "db">("live");
  const [range, setRange] = useState<"5" | "15" | "all">("all");

  const [dbBuckets, setDbBuckets] = useState<DbBucket[]>([]);
  const [dbMinutes, setDbMinutes] = useState<number>(60);
  const [dbChannel, setDbChannel] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  // ── Fetch ──────────────────────────────────────────────

  const fetchDbHistory = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const baseUrl = config.apiUrl.replace("/api/measurement", "");
      const params = new URLSearchParams(dbMinutes > 0 ? { minutes: String(dbMinutes) } : {});
      if (dbChannel !== "all") params.set("channel", dbChannel);
      const res = await fetch(`${baseUrl}/api/history?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: DbBucket[] = await res.json();
      setDbBuckets(data);
    } catch (e: any) {
      setDbError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (source === "db") fetchDbHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, dbMinutes, dbChannel]);

  // ── Live filtered ──────────────────────────────────────

  const liveFiltered = useMemo(() => {
    if (range === "all") return history;
    const cutoff = Date.now() - parseInt(range, 10) * 60_000;
    return history.filter((s) => s.ts >= cutoff);
  }, [history, range]);

  // ── Channel helpers (uses config when available, fallback for unknown IDs) ──

  const channelLabel = (id: number) =>
    config.channels.find((c) => c.id === id)?.label ?? `Canal ${id}`;
  const channelType = (id: number) =>
    config.channels.find((c) => c.id === id)?.type ?? "unknown";
  const channelUnit = (id: number) =>
    config.channels.find((c) => c.id === id)?.unit ?? "";

  // ── Distinct channel IDs in DB response ───────────────

  const dbChannelIds = useMemo(
    () => Array.from(new Set(dbBuckets.map((b) => b.channel_id))).sort((a, b) => a - b),
    [dbBuckets],
  );

  // ── Stats per DB channel ───────────────────────────────

  const dbStatsByChannel = useMemo(() =>
    dbChannelIds.map((id) => ({
      id,
      stats: calcStats(dbBuckets.filter((b) => b.channel_id === id).map((b) => b.avg_v)),
    })),
    [dbBuckets, dbChannelIds],
  );

  // ── Threshold violations (DB) ──────────────────────────

  const dbViolations = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const b of dbBuckets) {
      const type = channelType(b.channel_id);
      let violated = false;
      if (type === "voltage") violated = b.avg_v < t.voltageMin || b.avg_v > t.voltageMax;
      else if (type === "current") violated = b.avg_v > t.currentMax;
      else if ((type as string) === "power") violated = b.avg_v > t.powerMax;
      if (violated) counts[b.channel_id] = (counts[b.channel_id] ?? 0) + 1;
    }
    return counts;
  }, [dbBuckets, t]);

  // ── Threshold violations (live) ───────────────────────

  const liveViolations = useMemo(() => ({
    voltage: liveFiltered.filter((s) => s.voltage > 0 && (s.voltage < t.voltageMin || s.voltage > t.voltageMax)).length,
    current: liveFiltered.filter((s) => s.current > t.currentMax).length,
    power: liveFiltered.filter((s) => s.power > t.powerMax).length,
  }), [liveFiltered, t]);

  // ── Live stats ─────────────────────────────────────────

  const liveStats = useMemo(() => ({
    v: calcStats(liveFiltered.map((s) => s.voltage)),
    i: calcStats(liveFiltered.map((s) => s.current)),
    p: calcStats(liveFiltered.map((s) => s.power)),
  }), [liveFiltered]);

  // ── CSV export ─────────────────────────────────────────

  const exportCsv = () => {
    if (source === "live") {
      downloadCsv(
        [["timestamp_iso", "voltage_v", "current_a", "power_va"],
         ...liveFiltered.map((s) => [new Date(s.ts).toISOString(), s.voltage.toFixed(3), s.current.toFixed(3), s.power.toFixed(2)])],
        `smartcampus-live-${Date.now()}.csv`,
      );
    } else {
      downloadCsv(
        [["minute", "channel_id", "canal", "avg", "min", "max", "muestras"],
         ...dbBuckets.map((b) => [b.minute, String(b.channel_id), channelLabel(b.channel_id), b.avg_v.toFixed(3), b.min_v.toFixed(3), b.max_v.toFixed(3), String(b.n)])],
        `smartcampus-db-${Date.now()}.csv`,
      );
    }
  };

  const enabledChannels = config.channels.filter((c) => c.enabled && c.type !== "off");

  // ── Render ─────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Histórico</h1>
          <p className="text-sm text-muted-foreground">
            {source === "live"
              ? `Buffer en memoria — ${liveFiltered.length} muestras.`
              : `Base de datos — ${dbBuckets.length} registros${dbMinutes === 0 ? " (todo el tiempo)" : ""}.`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={exportCsv}
          disabled={source === "live" ? !liveFiltered.length : !dbBuckets.length}>
          <Download className="mr-2 h-4 w-4" /> CSV
        </Button>
      </header>

      {/* Source + controls */}
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={source} onValueChange={(v) => setSource(v as typeof source)}>
          <TabsList>
            <TabsTrigger value="live" className="gap-1.5">
              <Zap className="h-3.5 w-3.5" /> Sesión actual
            </TabsTrigger>
            <TabsTrigger value="db" className="gap-1.5">
              <Database className="h-3.5 w-3.5" /> Base de datos
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {source === "live" && (
          <Tabs value={range} onValueChange={(v) => setRange(v as typeof range)}>
            <TabsList>
              <TabsTrigger value="5">5 min</TabsTrigger>
              <TabsTrigger value="15">15 min</TabsTrigger>
              <TabsTrigger value="all">Todo</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {source === "db" && (
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <Select value={String(dbMinutes)} onValueChange={(v) => setDbMinutes(Number(v))}>
              <SelectTrigger className="h-8 w-[170px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="30">Últimos 30 min</SelectItem>
                <SelectItem value="60">Última 1 hora</SelectItem>
                <SelectItem value="180">Últimas 3 horas</SelectItem>
                <SelectItem value="360">Últimas 6 horas</SelectItem>
                <SelectItem value="720">Últimas 12 horas</SelectItem>
                <SelectItem value="1440">Último día</SelectItem>
                <SelectItem value="4320">Últimos 3 días</SelectItem>
                <SelectItem value="10080">Última semana</SelectItem>
                <SelectItem value="43200">Último mes</SelectItem>
                <SelectItem value="0">Todo el tiempo</SelectItem>
              </SelectContent>
            </Select>

            <Select value={dbChannel} onValueChange={setDbChannel}>
              <SelectTrigger className="h-8 w-[160px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los canales</SelectItem>
                {enabledChannels.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button variant="outline" size="sm" className="h-8"
              onClick={fetchDbHistory} disabled={loading}>
              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Actualizar
            </Button>
          </div>
        )}
      </div>

      {/* DB error */}
      {source === "db" && dbError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />
            <div>
              <p className="font-medium">Error al conectar con la API</p>
              <p className="text-muted-foreground text-xs mt-1">{dbError}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loading */}
      {source === "db" && loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground text-sm gap-2">
          <RefreshCw className="h-4 w-4 animate-spin" /> Cargando datos históricos…
        </div>
      )}

      {/* ── LIVE MODE ─────────────────────────────────────── */}
      {source === "live" && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <ThresholdCard label="Voltaje" rangeText={`${t.voltageMin}–${t.voltageMax} V`}
              violations={liveViolations.voltage} total={liveFiltered.length} />
            <ThresholdCard label="Corriente" rangeText={`máx ${t.currentMax} A`}
              violations={liveViolations.current} total={liveFiltered.length} />
            <ThresholdCard label="Potencia" rangeText={`máx ${t.powerMax} VA`}
              violations={liveViolations.power} total={liveFiltered.length} />
          </div>

          {liveFiltered.length > 0 && (
            <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {([
                { label: "Voltaje", unit: "V", s: liveStats.v },
                { label: "Corriente", unit: "A", s: liveStats.i },
                { label: "Potencia", unit: "VA", s: liveStats.p },
              ] as const).map((row) => row.s ? (
                <StatsCard key={row.label} label={row.label} unit={row.unit} s={row.s} />
              ) : null)}
            </section>
          )}

          {liveFiltered.length === 0 ? (
            <EmptyCard message="No hay muestras en la sesión actual." />
          ) : (
            <>
              <ChartCard title="Voltaje" violations={liveViolations.voltage}>
                <LiveChart history={liveFiltered} metric="voltage" unit="V" colorVar="--chart-1" height={260} />
              </ChartCard>
              <ChartCard title="Corriente" violations={liveViolations.current}>
                <LiveChart history={liveFiltered} metric="current" unit="A" colorVar="--chart-2" height={260} />
              </ChartCard>
              <ChartCard title="Potencia aparente" violations={liveViolations.power}>
                <LiveChart history={liveFiltered} metric="power" unit="VA" colorVar="--chart-5" height={260} />
              </ChartCard>
            </>
          )}
        </>
      )}

      {/* ── DB MODE ───────────────────────────────────────── */}
      {source === "db" && !loading && !dbError && (
        dbBuckets.length === 0 ? (
          <EmptyCard message="No se encontraron registros para el período seleccionado." />
        ) : (
          <>
            {/* Per-channel stats cards */}
            <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {dbStatsByChannel.map(({ id, stats: s }) => s ? (
                <StatsCard key={id}
                  label={channelLabel(id)}
                  unit={channelUnit(id)}
                  s={s}
                  violations={dbViolations[id]}
                />
              ) : null)}
            </section>

            {/* One chart per channel — reads directly from dbBuckets, no ID mapping */}
            {dbChannelIds.map((id) => {
              const type = channelType(id);
              const unit = channelUnit(id);
              const label = channelLabel(id);
              const viol = dbViolations[id] ?? 0;
              const refMin = type === "voltage" ? t.voltageMin : undefined;
              const refMax = type === "voltage" ? t.voltageMax
                : type === "current" ? t.currentMax
                : (type as string) === "power" ? t.powerMax
                : undefined;
              const color = type === "voltage" ? "#3b82f6"
                : type === "current" ? "#10b981"
                : (type as string) === "power" ? "#f59e0b"
                : "#8b5cf6";
              return (
                <ChartCard key={id} title={`${label}${unit ? ` (${unit})` : ""}`} violations={viol}>
                  <DbChannelChart
                    buckets={dbBuckets}
                    channelId={id}
                    label={label}
                    unit={unit}
                    refMin={refMin}
                    refMax={refMax}
                    color={color}
                    height={260}
                  />
                </ChartCard>
              );
            })}
          </>
        )
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Shared sub-components
// ─────────────────────────────────────────────────────────────

function ChartCard({ title, violations, children }: {
  title: string; violations?: number; children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center justify-between">
          <span>{title}</span>
          {violations != null && violations > 0 && (
            <span className="text-xs font-normal text-destructive flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" />
              {violations} muestra{violations > 1 ? "s" : ""} fuera de umbral
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function StatsCard({ label, unit, s, violations }: {
  label: string; unit: string;
  s: { avg: number; min: number; max: number };
  violations?: number;
}) {
  return (
    <Card className={violations ? "border-destructive/30 bg-destructive/5" : ""}>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <div className="mt-2 grid grid-cols-3 gap-2 text-sm tabular-nums">
          {([["Min", s.min], ["Prom", s.avg], ["Max", s.max]] as const).map(([l, v]) => (
            <div key={l}>
              <p className="text-[10px] uppercase text-muted-foreground">{l}</p>
              <p className="font-semibold">{v.toFixed(2)}</p>
            </div>
          ))}
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">{unit}</p>
      </CardContent>
    </Card>
  );
}

function ThresholdCard({ label, rangeText, violations, total }: {
  label: string; rangeText: string; violations: number; total: number;
}) {
  const ok = violations === 0;
  const pct = total > 0 ? ((violations / total) * 100).toFixed(1) : "0.0";
  return (
    <Card className={ok
      ? "border-green-500/30 bg-green-50/30 dark:bg-green-950/10"
      : "border-destructive/30 bg-destructive/5"}>
      <CardContent className="p-4 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
          <p className="text-xs text-muted-foreground">{rangeText}</p>
        </div>
        {ok
          ? <span className="text-xs font-semibold text-green-600 dark:text-green-400">✓ Sin excedentes</span>
          : <div className="text-right">
              <p className="text-sm font-bold text-destructive">{violations}</p>
              <p className="text-[10px] text-muted-foreground">{pct}% excede umbral</p>
            </div>
        }
      </CardContent>
    </Card>
  );
}

function EmptyCard({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <Database className="mb-3 h-10 w-10" />
        <p className="text-sm font-medium text-foreground">Sin datos</p>
        <p className="text-xs">{message}</p>
      </CardContent>
    </Card>
  );
}
