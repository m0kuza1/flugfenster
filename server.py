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
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

ROOT = Path(__file__).resolve().parent
UA = "flugfenster/0.1 (privates Hobbyprojekt)"
DATEN = Path(os.environ.get("FLUGFENSTER_DATEN") or ROOT / "daten")
VERSION = os.environ.get("FLUGFENSTER_VERSION", "entwicklung")
# adsb.fi: 1 Abruf/s, privat und mit Quellenangabe. adsb.lol: 500 Abrufe am Tag, deshalb nur Ersatz.
AC_QUELLEN = ("https://opendata.adsb.fi/api/v3/lat/{lat:.4f}/lon/{lon:.4f}/dist/{dist}",
              "https://api.adsb.lol/v2/lat/{lat:.4f}/lon/{lon:.4f}/dist/{dist}")
LOGO_QUELLEN = ("https://raw.githubusercontent.com/Jxck-S/airline-logos/main/flightaware_logos/{}.png",
                "https://raw.githubusercontent.com/Jxck-S/airline-logos/main/radarbox_logos/{}.png")
EINST_FELDER = {"lat": (-85, 85), "lon": (-180, 180), "alt": (0, 5000), "rad": (5, 80)}
PULS = {"zeit": 0, "version": None}
AC_TTL = 4          # Sekunden: gleiche Umkreisabfrage nicht öfter weiterreichen
ROUTE_TTL = 6 * 3600
MISS_TTL = 1800     # unbekannte Rufzeichen nicht ständig neu fragen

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
    keep = ("hex", "flight", "r", "t", "alt_baro", "alt_geom", "gs", "track",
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


def suche_ort(q, ganz=False):
    if ganz:                                                    # Enter: gründlich, Photon nur als Ersatz
        try:
            out = suche_nominatim(q)
        except Exception:
            out = suche_photon(q)
    else:
        out = suche_photon(q)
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
    srv = ThreadingHTTPServer((host, a.port), Handler)
    print(f"Flugfenster läuft auf http://{'<IP-dieses-Geräts>' if a.lan else '127.0.0.1'}:{a.port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
