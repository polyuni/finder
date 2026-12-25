"""python3 scripts/test_outdoor.py: velo parking and fountains (scripts/fetch_outdoor.py)."""
import contextlib
import datetime as dt
import io
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_outdoor as fo  # noqa: E402

HOUSES = fo.buildings()
assert (47.37642, 8.547995) in HOUSES and (47.413218, 8.537491) in HOUSES, "HG, Octavo"
HG = [8.54800, 47.37642]  # GeoJSON: longitude first
FAR = [8.50000, 47.36000]
M = .00001  # about a metre


def refused(run, *words):
    try:
        run()
    except (ValueError, KeyError, TypeError, AttributeError) as e:
        assert all(w in str(e) for w in words), e
        return
    raise AssertionError(f"accepted, not refused: {words}")


# Swiss coordinates: the main building in both
lat, lon = fo.wgs84(2683763, 1247553)
assert fo.metres((lat, lon), (47.3745, 8.5475)) < 300, (lat, lon)
a, b = fo.wgs84(2600000, 1200000)
assert abs(a - 46.951083) < 1e-5 and abs(b - 7.438637) < 1e-5  # the old observatory in Bern, the origin


# ---- The city's velo parking ----
def geo(*features):
    return json.dumps({"type": "FeatureCollection", "features": [
        {"type": "Feature", "geometry": g if isinstance(g, dict) or g is None else {"type": "Point", "coordinates": g}, "properties": p} for g, p in features]})


def spot(kind, at=HG, **more):
    return at, {"objectid": 1, "typ": kind, "anzahl": 12, "gebuehrenpflicht": "nein", **more}


p = fo.read_parking(geo(spot("Velo"), spot("Motorrad", [8.5481, 47.3764]), spot("Beides", [8.5482, 47.3764], anzahl="40", gebuehrenpflicht="ja"),
                        spot("Velo", FAR)), HOUSES)
assert p == [{"pos": [47.37642, 8.548], "n": 12, "fee": False}, {"pos": [47.3764, 8.5482], "n": 40, "fee": True, "moto": True}], p

# missing or odd fields: the place stays, what isn't known is left out. No position, or one far outside Zurich: gone
p = fo.read_parking(geo(spot("Velo", anzahl=None, gebuehrenpflicht=""), spot("Velo", [8.5481, 47.3764], anzahl=0), spot("Velo", None), spot("Velo", [7.4, 46.9]),
                        spot("Velo", []), spot(None, [8.5483, 47.3764]), *[spot("Velo", [8.549, 47.3764])] * 9), HOUSES)
assert p == [{"pos": [47.37642, 8.548]}, {"pos": [47.3764, 8.5481], "fee": False}, {"pos": [47.3764, 8.549], "n": 12, "fee": False}], p

# in Swiss coordinates, and an area instead of a point: its middle
x, y = 2683720, 1247850
square = {"type": "Polygon", "coordinates": [[[x, y], [x + 4, y], [x + 4, y + 4], [x, y + 4]]]}
p = fo.read_parking(geo((square, {"art": "Veloabstellplatz", "kapazitaet": 8, "ueberdacht": "ja"})), HOUSES)
assert p[0]["n"] == 8 and p[0]["roof"] is True and fo.near(p[0]["pos"], HOUSES), p

# no type at all, no features, another shape
refused(lambda: fo.read_parking(geo((HG, {"objectid": 1, "anzahl": 3})), HOUSES), "motorbikes")
refused(lambda: fo.read_parking('{"features": []}', HOUSES), "no features")
refused(lambda: fo.read_parking("<html>", HOUSES))
refused(lambda: fo.read_parking("[]", HOUSES), "no features")

# ---- Fountains: drinking water only where the data says so ----
f = fo.read_fountains(geo((HG, {"bezeichnung": "Polybrunnen", "wasserart": "Trinkwasser"}), ([8.5481, 47.3764], {"bezeichnung": "Teich", "wasserart": "kein Trinkwasser"}),
                          ([8.5482, 47.3764], {"bezeichnung": None, "wasserart": "Quellwasser"}), (FAR, {"wasserart": "Trinkwasser"}),
                          ([8.5483, 47.3764], {"brunnenart_txt": "privater Brunnen"})), HOUSES)
assert f == [{"pos": [47.37642, 8.548], "water": True, "name": "Polybrunnen"}, {"pos": [47.3764, 8.5481], "name": "Teich"}, {"pos": [47.3764, 8.5482]}], f

# ---- OpenStreetMap: only what the city doesn't have ----
def osm(*elements, **more):
    return json.dumps({"elements": list(elements), **more})


CITY = [{"pos": [47.37642, 8.548]}]
near_city = {"type": "node", "lat": 47.37642 + 20 * M, "lon": 8.548, "tags": {"capacity": "10"}}
new = {"type": "way", "center": {"lat": 47.37642 + 60 * M, "lon": 8.548}, "tags": {"capacity": "30", "covered": "yes", "fee": "no"}}
odd = {"type": "node", "lat": 47.37642 + 90 * M, "lon": 8.548, "tags": {"capacity": "many"}}
private = {**odd, "lat": 47.3775, "tags": {"access": "private"}}
o = fo.read_osm(osm(near_city, new, new, odd, private, {"type": "node", "lat": 47.36, "lon": 8.5}, {"type": "relation"}), HOUSES, CITY)
assert o == [{"pos": [47.37702, 8.548], "n": 30, "roof": True, "fee": False, "osm": True}, {"pos": [47.37732, 8.548], "osm": True}], o
refused(lambda: fo.read_osm(osm(remark="runtime error: Query timed out"), HOUSES, CITY), "timed out")
refused(lambda: fo.read_osm("{}", HOUSES, CITY))
query = fo.overpass_query(HOUSES)
assert query.count("(") == query.count(")") and "bicycle_parking" in query


# ---- Fountains in OpenStreetMap: what can be drunk only where it says so, private ones and doubles left out ----
def fountain(metres_north, at=HG[1], **tags):
    return {"type": "node", "lat": at + metres_north * M, "lon": 8.548, "tags": tags}


def waters(*elements, city=()):
    return [(p.get("water"), p.get("name")) for p in fo.read_osm_fountains(osm(*elements), HOUSES, list(city))]


F, D, TAP = {"amenity": "fountain"}, {"amenity": "drinking_water"}, {"man_made": "water_tap"}
assert waters(fountain(0, **D)) == waters(fountain(0, **F, drinking_water="yes")) == waters(fountain(0, **TAP, drinking_water="yes")) == [(True, None)]
assert waters(fountain(0, **F, drinking_water="no")) == waters(fountain(0, **D, drinking_water="no")) == [(False, None)]
for says in ({}, {"drinking_water": "conditional"}, {"drinking_water": "unknown"}, {"drinking_water": "Yes?"}, {"drinking_water:legal": "yes"}, {"fountain": "splash_pad"}):
    assert waters(fountain(0, **F, **says)) == [(None, None)], says
assert waters(fountain(0, **TAP), fountain(50, **TAP, drinking_water="no")) == []  # a tap for watering the garden is no fountain
assert waters(fountain(0, **D, access="private"), fountain(50, **F, access="no"), fountain(0, at=47.36, **D)) == [] == waters()
f = fo.read_osm_fountains(osm({"type": "way", "center": {"lat": HG[1], "lon": HG[0]}, "tags": {**F, "name": " Polybrunnen "}}), HOUSES, [])
assert f == [{"pos": [47.37642, 8.548], "name": "Polybrunnen", "osm": True}], f
# twice in the data: the same point, or a basin and its tap. The one that says more counts, with the name of the other
assert waters(fountain(0, **F, name="Lion"), fountain(0, **F, name="Lion")) == [(None, "Lion")]
assert waters(fountain(0, **F, name="Lion"), fountain(6, **D)) == waters(fountain(6, **D), fountain(0, **F, name="Lion")) == [(True, "Lion")]
assert waters(fountain(0, **F, drinking_water="no"), fountain(4, **F)) == [(False, None)]
assert waters(fountain(0, **F, drinking_water="no"), fountain(4, **D)) == [(False, None), (True, None)]  # these can't be the same
assert len(waters(fountain(0, **D), fountain(15, **D))) == 2  # two that are close
# the city's come first, only what it doesn't have is added
assert waters(fountain(20, **D), fountain(60, **F), city=CITY) == [(None, None)]
refused(lambda: fo.read_osm_fountains(osm(remark="runtime error: Query timed out"), HOUSES, []), "timed out")
query = fo.fountain_query(HOUSES)
assert query.count("(") == query.count(")") and all(x in query for x in ("drinking_water|fountain", '"man_made"="water_tap"', "[bbox:47.3"))


# ---- A source that doesn't answer keeps its last list ----
def down(*_):
    raise ValueError("no answer")


city_list, osm_list, city_water, osm_water = [{"pos": [1, 1]}], [{"pos": [2, 2], "osm": True}], [{"pos": [3, 3]}], [{"pos": [6, 6], "water": False, "osm": True}]
fountains = city_water + osm_water
good = {"parking": lambda: city_list, "osm": lambda parking: osm_list, "fountains": lambda: city_water, "osmFountains": lambda city: osm_water}
first, problems = fo.update({}, good, "2026-12-01")
assert not problems and first["parking"] == city_list + osm_list and first["fountains"] == fountains and first["generated"] == "2026-12-01"
second, problems = fo.update(first, {**good, "parking": down, "fountains": down}, "2026-12-08")
assert len(problems) == 2 and second["parking"] == first["parking"] and second["fountains"] == fountains
assert second["src"] == {"parking": "2026-12-01", "osm": "2026-12-08", "fountains": "2026-12-01", "osmFountains": "2026-12-08"} and second["tried"] == "2026-12-08"
assert second["generated"] == "2026-12-01"
# as now: the city doesn't answer, OpenStreetMap does. Then the other way round: the city's list comes, OpenStreetMap's old one stays without doubles
now, problems = fo.update({}, {**good, "parking": down, "fountains": down}, "2026-12-08")
assert len(problems) == 2 and now["fountains"] == osm_water and now["src"]["fountains"] is None
later, problems = fo.update(now, {**good, "osm": down, "osmFountains": down, "parking": lambda: [{"pos": [2, 2]}], "fountains": lambda: [{"pos": [6, 6], "water": True}]}, "2026-12-15")
assert later["fountains"] == [{"pos": [6, 6], "water": True}] and later["parking"] == [{"pos": [2, 2]}], later
# never read at all: null, not an empty list, so that the site can say "not available"
none, problems = fo.update({}, dict.fromkeys(good, down), "2026-12-01")
assert len(problems) == 4 and none["parking"] is None and none["fountains"] is None and none["generated"] is None

# ---- Read on a PC: what was read last counts, and the sources are asked once a week at most ----
pc = {"v": 1, "src": {"parking": "2026-12-05", "osm": "2026-12-05", "fountains": None}, "parking": [{"pos": [4, 4]}, {"pos": [5, 5], "osm": True}]}
mix = fo.newest(second, pc)
assert mix["parking"] == [{"pos": [4, 4]}, {"pos": [2, 2], "osm": True}] and mix["fountains"] == fountains, mix  # the city's from the PC, the rest later
assert mix["src"] == {"parking": "2026-12-05", "osm": "2026-12-08", "fountains": "2026-12-01", "osmFountains": "2026-12-08"}
assert fo.newest({}, pc)["parking"] == pc["parking"] and fo.newest({}, pc)["fountains"] is None and fo.newest({}, {})["parking"] is None
asked = []


def silent(*_):
    asked.append(1)
    raise ValueError("no answer")


with tempfile.TemporaryDirectory() as folder:
    out, kept, day = Path(folder) / "data" / "outdoor.json", Path(folder) / "kept.json", dt.date(2026, 12, 1)
    run = lambda n, **s: fo.main(day + dt.timedelta(days=n), out, kept, {**dict.fromkeys(good, silent), **s})  # noqa: E731
    assert len(run(0)) == 4 and len(asked) == 4 and json.loads(out.read_text())["parking"] is None  # nothing yet, but it was tried
    assert run(0) == [] and len(asked) == 4  # not again on the same day
    # OpenStreetMap was never read: only it is tried again, once a day, and the city after its week
    assert len(run(1)) == 2 and len(asked) == 6 and run(1) == [] and len(asked) == 6
    assert len(run(6)) == 2 and len(asked) == 8 and json.loads(out.read_text())["tried"] == "2026-12-01"
    asked.clear()
    kept.write_text(json.dumps(pc))
    assert run(6) == [] and not asked and json.loads(out.read_text())["parking"] == pc["parking"]  # a PC's list is there at once
    before = out.stat().st_mtime_ns
    assert run(6) == [] and out.stat().st_mtime_ns == before  # nothing new, nothing written
    assert len(run(7)) == 4 and len(asked) == 4 and json.loads(out.read_text())["parking"] == pc["parking"]
    assert run(14, parking=lambda: city_list) and json.loads(out.read_text())["parking"] == [*city_list, pc["parking"][1]]  # GitHub got through
    kept.write_text("<html>")
    assert len(run(15)) == 1 and '{"v":1,' in out.read_text()  # only the fountains of OpenStreetMap were still never read

# the file of now, from before the fountains of OpenStreetMap: they are asked with the next update, not a week after the last one, and then once a week
with tempfile.TemporaryDirectory() as folder:
    out, day = Path(folder) / "outdoor.json", dt.date(2026, 12, 23)
    was = {"v": 1, "generated": "2026-12-23", "tried": "2026-12-23", "src": {"parking": None, "osm": "2026-12-23", "fountains": None}, "parking": osm_list, "fountains": None}
    for answers, want in ((good, fountains), ({**good, "fountains": silent}, osm_water), (dict.fromkeys(good, silent), None)):
        out.write_text(json.dumps(was)); asked.clear()
        fo.main(day, out, Path(folder) / "none.json", answers)
        now = json.loads(out.read_text())
        assert now["fountains"] == want and [p for p in now["parking"] if p.get("osm")] == osm_list, now  # what fails keeps its list
        asked.clear()
        problems = fo.main(day + dt.timedelta(days=1), out, Path(folder) / "none.json", dict.fromkeys(good, silent))
        assert len(problems) == len(asked) == (0 if want else 1), (want, problems)  # only the fountains, and only while they were never read
        if want is None:  # it answers two days later: then they are there, and nobody is asked again before the week is over
            assert fo.main(day + dt.timedelta(days=2), out, Path(folder) / "none.json", {**dict.fromkeys(good, silent), "osmFountains": lambda city: osm_water}) == []
            want = osm_water
            assert json.loads(out.read_text())["fountains"] == want
        asked.clear()
        assert fo.main(day + dt.timedelta(days=6), out, Path(folder) / "none.json", dict.fromkeys(good, silent)) == [] and not asked
        assert len(fo.main(day + dt.timedelta(days=7), out, Path(folder) / "none.json", dict.fromkeys(good, silent))) == 4 and json.loads(out.read_text())["fountains"] == want

# the command for a PC, with answers as above: what it writes is what the update then uses
with tempfile.TemporaryDirectory() as folder:
    fo.KEPT, real = Path(folder) / "outdoor.json", fo.curl
    fo.curl = lambda url, *more: geo(spot("Velo", name="Veloparkplatz")) if "Zweirad" in url else geo((HG, {"wasserart": "Trinkwasser"})) if "Brunnen" in url else osm(fountain(80, **D)) if "water_tap" in more[-1] else osm(new)
    with contextlib.redirect_stdout(io.StringIO()) as said:
        fo.look(keep=False)
        assert not fo.KEPT.exists()
        fo.look(keep=True)
    fo.curl = real
    written = fo.load(fo.KEPT)
    assert len(written["parking"]) == 2 and written["fountains"] == [{"pos": [47.37642, 8.548], "water": True}, {"pos": [47.37722, 8.548], "water": True, "osm": True}], written
    assert "parking, read" in said.getvalue() and "osmFountains, read" in said.getvalue() and "Zentrum 1, Hönggerberg 0" in said.getvalue() and "git add scripts/outdoor.json" in said.getvalue()
print("outdoor ok")
