import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import {
  Save,
  RotateCcw,
  Info,
  Plus,
  Trash2,
  KeyRound,
  UserCog,
  ShieldCheck,
  Eye,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { useMeasurements } from "@/contexts/MeasurementsContext";
import { useAuth } from "@/contexts/AuthContext";
import { DEFAULT_CONFIG } from "@/lib/config";
import type { AppConfig, ChannelConfig } from "@/lib/measurement-types";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({ component: SettingsPage });

// ─────────────────────────────────────────────────────────────────────────────

function SettingsPage() {
  const { config, setConfig, forceSimulation, setForceSimulation } = useMeasurements();
  const { user } = useAuth();
  const [draft, setDraft] = useState<AppConfig>(config);

  const update = (patch: Partial<AppConfig>) => setDraft((d) => ({ ...d, ...patch }));
  const updateChannel = (id: number, patch: Partial<ChannelConfig>) =>
    setDraft((d) => ({
      ...d,
      channels: d.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));

  const save = () => {
    setConfig(draft);
    toast.success("Configuración guardada");
  };
  const reset = () => {
    setDraft(DEFAULT_CONFIG);
    setConfig(DEFAULT_CONFIG);
    toast.message("Restablecido a valores por defecto");
  };

  return (
    <div className="space-y-6">
      {/* ── Encabezado ── */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Configuración</h1>
          <p className="text-sm text-muted-foreground">
            Conexión con la Raspberry Pi, canales del MCC118 y umbrales de alerta.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={reset}>
            <RotateCcw className="mr-2 h-4 w-4" />
            Restablecer
          </Button>
          <Button size="sm" onClick={save}>
            <Save className="mr-2 h-4 w-4" />
            Guardar
          </Button>
        </div>
      </header>

      {/* ── Fuente de datos ── */}
      <Card
        className={
          forceSimulation
            ? "border-amber-400/60 bg-amber-50/50 dark:bg-amber-950/20"
            : "border-green-500/40 bg-green-50/50 dark:bg-green-950/20"
        }
      >
        <CardHeader>
          <CardTitle className="text-base">Fuente de datos</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setForceSimulation(false)}
              className={`flex flex-col items-center gap-2 rounded-lg border-2 p-4 text-sm transition-all ${
                !forceSimulation
                  ? "border-green-500 bg-green-100 dark:bg-green-900/30 font-semibold text-green-700 dark:text-green-400"
                  : "border-border bg-muted/40 text-muted-foreground hover:border-green-400 hover:bg-green-50 dark:hover:bg-green-950/20"
              }`}
            >
              <span className="text-2xl">🔌</span>
              <span>En vivo</span>
              <span className="text-xs font-normal text-center leading-tight">
                Lee datos reales de la Raspberry Pi
              </span>
            </button>
            <button
              onClick={() => setForceSimulation(true)}
              className={`flex flex-col items-center gap-2 rounded-lg border-2 p-4 text-sm transition-all ${
                forceSimulation
                  ? "border-amber-400 bg-amber-100 dark:bg-amber-900/30 font-semibold text-amber-700 dark:text-amber-400"
                  : "border-border bg-muted/40 text-muted-foreground hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/20"
              }`}
            >
              <span className="text-2xl">🧪</span>
              <span>Simulación</span>
              <span className="text-xs font-normal text-center leading-tight">
                Genera datos ficticios sin hardware
              </span>
            </button>
          </div>
          <p
            className={`text-xs rounded-md px-3 py-2 ${
              forceSimulation
                ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                : "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
            }`}
          >
            {forceSimulation
              ? "⚠ Simulación activa — los datos que ves son ficticios y no reflejan mediciones reales."
              : "✓ En vivo — conectando a la Pi. Si no responde verás el último dato conocido y un error."}
          </p>
        </CardContent>
      </Card>


      {/* ── Conexión ── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Conexión</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="api">URL del endpoint en la Raspberry Pi</Label>
            <Input
              id="api"
              value={draft.apiUrl}
              onChange={(e) => update({ apiUrl: e.target.value })}
              placeholder="http://smartcampus.local:5000/api/measurement"
            />
            <p className="text-xs text-muted-foreground">
              Debe devolver JSON con{" "}
              <code>{`{ channels: [{ id, rms_sensor, offset, value }] }`}</code>.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="poll">Intervalo de muestreo (ms)</Label>
            <Input
              id="poll"
              type="number"
              min={500}
              step={100}
              value={draft.pollMs}
              onChange={(e) => update({ pollMs: Math.max(500, Number(e.target.value)) })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="hist">Ventana histórica (min)</Label>
            <Input
              id="hist"
              type="number"
              min={1}
              max={240}
              value={draft.historyMinutes}
              onChange={(e) => update({ historyMinutes: Number(e.target.value) })}
            />
          </div>
        </CardContent>
      </Card>

      {/* ── Canales ── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Canales (MCC118)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {draft.channels.map((c) => (
            <div
              key={c.id}
              className="grid grid-cols-12 items-center gap-3 rounded-md border border-border p-3"
            >
              <div className="col-span-12 flex items-center justify-between md:col-span-3">
                <div>
                  <p className="text-sm font-medium">CH{c.id}</p>
                  <p className="text-xs text-muted-foreground">{c.unit || "—"}</p>
                </div>
                <Switch
                  checked={c.enabled}
                  onCheckedChange={(v) => updateChannel(c.id, { enabled: v })}
                />
              </div>
              <div className="col-span-12 md:col-span-4">
                <Label className="text-xs">Etiqueta</Label>
                <Input
                  value={c.label}
                  onChange={(e) => updateChannel(c.id, { label: e.target.value })}
                />
              </div>
              <div className="col-span-6 md:col-span-3">
                <Label className="text-xs">Tipo</Label>
                <Select
                  value={c.type}
                  onValueChange={(v) =>
                    updateChannel(c.id, {
                      type: v as ChannelConfig["type"],
                      unit:
                        v === "voltage" ? "V" : v === "current" ? "A" : "",
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="voltage">Voltaje</SelectItem>
                    <SelectItem value="current">Corriente</SelectItem>
                    <SelectItem value="reference">Referencia</SelectItem>
                    <SelectItem value="off">Apagado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-6 md:col-span-2">
                <Label className="text-xs">Factor</Label>
                <Input
                  type="number"
                  value={c.factor}
                  onChange={(e) => updateChannel(c.id, { factor: Number(e.target.value) })}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* ── Umbrales ── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Umbrales de alerta</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <div className="space-y-2">
            <Label>Voltaje mín (V)</Label>
            <Input
              type="number"
              value={draft.thresholds.voltageMin}
              onChange={(e) =>
                update({ thresholds: { ...draft.thresholds, voltageMin: Number(e.target.value) } })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Voltaje máx (V)</Label>
            <Input
              type="number"
              value={draft.thresholds.voltageMax}
              onChange={(e) =>
                update({ thresholds: { ...draft.thresholds, voltageMax: Number(e.target.value) } })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Corriente máx (A)</Label>
            <Input
              type="number"
              value={draft.thresholds.currentMax}
              onChange={(e) =>
                update({ thresholds: { ...draft.thresholds, currentMax: Number(e.target.value) } })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Potencia máx (VA)</Label>
            <Input
              type="number"
              value={draft.thresholds.powerMax}
              onChange={(e) =>
                update({ thresholds: { ...draft.thresholds, powerMax: Number(e.target.value) } })
              }
            />
          </div>
        </CardContent>
      </Card>

 

      {/* ── Gestión de usuarios (solo admin) ── */}
      {user?.role === "admin" && <UsersSection />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sección de gestión de usuarios
// ─────────────────────────────────────────────────────────────────────────────

interface UserRecord {
  id: number;
  username: string;
  role: "admin" | "viewer";
}

interface NewUserForm {
  username: string;
  password: string;
  role: "admin" | "viewer";
}

interface ChangePasswordForm {
  userId: number;
  username: string;
  newPassword: string;
  confirmPassword: string;
}

function UsersSection() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  // Crear usuario
  const [createOpen, setCreateOpen] = useState(false);
  const [newUser, setNewUser] = useState<NewUserForm>({
    username: "",
    password: "",
    role: "viewer",
  });
  const [creating, setCreating] = useState(false);

  // Cambiar contraseña
  const [pwForm, setPwForm] = useState<ChangePasswordForm | null>(null);
  const [changingPw, setChangingPw] = useState(false);

  // Cargar lista de usuarios
  const fetchUsers = async () => {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/users");
      if (!res.ok) throw new Error("Error al obtener usuarios");
      setUsers(await res.json());
    } catch {
      toast.error("No se pudo cargar la lista de usuarios");
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Crear usuario
  const handleCreate = async () => {
    if (!newUser.username.trim() || !newUser.password) {
      toast.error("Completa todos los campos");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      if (res.status === 409) {
        toast.error("Ya existe un usuario con ese nombre");
        return;
      }
      if (!res.ok) throw new Error();
      const created: UserRecord = await res.json();
      setUsers((u) => [...u, created]);
      setCreateOpen(false);
      setNewUser({ username: "", password: "", role: "viewer" });
      toast.success(`Usuario "${created.username}" creado`);
    } catch {
      toast.error("Error al crear el usuario");
    } finally {
      setCreating(false);
    }
  };

  // Eliminar usuario
  const handleDelete = async (id: number, username: string) => {
    try {
      const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setUsers((u) => u.filter((x) => x.id !== id));
      toast.success(`Usuario "${username}" eliminado`);
    } catch {
      toast.error("No se pudo eliminar el usuario");
    }
  };

  // Cambiar contraseña
  const handleChangePassword = async () => {
    if (!pwForm) return;
    if (pwForm.newPassword.length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast.error("Las contraseñas no coinciden");
      return;
    }
    setChangingPw(true);
    try {
      const res = await fetch(`/api/users/${pwForm.userId}/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pwForm.newPassword }),
      });
      if (!res.ok) throw new Error();
      setPwForm(null);
      toast.success(`Contraseña de "${pwForm.username}" actualizada`);
    } catch {
      toast.error("Error al cambiar la contraseña");
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div className="flex items-center gap-2">
          <UserCog className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-base">Usuarios</CardTitle>
        </div>

        {/* Botón crear usuario */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="mr-2 h-4 w-4" />
              Nuevo usuario
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Crear usuario</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>Nombre de usuario</Label>
                <Input
                  value={newUser.username}
                  onChange={(e) =>
                    setNewUser((u) => ({ ...u, username: e.target.value }))
                  }
                  placeholder="ej. operador1"
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label>Contraseña</Label>
                <Input
                  type="password"
                  value={newUser.password}
                  onChange={(e) =>
                    setNewUser((u) => ({ ...u, password: e.target.value }))
                  }
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
              <div className="space-y-2">
                <Label>Rol</Label>
                <Select
                  value={newUser.role}
                  onValueChange={(v) =>
                    setNewUser((u) => ({ ...u, role: v as "admin" | "viewer" }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">
                      <span className="flex items-center gap-2">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Administrador
                      </span>
                    </SelectItem>
                    <SelectItem value="viewer">
                      <span className="flex items-center gap-2">
                        <Eye className="h-3.5 w-3.5" />
                        Visualizador
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Los administradores pueden gestionar usuarios y toda la configuración.
                </p>
              </div>
            </div>
            <DialogFooter className="mt-2">
              <DialogClose asChild>
                <Button variant="outline">Cancelar</Button>
              </DialogClose>
              <Button onClick={handleCreate} disabled={creating}>
                {creating ? "Creando..." : "Crear usuario"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent>
        {loadingUsers ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            Cargando usuarios...
          </div>
        ) : users.length === 0 ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            No hay usuarios registrados.
          </div>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-md border border-border px-3 py-2.5 transition-colors hover:bg-muted/30"
              >
                {/* Info usuario */}
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary uppercase">
                    {u.username.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{u.username}</p>
                    <div className="mt-0.5">
                      {u.role === "admin" ? (
                        <Badge variant="default" className="text-[10px] px-1.5 py-0 h-4">
                          <ShieldCheck className="mr-1 h-2.5 w-2.5" />
                          Admin
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
                          <Eye className="mr-1 h-2.5 w-2.5" />
                          Visualizador
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* Acciones */}
                <div className="flex items-center gap-1 shrink-0">
                  {/* Cambiar contraseña */}
                  <Dialog
                    open={pwForm?.userId === u.id}
                    onOpenChange={(open) => {
                      if (!open) setPwForm(null);
                      else
                        setPwForm({
                          userId: u.id,
                          username: u.username,
                          newPassword: "",
                          confirmPassword: "",
                        });
                    }}
                  >
                    <DialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        title="Cambiar contraseña"
                      >
                        <KeyRound className="h-4 w-4" />
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Cambiar contraseña</DialogTitle>
                      </DialogHeader>
                      <p className="text-sm text-muted-foreground">
                        Usuario: <span className="font-medium text-foreground">{u.username}</span>
                      </p>
                      <div className="space-y-4 pt-1">
                        <div className="space-y-2">
                          <Label>Nueva contraseña</Label>
                          <Input
                            type="password"
                            placeholder="Mínimo 6 caracteres"
                            value={pwForm?.newPassword ?? ""}
                            onChange={(e) =>
                              setPwForm((f) => f && { ...f, newPassword: e.target.value })
                            }
                            autoFocus
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Confirmar contraseña</Label>
                          <Input
                            type="password"
                            placeholder="Repite la contraseña"
                            value={pwForm?.confirmPassword ?? ""}
                            onChange={(e) =>
                              setPwForm((f) => f && { ...f, confirmPassword: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <DialogFooter className="mt-2">
                        <DialogClose asChild>
                          <Button variant="outline">Cancelar</Button>
                        </DialogClose>
                        <Button onClick={handleChangePassword} disabled={changingPw}>
                          {changingPw ? "Guardando..." : "Guardar contraseña"}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>

                  {/* Eliminar usuario */}
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        title="Eliminar usuario"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar usuario?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Esta acción eliminará permanentemente al usuario{" "}
                          <strong>{u.username}</strong>. No se puede deshacer.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(u.id, u.username)}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Eliminar
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
