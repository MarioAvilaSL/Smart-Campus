# Arquitectura

![Diagrama del proyecto](../diagrama.jpg)

## Vista general

```
                    ┌──────────────────────────────┐
                    │        Raspberry Pi          │
                    │                              │
 [MCC118 DAQ HAT] ─┤  server.py (Flask)            │
 [módulo 8 relés] ─┤    * sampling_loop (daemon)   │
 [ZMPT101B + TC]  ─┤    * cálculo RMS AC           │
                    │    * alertas (cooldown 30s)  │
                    │              │               │
                    │     PostgreSQL (local)       │
                    └──────┬───────────────────────┘
                           │  HTTP :5000 — http://smartcampus.local
                           │  (expuesto públicamente via Cloudflare Tunnel)
        ┌──────────────────▼───────────────────┐
        │           Dashboard web              │
        │   TanStack Start + React 19 + Vite   │
        │   (Cloudflare Pages / Worker)        │
        │                                      │
        │  MeasurementsContext ── fetch ───────┘ config.apiUrl (URL absoluta del Pi)
        │  AuthContext ────────── fetch ── /api  (relativo, proxy en dev)
        └──────────────────────────────────────┘
```

## Componentes

### Backend (`server.py`)

- **Arranque**: `init_relays()` configura los GPIO (BCM); luego lanza `sampling_loop` en un
  `threading.Thread` daemon y sirve Flask en `0.0.0.0:5000`.
- **`sampling_loop`**: cada 2 s lee `channel_config` y `app_config` desde la DB, muestrea los canales
  habilitados, calcula RMS + offset AC (`read_channel_rms`), aplica `factor` de calibración
  (`value = rms_sensor * factor`), inserta en `measurements`, actualiza la caché en memoria (`_latest`)
  y evalúa alertas (`v-low`, `v-high`, `i-high`, `p-high`) con cooldown de 30 s.
- **`read_channel_rms`**: modo real (MCC118, 1000 muestras en 1 s, offset DC y RMS de la señal
  centrada) o modo mock (`USE_MOCK=1`, señales sintéticas).
- **Relés**: estado lógico en memoria (`_relay_state`), escribiendo GPIO activo-bajo por defecto
  (`RELAY_ACTIVE_LOW = True`). Sin persistencia: al reiniciar el backend los relés vuelven a `True`.

### Frontend (`src/`)

- **Contextos**:
  - `MeasurementsContext`: polling a `config.apiUrl` cada `pollMs`; expone `latest`, `history`
    (máx. 3000 muestras), `alerts` (máx. 200), `lastError`, `isLive`, `forceSimulation`.
  - `AuthContext`: login/logout local; guarda el usuario en `localStorage` (`sc_user`).
- **Rutas** (`src/routes/`): `login`, `index` (Tiempo real), `tc` (Consumo TC), `history`, `alerts`,
  `reports`, `settings`. El guard `AuthGuard` en `__root.tsx` protege todo excepto `/login`.
- **Estado de conexión** (sidebar): `Conectado a Pi` / `Modo simulación` / `Sin conexión`. En error,
  el contexto **no** hace fallback a simulación: conserva el último dato bueno y muestra el error.

### Dup doble fuente de datos

| Modo | Origen | Activación |
| --- | --- | --- |
| Real | `fetch(config.apiUrl)` → API de la Pi | por defecto |
| Simulación navegador | datos sintéticos generados en el cliente | `localStorage.smartcampus.forceSimulation = "true"` |

El backend además soporta `USE_MOCK=1` (sensores sintéticos) pero **siempre requiere PostgreSQL**.

## Claves de `localStorage` (frontend)

| Clave | Contenido |
| --- | --- |
| `smartcampus.config.v1` | `AppConfig` del cliente: `apiUrl`, `pollMs`, `historyMinutes`, `channels`, `thresholds` |
| `sc_user` | Usuario logueado (`{ id, username, role }`) |
| `smartcampus.forceSimulation` | `"true"` fuerza simulación en el navegador |

## División de rutas de API (importante)

- **Datos** (medición, histórico, alertas, relés, config) → **URL absoluta** del Pi:
  `config.apiUrl` (default `http://smartcampus.local:5000/api/measurement`); el resto de vistas derivan
  el `<base>/api/...` quitando `/api/measurement`.
- **Auth y usuarios** (`/api/auth/login`, `/api/users`) → ruta **relativa** `/api`: en desarrollo la
  resuelve el proxy de Vite (`vite.config.ts`: `/api → http://smartcampus.local:5000`); en producción
  debe resolverse mediante el mismo host (túnel) o un proxy de la plataforma.

## Seguridad

- Auth **solo cliente**: no hay tokens ni sesiones; el backend valida credenciales bcrypt en
  `app_users` pero no firma nada. No añadir supuestos de autenticación server-side.
- `CORS(app)` en Flask habilita todos los orígenes; en producción conviene restringirlo al dominio
  del dashboard (ver `docs/cloudflare.md`).
- El backend corre con el esquema y seed incluidos en `database/`; **no** hay datos de producción en
  el repositorio.