"""The weather right now, measured by MeteoSwiss: site/data/weather.json, for the 3D map.

Source: MeteoSwiss' open data, one CSV with the newest 10-minute value of every station (times in UTC, "-" = no value).
Columns used, with their units: tre200s0 temperature (°C), rre150z0 rain in 10 minutes (mm), sre000z0 sunshine in 10
minutes (min), gre000z0 radiation (W/m²), ure200s0 humidity (%), fu3010z0 mean wind (km/h).

The station is SMA (Zürich / Fluntern, next to Zentrum and Irchel). A campus with a closer one, if that is in the file,
gets its own entry under "areas". A value that wasn't measured is null, never 0. If the download fails or the file looks
different, the old weather.json stays.
"""
import csv
import datetime as dt
import io
import json
import subprocess
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

URL = "https://data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv"
OUT = Path(__file__).resolve().parent.parent / "site" / "data" / "weather.json"
ZH = ZoneInfo("Europe/Zurich")
STATIONS = {"SMA": "Zürich / Fluntern", "REH": "Zürich / Affoltern"}
MAIN = "SMA"
CLOSER = {"Hönggerberg": "REH"}  # 2 km away instead of 5; nothing in the network is closer to Irchel than SMA
COLUMNS = {"temp": "tre200s0", "rain": "rre150z0", "sun": "sre000z0", "radiation": "gre000z0", "humidity": "ure200s0", "wind": "fu3010z0"}
OLDEST = dt.timedelta(hours=1)  # a measurement older than this isn't "now" any more

SNOW_BELOW = 1.0  # °C: rain falls as snow
HEAVY_RAIN = 1.5  # mm in 10 minutes, more than this
DAYLIGHT = 20  # W/m²: below this it is night (or the sun is just up), and nobody can tell clear from cloudy
SUNNY = 3  # minutes of sunshine in 10 from which the sky counts as clear
# Fog isn't measured, only guessed from still, wet air (and little light by day)
FOG_HUMIDITY, FOG_HUMIDITY_NIGHT, FOG_WIND, FOG_RADIATION = 97, 98, 6, 150


def sky(w):
    """clear, cloudy, rain, heavy_rain, snow or fog; None when the measurements don't say"""
    if (w["rain"] or 0) > 0:
        if w["temp"] is not None and w["temp"] < SNOW_BELOW:
            return "snow"
        return "heavy_rain" if w["rain"] > HEAVY_RAIN else "rain"
    light, damp, wind = w["radiation"], w["humidity"], w["wind"]
    day = light is not None and light >= DAYLIGHT
    still = damp is not None and wind is not None and wind < FOG_WIND
    if still and light is not None and (FOG_HUMIDITY <= damp and light < FOG_RADIATION if day else damp >= FOG_HUMIDITY_NIGHT):
        return "fog"
    if not day or w["sun"] is None:
        return None
    return "clear" if w["sun"] >= SUNNY else "cloudy"


def number(text):
    try:
        return float(text)
    except (TypeError, ValueError):
        return None


def reading(row, code):
    """One station's line as our own entry"""
    time = dt.datetime.strptime(row["Date"], "%Y%m%d%H%M").replace(tzinfo=dt.timezone.utc).astimezone(ZH)
    values = {name: number(row.get(column)) for name, column in COLUMNS.items()}
    return {"station": code, "name": STATIONS[code], "time": time.isoformat(), **values, "sky": sky(values)}


def parse(text, now):
    rows = csv.DictReader(io.StringIO(text), delimiter=";")
    missing = [c for c in ("Station/Location", "Date", *COLUMNS.values()) if c not in (rows.fieldnames or [])]
    if missing:
        raise ValueError(f"columns missing: {', '.join(missing)}")
    found = {r["Station/Location"]: reading(r, r["Station/Location"]) for r in rows if r["Station/Location"] in STATIONS}
    fresh = {k: r for k, r in found.items() if now - dt.datetime.fromisoformat(r["time"]) < OLDEST and r["temp"] is not None}
    if MAIN not in fresh:
        raise ValueError(f"no fresh measurement from {MAIN}")
    areas = {area: fresh[code] for area, code in CLOSER.items() if code in fresh}
    return {"generated": now.isoformat(timespec="seconds"), "source": "MeteoSwiss", **fresh[MAIN], "areas": areas}


def main():
    answer = subprocess.run(["curl", "-fsS", "--max-time", "20", "-A", "eth-room-finder", URL], capture_output=True, check=True)
    data = parse(answer.stdout.decode("utf-8-sig"), dt.datetime.now(ZH))
    tmp = OUT.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False))
    tmp.replace(OUT)
    print(f"weather: {data['temp']} °C, {data['sky']}, {data['name']} at {data['time'][11:16]}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as e:
        sys.exit(f"weather: {e}")
