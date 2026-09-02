import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { AlertTriangle, CheckCircle2, Trash2, RefreshCw, Database, Zap, Filter } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMeasurements } from "@/contexts/MeasurementsContext";

export const Route = createFileRoute("/alerts")({ component: AlertsPage });

// ──────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────

interface DbAlert {
  id: number;
  ts: string;
  level: "warning" | "critical";
  metric: string;
  value: number;
  message: string;
  ack: boolean;
}

// ──────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────

function isBeyondThreshold(alert: DbAlert, thresholds: ReturnType<typeof useMeasurements>["config"]["thresholds"]): boolean {
  // Re-check if the alert value still violates the *current* thresholds
  const m = alert.metric.toLowerCase();
  const v = alert.value;
  if (m.includes("voltaje") || m.includes("voltage")) {
    return v < thresholds.voltageMin || v > thresholds.voltageMax;
  }
  if (m.includes("corriente") || m.includes("current")) {
    return v > thresholds.currentMax;
  }
  if (m.includes("potencia") || m.includes("power")) {
    return v > thresholds.powerMax;
  }
  return true; // show unknown metrics
}

// ──────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────

function AlertsPage() {
  const { alerts: liveAlerts, clearAlerts, config } = useMeasurements();
  const t = config.thresholds;

  // ── DB alerts state ──
  const [dbAlerts, setDbAlerts] = useState<DbAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [limit, setLimit] = useState(200);

  // ── View mode ──
  const [source, setSource] = useState<"live" | "db">("live");

  // ── Filter ──
  const [filterLevel, setFilterLevel] = useState<"all" | "warning" | "critical">("all");
  const [filterMetric, setFilterMetric] = useState<string>("all");
  const [onlyBeyondThreshold, setOnlyBeyondThreshold] = useState(false);

  // ──────────────────────────────────────────────────────
  // Fetch DB alerts
  // ──────────────────────────────────────────────────────

  const fetchDbAlerts = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const baseUrl = config.apiUrl.replace("/api/measurement", "");
      const res = await fetch(`${baseUrl}/api/alerts?limit=${limit}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: DbAlert[] = await res.json();
      setDbAlerts(data);
    } catch (e: any) {
      setDbError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  const ackAlert = async (id: number) => {
    try {
      const baseUrl = config.apiUrl.replace("/api/measurement", "");
      await fetch(`${baseUrl}/api/alerts/${id}/ack`, { method: "POST" });
      setDbAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, ack: true } : a)));
    } catch {
      // silently fail
    }
  };

  useEffect(() => {
    if (source === "db") fetchDbAlerts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, limit]);

  // ──────────────────────────────────────────────────────
  // Available metrics for filter dropdown
  // ──────────────────────────────────────────────────────

  const dbMetrics = useMemo(() => {
    const set = new Set(dbAlerts.map((a) => a.metric));
    return Array.from(set);
  }, [dbAlerts]);

  // ──────────────────────────────────────────────────────
  // Filtered DB alerts
  // ──────────────────────────────────────────────────────

  const filteredDbAlerts = useMemo(() => {
    return dbAlerts.filter((a) => {
      if (filterLevel !== "all" && a.level !== filterLevel) return false;
      if (filterMetric !== "all" && a.metric !== filterMetric) return false;
      if (onlyBeyondThreshold && !isBeyondThreshold(a, t)) return false;
      return true;
    });
  }, [dbAlerts, filterLevel, filterMetric, onlyBeyondThreshold, t]);

  // ──────────────────────────────────────────────────────
  // Filtered live alerts
  // ──────────────────────────────────────────────────────

  const filteredLiveAlerts = useMemo(() => {
    return liveAlerts.filter((a) => {
      if (filterLevel !== "all" && a.level !== filterLevel) return false;
      if (filterMetric !== "all" && a.metric !== filterMetric) return false;
      return true;
    });
  }, [liveAlerts, filterLevel, filterMetric]);

  const liveMetrics = useMemo(() => {
    const set = new Set(liveAlerts.map((a) => a.metric));
    return Array.from(set);
  }, [liveAlerts]);

  // ──────────────────────────────────────────────────────
  // Render
  // ──────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Alertas</h1>
          <p className="text-sm text-muted-foreground">
            Eventos disparados al cruzar los umbrales configurados.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {source === "live" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={clearAlerts}
              disabled={!liveAlerts.length}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Limpiar
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={fetchDbAlerts}
              disabled={loading}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Recargar
            </Button>
          )}
        </div>
      </header>

      {/* ── Active thresholds card ── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Umbrales activos</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">Voltaje mín</p>
            <p className="font-semibold">{t.voltageMin} V</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Voltaje máx</p>
            <p className="font-semibold">{t.voltageMax} V</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Corriente máx</p>
            <p className="font-semibold">{t.currentMax} A</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Potencia máx</p>
            <p className="font-semibold">{t.powerMax} VA</p>
          </div>
        </CardContent>
      </Card>

      {/* ── Source selector ── */}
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

        {/* ── Filters ── */}
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <Filter className="h-4 w-4 text-muted-foreground" />

          <Select value={filterLevel} onValueChange={(v) => setFilterLevel(v as typeof filterLevel)}>
            <SelectTrigger className="h-8 w-[130px] text-xs">
              <SelectValue placeholder="Nivel" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los niveles</SelectItem>
              <SelectItem value="warning">Warning</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filterMetric} onValueChange={setFilterMetric}>
            <SelectTrigger className="h-8 w-[140px] text-xs">
              <SelectValue placeholder="Métrica" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las métricas</SelectItem>
              {(source === "db" ? dbMetrics : liveMetrics).map((m) => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {source === "db" && (
            <>
              {/* Filter only alerts that still violate current thresholds */}
              <Button
                variant={onlyBeyondThreshold ? "default" : "outline"}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setOnlyBeyondThreshold((v) => !v)}
              >
                Solo con umbral vigente
              </Button>

              <Select value={String(limit)} onValueChange={(v) => setLimit(Number(v))}>
                <SelectTrigger className="h-8 w-[110px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="50">Últimas 50</SelectItem>
                  <SelectItem value="100">Últimas 100</SelectItem>
                  <SelectItem value="200">Últimas 200</SelectItem>
                  <SelectItem value="500">Últimas 500</SelectItem>
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      </div>

      {/* ── Alert list ── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            Histórico de eventos
            {source === "db" && !loading && (
              <Badge variant="outline" className="text-[10px]">
                {filteredDbAlerts.length} de {dbAlerts.length}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* ── Live source ── */}
          {source === "live" && (
            filteredLiveAlerts.length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="divide-y divide-border">
                {filteredLiveAlerts.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 py-3">
                    <AlertTriangle
                      className={
                        a.level === "critical"
                          ? "mt-0.5 h-4 w-4 text-destructive"
                          : "mt-0.5 h-4 w-4 text-warning"
                      }
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">{a.message}</p>
                        <Badge
                          variant={a.level === "critical" ? "destructive" : "outline"}
                          className="text-[10px]"
                        >
                          {a.level}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(a.ts).toLocaleString()} · {a.metric}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )
          )}

          {/* ── DB source ── */}
          {source === "db" && (
            dbError ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <AlertTriangle className="mb-3 h-10 w-10 text-destructive" />
                <p className="text-sm font-medium text-foreground">Error al conectar con la API</p>
                <p className="text-xs">{dbError}</p>
                <p className="mt-2 text-xs">
                  Asegúrate de que el servidor Python está corriendo y la URL está configurada en Ajustes.
                </p>
                <Button variant="outline" size="sm" className="mt-4" onClick={fetchDbAlerts}>
                  <RefreshCw className="mr-2 h-4 w-4" /> Reintentar
                </Button>
              </div>
            ) : loading ? (
              <div className="flex items-center justify-center py-12 text-muted-foreground text-sm gap-2">
                <RefreshCw className="h-4 w-4 animate-spin" /> Cargando alertas…
              </div>
            ) : filteredDbAlerts.length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="divide-y divide-border">
                {filteredDbAlerts.map((a) => (
                  <li
                    key={a.id}
                    className={`flex items-start gap-3 py-3 transition-opacity ${a.ack ? "opacity-50" : ""}`}
                  >
                    <AlertTriangle
                      className={
                        a.level === "critical"
                          ? "mt-0.5 h-4 w-4 text-destructive"
                          : "mt-0.5 h-4 w-4 text-warning"
                      }
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{a.message}</p>
                        <Badge
                          variant={a.level === "critical" ? "destructive" : "outline"}
                          className="text-[10px]"
                        >
                          {a.level}
                        </Badge>
                        {a.ack && (
                          <Badge variant="secondary" className="text-[10px]">
                            reconocida
                          </Badge>
                        )}
                        {isBeyondThreshold(a, t) && (
                          <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-600">
                            aún fuera de umbral
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(a.ts).toLocaleString()} · {a.metric} · valor: {a.value.toFixed(2)}
                      </p>
                    </div>
                    {!a.ack && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs shrink-0"
                        onClick={() => ackAlert(a.id)}
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Ack
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
      <CheckCircle2 className="mb-3 h-10 w-10 text-success" />
      <p className="text-sm font-medium text-foreground">Sin alertas</p>
      <p className="text-xs">No hay eventos que coincidan con los filtros aplicados.</p>
    </div>
  );
}
