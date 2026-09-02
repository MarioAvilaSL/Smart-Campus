# Base de datos (PostgreSQL)

El esquema vive en `database/schema.sql` y los datos iniciales en `database/seed.sql`.
**No se incluyen datos de producción** (mediciones ni alertas reales).

## Crear la base

```bash
sudo -u postgres psql -c "CREATE USER smartcampus WITH PASSWORD 'change-me'"
sudo -u postgres psql -c "CREATE DATABASE smartcampus OWNER smartcampus"

psql -h 127.0.0.1 -U smartcampus -d smartcampus -f database/schema.sql
psql -h 127.0.0.1 -U smartcampus -d smartcampus -f database/seed.sql
```

Las credenciales se inyectan al backend con `PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD`
(ver [`.env.example`](../.env.example)).

## Esquema

### `app_config` — configuración global (fila única con `id = 1`)

| Columna | Tipo | Default | Descripción |
| --- | --- | --- | --- |
| `id` | smallint | 1 | restringido por `CHECK (id = 1)` (singleton) |
| `api_url` | text | — | URL del endpoint de medición que consume el frontend |
| `poll_ms` | integer | 2000 | intervalo de polling del dashboard |
| `history_minutes` | integer | 30 | ventana del histórico |
| `v_min` / `v_max` | double | 200 / 240 | umbrales de voltaje (alerta) |
| `i_max` | double | 15 | umbral de corriente (A) |
| `p_max` | double | 3000 | umbral de potencia (VA) |

### `channel_config` — canales del MCC118 (IDs 0–7)

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `id` | smallint | ID del canal del HAT |
| `label` | text | Etiqueta visible (p. ej. "CH1 — Corriente (TC + Burden)") |
| `enabled` | boolean | canal muestreado por el backend |
| `type` | text | `voltage`, `current`, `reference` u `off` |
| `factor` | double | calibración: `value = rms_sensor * factor` |
| `unit` | text | unidad mostrada (V, A) |
| `color` | text | variable CSS del tema (`--chart-1` … `--chart-8`) |

### `measurements` — mediciones crudas

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `id` | bigint | secuencia `measurements_id_seq` |
| `ts` | timestamptz | momento de la muestra |
| `channel_id` | smallint | canal (0–7) |
| `rms_sensor` | double | RMS del sensor (V) |
| `offset_v` | double | offset DC (V) |
| `value` | double | valor escalado por `factor` (V o A) |
| `unit` | text | unidad |
| `source` | text | `live` (o mock si se insertara) |

### `alerts` — alertas

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `id` | bigint | secuencia `alerts_id_seq` |
| `ts` | timestamptz | fecha de la alerta |
| `level` | text | `warning` o `critical` |
| `metric` | text | métrica disparada (`Voltaje`, `Corriente`, `Potencia`) |
| `value` | double | valor en el momento del disparo |
| `message` | text | mensaje descriptivo (en español) |
| `ack` | boolean | confirmada (`POST /api/alerts/:id/ack`) |

### `app_users` — usuarios

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `id` | integer | secuencia `app_users_id_seq` |
| `username` | text | **único** (índice `app_users_username_key`) |
| `password` | text | hash **bcrypt** (nunca texto plano) |
| `role` | text | `admin` o `viewer` |
| `created_at` | timestamptz | alta del usuario |

> El índice único sobre `username` se añadió al split respecto del dump original porque
> `POST /api/users` responde 409 capturando `UniqueViolation`.

### Vista `measurements_1m`

Agrega `measurements` por minuto y canal: `bucket`, `channel_id`, `avg_value`, `min_value`,
`max_value`, `samples`.

## Datos iniciales (`seed.sql`)

- `app_config`: 1 fila con umbrales y `api_url` de referencia.
- `channel_config`: 8 canales (CH0 voltaje, CH1–CH7 corriente) con factores por defecto.
- `app_users`: **un usuario demo** `admin` con contraseña `admin123` (hash bcrypt). Cámbiala tras el
  primer login desde el panel.
- Ajustes de secuencias (`setval`) para que los `INSERT` con id explícito no colisionen.

## Backup y restauración

```bash
# Backup (sin `-d` se incluye el valor de datos; usa dump limpio para compartir)
pg_dump -h 127.0.0.1 -U smartcampus -d smartcampus -Fc -f smartcampus.dump

# Restauración
createdb -h 127.0.0.1 -U smartcampus smartcampus
pg_restore -h 127.0.0.1 -U smartcampus -d smartcampus smartcampus.dump
```

Para compartir schema + config nueva: `pg_dump --schema-only` + tu propio `seed.sql`.