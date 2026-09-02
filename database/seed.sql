-- =============================================================================
-- Smart Campus — Datos iniciales (seed)
-- =============================================================================
-- Esto es solo CONFIGURACIÓN DE REFERENCIA + un usuario demo.
-- NO incluye mediciones ni alertas reales.
--
-- Usuario demo:       admin / admin123
-- Credenciales dev:   CAMBIAR desde el panel de control tras el primer login.
--
-- Ejecutar DESPUÉS de database/schema.sql:
--     psql -h 127.0.0.1 -U smartcampus -d smartcampus -f database/seed.sql
-- =============================================================================

BEGIN;

-- =============================================================================
-- app_config (fila única id = 1)
-- api_url apunta al backend (server.py). El panel lo sobreescribe en
-- Configuración; ver smartcampus.local en docs/installation.md.
-- =============================================================================

INSERT INTO public.app_config
    (id, api_url, poll_ms, history_minutes, v_min, v_max, i_max, p_max)
VALUES
    (1, 'http://smartcampus.local:5000/api/measurement', 2000, 30, 200, 240, 15, 3000);

-- =============================================================================
-- channel_config (IDs 0–7, canales MCC118)
-- =============================================================================

INSERT INTO public.channel_config
    (id, label, enabled, type, factor, unit, color)
VALUES
    (0, 'CH0 — Voltaje (ZMPT101B)', true,   'voltage', 580, 'V', '--chart-1'),
    (1, 'CH1 — Corriente (TC + Burden)', true,  'current', 30, 'A', '--chart-2'),
    (2, 'CH2',                         true,  'current', 1,  'A', '--chart-3'),
    (3, 'CH3',                         true,  'current', 1,  'A', '--chart-4'),
    (4, 'CH4',                         true,  'current', 1,  'A', '--chart-5'),
    (5, 'CH5',                         true,  'current', 1,  'A', '--chart-6'),
    (6, 'CH6',                         true,  'current', 1,  'A', '--chart-7'),
    (7, 'CH7',                         true,  'current', 1,  'A', '--chart-8');

-- =============================================================================
-- app_users — SOLO usuario demo.
-- password = hash bcrypt de "admin123" (cambiar tras el primer login).
-- =============================================================================

INSERT INTO public.app_users
    (id, username, password, role, created_at)
VALUES
    (1, 'admin', '$2b$12$qJvVhtcegV8s1GzeD3czOuy3Qt2dLR6vc7zjALsWwWfs4iSzXrB9W', 'admin', now());

-- =============================================================================
-- Secuencias (la tabla app_users se insertó con id explícito)
-- =============================================================================

SELECT setval('public.alerts_id_seq', 1, false);
SELECT setval('public.app_users_id_seq', 1);
SELECT setval('public.measurements_id_seq', 1, false);

COMMIT;