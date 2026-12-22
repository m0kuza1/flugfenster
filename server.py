#!/usr/bin/env python3
"""Flugfenster: kleiner Server für die Fluganzeige.

Liefert index.html aus und reicht zwei Abfragen weiter, weil die Quellen
keinen direkten Browser-Abruf (CORS) erlaubt:

  /api/ac?lat=..&lon=..&dist=..   Flugzeuge im Umkreis (adsb.fi, Ersatz adsb.lol, dist in Seemeilen)
  /api/route?cs=THA318            Start- und Zielflughafen (adsbdb.com)

Für die Echo-Ansicht (/echo/) dazu: Airline-Logos, Ortssuche, Einstellungen,
gespeicherte Kartenbilder sowie Lebenszeichen und Fehler für den Wächter.
Alles Gerätebezogene liegt in FLUGFENSTER_DATEN (sonst app/daten), damit es
Updates übersteht.

Nur Python-Standardbibliothek. Start:  python3 server.py [--port 8765] [--lan]
--lan macht die Seite im WLAN erreichbar (z. B. für den Echo Show).
"""
import argparse
import csv
import io
import json
import os
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request
import zipfile
from datetime import date
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

ROOT = Path(__file__).resolve().parent
UA = "flugfenster/0.2 (privates Hobbyprojekt)"
DATEN = Path(os.environ.get("FLUGFENSTER_DATEN") or ROOT / "daten")
VERSION = os.environ.get("FLUGFENSTER_VERSION", "entwicklung")
# adsb.fi: 1 Abruf/s, privat und mit Quellenangabe. adsb.lol: 500 Abrufe am Tag, deshalb nur Ersatz.
AC_QUELLEN = ("https://opendata.adsb.fi/api/v3/lat/{lat:.4f}/lon/{lon:.4f}/dist/{dist}",
              "https://api.adsb.lol/v2/lat/{lat:.4f}/lon/{lon:.4f}/dist/{dist}")
LOGO_QUELLEN = ("https://raw.githubusercontent.com/Jxck-S/airline-logos/main/flightaware_logos/{}.png",
                "https://raw.githubusercontent.com/Jxck-S/airline-logos/main/radarbox_logos/{}.png")
OPENSKY_DB_URL = "https://s3.opensky-network.org/data-samples/metadata/aircraftDatabase.zip"
EINST_FELDER = {"lat": (-85, 85), "lon": (-180, 180), "alt": (0, 5000), "rad": (3, 80)}
PULS = {"zeit": 0, "version": None}
AC_TTL = 1.5        # Sekunden: frische Live-Daten im 2-Sekunden-Takt, sicher im 1/s-Limit
ROUTE_TTL = 6 * 3600
MISS_TTL = 1800     # unbekannte Rufzeichen nicht ständig neu fragen
FLUGZEUG_TTL = 6 * 3600

_cache = {}
_lock = threading.Lock()


def cached(key, ttl, fetch):
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < hit[2]:
            return hit[1]
    value, keep = fetch()
    with _lock:
        _cache[key] = (now, value, keep if keep is not None else ttl)
    return value


def get_json(url, timeout=10):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_aircraft(lat, lon, dist):
    data, fehler = None, None
    for q in AC_QUELLEN:
        try:
            data = get_json(q.format(lat=lat, lon=lon, dist=dist), timeout=7)
            break
        except Exception as e:
            fehler = e
    if data is None:
        raise fehler
    keep = ("hex", "flight", "r", "t", "desc", "ownOp", "year", "alt_baro", "alt_geom", "gs", "track",
            "baro_rate", "geom_rate", "lat", "lon", "seen_pos", "category", "squawk")
    out = []
    for a in data.get("ac") or []:
        if a.get("lat") is None or a.get("lon") is None:
            continue
        out.append({k: a.get(k) for k in keep if a.get(k) is not None})
    return {"now": data.get("now"), "ac": out}, None


def fetch_route(cs):
    try:
        data = get_json(f"https://api.adsbdb.com/v0/callsign/{cs}")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return {"cs": cs, "found": False}, MISS_TTL
        raise
    fr = (data.get("response") or {}).get("flightroute")
    if not isinstance(fr, dict):
        return {"cs": cs, "found": False}, MISS_TTL

    def apt(x):
        x = x or {}
        return {"iata": x.get("iata_code"), "icao": x.get("icao_code"),
                "city": x.get("municipality"), "name": x.get("name"),
                "country": x.get("country_name"),
                "lat": x.get("latitude"), "lon": x.get("longitude")}

    al = fr.get("airline") or {}
    return {"cs": cs, "found": True,
            "iata": fr.get("callsign_iata"),
            "airline": al.get("name"),
            "origin": apt(fr.get("origin")),
            "destination": apt(fr.get("destination"))}, None


def schreibe(pfad, inhalt):
    """Erst daneben schreiben, dann tauschen: ein Stromausfall lässt keine halbe Datei zurück."""
    pfad.parent.mkdir(parents=True, exist_ok=True)
    tmp = pfad.with_name(f"{pfad.name}.{threading.get_ident()}.neu")
    tmp.write_bytes(inhalt)
    os.replace(tmp, pfad)


def lies_einstellungen():
    try:
        return json.loads((DATEN / "einstellungen.json").read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def speichere_einstellungen(neu):
    e = lies_einstellungen()
    for k, (lo, hi) in EINST_FELDER.items():
        if k in neu:
            v = float(neu[k])
            if not lo <= v <= hi:
                raise ValueError(f"{k} außerhalb des erlaubten Bereichs")
            e[k] = v
    if neu.get("modus") in ("auto", "hell", "dunkel"):
        e["modus"] = neu["modus"]
    if "ort" in neu:
        e["ort"] = str(neu["ort"])[:80]
    schreibe(DATEN / "einstellungen.json", json.dumps(e, ensure_ascii=False).encode("utf-8"))
    return e


def hole_logo(icao):
    pfad, fehlt = DATEN / "logos" / f"{icao}.png", DATEN / "logos" / f"{icao}.fehlt"
    if pfad.is_file():
        return pfad.read_bytes()
    if fehlt.is_file() and time.time() - fehlt.stat().st_mtime < 7 * 86400:
        return None
    for q in LOGO_QUELLEN:
        try:
            req = urllib.request.Request(q.format(icao), headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=8) as r:
                bild = r.read(400000)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                continue
            return None
        except Exception:
            return None                                 # Netz weg: später nochmal versuchen
        if bild.startswith(b"\x89PNG"):
            schreibe(pfad, bild)
            return bild
    schreibe(fehlt, b"")
    return None


# Ortssuche: Photon beim Tippen. Nominatim (OpenStreetMap) erst auf Enter, höchstens 1 Abruf/s, laut deren Regeln.
_photon_weg = [0.0]
_nomi = {"zuletzt": 0.0, "lock": threading.Lock()}


def _eintrag(name, *rest, lat, lon):
    teile = []
    for t in (name, *rest):
        if t and t not in teile:
            teile.append(t)
    return {"name": ", ".join(teile[:3]), "lat": float(lat), "lon": float(lon)}


def suche_photon(q):
    if time.time() - _photon_weg[0] < 600:                 # gerade gestört: nicht bei jedem Tastendruck warten
        raise TimeoutError("Photon gestört")
    try:
        data = get_json(f"https://photon.komoot.io/api/?lang=de&limit=5&q={quote(q)}", timeout=3)
    except Exception:
        _photon_weg[0] = time.time()
        raise
    out = []
    for f in data.get("features", []):
        p, (lon, lat) = f["properties"], f["geometry"]["coordinates"]
        strasse = " ".join(x for x in (p.get("street"), p.get("housenumber")) if x)
        out.append(_eintrag(p.get("name") or strasse, strasse, p.get("city"), p.get("country"), lat=lat, lon=lon))
    return out


def suche_nominatim(q):
    with _nomi["lock"]:
        warte = 1.1 - (time.time() - _nomi["zuletzt"])
        if warte > 0:
            time.sleep(warte)
        _nomi["zuletzt"] = time.time()
    data = get_json("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=1&accept-language=de&q="
                    + quote(q), timeout=8)
    out = []
    for x in data:
        a = x.get("address", {})
        ort = a.get("city") or a.get("town") or a.get("village") or a.get("municipality") or a.get("county")
        strasse = " ".join(t for t in (a.get("road"), a.get("house_number")) if t)
        out.append(_eintrag(x.get("name") or strasse or ort, strasse, ort, a.get("country"), lat=x["lat"], lon=x["lon"]))
    return out


_acdb_lock = threading.Lock()
_acdb_busy = False


def _acdb_path():
    return DATEN / "flugzeuge.sqlite"


def _build_acdb():
    global _acdb_busy
    try:
        pfad = _acdb_path()
        if pfad.is_file() and time.time() - pfad.stat().st_mtime < 90 * 86400:
            return
        pfad.parent.mkdir(parents=True, exist_ok=True)
        tmp_zip = pfad.with_name("opensky.zip.tmp")
        tmp_db = pfad.with_name("flugzeuge.sqlite.tmp")
        req = urllib.request.Request(OPENSKY_DB_URL, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=90) as r, tmp_zip.open("wb") as f:
            while True:
                chunk = r.read(1 << 18)
                if not chunk:
                    break
                f.write(chunk)
        if tmp_db.exists():
            tmp_db.unlink()
        con = sqlite3.connect(str(tmp_db))
        con.execute("PRAGMA synchronous=OFF")
        con.execute("PRAGMA journal_mode=OFF")
        con.execute(
            "CREATE TABLE ac (hex TEXT PRIMARY KEY, reg TEXT, hersteller TEXT, modell TEXT, "
            "typ TEXT, seriennr TEXT, betreiber TEXT, besitzer TEXT, baujahr TEXT, "
            "erstflug TEXT, triebwerke TEXT, kategorie TEXT)"
        )
        rows = []
        with zipfile.ZipFile(tmp_zip) as zf:
            csv_name = next((n for n in zf.namelist() if n.endswith(".csv")), None)
            if csv_name:
                with zf.open(csv_name) as raw:
                    reader = csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8", errors="replace"))
                    for row in reader:
                        hx = (row.get("icao24") or "").strip().lower()
                        if len(hx) != 6:
                            continue
                        built = (row.get("built") or "").strip()
                        first = (row.get("firstflightdate") or "").strip()
                        model = (row.get("model") or "").strip()
                        mfr = (row.get("manufacturername") or "").strip()
                        if not (built or first or model or mfr):
                            continue
                        rows.append((
                            hx,
                            (row.get("registration") or "").strip(),
                            mfr,
                            model,
                            (row.get("typecode") or "").strip(),
                            (row.get("serialnumber") or "").strip(),
                            (row.get("operator") or "").strip(),
                            (row.get("owner") or "").strip(),
                            built,
                            first,
                            (row.get("engines") or "").strip(),
                            (row.get("categoryDescription") or "").strip(),
                        ))
                        if len(rows) >= 5000:
                            con.executemany("INSERT OR REPLACE INTO ac VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", rows)
                            rows.clear()
        if rows:
            con.executemany("INSERT OR REPLACE INTO ac VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", rows)
        con.commit()
        con.close()
        tmp_zip.unlink(missing_ok=True)
        os.replace(tmp_db, pfad)
    except Exception:
        pass
    finally:
        with _acdb_lock:
            _acdb_busy = False


def ensure_acdb_bg():
    global _acdb_busy
    pfad = _acdb_path()
    if pfad.is_file() and time.time() - pfad.stat().st_mtime < 90 * 86400:
        return
    with _acdb_lock:
        if _acdb_busy:
            return
        _acdb_busy = True
    threading.Thread(target=_build_acdb, daemon=True).start()


def lookup_acdb(hx):
    pfad = _acdb_path()
    if not pfad.is_file():
        ensure_acdb_bg()
        return {}
    try:
        con = sqlite3.connect(f"file:{pfad}?mode=ro", uri=True, timeout=2)
        cur = con.execute(
            "SELECT reg, hersteller, modell, typ, seriennr, betreiber, besitzer, baujahr, erstflug, triebwerke, kategorie "
            "FROM ac WHERE hex = ?",
            (hx.lower(),),
        )
        row = cur.fetchone()
        con.close()
        if not row:
            return {}
        keys = ("reg", "hersteller", "modell", "typ", "seriennr", "betreiber", "besitzer", "baujahr", "erstflug", "triebwerke", "kategorie")
        return {k: v for k, v in zip(keys, row) if v}
    except Exception:
        return {}


def _alter_aus_datum(datum):
    if not datum:
        return None, None
    m = re.match(r"^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?", str(datum).strip())
    if not m:
        return None, None
    jahr = int(m.group(1))
    heute = date.today()
    if not (1930 <= jahr <= heute.year):
        return None, None
    monat = int(m.group(2)) if m.group(2) else 6
    tag = int(m.group(3)) if m.group(3) else 15
    try:
        d = date(jahr, max(1, min(12, monat)), max(1, min(28, tag)))
        jahre = round((heute - d).days / 365.25, 1)
    except ValueError:
        jahre = float(heute.year - jahr)
    return jahr, max(0.0, jahre)


def fetch_flugzeug(hx, reg=""):
    hx = re.sub(r"[^0-9a-f]", "", hx.lower())[:6]
    if len(hx) != 6:
        raise ValueError("ungültiger ICAO-Code")
    info = {"hex": hx.upper()}
    db = lookup_acdb(hx)
    info.update(db)

    # Live-Metadaten (Hersteller, Modell, Betreiber, Land, Fallback-Foto) über adsbdb.com
    try:
        ad = get_json(f"https://api.adsbdb.com/v0/aircraft/{hx}", timeout=6)
        ac = (ad.get("response") or {}).get("aircraft")
        if isinstance(ac, dict):
            if ac.get("manufacturer") and not info.get("hersteller"):
                info["hersteller"] = ac["manufacturer"]
            if ac.get("type"):
                info["modell_detail"] = ac["type"]
                if not info.get("modell"):
                    info["modell"] = ac["type"]
            if ac.get("icao_type") and not info.get("typ"):
                info["typ"] = ac["icao_type"]
            if ac.get("registration") and not info.get("reg"):
                info["reg"] = ac["registration"]
            if ac.get("registered_owner") and not info.get("betreiber"):
                info["betreiber"] = ac["registered_owner"]
            if ac.get("registered_owner_country_name"):
                info["land"] = ac["registered_owner_country_name"]
            if ac.get("url_photo"):
                info["foto_fallback"] = ac["url_photo"]
    except Exception:
        pass

    # Echtes Foto genau dieser Maschine über planespotters.net
    try:
        ps = get_json(f"https://api.planespotters.net/pub/photos/hex/{hx}", timeout=6)
        fotos = ps.get("photos") or []
        if not fotos and (reg or info.get("reg")):
            r_clean = re.sub(r"[^A-Za-z0-9-]", "", reg or info.get("reg", ""))[:12]
            if r_clean:
                ps = get_json(f"https://api.planespotters.net/pub/photos/reg/{quote(r_clean)}", timeout=6)
                fotos = ps.get("photos") or []
        if fotos:
            f0 = fotos[0]
            thumb = (f0.get("thumbnail_large") or f0.get("thumbnail") or {}).get("src")
            if thumb:
                info["foto"] = thumb
                info["fotograf"] = f0.get("photographer") or ""
    except Exception:
        pass

    if not info.get("foto") and info.get("foto_fallback"):
        info["foto"] = info["foto_fallback"]
    info.pop("foto_fallback", None)

    jahr, alter = _alter_aus_datum(info.get("baujahr") or info.get("erstflug"))
    if jahr:
        info["baujahr_zahl"] = jahr
        info["alter_jahre"] = alter
    info["db_bereit"] = _acdb_path().is_file()
    return info, None


def fetch_autoort():
    quellen = (
        ("https://ipapi.co/json/", lambda d: (d["latitude"], d["longitude"], d.get("city") or d.get("region") or "")),
        ("https://ipwho.is/", lambda d: (d["latitude"], d["longitude"], d.get("city") or d.get("region") or "") if d.get("success", True) else (_ for _ in ()).throw(ValueError("ipwho"))),
    )
    last = None
    for url, parse in quellen:
        try:
            d = get_json(url, timeout=6)
            lat, lon, stadt = parse(d)
            return {"lat": float(lat), "lon": float(lon), "ort": str(stadt or "Mein Standort")[:80], "genauigkeit": "stadt"}, None
        except Exception as e:
            last = e
    raise last or RuntimeError("Ortung fehlgeschlagen")


def suche_ort(q, ganz=False):
    out = []
    if ganz:                                                    # Enter / Suchen-Knopf: gründlich (Nominatim + Photon-Ersatz)
        try:
            out = suche_nominatim(q)
        except Exception:
            out = []
        if not out:
            try:
                out = suche_photon(q)
            except Exception:
                out = []
    else:
        try:
            out = suche_photon(q)
        except Exception:
            out = []
        if not out:
            try:
                out = suche_nominatim(q)
            except Exception:
                out = []
    einmal, namen = [], set()
    for o in out:
        if o["name"] not in namen:
            namen.add(o["name"])
            einmal.append(o)
    return einmal[:5], None


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, fmt, *args):
        if "/api/" not in (str(args[0]) if args else ""):
            super().log_message(fmt, *args)

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        if not any(b"cache-control" in h.lower() for h in getattr(self, "_headers_buffer", [])):
            # Nie zwischenspeichern: Nach einem Zurückrollen ist die gute Datei ÄLTER als die kaputte,
            # der Browser würde sonst die kaputte behalten.
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_png(self, bild, cache="no-cache"):
        self.send_response(200)
        self.send_header("Content-Type", "image/png")
        self.send_header("Cache-Control", cache)
        self.send_header("Content-Length", str(len(bild)))
        self.end_headers()
        self.wfile.write(bild)

    def karte_pfad(self, pfad):
        m = re.fullmatch(r"/api/karte/([a-z0-9_.-]{5,60})", pfad)
        return DATEN / "karten" / f"{m.group(1)}.png" if m else None

    def do_POST(self):
        u = urlparse(self.path)
        # Eigener Kopf: fremde Webseiten können so nicht heimlich auf das Gerät schreiben
        if self.headers.get("X-Flugfenster") != "1":
            return self.send_json(403, {"error": "nicht erlaubt"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > 16_000_000:
                return self.send_json(413, {"error": "zu groß"})
            roh = self.rfile.read(n)
            karte = self.karte_pfad(u.path)
            if karte:
                if not roh.startswith(b"\x89PNG"):
                    raise ValueError("kein PNG")
                ort = karte.name.split("_")[0]          # Karten alter Standorte wegräumen
                if karte.parent.is_dir():
                    for alt in karte.parent.glob("*.png"):
                        if alt.name.split("_")[0] != ort:
                            alt.unlink()
                schreibe(karte, roh)
                return self.send_json(200, {"ok": True})
            j = json.loads(roh.decode("utf-8") or "{}")
            if u.path == "/api/einstellungen":
                return self.send_json(200, speichere_einstellungen(j))
            if u.path == "/api/puls":
                PULS.update(zeit=time.time(), version=str(j.get("version"))[:60])
                return self.send_json(200, {"ok": True})
            if u.path == "/api/fehler":
                log = DATEN / "fehler.log"
                DATEN.mkdir(parents=True, exist_ok=True)
                if log.is_file() and log.stat().st_size > 200_000:
                    os.replace(log, DATEN / "fehler.alt.log")
                with log.open("a", encoding="utf-8") as f:
                    f.write(json.dumps({"zeit": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "version": VERSION,
                                        "text": str(j.get("text"))[:600]}, ensure_ascii=False) + "\n")
                return self.send_json(200, {"ok": True})
        except (KeyError, ValueError, TypeError) as e:
            return self.send_json(400, {"error": str(e)})
        return self.send_json(404, {"error": "unbekannt"})

    def do_GET(self):
        u = urlparse(self.path)
        if re.match(r"/+(\.|daten)", u.path):
            return self.send_json(404, {"error": "unbekannt"})
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            if u.path == "/api/ac":
                lat = float(q["lat"]); lon = float(q["lon"])
                dist = max(1, min(250, int(float(q.get("dist", 30)))))
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    raise ValueError("Koordinaten ungültig")
                # auf ~100 m runden, damit der Zwischenspeicher greift
                key = ("ac", round(lat, 3), round(lon, 3), dist)
                return self.send_json(200, cached(key, AC_TTL, lambda: fetch_aircraft(lat, lon, dist)))
            if u.path == "/api/route":
                cs = re.sub(r"[^A-Z0-9]", "", q.get("cs", "").upper())[:8]
                if len(cs) < 3:
                    return self.send_json(400, {"error": "Rufzeichen fehlt"})
                return self.send_json(200, cached(("rt", cs), ROUTE_TTL, lambda: fetch_route(cs)))
            if u.path == "/api/status":
                return self.send_json(200, {"version": VERSION, "puls": PULS})
            if u.path == "/api/einstellungen":
                return self.send_json(200, lies_einstellungen())
            if u.path == "/api/ort":
                text, ganz = q.get("q", "").strip()[:100], q.get("ganz") == "1"
                return self.send_json(200, cached(("ort", text, ganz), 3600, lambda: suche_ort(text, ganz)) if len(text) > 1 else [])
            if u.path == "/api/autoort":
                return self.send_json(200, cached(("autoort",), 300, fetch_autoort))
            if u.path == "/api/flugzeug":
                hx = re.sub(r"[^0-9a-f]", "", q.get("hex", "").lower())[:6]
                reg = q.get("reg", "").strip()[:12]
                if len(hx) != 6:
                    return self.send_json(400, {"error": "ICAO-Code fehlt"})
                return self.send_json(200, cached(("fz", hx), FLUGZEUG_TTL, lambda: fetch_flugzeug(hx, reg)))
            if u.path == "/api/logo":
                icao = q.get("icao", "").upper()
                bild = hole_logo(icao) if re.fullmatch(r"[A-Z]{3}", icao) else None
                return self.send_png(bild, "max-age=604800") if bild else self.send_json(404, {"error": "kein Logo"})
            karte = self.karte_pfad(u.path)
            if karte:
                return self.send_png(karte.read_bytes()) if karte.is_file() else self.send_json(404, {"error": "noch keine Karte"})
        except (KeyError, ValueError) as e:
            return self.send_json(400, {"error": str(e)})
        except Exception as e:  # Netz/Quelle gestört
            return self.send_json(502, {"error": f"Quelle nicht erreichbar: {e.__class__.__name__}"})
        if u.path == "/":
            self.path = "/index.html"
        return super().do_GET()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--lan", action="store_true", help="im WLAN erreichbar machen")
    a = p.parse_args()
    host = "0.0.0.0" if a.lan else "127.0.0.1"
    threading.Timer(12.0, ensure_acdb_bg).start()
    srv = ThreadingHTTPServer((host, a.port), Handler)
    print(f"Flugfenster läuft auf http://{'<IP-dieses-Geräts>' if a.lan else '127.0.0.1'}:{a.port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
