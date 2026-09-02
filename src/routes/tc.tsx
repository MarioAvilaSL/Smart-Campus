import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Activity, Bolt, Power, PowerOff, Zap } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMeasurements } from "@/contexts/MeasurementsContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/tc")({ component: TCConsumptionPage });

interface RelayInfo {
  active_low: boolean;
  pins: Record<string, number>;
  state: Record<string, boolean>;
}

function useRelays(apiUrl: string) {
  // Deriva base http://host:port quitando /api/measurement
  const base = apiUrl.replace(/\/api\/.*$/, "");
  const [info, setInfo] = useState<RelayInfo | null>(null);
  const [busy, setBusy] = useState<Record<number, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`${base}/api/relays`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setInfo(await r.json());
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? String(e));
    }
  }, [base]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, [refresh]);

  const setRelay = useCallback(
    async (tc: number, connected: boolean) => {
      setBusy((b) => ({ ...b, [tc]: true }));
      // Optimista
      setInfo((prev) =>
        prev ? { ...prev, state: { ...prev.state, [String(tc)]: connected } } : prev,
      );
      try {
        const r = await fetch(`${base}/api/relays`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tc, connected }),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        if (data?.state) {
          setInfo((prev) => (prev ? { ...prev, state: data.state } : prev));
        }
        toast.success(
          connected ? `TC${tc} conectado` : `TC${tc} desconectado`,
        );
      } catch (e: any) {
        toast.error(`No se pudo cambiar TC${tc}: ${e?.message ?? e}`);
        refresh();
      } finally {
        setBusy((b) => ({ ...b, [tc]: false }));
      }
    },
    [base, refresh],
  );

  return { info, busy, error, setRelay };
}

function TCConsumptionPage() {
  const { latest, history, config } = useMeasurements();
  const t = config.thresholds;
  const relays = useRelays(config.apiUrl);

  const voltage = latest?.voltage ?? 0;
  const vStatus = voltage === 0 ? "neutral" : voltage < t.voltageMin || voltage > t.voltageMax ? "critical" : "ok";

  // CH0 — voltaje (referencia para todos los TC)
  const ch0Cfg = config.channels.find((c) => c.id === 0);
  const ch0Reading = latest?.channels.find((c) => c.id === 0);

  // TC1..TC7 → CH1..CH7 (current channels)
  const tcChannels = config.channels.filter((c) => c.id >= 1 && c.id <= 7 && c.enabled && c.type === "current");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Consumo por TC</h1>
          <p className="text-sm text-muted-foreground">
            Voltaje de referencia en CH0 y consumo individual de cada transformador de corriente (TC1–TC7).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {relays.error && (
            <Badge variant="destructive" className="gap-1.5">Relés sin conexión</Badge>
          )}
          <Badge variant="outline" className="gap-1.5">
            {tcChannels.length} / 7 TC activos
          </Badge>
        </div>
      </header>

      {/* CH0 — Guía de voltaje */}
      <Card className="border-primary/30">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Zap className="h-4 w-4 text-primary" />
              CH0 — Voltaje de referencia (ZMPT101B)
            </CardTitle>
            <StatusDot status={vStatus} />
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <Stat label="Voltaje RMS" value={voltage.toFixed(1)} unit="V" status={vStatus} />
          <Stat label="RMS sensor" value={(ch0Reading?.rmsSensor ?? 0).toFixed(4)} unit="V" />
          <Stat label="Offset DC" value={(ch0Reading?.offset ?? 0).toFixed(4)} unit="V" />
          <Stat label="Factor" value={String(ch0Cfg?.factor ?? "—")} unit="" />
          <div className="md:col-span-4">
            <MiniChart history={history} channelId={0} unit="V" colorVar="--chart-1" />
          </div>
        </CardContent>
      </Card>

      {/* TC1..TC7 */}
      {tcChannels.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No hay TC habilitados. Activa CH1–CH7 en Configuración.
          </CardContent>
        </Card>
      ) : (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {tcChannels.map((c, idx) => {
            const reading = latest?.channels.find((x) => x.id === c.id);
            const current = reading?.value ?? 0;
            const power = voltage * current;
            const iStatus = current === 0 ? "neutral" : current > t.currentMax ? "critical" : "ok";
            const pStatus = power === 0 ? "neutral" : power > t.powerMax ? "warning" : "ok";
            const tcNum = c.id;
            const colorVar = `--chart-${(idx % 8) + 2}`;
            const relayConnected = relays.info?.state?.[String(tcNum)] ?? true;
            const relayPin = relays.info?.pins?.[String(tcNum)];
            const relayBusy = !!relays.busy[tcNum];
            return (
              <Card key={c.id} className={cn(
                "transition-colors duration-300",
                relayConnected
                  ? "border-green-500/25 bg-green-500/[0.02]"
                  : "border-red-500/25 bg-red-500/[0.02]"
              )}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Activity className="h-4 w-4" style={{ color: `var(${colorVar})` }} />
                      TC{tcNum} · {c.label}
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      {!relayConnected && (
                        <Badge variant="outline" className="gap-1 text-destructive border-destructive/40">
                          <PowerOff className="h-3 w-3" /> Línea OFF
                        </Badge>
                      )}
                      <StatusDot status={!relayConnected ? "neutral" : iStatus === "critical" ? "critical" : pStatus} />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <Stat label="Corriente" value={current.toFixed(3)} unit="A" status={iStatus} icon={Activity} />
                    <Stat label="Potencia" value={power.toFixed(0)} unit="VA" status={pStatus} icon={Bolt} />
                    <Stat label="RMS sensor" value={(reading?.rmsSensor ?? 0).toFixed(4)} unit="V" />
                  </div>
                  <MiniChart history={history} channelId={c.id} unit="A" colorVar={colorVar} />
                  <div className={cn(
                    "flex items-center justify-between rounded-md border p-3 transition-colors duration-300",
                    relayConnected
                      ? "border-green-500/40 bg-green-500/10"
                      : "border-red-500/40 bg-red-500/10"
                  )}>
                    <div className="flex items-center gap-2">
                      {relayConnected ? (
                        <Power className="h-4 w-4 text-success" />
                      ) : (
                        <PowerOff className="h-4 w-4 text-destructive" />
                      )}
                      <div className="text-sm">
                        <p className="font-medium leading-tight">
                          Relé TC{tcNum} · {relayConnected ? "Conectado" : "Desconectado"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {relayPin !== undefined ? `GPIO BCM ${relayPin}` : "GPIO —"}
                          {relays.info?.active_low ? " · active-low" : " · active-high"}
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={relayConnected}
                      disabled={relayBusy || !relays.info}
                      onCheckedChange={(v) => relays.setRelay(tcNum, v)}
                      aria-label={`Conmutar línea TC${tcNum}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Factor: {c.factor}</span>
                    <span>Offset: {(reading?.offset ?? 0).toFixed(4)} V</span>
                    <span>Máx alerta: {t.currentMax} A / {t.powerMax} VA</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}
    </div>
  );
}

type Status = "ok" | "warning" | "critical" | "neutral";

function StatusDot({ status }: { status: Status }) {
  const map: Record<Status, string> = {
    ok: "bg-success",
    warning: "bg-warning",
    critical: "bg-destructive",
    neutral: "bg-muted-foreground/40",
  };
  if (status === "critical") {
    return (
      <span className="relative flex h-2.5 w-2.5">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-50" />
        <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", map[status])} />
      </span>
    );
  }
  return <span className={cn("h-2.5 w-2.5 rounded-full", map[status])} />;
}

function Stat({
  label, value, unit, status = "neutral", icon: Icon,
}: { label: string; value: string; unit: string; status?: Status; icon?: React.ComponentType<{ className?: string }> }) {
  const color: Record<Status, string> = {
    ok: "text-success",
    warning: "text-warning",
    critical: "text-destructive",
    neutral: "text-foreground",
  };
  return (
    <div className="rounded-md border border-border bg-muted/20 p-3">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
        {Icon && <Icon className={cn("h-3.5 w-3.5", color[status])} />}
      </div>
      <p className={cn("mt-1 text-xl font-semibold tabular-nums", color[status])}>
        {value} <span className="text-xs font-medium text-muted-foreground">{unit}</span>
      </p>
    </div>
  );
}

function MiniChart({
  history, channelId, unit, colorVar, height = 140,
}: { history: any[]; channelId: number; unit: string; colorVar: string; height?: number }) {
  const data = history.map((s) => {
    const r = s.channels.find((c: any) => c.id === channelId);
    return {
      t: new Date(s.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      value: Number((r?.value ?? 0).toFixed(3)),
    };
  });
  const color = `var(${colorVar})`;
  const gid = `g-ch-${channelId}`;
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="t" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} minTickGap={50} />
          <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} width={42} domain={["auto", "auto"]} />
          <Tooltip
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
            formatter={(v: number) => [`${v} ${unit}`, ""]}
          />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${gid})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
