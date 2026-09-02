# Instalación

Esta guía cubre los tres componentes: **frontend** (dashboard web), **backend** (`server.py`, en la Pi)
y **base de datos** (PostgreSQL). El montaje físico de la Pi está en
[`docs/raspberry-pi.md`](raspberry-pi.md).

## Requisitos

- Node.js 20+ (frontend, Vite 7).
- Python 3.11+ (backend).
- PostgreSQL 17 (puede correr en la propia Pi).
- Raspberry Pi con MCC118 (solo para lectura real; el resto es simulable).
- Cuenta Cloudflare (opcional, solo para desplegar).

## 1. Base de datos

```bash
# Crear rol y base (usuario/contraseña del .env.example)
sudo -u postgres psql
CREATE USER smartcampus WITH PASSWORD 'change-me';
CREATE DATABASE smartcampus OWNER smartcampus;
\q

# Aplicar esquema y seed
psql -h 127.0.0.1 -U smartcampus -d smartcampus -f database/schema.sql
psql -h 127.0.0.1 -U smartcampus -d smartcampus -f database/seed.sql
```

El seed crea un usuario demo `admin / admin123` y la configuración de referencia (canales MCC118,
umbrales de alerta, `api_url` apuntando al backend local). Ver [`docs/database.md`](database.md).

## 2. Backend (Raspberry Pi o dev)

```bash
pip install -r requirements.txt
python server.py
```

Variables de entorno (documentadas en [`.env.example`](../.env.example)):

| Variable | Default | Descripción |
| --- | --- | --- |
| `USE_MOCK` | `0` | `1` = sensores sintéticos (sigue requiriendo Postgres) |
| `PGHOST` | `127.0.0.1` | Host de PostgreSQL |
| `PGPORT` | `5432` | Puerto |
| `PGDATABASE` | `smartcampus` | Base de datos |
| `PGUSER` | `smartcampus` | Usuario |
| `PGPASSWORD` | `1234` | Contraseña |

`server.py` lee las variables del entorno; **no** carga `.env` automáticamente. Para usar un `.env`
en bash:

```bash
set -a && source .env && set +a && python server.py
```

Sin MCC118 pero con Postgres: `USE_MOCK=1 python server.py`.

## 3. Frontend

```bash
npm install
npm run dev        # http://localhost:5173
```

- El dev server regenera el árbol de rutas (`src/routeTree.gen.ts`) al arrancar; no se edita a mano.
- El proxy de Vite reenvía `/api/*` → `http://smartcampus.local:5000`, por lo que auth y usuarios
  funcionan en desarrollo sin configuración extra.
- Las vistas de datos usan **la URL absoluta** de `config.apiUrl` (default
  `http://smartcampus.local:5000/api/measurement`), editable en **Configuración** de la app.
- En una máquina **sin** backend, activa el interruptor **"Modo simulación"** en Configuración
  (se guarda en `localStorage`); no requiere servidor ni base de datos.

### Build y preview

```bash
npm run build      # build de producción (incluye el Worker SSR)
npm run preview    # previsualizar el build
```

El despliegue en Cloudflare se describe en [`docs/cloudflare.md`](cloudflare.md).

## Troubleshooting rápido

| Síntoma | Causa probable |
| --- | --- |
| Sidebar muestra "Sin conexión" | `config.apiUrl` no alcanza la API (verifica hostname/túnel, puerto 5000) |
| `/api/auth/login` 404 en prod | Rutas relativas sin proxy: sirve auth y `/api/users` desde el mismo host |
| AUTH: credenciales incorrectas | La contraseña del usuario fue cambiada; cámbiala desde Configuración o restaura `database/seed.sql` |
| `No MCC118 detected` al arrancar | Falta el HAT o el bus SPI; usa `USE_MOCK=1` |