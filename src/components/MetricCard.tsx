import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface Props {
  label: string;
  value: string;
  unit: string;
  icon: LucideIcon;
  status?: "ok" | "warning" | "critical" | "neutral";
  hint?: string;
}

const statusStyles: Record<NonNullable<Props["status"]>, string> = {
  ok: "text-success",
  warning: "text-warning",
  critical: "text-destructive",
  neutral: "text-muted-foreground",
};

export function MetricCard({ label, value, unit, icon: Icon, status = "neutral", hint }: Props) {
  return (
    <Card className="border-border" style={{ boxShadow: "var(--shadow-card)" }}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <Icon className={cn("h-4 w-4", statusStyles[status])} />
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">{value}</span>
          <span className="text-sm font-medium text-muted-foreground">{unit}</span>
        </div>
        {hint && <p className={cn("mt-2 text-xs", statusStyles[status])}>{hint}</p>}
      </CardContent>
    </Card>
  );
}