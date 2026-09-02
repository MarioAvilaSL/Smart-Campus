# Smart Campus — Plataforma IoT de Supervisión Eléctrica Multicanal

Sistema embebido (Raspberry Pi + DAQ) que mide tensión y corriente en 8 canales
(7 puntos de consumo + 1 entrada de fase) mediante un **MCC118**, calcula valores RMS, los almacena en
**PostgreSQL**, expone una **API Flask** y los visualiza en un **dashboard web** desplegado en Cloudflare.

## Funcionalidades

- **Tiempo real**: lectura en vivo de voltaje, corriente y potencia por canal (polling configurable).
- **Consumo TC**: panel dedicado a los 7 canales de consumo con relés de conmutación remota (TC1–TC7).
- **Histórico**: serie temporal agregada por minuto (min/max/avg) desde Postgres.
- **Alertas**: generadas por backend y por frontend (umbrales v_min, v_max, i_max, p_max; ack manual).
- **Informes** y **Configuración**: gestión de usuarios (admin/viewer), canales, factores de calibración y umbrales.
- **Doble fuente de datos**: backend real en la Pi o simulación pura en el navegador (`localStorage`).

## Arquitectura

```
[MCC118/relés] ⇄ [server.py · Flask · Pi] ⇄ [PostgreSQL]
                     │
                     └─ API HTTP ⇄ [Dashboard · React/TanStack · Cloudflare]
```

![Diagrama del proyecto](diagrama.jpg)

Detalles en [`docs/architecture.md`](docs/architecture.md).

## Stack

| Capa | Tecnología |
| --- | --- |
| Frontend | TanStack Start (SSR) · React 19 · Vite · Tailwind CSS v4 · shadcn/ui |
| Backend | Python · Flask · psycopg2 · bcrypt · daqhats (MCC118) |
| DB | PostgreSQL 17 |
| Nube | Cloudflare Pages (frontend) · Cloudflare Tunnel (backend de la Pi) |
| Hardware | Raspberry Pi · MCC118 DAQ HAT · ZMPT101B · TC + burden · módulo 8 relés |

## Estructura del repositorio

```
smartcampus/
├── src/                 # Frontend (React/TanStack): rutas, contextos, componentes
├── public/              # Assets estáticos
├── server.py            # Backend Flask (ejecutar en la Raspberry Pi)
├── requirements.txt     # Dependencias Python del backend
├── database/
│   ├── schema.sql       # Esquema de PostgreSQL (sin datos)
│   └── seed.sql         # Config inicial + usuario demo (sin datos reales)
├── diagrama.jpg         # Diagrama del proyecto
├── docs/                # Documentación (instalación, Pi, DB, API, Cloudflare, arquitectura)
├── wrangler.jsonc       # Config de despliegue Cloudflare
└── vite.config.ts       # Dev server + proxy /api → Pi
```

## Inicio rápido

```bash
# 1) Frontend (dev, sin backend: activa simulación en Configuración)
npm install
npm run dev               # http://localhost:5173

# 2) Base de datos
psql -U smartcampus -d smartcampus -f database/schema.sql
psql -U smartcampus -d smartcampus -f database/seed.sql

# 3) Backend en la Raspberry Pi
pip install -r requirements.txt
python server.py          # API en 0.0.0.0:5000
```

Guías completas:
- [Instalación](docs/installation.md)
- [Montaje y configuración de la Raspberry Pi](docs/raspberry-pi.md)
- [Base de datos](docs/database.md)
- [API](docs/api.md)
- [Despliegue en Cloudflare](docs/cloudflare.md)

## Seguridad y datos

- **Este repositorio no contiene datos de producción.** El dump original se reemplazó por `database/schema.sql`
  (esquema) y `database/seed.sql` (config + un usuario demo).
- **Usuario demo**: `admin` / `admin123` → cámbialo tras el primer inicio desde **Configuración**.
- Variables de entorno documentadas en [`.env.example`](.env.example) (credenciales DB, `USE_MOCK`).
- La autenticación es local al navegador (`localStorage`): la API valida contra `app_users` (bcrypt)
  pero no emite sesiones. No añadir supuestos de autenticación server-side.

## Comandos

| Comando | Uso |
| --- | --- |
| `npm run dev` | Dev server de Vite (regenera el árbol de rutas) |
| `npm run build` | Build de producción (Cloudflare/Worker) |
| `npm run build:dev` | Build en modo development |
| `npm run preview` | Previsualización del build |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npx tsc --noEmit` | Typecheck (no hay script `typecheck`) |
