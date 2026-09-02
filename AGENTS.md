# AGENTS.md

## Stack
- TanStack Start (SSR) + React 19 + Vite + Tailwind v4, scaffolded via `@lovable.dev/vite-tanstack-config`. This is the **frontend only**; the data backend is a separate Flask service (`server.py`) that runs on a Raspberry Pi at `http://smartcampus.local:5000`.
- shadcn/ui (new-york style) in `src/components/ui`; Tailwind v4 CSS in `src/styles.css`.

## Commands
- `npm run dev` — Vite dev server (regenerates the route tree on start).
- `npm run build` (also `build:dev`, `preview`), `npm run lint`, `npm run format` (= Prettier over the repo).
- Typecheck: `npx tsc --noEmit` — there is **no** `typecheck` script and `vite build` does not typecheck.
- No test framework or tests exist; don't wire up test runners without being asked.

## Routing & codegen
- File-based routes: a new page is a new file in `src/routes/*.tsx` (e.g. `tc.tsx` → `/tc`). The router plugin regenerates `src/routeTree.gen.ts` on dev/build — never edit it by hand (it's eslint/ts/prettier-ignored).
- Import alias `@/*` → `src/*`.

## vite.config.ts — do not "fix" it
- It is `defineConfig` from `@lovable.dev/vite-tanstack-config`; do **not** add tanstackStart/viteReact/tailwindcss/tsConfigPaths plugins manually (duplicate-plugin breakage — comment at top of file).
- `tanstackStart: { server: { entry: "server" } }` is REQUIRED: it makes the Cloudflare worker build use `src/server.ts` (the SSR error wrapper) instead of `wrangler.jsonc`'s `main`.
- Dev proxy: `/api/*` → `http://smartcampus.local:5000`.

## API split (easy to get wrong)
- Live data is fetched from the Pi's **absolute** URL `config.apiUrl` (default `http://smartcampus.local:5000/api/measurement`, editable in Settings; source of truth `src/lib/config.ts`). Other views derive `<base>/api/...` by stripping `/api/measurement` from it (see `alerts.tsx`, `history.tsx`, `reports.tsx`, `tc.tsx`).
- Only auth (`/api/auth/login`, `AuthContext`) and user CRUD (`/api/users`, `settings.tsx`) call **relative** `/api` → they rely on the Vite proxy in dev and are separate from the Pi base URL.
- `MeasurementsContext` does NOT fall back to simulation on fetch errors: it keeps the last good sample and sets `lastError`. Browser-only mock data is forced via localStorage key `smartcampus.forceSimulation` (the intended pure-frontend dev path — no backend needed).

## Backend (`server.py`, Python)
- Flask app on `0.0.0.0:5000`, samples MCC118 DAQ hat channels 0–7, computes RMS AC, writes to Postgres, serves `/api/measurement|history|config|alerts|relays|auth|users`.
- `USE_MOCK=1` makes sensor reads synthetic but still requires Postgres (channel config comes from the DB).
- DB via `PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD` (defaults `127.0.0.1`/`5432`/`smartcampus`/`smartcampus`/`1234`).
- Schema in `database/schema.sql` (no production data) and initial config/demo user in `database/seed.sql` (user `admin` / `admin123`; bcrypt hash). Tables: `alerts`, `app_config` (singleton `id=1`), `app_users`, `channel_config` (ids 0–7; `value = rms_sensor * factor`), `measurements`, view `measurements_1m`.
- Python deps in `requirements.txt`; docs in `docs/` (architecture, installation, raspberry-pi, database, api, cloudflare). The original data-carrying `smartcampus.sql` was removed in the GitHub-prep cleanup.

## Conventions
- All UI copy is Spanish ("Tiempo real", "Configuración", …). Keep new UI text in Spanish.
- Prettier: `printWidth: 100`, semicolons, double quotes, trailing commas. Reuse shadcn/ui components; don't hand-roll new primitives.
- Auth is client-local only (`localStorage` key `sc_user`, no tokens/server session). Route guard is `AuthGuard` in `src/routes/__root.tsx`; only `/login` is public. Don't add server-side auth assumptions.
- App client config persists under localStorage key `smartcampus.config.v1`; shared state lives in `src/contexts/`.
- ESLint bans importing the Next.js `server-only`; TanStack server code goes in `*.server.ts` or `createMiddleware().server(...)` (see `src/start.ts`). Note `@typescript-eslint/no-unused-vars` is turned off.

## Lockfiles
- Both `bun.lock` and `package-lock.json` are committed; pick one package manager and don't silently switch (they can drift).