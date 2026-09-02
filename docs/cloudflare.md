# Cloudflare — despliegue y exposición externa

El proyecto usa Cloudflare en dos planos:

1. **Despliegue del frontend** como app TanStack Start (SSR) → Cloudflare Workers/Pages vía
   [`@cloudflare/vite-plugin`](https://developers.cloudflare.com/vite/).
2. **Exposición del backend de la Pi** (`server.py:5000`) vía **Cloudflare Tunnel**.

> **No se commitean credenciales de Cloudflare** (tokens de túnel, claves de API, etc.).
> Archivarlos en el secreto/`cloudflared` correspondiente.

## 1. Desplegar el frontend

`wrangler.jsonc` en la raíz define la app:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "tanstack-start-app",
  "compatibility_date": "2025-09-24",
  "compatibility_flags": ["nodejs_compat"],
  "main": "src/server.ts"
}
```

Flujo:

```bash
npm install
npm run build            # build de producción (genera el Worker SSR + assets)
npx wrangler deploy      # sube a Cloudflare (requiere `npx wrangler login`)
```

Detalles:

- `main: "src/server.ts"` es **obligatorio**: hace que el build del Worker use `src/server.ts`
  (wrapper SSR de errores) en lugar de cualquier otro entry. No elimines esta línea.
- `nodejs_compat` está activado (el Worker usa APIs de Node).
- En desarrollo: `npm run dev` no toca Cloudflare; el proxy de Vite reenvía `/api/*` → la Pi.

## 2. Exponer el backend (Cloudflare Tunnel)

El dashboard en la nube necesita alcanzar la API de la Pi. Un túnel publica `http://localhost:5000`
a un hostname público.

**En la Pi** (una vez, con `cloudflared` instalado):

```bash
cloudflared tunnel login
cloudflared tunnel create smartcampus
```

**`~/.cloudflared/config.yml`** (no versionar):

```yaml
tunnel: <TUNNEL_ID>
credentials-file: /home/pi/.cloudflared/<TUNNEL_ID>.json

ingress:
  - hostname: smartcampus.ejemplo.com
    service: http://localhost:5000
  - service: http_status:404
```

Enrutar el DNS y ejecutar:

```bash
cloudflared tunnel route dns smartcampus smartcampus.ejemplo.com
sudo systemctl enable --now cloudflared       # o ejecutar `cloudflared tunnel run smartcampus`
```

### Sincronizar `config.apiUrl`

El dashboard usa **la URL absoluta** de `config.apiUrl` (default `http://smartcampus.local:5000/api/measurement`)
para los datos, guardada en `localStorage` (`smartcampus.config.v1`). Tras desplegar, entra en
**Configuración** y cambia `api_url` al hostname del túnel:

```
https://smartcampus.ejemplo.com/api/measurement
```

### CORS

`server.py` usa `CORS(app)` (todos los orígenes) porque el dashboard y la API viven en dominios
distintos. En producción conviene restringirlo:

```python
CORS(app, resources={r"/api/*": {"origins": "https://smartcampus.ejemplo.com"}})
```

### Auth y usuarios en producción

`/api/auth/login` y `/api/users` usan ruta **relativa** `/api`. En producción deben resolverse desde
el **mismo host** que sirve el dashboard: publícalos a través del mismo túnel (p. ej. un `ingress`
adicional en `config.yml`) o de un proxy. El fallback dev-dependiente (proxy de Vite) no aplica en
Cloudflare.