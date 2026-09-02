export interface ChannelConfig {
  id: number; // 0..7
  label: string;
  enabled: boolean;
  type: "voltage" | "current" | "reference" | "off";
  factor: number;
  unit: string;
  color: string; // css var name like --chart-1
}

export interface Thresholds {
  voltageMin: number;
  voltageMax: number;
  currentMax: number;
  powerMax: number;
}

export interface AppConfig {
  apiUrl: string;
  pollMs: number;
  historyMinutes: number;
  channels: ChannelConfig[];
  thresholds: Thresholds;
}

export interface ChannelReading {
  id: number;
  label: string;
  type: ChannelConfig["type"];
  unit: string;
  rmsSensor: number;
  offset: number;
  value: number; // converted (V or A)
}

export interface MeasurementSnapshot {
  ts: number; // epoch ms
  channels: ChannelReading[];
  voltage: number; // primary V (first voltage channel)
  current: number; // primary A (first current channel)
  power: number; // VA
  source: "live" | "mock" | "error";
  error?: string;
}

export interface AlertEvent {
  id: string;
  ts: number;
  level: "warning" | "critical";
  message: string;
  metric: string;
  value: number;
}