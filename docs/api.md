# API REST

Backend: `server.py` (Flask) corriendo en la Raspberry Pi en `0.0.0.0:5000`.
Formato de datos: JSON. Todas las vistas de datos derivan su URL del `config.apiUrl`
(default `http://smartcampus.local:5000/api/measurement`) del frontend.

> **Dos orígenes distintos:**
> - **Datos** (`/api/measurement|history|config|alerts|relays`) → **URL absoluta** de la Pi
>   (`config.apiUrl`).
> - **Auth y usuarios** (`/api/auth/*`, `/api/users`) → ruta **relativa** `/api`: en dev la resuelve
>   el proxy de Vite; en producción debe servirse desde el mismo host (túnel/proxy).

## Endpoints

### `GET /api/measurement`
Última muestra en caché (cacheada en memoria por `sampling_loop` cada ~2 s).

```json
{ "ts": 1778900000, "channels": [ { "id": 0, "rms_sensor": 0.39, "offset": 1.65, "value": 226.1 } ] }
```

### `GET /api/history`
Serie agregada por minuto. Parámetros query:

| Parámetro | Tipo | Default | Descripción |
| --- | --- | --- | --- |
| `minutes` | int | `60` | ventana; `0` = sin filtro de fecha (todo el histórico) |
| `channel` | int | — | filtra por `channel_id` |

```json
[ { "minute": "2026-05-15T22:34:00", "channel_id": 0, "avg_v": 226.1, "min_v": 225.2, "max_v": 227.0, "n": 30 } ]
```

### `GET /api/config`
Devuelve `app_config` (fila única) + canales.

```json
{ "app": { "id": 1, "api_url": "http://smartcampus.local:5000/api/measurement", "poll_ms": 2000, "history_minutes": 30, "v_min": 200, "v_max": 240, "i_max": 15, "p_max": 3000 }, "channels": [ ... ] }
```

### `PUT /api/config`
Actualiza configuración. Body con `app` y/o `channels`:

```json
{ "app": { "api_url": "...", "poll_ms": 2000, "history_minutes": 30, "v_min": 200, "v_max": 240, "i_max": 15, "p_max": 3000 }, "channels": [ { "id": 0, "label": "...", "enabled": true, "type": "voltage", "factor": 580, "unit": "V", "color": "--chart-1" } ] }
```

Respuesta: `{ "ok": true }`.

### `GET /api/alerts`
Últimas alertas ordenadas por `ts` desc. Parámetro `limit` (default `100`).

```json
[ { "id": 1, "ts": "2026-05-15T22:35:00", "level": "critical", "metric": "Corriente", "value": 16.2, "message": "Corriente excedida: 16.20 A", "ack": false } ]
```

### `POST /api/alerts/:id/ack`
Marca la alerta como confirmada. Respuesta: `{ "ok": true }`.

### `GET /api/relays`
Estado de los relés TC1–TC7.

```json
{ "active_low": true, "pins": { "1": 5, "2": 6, "3": 13, "4": 16, "5": 19, "6": 20, "7": 26 }, "state": { "1": true, "2": false } }
```

### `POST /api/relays`
Conmuta relés. Acepta un canal individal o el mapa completo:

```json
{ "tc": 1, "connected": false }
```
```json
{ "state": { "1": true, "2": false } }
```

Errores: 400 con `{ "ok": false, "error": "..." }`.
> `connected: true` enciende la línea; los relés son active-low por defecto (ver `server.py`).

### `POST /api/auth/login`
```json
{ "username": "admin", "password": "admin123" }
```
Devuelve 200 `{ "user": { "id": 1, "username": "admin", "role": "admin" } }`,
400 si faltan credenciales, 401 si son incorrectas (verifica bcrypt contra `app_users`).

### `GET /api/users`
Lista usuarios (sin `password`): `[ { "id": 1, "username": "admin", "role": "admin" } ]`.

### `POST /api/users`
Crea usuario. `role` ∈ `admin` | `viewer`; contraseña ≥ 6 caracteres. Devuelve 201 con el usuario
(dirección `password` no incluida), 400 si datos inválidos, **409 si el username ya existe**.

```json
{ "username": "juan", "password": "secreto", "role": "viewer" }
```

### `DELETE /api/users/:id`
Elimina usuario. 404 si no existe; respuesta vacía 204.

### `PATCH /api/users/:id/password`
Cambia contraseña. `password` ≥ 6 caracteres; se guarda con hash bcrypt. Respuesta 200 `{ "ok": true }`.

```json
{ "password": "nueva-clave" }
```

## Errores

Los endpoints devuelven `{ "error": "mensaje en español" }` con códigos HTTP estándar
(400/401/404/409).