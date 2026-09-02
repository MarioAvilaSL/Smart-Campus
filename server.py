#!/usr/bin/env python3
"""
Smart Campus - server.py
Lee MCC118 (CH0..CH7), calcula RMS AC, guarda en PostgreSQL
y expone API HTTP.
"""

import os
import time
import math
import threading
from datetime import datetime, timezone, timedelta

from flask import Flask, jsonify, request
from flask_cors import CORS

import psycopg2
from psycopg2.extras import RealDictCursor, execute_values

import bcrypt

# ============================================================================
# CONFIG
# ============================================================================

USE_MOCK = os.getenv("USE_MOCK", "0") == "1"

# Ventana RMS
SAMPLE_WINDOW_MS = 1000
SAMPLES_PER_WINDOW = 1000

# Inserción BD
INSERT_INTERVAL_S = 2

# ============================================================================
# RELAY MODULE (8 canales, usamos 7 para TC1..TC7)
# ============================================================================
#
# Conexiones módulo 8 relés -> Raspberry Pi (pinout BCM):
#
#   Módulo     Raspberry Pi
#   ------     ---------------------------
#   VCC   -->  5V   (pin físico 2 o 4)
#   GND   -->  GND  (pin físico 6, 9, 14, 20, 25, 30, 34, 39)
#   IN1   -->  GPIO5   (pin físico 29)   -> TC1
#   IN2   -->  GPIO6   (pin físico 31)   -> TC2
#   IN3   -->  GPIO13  (pin físico 33)   -> TC3
#   IN4   -->  GPIO16  (pin físico 36)   -> TC4
#   IN5   -->  GPIO19  (pin físico 35)   -> TC5
#   IN6   -->  GPIO20  (pin físico 38)   -> TC6
#   IN7   -->  GPIO26  (pin físico 37)   -> TC7
#   IN8   -->  (sin usar)
#
# Importante:
#  - Estos pines NO chocan con el bus SPI que usa el MCC118
#    (SPI0: GPIO 7,8,9,10,11) ni con I2C (GPIO 2,3).
#  - Si tu módulo trae jumper JD-VCC, alimentá la bobina con 5V
#    aparte para aislar; si no, dejá el jumper puesto.
#  - La mayoría de módulos de 8 relés son ACTIVE-LOW:
#       GPIO en LOW  -> relé ENERGIZADO (línea CONECTADA, NO)
#       GPIO en HIGH -> relé apagado    (línea DESCONECTADA)
#    Si tu módulo es active-high, cambiá RELAY_ACTIVE_LOW = False.

RELAY_PINS = {
    1: 5,
    2: 6,
    3: 13,
    4: 16,
    5: 19,
    6: 20,
    7: 26,
}

RELAY_ACTIVE_LOW = True

# Estado lógico: True = línea CONECTADA, False = DESCONECTADA
_relay_state = {tc: True for tc in RELAY_PINS}
_relay_lock = threading.Lock()

try:
    import RPi.GPIO as GPIO  # type: ignore
    _HAS_GPIO = True
except Exception:
    GPIO = None  # type: ignore
    _HAS_GPIO = False


def _gpio_write(tc: int, connected: bool) -> None:
    """Aplica el estado lógico al pin físico respetando active-low."""
    if not _HAS_GPIO or USE_MOCK:
        return
    pin = RELAY_PINS[tc]
    if RELAY_ACTIVE_LOW:
        GPIO.output(pin, GPIO.LOW if connected else GPIO.HIGH)
    else:
        GPIO.output(pin, GPIO.HIGH if connected else GPIO.LOW)


def init_relays() -> None:
    """Configura los GPIO y los deja en el estado inicial (todos conectados)."""
    if not _HAS_GPIO or USE_MOCK:
        print(
            "[relays] GPIO no disponible "
            f"(USE_MOCK={USE_MOCK}, RPi.GPIO={_HAS_GPIO}). "
            "Operando solo en memoria."
        )
        return
    GPIO.setmode(GPIO.BCM)
    GPIO.setwarnings(False)
    for tc, pin in RELAY_PINS.items():
        GPIO.setup(pin, GPIO.OUT)
        _gpio_write(tc, _relay_state[tc])
    print(f"[relays] inicializados pines BCM: {RELAY_PINS}")


# ============================================================================
# MCC118
# ============================================================================

if not USE_MOCK:

    from daqhats import (
        mcc118,
        HatIDs,
        hat_list,
        OptionFlags
    )

    board_list = hat_list(filter_by_id=HatIDs.MCC_118)

    if not board_list:
        raise RuntimeError("No MCC118 detected")

    hat = mcc118(board_list[0].address)

# ============================================================================
# DATABASE
# ============================================================================

DB_CFG = dict(
    host=os.getenv("PGHOST", "127.0.0.1"),
    port=os.getenv("PGPORT", "5432"),
    dbname=os.getenv("PGDATABASE", "smartcampus"),
    user=os.getenv("PGUSER", "smartcampus"),
    password=os.getenv("PGPASSWORD", "1234"),
)

def db():
    return psycopg2.connect(**DB_CFG)

# ============================================================================
# MEMORY STATE
# ============================================================================

_latest = {
    "ts": None,
    "channels": []
}

_lock = threading.Lock()

# ============================================================================
# RMS AC
# ============================================================================

def read_channel_rms(ch_idx: int) -> tuple[float, float]:
    """
    Devuelve:
        (rms_sensor_volts, offset_volts)
    """

    # ==========================================================
    # MODO MOCK
    # ==========================================================

    if USE_MOCK:

        t = time.time()

        # ------------------------------------------------------
        # CH0 -> Voltaje principal
        # ------------------------------------------------------

        if ch_idx == 0:

            return (
                0.38 + 0.01 * math.sin(t / 4),
                1.65
            )

        # ------------------------------------------------------
        # CH1..CH7 -> Corriente TC1..TC7
        # Cada canal genera una señal diferente
        # ------------------------------------------------------

        elif 1 <= ch_idx <= 7:

            base = 0.05 + 0.02 * ch_idx
            amp = 0.01 + 0.005 * ch_idx
            phase = ch_idx * 0.7

            return (
                base + amp * math.sin(
                    t / (2 + ch_idx * 0.3) + phase
                ),
                1.65
            )

        # Canal inválido

        return (0.0, 1.65)

    # ==========================================================
    # MODO REAL MCC118
    # ==========================================================

    samples = []

    dt = SAMPLE_WINDOW_MS / 1000.0 / SAMPLES_PER_WINDOW

    for _ in range(SAMPLES_PER_WINDOW):

        v = hat.a_in_read(
            ch_idx,
            OptionFlags.DEFAULT
        )

        samples.append(v)

        time.sleep(dt)

    # ------------------------------------------------------
    # OFFSET DC
    # ------------------------------------------------------

    offset = sum(samples) / len(samples)

    # ------------------------------------------------------
    # CENTRAR SEÑAL
    # ------------------------------------------------------

    centered = [s - offset for s in samples]

    # ------------------------------------------------------
    # RMS
    # ------------------------------------------------------

    rms = math.sqrt(
        sum(v ** 2 for v in centered) / len(centered)
    )

    return (rms, offset)

# ============================================================================
# DB HELPERS
# ============================================================================

def get_channel_configs():

    with db() as conn, conn.cursor(
        cursor_factory=RealDictCursor
    ) as cur:

        cur.execute(
            "SELECT * FROM channel_config ORDER BY id"
        )

        return cur.fetchall()

def get_app_config():

    with db() as conn, conn.cursor(
        cursor_factory=RealDictCursor
    ) as cur:

        cur.execute(
            "SELECT * FROM app_config WHERE id=1"
        )

        return cur.fetchone()

# ============================================================================
# SAMPLING LOOP
# ============================================================================

def sampling_loop():

    last_alert = {}

    COOLDOWN = 30

    while True:

        try:

            cfgs = get_channel_configs()

            app_cfg = get_app_config()

            now = datetime.now(timezone.utc)

            rows = []

            channels_out = []

            v_val = 0.0
            i_val = 0.0

            # ==========================================================
            # LEER CANALES
            # ==========================================================

            for c in cfgs:

                if not c["enabled"]:
                    continue

                if c["type"] == "off":
                    continue

                rms, offset = read_channel_rms(c["id"])

                value = rms * float(c["factor"])

                # DEBUG
                print(
                    f"CH{c['id']} | "
                    f"offset={offset:.4f} V | "
                    f"rms_sensor={rms:.4f} V | "
                    f"factor={c['factor']} | "
                    f"value={value:.3f} {c['unit']}"
                )

                rows.append((
                    now,
                    c["id"],
                    rms,
                    offset,
                    value,
                    c["unit"],
                    "live"
                ))

                channels_out.append({
                    "id": c["id"],
                    "rms_sensor": rms,
                    "offset": offset,
                    "value": value
                })

                # Voltaje principal

                if (
                    c["type"] == "voltage"
                    and v_val == 0.0
                ):
                    v_val = value

                # Corriente principal

                if (
                    c["type"] == "current"
                    and i_val == 0.0
                ):
                    i_val = value

            # ==========================================================
            # INSERTAR MEDICIONES
            # ==========================================================

            if rows:

                with db() as conn, conn.cursor() as cur:

                    execute_values(
                        cur,
                        """
                        INSERT INTO measurements
                        (
                            ts,
                            channel_id,
                            rms_sensor,
                            offset_v,
                            value,
                            unit,
                            source
                        )
                        VALUES %s
                        """,
                        rows
                    )

            # ==========================================================
            # CACHE API
            # ==========================================================

            with _lock:

                _latest["ts"] = now.timestamp()

                _latest["channels"] = channels_out

            # ==========================================================
            # ALERTAS
            # ==========================================================

            power = v_val * i_val

            checks = [

                (
                    "v-low",
                    v_val > 0
                    and v_val < app_cfg["v_min"],

                    "warning",

                    "Voltaje",

                    v_val,

                    f"Voltaje bajo: {v_val:.1f} V"
                ),

                (
                    "v-high",
                    v_val > app_cfg["v_max"],

                    "critical",

                    "Voltaje",

                    v_val,

                    f"Voltaje alto: {v_val:.1f} V"
                ),

                (
                    "i-high",
                    i_val > app_cfg["i_max"],

                    "critical",

                    "Corriente",

                    i_val,

                    f"Corriente excedida: {i_val:.2f} A"
                ),

                (
                    "p-high",
                    power > app_cfg["p_max"],

                    "warning",

                    "Potencia",

                    power,

                    f"Potencia alta: {power:.0f} VA"
                ),
            ]

            alerts_to_insert = []

            for (
                key,
                cond,
                level,
                metric,
                val,
                msg
            ) in checks:

                if not cond:
                    continue

                t = time.time()

                if (
                    t - last_alert.get(key, 0)
                    < COOLDOWN
                ):
                    continue

                last_alert[key] = t

                alerts_to_insert.append((
                    now,
                    level,
                    metric,
                    val,
                    msg
                ))

            # ==========================================================
            # INSERTAR ALERTAS
            # ==========================================================

            if alerts_to_insert:

                with db() as conn, conn.cursor() as cur:

                    execute_values(
                        cur,
                        """
                        INSERT INTO alerts
                        (
                            ts,
                            level,
                            metric,
                            value,
                            message
                        )
                        VALUES %s
                        """,
                        alerts_to_insert
                    )

        except Exception as e:

            print(f"[sampling] error: {e}")

        time.sleep(INSERT_INTERVAL_S)

# ============================================================================
# API
# ============================================================================

app = Flask(__name__)

CORS(app)

# ============================================================================
# LIVE
# ============================================================================

@app.get("/api/measurement")
def api_measurement():

    with _lock:
        return jsonify(_latest)

# ============================================================================
# HISTORY
# ============================================================================

@app.get("/api/history")
def api_history():

    minutes = int(
        request.args.get("minutes", 60)
    )

    channel = request.args.get("channel")

    # minutes=0 → sin filtro de fecha (todo el tiempo)
    all_time = (minutes == 0)

    sql = """
      SELECT
        date_trunc('minute', ts) AS minute,
        channel_id,
        AVG(value) avg_v,
        MIN(value) min_v,
        MAX(value) max_v,
        COUNT(*) n
      FROM measurements
    """

    params = []
    where_clauses = []

    if not all_time:

        since = (
            datetime.now(timezone.utc)
            - timedelta(minutes=minutes)
        )

        where_clauses.append("ts >= %s")
        params.append(since)

    if channel is not None:

        where_clauses.append("channel_id = %s")
        params.append(int(channel))

    if where_clauses:
        sql += " WHERE " + " AND ".join(where_clauses)

    sql += """
      GROUP BY minute, channel_id
      ORDER BY minute
    """

    with db() as conn, conn.cursor(
        cursor_factory=RealDictCursor
    ) as cur:

        cur.execute(sql, params)

        rows = cur.fetchall()

    for r in rows:
        r["minute"] = r["minute"].isoformat()

    return jsonify(rows)

# ============================================================================
# CONFIG
# ============================================================================

@app.route("/api/config", methods=["GET", "PUT"])
def api_config():

    if request.method == "GET":

        with db() as conn, conn.cursor(
            cursor_factory=RealDictCursor
        ) as cur:

            cur.execute(
                "SELECT * FROM app_config WHERE id=1"
            )

            app_cfg = cur.fetchone()

            cur.execute(
                "SELECT * FROM channel_config ORDER BY id"
            )

            channels = cur.fetchall()

        return jsonify({
            "app": app_cfg,
            "channels": channels
        })

    # PUT

    data = request.get_json()

    with db() as conn, conn.cursor() as cur:

        if "app" in data:

            a = data["app"]

            cur.execute("""
                UPDATE app_config
                SET
                    api_url=%s,
                    poll_ms=%s,
                    history_minutes=%s,
                    v_min=%s,
                    v_max=%s,
                    i_max=%s,
                    p_max=%s
                WHERE id=1
            """, (
                a["api_url"],
                a["poll_ms"],
                a["history_minutes"],
                a["v_min"],
                a["v_max"],
                a["i_max"],
                a["p_max"]
            ))

        if "channels" in data:

            for c in data["channels"]:

                cur.execute("""
                    UPDATE channel_config
                    SET
                        label=%s,
                        enabled=%s,
                        type=%s,
                        factor=%s,
                        unit=%s,
                        color=%s
                    WHERE id=%s
                """, (
                    c["label"],
                    c["enabled"],
                    c["type"],
                    c["factor"],
                    c["unit"],
                    c["color"],
                    c["id"]
                ))

    return jsonify({"ok": True})

# ============================================================================
# ALERTS
# ============================================================================

@app.get("/api/alerts")
def api_alerts():

    limit = int(
        request.args.get("limit", 100)
    )

    with db() as conn, conn.cursor(
        cursor_factory=RealDictCursor
    ) as cur:

        cur.execute(
            """
            SELECT *
            FROM alerts
            ORDER BY ts DESC
            LIMIT %s
            """,
            (limit,)
        )

        rows = cur.fetchall()

    for r in rows:
        r["ts"] = r["ts"].isoformat()

    return jsonify(rows)

# ============================================================================
# ACK ALERT
# ============================================================================

@app.post("/api/alerts/<int:alert_id>/ack")
def ack_alert(alert_id):

    with db() as conn, conn.cursor() as cur:

        cur.execute(
            """
            UPDATE alerts
            SET ack=TRUE
            WHERE id=%s
            """,
            (alert_id,)
        )

    return jsonify({"ok": True})

# ============================================================================
# RELAYS
# ============================================================================

@app.get("/api/relays")
def api_relays_get():
    with _relay_lock:
        return jsonify({
            "active_low": RELAY_ACTIVE_LOW,
            "pins": {str(k): v for k, v in RELAY_PINS.items()},
            "state": {str(k): v for k, v in _relay_state.items()},
        })


@app.post("/api/relays")
def api_relays_set():
    """
    Body:
      { "tc": 1, "connected": false }
      o
      { "state": { "1": true, "2": false, ... } }
    """
    data = request.get_json(silent=True) or {}
    updates: dict[int, bool] = {}

    if "tc" in data and "connected" in data:
        try:
            tc = int(data["tc"])
        except (TypeError, ValueError):
            return jsonify({"ok": False, "error": "tc inválido"}), 400
        if tc not in RELAY_PINS:
            return jsonify({"ok": False, "error": f"TC {tc} fuera de rango"}), 400
        updates[tc] = bool(data["connected"])

    elif isinstance(data.get("state"), dict):
        for k, v in data["state"].items():
            try:
                tc = int(k)
            except (TypeError, ValueError):
                continue
            if tc in RELAY_PINS:
                updates[tc] = bool(v)
    else:
        return jsonify({"ok": False, "error": "body inválido"}), 400

    with _relay_lock:
        for tc, connected in updates.items():
            _relay_state[tc] = connected
            _gpio_write(tc, connected)
        snapshot = {str(k): v for k, v in _relay_state.items()}

    return jsonify({"ok": True, "state": snapshot})

# ============================================================================
# AUTH — Login
# ============================================================================

@app.post("/api/auth/login")
def auth_login():
    """
    Body: { "username": "...", "password": "..." }
    Devuelve: { "user": { "id", "username", "role" } }
    """
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not username or not password:
        return jsonify({"error": "Credenciales requeridas"}), 400

    with db() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute(
            "SELECT id, username, password, role FROM app_users WHERE username = %s",
            (username,),
        )
        user = cur.fetchone()

    if not user:
        return jsonify({"error": "Credenciales incorrectas"}), 401

    try:
        password_match = bcrypt.checkpw(password.encode(), user["password"].encode())
    except Exception:
        password_match = False

    if not password_match:
        return jsonify({"error": "Credenciales incorrectas"}), 401

    return jsonify({
        "user": {
            "id": user["id"],
            "username": user["username"],
            "role": user["role"],
        }
    })


# ============================================================================
# USERS — CRUD
# ============================================================================

@app.get("/api/users")
def users_list():
    with db() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute("SELECT id, username, role FROM app_users ORDER BY id ASC")
        rows = list(cur.fetchall())
    return jsonify(rows)


@app.post("/api/users")
def users_create():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    role = data.get("role", "viewer")

    if not username or len(password) < 6:
        return jsonify({"error": "username requerido y contraseña mínimo 6 caracteres"}), 400
    if role not in ("admin", "viewer"):
        return jsonify({"error": "role debe ser admin o viewer"}), 400

    hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

    try:
        with db() as conn, conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                "INSERT INTO app_users (username, password, role) VALUES (%s, %s, %s) RETURNING id, username, role",
                (username, hashed, role),
            )
            new_user = cur.fetchone()
    except psycopg2.errors.UniqueViolation:
        return jsonify({"error": "El nombre de usuario ya existe"}), 409

    return jsonify(dict(new_user)), 201


@app.delete("/api/users/<int:user_id>")
def users_delete(user_id):
    with db() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM app_users WHERE id = %s", (user_id,))
        deleted = cur.rowcount
    if deleted == 0:
        return jsonify({"error": "Usuario no encontrado"}), 404
    return "", 204


@app.patch("/api/users/<int:user_id>/password")
def users_change_password(user_id):
    data = request.get_json(silent=True) or {}
    new_password = data.get("password") or ""
    if len(new_password) < 6:
        return jsonify({"error": "La contraseña debe tener al menos 6 caracteres"}), 400

    hashed = bcrypt.hashpw(new_password.encode(), bcrypt.gensalt()).decode()

    with db() as conn, conn.cursor() as cur:
        cur.execute("UPDATE app_users SET password = %s WHERE id = %s", (hashed, user_id))
        updated = cur.rowcount
    if updated == 0:
        return jsonify({"error": "Usuario no encontrado"}), 404
    return jsonify({"ok": True})



# ============================================================================
# MAIN
# ============================================================================

if __name__ == "__main__":

    init_relays()

    t = threading.Thread(
        target=sampling_loop,
        daemon=True
    )

    t.start()

    app.run(
        host="0.0.0.0",
        port=5000
    )
