-- =============================================================================
-- Smart Campus — Esquema de base de datos (PostgreSQL 17)
-- =============================================================================
-- Credenciales y conexión: ver .env.example y docs/database.md
--
-- Ejecutar como usuario `smartcampus` sobre la base `smartcampus`:
--     psql -h 127.0.0.1 -U smartcampus -d smartcampus -f database/schema.sql
--     psql -h 127.0.0.1 -U smartcampus -d smartcampus -f database/seed.sql
--
-- Nota: fiel al dump de producción, salvo un único índice único añadido
-- sobre app_users.username (el endpoint POST /api/users devuelve 409
-- capturando UniqueViolation, por lo que la restricción debe existir).
-- =============================================================================

BEGIN;

-- =============================================================================
-- Tabla: alerts
-- =============================================================================

CREATE TABLE public.alerts (
    id bigint NOT NULL,
    ts timestamp with time zone DEFAULT now() NOT NULL,
    level text NOT NULL,
    metric text NOT NULL,
    value double precision NOT NULL,
    message text NOT NULL,
    ack boolean DEFAULT false NOT NULL
);

CREATE SEQUENCE public.alerts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.alerts_id_seq OWNED BY public.alerts.id;

ALTER TABLE ONLY public.alerts
    ALTER COLUMN id SET DEFAULT nextval('public.alerts_id_seq'::regclass);

-- =============================================================================
-- Tabla: app_config (fila única, id = 1)
-- =============================================================================

CREATE TABLE public.app_config (
    id smallint DEFAULT 1 NOT NULL,
    api_url text NOT NULL,
    poll_ms integer DEFAULT 2000 NOT NULL,
    history_minutes integer DEFAULT 30 NOT NULL,
    v_min double precision DEFAULT 200 NOT NULL,
    v_max double precision DEFAULT 240 NOT NULL,
    i_max double precision DEFAULT 15 NOT NULL,
    p_max double precision DEFAULT 3000 NOT NULL,
    CONSTRAINT app_config_singleton CHECK ((id = 1))
);

-- =============================================================================
-- Tabla: app_users
-- =============================================================================

CREATE TABLE public.app_users (
    id integer NOT NULL,
    username text NOT NULL,
    password text NOT NULL,
    role text DEFAULT 'viewer'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

CREATE SEQUENCE public.app_users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.app_users_id_seq OWNED BY public.app_users.id;

ALTER TABLE ONLY public.app_users
    ALTER COLUMN id SET DEFAULT nextval('public.app_users_id_seq'::regclass);

CREATE UNIQUE INDEX app_users_username_key ON public.app_users USING btree (username);

-- =============================================================================
-- Tabla: channel_config (canales MCC118, IDs 0–7)
-- =============================================================================

CREATE TABLE public.channel_config (
    id smallint NOT NULL,
    label text NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    type text DEFAULT 'off'::text NOT NULL,
    factor double precision DEFAULT 1 NOT NULL,
    unit text DEFAULT ''::text NOT NULL,
    color text DEFAULT '--chart-1'::text NOT NULL
);

-- =============================================================================
-- Tabla: measurements
-- =============================================================================

CREATE TABLE public.measurements (
    id bigint NOT NULL,
    ts timestamp with time zone DEFAULT now() NOT NULL,
    channel_id smallint NOT NULL,
    rms_sensor double precision,
    offset_v double precision,
    value double precision NOT NULL,
    unit text,
    source text DEFAULT 'live'::text
);

CREATE SEQUENCE public.measurements_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.measurements_id_seq OWNED BY public.measurements.id;

ALTER TABLE ONLY public.measurements
    ALTER COLUMN id SET DEFAULT nextval('public.measurements_id_seq'::regclass);

-- =============================================================================
-- Vista: measurements_1m (promedio por minuto por canal)
-- =============================================================================

CREATE VIEW public.measurements_1m AS
 SELECT date_trunc('minute'::text, ts) AS bucket,
    channel_id,
    avg(value) AS avg_value,
    min(value) AS min_value,
    max(value) AS max_value,
    count(*) AS samples
   FROM public.measurements
  GROUP BY (date_trunc('minute'::text, ts)), channel_id;

COMMIT;