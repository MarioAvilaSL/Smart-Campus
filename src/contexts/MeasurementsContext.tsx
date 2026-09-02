import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AppConfig, AlertEvent, MeasurementSnapshot, ChannelReading } from "@/lib/measurement-types";
import { loadConfig, saveConfig } from "@/lib/config";

interface Ctx {
  config: AppConfig;
  setConfig: (c: AppConfig) => void;
  latest: MeasurementSnapshot | null;
  history: MeasurementSnapshot[];
  alerts: AlertEvent[];
  clearAlerts: () => void;
  isLive: boolean;
  lastError: string | null;
  forceSimulation: boolean;
  setForceSimulation: (v: boolean) => void;
}

const MeasurementsContext = createContext<Ctx | null>(null);

function generateMock(config: AppConfig): MeasurementSnapshot {
  const t = Date.now() / 1000;
  const channels: ChannelReading[] = config.channels
    .filter((c) => c.enabled && c.type !== "off")
    .map((c) => {
      let value = 0;
      if (c.type === "voltage") value = 220 + Math.sin(t / 4) * 6 + (Math.random() - 0.5) * 3;
      else if (c.type === "current") value = 4 + Math.sin(t / 3) * 1.2 + Math.random() * 0.4;
      else value = Math.random();
      return {
        id: c.id,
        label: c.label,
        type: c.type,
        unit: c.unit,
        rmsSensor: value / (c.factor || 1),
        offset: 1.65,
        value,
      };
    });
  const v = channels.find((c) => c.type === "voltage")?.value ?? 0;
  const i = channels.find((c) => c.type === "current")?.value ?? 0;
  return { ts: Date.now(), channels, voltage: v, current: i, power: v * i, source: "mock" };
}

function parseRemote(json: any, config: AppConfig): MeasurementSnapshot {
  // Expected shape from Pi: { channels: [{id, rms_sensor, offset, value}], ts? }
  const remoteChannels: any[] = Array.isArray(json?.channels) ? json.channels : [];
  const channels: ChannelReading[] = config.channels
    .filter((c) => c.enabled && c.type !== "off")
    .map((c) => {
      const r = remoteChannels.find((x) => Number(x.id) === c.id) ?? {};
      const rmsSensor = Number(r.rms_sensor ?? r.rmsSensor ?? 0);
      const value = r.value !== undefined ? Number(r.value) : rmsSensor * (c.factor || 1);
      return {
        id: c.id,
        label: c.label,
        type: c.type,
        unit: c.unit,
        rmsSensor,
        offset: Number(r.offset ?? 0),
        value,
      };
    });
  const v = channels.find((c) => c.type === "voltage")?.value ?? 0;
  const i = channels.find((c) => c.type === "current")?.value ?? 0;
  // ts puede llegar como string ISO ("2026-05-16T17:41:24+00:00") o como número Unix epoch (segundos)
  let ts = Date.now();
  if (json?.ts) {
    ts = typeof json.ts === "string" ? new Date(json.ts).getTime() : Number(json.ts) * 1000;
    if (isNaN(ts)) ts = Date.now();
  }
  return { ts, channels, voltage: v, current: i, power: v * i, source: "live" };
}

function checkAlerts(snap: MeasurementSnapshot, config: AppConfig, lastFiredRef: Map<string, number>): AlertEvent[] {
  const events: AlertEvent[] = [];
  const now = Date.now();
  const cooldown = 30_000;
  const t = config.thresholds;
  const fire = (key: string, level: AlertEvent["level"], message: string, metric: string, value: number) => {
    const last = lastFiredRef.get(key) ?? 0;
    if (now - last < cooldown) return;
    lastFiredRef.set(key, now);
    events.push({ id: `${now}-${key}`, ts: now, level, message, metric, value });
  };
  if (snap.voltage > 0) {
    if (snap.voltage < t.voltageMin) fire("v-low", "warning", `Voltaje bajo: ${snap.voltage.toFixed(1)} V`, "Voltaje", snap.voltage);
    if (snap.voltage > t.voltageMax) fire("v-high", "critical", `Voltaje alto: ${snap.voltage.toFixed(1)} V`, "Voltaje", snap.voltage);
  }
  if (snap.current > t.currentMax) fire("i-high", "critical", `Corriente excedida: ${snap.current.toFixed(2)} A`, "Corriente", snap.current);
  if (snap.power > t.powerMax) fire("p-high", "warning", `Potencia alta: ${snap.power.toFixed(0)} VA`, "Potencia", snap.power);
  return events;
}

export function MeasurementsProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfigState] = useState<AppConfig>(() => loadConfig());
  const [latest, setLatest] = useState<MeasurementSnapshot | null>(null);
  const [history, setHistory] = useState<MeasurementSnapshot[]>([]);
  const [alerts, setAlerts] = useState<AlertEvent[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const [forceSimulation, setForceSimulation] = useState<boolean>(
    () => typeof window !== "undefined" && localStorage.getItem("smartcampus.forceSimulation") === "true"
  );
  const lastFiredRef = useRef<Map<string, number>>(new Map());

  const setConfig = useCallback((c: AppConfig) => {
    setConfigState(c);
    saveConfig(c);
  }, []);

  const handleSetForceSimulation = useCallback((v: boolean) => {
    setForceSimulation(v);
    if (typeof window !== "undefined") {
      localStorage.setItem("smartcampus.forceSimulation", String(v));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      let snap: MeasurementSnapshot;
      if (forceSimulation) {
        snap = { ...generateMock(config), source: "mock" };
        setLastError(null);
      } else {
        try {
          const ctrl = new AbortController();
          const timeout = setTimeout(() => ctrl.abort(), Math.min(config.pollMs, 4000));
          const res = await fetch(config.apiUrl, { signal: ctrl.signal });
          clearTimeout(timeout);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          snap = parseRemote(json, config);
          setLastError(null);
        } catch (e: any) {
          // Sin fallback automático: si falla, mantiene el último dato y muestra error
          setLastError(e?.message ?? String(e));
          return; // no actualiza latest ni history
        }
      }
      if (cancelled) return;
      setLatest(snap);
      setHistory((h) => {
        const cutoff = Date.now() - config.historyMinutes * 60 * 1000;
        const next = [...h, snap].filter((s) => s.ts >= cutoff);
        return next.slice(-3000);
      });
      const newAlerts = checkAlerts(snap, config, lastFiredRef.current);
      if (newAlerts.length) setAlerts((a) => [...newAlerts, ...a].slice(0, 200));
    };
    tick();
    const id = setInterval(tick, config.pollMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [config, forceSimulation]);

  const value = useMemo<Ctx>(
    () => ({
      config,
      setConfig,
      latest,
      history,
      alerts,
      clearAlerts: () => setAlerts([]),
      isLive: latest?.source === "live",
      lastError,
      forceSimulation,
      setForceSimulation: handleSetForceSimulation,
    }),
    [config, setConfig, latest, history, alerts, lastError, forceSimulation, handleSetForceSimulation],
  );

  return <MeasurementsContext.Provider value={value}>{children}</MeasurementsContext.Provider>;
}

export function useMeasurements() {
  const ctx = useContext(MeasurementsContext);
  if (!ctx) throw new Error("useMeasurements must be used within MeasurementsProvider");
  return ctx;
}