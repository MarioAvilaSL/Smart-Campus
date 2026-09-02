import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  History,
  Settings,
  Zap,
  Gauge,
  FileBarChart,
  LogOut,
  User,
} from "lucide-react";
import { useMeasurements } from "@/contexts/MeasurementsContext";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const nav = [
  { to: "/", label: "Tiempo real", icon: Activity },
  { to: "/tc", label: "Consumo TC", icon: Gauge },
  { to: "/history", label: "Histórico", icon: History },
  { to: "/alerts", label: "Alertas", icon: AlertTriangle },
  { to: "/reports", label: "Informes", icon: FileBarChart },
  { to: "/settings", label: "Configuración", icon: Settings },
] as const;

export function AppShell() {
  const { isLive, latest, alerts } = useMeasurements();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const unread = alerts.length;

  const handleLogout = () => {
    logout();
    toast.success("Sesión cerrada");
    navigate({ to: "/login" });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Sidebar (desktop) ─────────────────────────────────────── */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-sidebar-border bg-sidebar md:flex md:flex-col">
        {/* Logo */}
        <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-5">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-lg text-primary-foreground"
            style={{ background: "var(--gradient-hero)" }}
          >
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight">Smart Campus</p>
            <p className="text-xs text-muted-foreground">Supervisión eléctrica</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 space-y-1 p-3">
          {nav.map((item) => {
            const active = location.pathname === item.to;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.to === "/alerts" && unread > 0 && (
                  <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold text-destructive-foreground">
                    {unread}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Footer con estado + usuario + logout */}
        <div className="border-t border-sidebar-border p-4 text-xs text-muted-foreground">
          {/* Estado conexión */}
          <div className="flex items-center gap-2 mb-3">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                isLive
                  ? "bg-success"
                  : latest?.source === "mock"
                    ? "bg-warning"
                    : "bg-destructive",
              )}
            />
            <span>
              {isLive
                ? "Conectado a Pi"
                : latest?.source === "mock"
                  ? "Modo simulación"
                  : "Sin conexión"}
            </span>
          </div>

          {/* Separador + usuario */}
          <div className="flex items-center justify-between rounded-md bg-sidebar-accent/50 px-2.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15">
                <User className="h-3.5 w-3.5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground leading-none">
                  {user?.username ?? "—"}
                </p>
                <p className="mt-0.5 text-[10px] capitalize text-muted-foreground">
                  {user?.role === "admin" ? "Administrador" : "Visualizador"}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="ml-2 shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              title="Cerrar sesión"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-3 leading-relaxed">
            Tesis · Plataforma IoT de Supervisión Eléctrica Multicanal
          </p>
        </div>
      </aside>

      {/* ── Header mobile ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-background/80 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <Zap className="h-5 w-5 text-primary" />
          <p className="text-sm font-semibold">Smart Campus</p>
        </div>
        <button
          onClick={handleLogout}
          className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          title="Cerrar sesión"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </header>

      {/* ── Nav mobile ────────────────────────────────────────────── */}
      <nav className="sticky top-12 z-20 flex gap-1 overflow-x-auto border-b border-border bg-background px-2 py-2 md:hidden">
        {nav.map((item) => {
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex-shrink-0 rounded-md px-3 py-1.5 text-xs font-medium",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* ── Main ──────────────────────────────────────────────────── */}
      <main className="md:ml-64">
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
