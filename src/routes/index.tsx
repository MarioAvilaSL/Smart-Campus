import { createFileRoute } from "@tanstack/react-router";
import { Activity, AlertCircle, Bolt, Gauge, Wifi, WifiOff, Zap } from "lucide-react";
import { useMeasurements } from "@/contexts/MeasurementsContext";
import { MetricCard } from "@/components/MetricCard";
import { LiveChart } from "@/components/LiveChart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/")({
  component: LiveDashboard,
});

function LiveDashboard() {
  const { latest, history, config, isLive, lastError } = useMeasurements();
  const t = config.thresholds;

  const v = latest?.voltage ?? 0;
  const i = latest?.current ?? 0;
  const p = latest?.power ?? 0;

  const vStatus = v === 0 ? "neutral" : v < t.voltageMin || v > t.voltageMax ? "critical" : "ok";
  const iStatus = i === 0 ? "neutral" : i > t.currentMax ? "critical" : "ok";
  const pStatus = p === 0 ? "neutral" : p > t.powerMax ? "warning" : "ok";

  const activeChannels = latest?.channels ?? [];
  const updated = latest ? new Date(latest.ts).toLocaleTimeString() : "—";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tiempo real</h1>
          <p className="text-sm text-muted-foreground">
            Instrumentación virtual de alta resolución · Última lectura {updated}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isLive ? (
            <Badge className="gap-1.5 bg-success text-success-foreground hover:bg-success">
              <Wifi className="h-3 w-3" /> En vivo · {config.pollMs} ms
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1.5 border-warning text-warning">
              <WifiOff className="h-3 w-3" /> Simulación
            </Badge>
          )}
        </div>
      </header>

      {!isLive && lastError && (
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 text-warning" />
            <div>
              <p className="font-medium text-foreground">Mostrando datos simulados</p>
              <p className="text-muted-foreground">
                No se pudo conectar a <code className="rounded bg-muted px-1">{config.apiUrl}</code> ({lastError}). Revisa la configuración o que el servidor en la Raspberry Pi esté activo.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Voltaje RMS"
          value={v.toFixed(1)}
          unit="VAC"
          icon={Zap}
          status={vStatus}
          hint={`Rango ${t.voltageMin}–${t.voltageMax} V`}
        />
        <MetricCard
          label="Corriente RMS"
          value={i.toFixed(2)}
          unit="A"
          icon={Activity}
          status={iStatus}
          hint={`Máx. ${t.currentMax} A`}
        />
        <MetricCard
          label="Potencia aparente"
          value={p.toFixed(0)}
          unit="VA"
          icon={Bolt}
          status={pStatus}
          hint={`Máx. ${t.powerMax} VA`}
        />
        <MetricCard
          label="Canales activos"
          value={String(activeChannels.length)}
          unit={`/ ${config.channels.length}`}
          icon={Gauge}
          status="neutral"
          hint="MCC118 · 8 entradas"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Voltaje (V)</CardTitle>
          </CardHeader>
          <CardContent>
            <LiveChart history={history} metric="voltage" unit="V" colorVar="--chart-1" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Corriente (A)</CardTitle>
          </CardHeader>
          <CardContent>
            <LiveChart history={history} metric="current" unit="A" colorVar="--chart-2" />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Potencia aparente (VA)</CardTitle>
          </CardHeader>
          <CardContent>
            <LiveChart history={history} metric="power" unit="VA" colorVar="--chart-5" height={220} />
          </CardContent>
        </Card>
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Canales</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3">Canal</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3">RMS sensor</th>
                  <th className="py-2 pr-3">Offset DC</th>
                  <th className="py-2 pr-3">Valor</th>
                </tr>
              </thead>
              <tbody>
                {activeChannels.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-muted-foreground">
                      Habilita canales en Configuración.
                    </td>
                  </tr>
                )}
                {activeChannels.map((c) => (
                  <tr key={c.id} className="border-b border-border/60">
                    <td className="py-2 pr-3 font-medium">{c.label}</td>
                    <td className="py-2 pr-3 capitalize text-muted-foreground">{c.type}</td>
                    <td className="py-2 pr-3 tabular-nums">{c.rmsSensor.toFixed(4)} V</td>
                    <td className="py-2 pr-3 tabular-nums text-muted-foreground">{c.offset.toFixed(4)} V</td>
                    <td className="py-2 pr-3 tabular-nums font-semibold">
                      {c.value.toFixed(c.type === "voltage" ? 1 : 3)} {c.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
