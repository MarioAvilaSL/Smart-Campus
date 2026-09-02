# Raspberry Pi — montaje y configuración

El backend (`server.py`) corre en una Raspberry Pi con un **MCC118** (DAQ HAT de 8 canales),
sensores de tensión/corriente y un módulo de 8 relés para conmutar los 7 puntos de consumo.

## Hardware

- Raspberry Pi (con cabecera GPIO de 40 pines y bus SPI activo).
- **MCC118** DAQ HAT (8 canales, ±10 V, 16 bits).
- **ZMPT101B** (transformador de tensión, cadena CH0 → voltaje de fase).
- **Transformadores de corriente (TC) + resistores burden** en CH1–CH7 (7 puntos de consumo, "TC1..TC7").
- **Módulo de 8 relés** para TC1–TC7 (IN8 sin usar).

## Conexiones del módulo de relés→ Pi (pinout BCM)

| Módulo | Raspberry Pi | Canal |
| --- | --- | --- |
| VCC | 5V (pin físico 2 o 4) | — |
| GND | GND (6, 9, 14, 20, 25, 30, 34, 39) | — |
| IN1 | GPIO5 (pin 29) | TC1 |
| IN2 | GPIO6 (pin 31) | TC2 |
| IN3 | GPIO13 (pin 33) | TC3 |
| IN4 | GPIO16 (pin 36) | TC4 |
| IN5 | GPIO19 (pin 35) | TC5 |
| IN6 | GPIO20 (pin 38) | TC6 |
| IN7 | GPIO26 (pin 37) | TC7 |
| IN8 | — (sin usar) | — |

Notas (de la cabecera de `server.py`):

- Los pines no chocan con el bus SPI del MCC118 (SPI0: GPIO 7, 8, 9, 10, 11) ni con I2C (GPIO 2, 3).
- Si el módulo trae jumper **JD-VCC**, alimenta la bobina con 5V separado para aislar; si no, déjalo puesto.
- La mayoría de módulos de 8 relés son **active-low**: `LOW` = relé energizado (línea conectada),
  `HIGH` = relé apagado. Si el tuyo es active-high, cambia `RELAY_ACTIVE_LOW = False` en `server.py`.

## Calibración de canales

Cada canal define en `channel_config` un `factor` de escala: `value = rms_sensor * factor`.
Valores de referencia del seed:

| Canal | Tipo | Factor | Unidad |
| --- | --- | --- | --- |
| CH0 | voltage | 580 | V |
| CH1 | current | 30 | A |
| CH2–CH7 | current | 1 | A |

Ajusta los factores desde el panel (Configuración → canales) o directamente en la DB
(ver [`docs/database.md`](database.md)).

## Software

### 1. Habilitar SPI y dependencias del MCC118

```bash
sudo raspi-config   # Interface Options → SPI → Enable
sudo apt update && sudo apt install -y python3-pip python3-venv libatlas-base-dev
pip install --upgrade daqhats   # librería oficial Measurement Computing (MCC118)
```

> `daqhats` solo existe para arquitecturas de la Pi (armhf/arm64). En una PC de desarrollo usa
> `USE_MOCK=1`.

### 2. Backend

```bash
git clone <URL-del-repo> smartcampus
cd smartcampus
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python server.py
```

`server.py` inicia los GPIO, arranca el hilo de muestreo (`sampling_loop`) y sirve la API en
`0.0.0.0:5000`.

### 3. Servicio systemd (opcional)

`/etc/systemd/system/smartcampus.service`:

```ini
[Unit]
Description=Smart Campus backend (Flask + MCC118)
After=network.target postgresql.service

[Service]
WorkingDirectory=/home/pi/smartcampus
ExecStart=/home/pi/smartcampus/.venv/bin/python server.py
Environment=PGHOST=127.0.0.1
Environment=PGDATABASE=smartcampus
Environment=PGUSER=smartcampus
Environment=PGPASSWORD=change-me
Restart=on-failure
User=pi

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now smartcampus
sudo systemctl status smartcampus
```

## Exposición externa

Para que el dashboard (en la nube) alcance la Pi, expón el puerto 5000 con **Cloudflare Tunnel**
(ver [`docs/cloudflare.md`](cloudflare.md)). El hostname público debe coincidir con `config.apiUrl`
de la app (default `http://smartcampus.local:5000`).

## Tests sin hardware

- `USE_MOCK=1 python server.py` — sensores sintéticos (necesita Postgres igual).
- En el navegador, **Modo simulación** (Configuración) — sin backend ni DB.