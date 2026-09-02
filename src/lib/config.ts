import type { AppConfig, ChannelConfig } from "./measurement-types";

const STORAGE_KEY = "smartcampus.config.v1";

export const DEFAULT_CHANNELS: ChannelConfig[] = [
  { id: 0, label: "CH0 — Voltaje (ZMPT101B)", enabled: true, type: "voltage", factor: 580, unit: "V", color: "--chart-1" },
  { id: 1, label: "CH1 — TC1 (Corriente)", enabled: true, type: "current", factor: 30, unit: "A", color: "--chart-2" },
  { id: 2, label: "CH2 — TC2 (Corriente)", enabled: true, type: "current", factor: 30, unit: "A", color: "--chart-3" },
  { id: 3, label: "CH3 — TC3 (Corriente)", enabled: true, type: "current", factor: 30, unit: "A", color: "--chart-4" },
  { id: 4, label: "CH4 — TC4 (Corriente)", enabled: true, type: "current", factor: 30, unit: "A", color: "--chart-5" },
  { id: 5, label: "CH5 — TC5 (Corriente)", enabled: true, type: "current", factor: 30, unit: "A", color: "--chart-6" },
  { id: 6, label: "CH6 — TC6 (Corriente)", enabled: true, type: "current", factor: 30, unit: "A", color: "--chart-7" },
  { id: 7, label: "CH7 — TC7 (Corriente)", enabled: true, type: "current", factor: 30, unit: "A", color: "--chart-8" },
];

export const DEFAULT_CONFIG: AppConfig = {
  apiUrl: "http://smartcampus.local:5000/api/measurement",
  pollMs: 2000,
  historyMinutes: 30,
  channels: DEFAULT_CHANNELS,
  thresholds: {
    voltageMin: 200,
    voltageMax: 240,
    currentMax: 15,
    powerMax: 3000,
  },
};

export function loadConfig(): AppConfig {
  if (typeof window === "undefined") return DEFAULT_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CONFIG, ...parsed, channels: parsed.channels ?? DEFAULT_CHANNELS, thresholds: { ...DEFAULT_CONFIG.thresholds, ...parsed.thresholds } };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(cfg: AppConfig) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}