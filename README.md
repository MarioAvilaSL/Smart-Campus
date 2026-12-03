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
- **Credenciales de demostración**: el usuario `admin` / `admin123` y la contraseña de base de datos `1234`
  (valor por defecto de `PGPASSWORD`) son **solo de demostración**: cámbielas antes de cualquier uso real.
- Variables de entorno documentadas en [`.env.example`](.env.example) (credenciales DB, `USE_MOCK`).
- **Autenticación limitada**: la API valida credenciales contra `app_users` (bcrypt) pero no emite sesiones, y sus
  endpoints (incluidos el control de relés, la modificación de la configuración y la gestión de usuarios) no exigen
  autenticación en el servidor.
- **Aviso de seguridad eléctrica**: el control remoto de relés puede conmutar cargas reales. **No exponga la API a
  internet** sin añadir autenticación, control de acceso y protecciones eléctricas adecuadas. Las pruebas del
  artículo asociado se realizaron en una red privada de laboratorio.
- Los relés del módulo utilizado tienen un límite nominal de 10 A; no conmute cargas superiores.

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



Cómo citar

Si utiliza este software, cite la versión archivada en Zenodo (DOI en la insignia superior) y el artículo asociado:

Ávila León, M. S., Tenesaca Lanchi, A. A., Novillo Vicuña, J. P. y Hernandez Rojas, D. L. (2026). Plataforma IoT de supervisión eléctrica multicanal: integración de instrumentación virtual avanzada y dashboard web para la gestión de Smart Campus. Revista Odigos (en revisión).

GitHub genera automáticamente la cita a partir de CITATION.cff (botón "Cite this repository").

Licencia

Distribuido bajo la licencia MIT.

<!-- ===== CORRECCIÓN en docs/raspberry-pi.md, línea 9 ===== --> <!-- Cambiar: - **MCC118** DAQ HAT (8 canales, ±10 V, 16 bits). --> <!-- Por: - **MCC118** DAQ HAT (8 canales, ±10 V, 12 bits). -->
