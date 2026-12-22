"""python3 scripts/test_weather.py: MeteoSwiss' measurements (scripts/fetch_weather.py)."""
import datetime as dt
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_weather as fw  # noqa: E402

HEAD = "Station/Location;Date;tre200s0;rre150z0;sre000z0;gre000z0;ure200s0;tde200s0;dkl010z0;fu3010z0;fu3010z1;prestas0"
now = dt.datetime(2026, 12, 14, 12, 8, tzinfo=fw.ZH)


def csv(*rows):
    return "\r\n".join([HEAD, *rows, ""])


SMA = "SMA;202612141100;6.10;0.20;0.00;45.00;91.00;4.70;240.00;11.20;22.00;956.00"
d = fw.parse(csv("TAE;202612141100;1;0;0;0;1;1;1;1;1;-", SMA), now)
assert (d["source"], d["station"], d["time"]) == ("MeteoSwiss", "SMA", "2026-12-14T12:00:00+01:00"), d
assert [d[k] for k in fw.COLUMNS] == [6.1, .2, 0, 45, 91, 11.2] and d["sky"] == "rain", d
assert d["areas"] == {}

# the closer station for Hönggerberg, only if it is listed
d = fw.parse(csv(SMA, "REH;202612141100;0.40;0.30;-;30.00;98.00;4;1;3.00;5;-"), now)
assert d["areas"]["Hönggerberg"]["sky"] == "snow" and d["station"] == "SMA"
# nothing measured is null, never 0
assert d["areas"]["Hönggerberg"]["sun"] is None

# another shape, no station, no temperature or an old measurement: an error, so that the old file stays
for bad in ("<html>", csv(), csv(SMA.replace("6.10", "-")), csv(SMA.replace("1412", "1408").replace("202612141100", "202612140800")), csv(SMA).replace("fu3010z0", "fkl010z0")):
    try:
        fw.parse(bad, now)
    except ValueError:
        continue
    raise AssertionError(f"accepted: {bad[:60]}")


def sky(temp=8, rain=0, sun=0, radiation=200, humidity=70, wind=10):
    return fw.sky(dict(temp=temp, rain=rain, sun=sun, radiation=radiation, humidity=humidity, wind=wind))


assert sky(sun=10) == "clear" and sky() == "cloudy"
assert sky(rain=.1) == "rain" and sky(rain=1.5) == "rain" and sky(rain=1.6) == "heavy_rain"
assert sky(rain=.1, temp=.9) == "snow" and sky(rain=3, temp=1) == "heavy_rain"
assert sky(humidity=97, wind=5, radiation=60) == "fog" and sky(humidity=97, wind=6, radiation=60) == "cloudy"
assert sky(humidity=97, wind=5, radiation=400, sun=9) == "clear"  # wet, but bright
assert sky(humidity=98, wind=2, radiation=0) == "fog" and sky(humidity=97, wind=2, radiation=0) is None
assert sky(radiation=0) is None and sky(radiation=None) is None and sky(sun=None) is None  # nobody can tell
assert sky(rain=None, sun=10) == "clear"
print("weather ok")
