#!/usr/bin/env python3
"""Flugfenster: kleiner Server für die Fluganzeige.

Liefert index.html aus und reicht zwei Abfragen weiter, weil adsb.lol
keinen direkten Browser-Abruf (CORS) erlaubt:

  /api/ac?lat=..&lon=..&dist=..   Flugzeuge im Umkreis (adsb.lol, dist in Seemeilen, max 250)
  /api/route?cs=THA318            Start- und Zielflughafen (adsbdb.com)

Nur Python-Standardbibliothek. Start:  python3 server.py [--port 8765] [--lan]
--lan macht die Seite im WLAN erreichbar (z. B. für den Echo Show).
"""
import argparse
import json
import re
import threading
import time
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
UA = "flugfenster/0.1 (privates Hobbyprojekt)"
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
    url = f"https://api.adsb.lol/v2/lat/{lat:.4f}/lon/{lon:.4f}/dist/{dist}"
    data = get_json(url)
    keep = ("hex", "flight", "r", "t", "alt_baro", "alt_geom", "gs", "track",
            "baro_rate", "geom_rate", "lat", "lon", "seen_pos", "category", "squawk")
    out = []
    for a in data.get("ac", []):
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


def fetch_photo(reg):
    """Foto genau dieses Flugzeugs über die Kennung (airport-data.com, kleines Vorschaubild)."""
    try:
        data = get_json(f"https://airport-data.com/api/ac_thumb.json?r={reg}&n=1")
    except Exception:
        return {"reg": reg, "found": False}, MISS_TTL
    items = data.get("data") or []
    if not items:
        return {"reg": reg, "found": False}, MISS_TTL
    it = items[0]
    return {"reg": reg, "found": True, "url": it.get("image"), "link": it.get("link"),
            "photographer": it.get("photographer"), "source": "airport-data.com"}, None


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

    def do_GET(self):
        u = urlparse(self.path)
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
            if u.path == "/api/photo":
                reg = re.sub(r"[^A-Z0-9-]", "", q.get("reg", "").upper())[:10]
                if len(reg) < 3:
                    return self.send_json(400, {"error": "Kennung fehlt"})
                return self.send_json(200, cached(("ph", reg), 24 * 3600, lambda: fetch_photo(reg)))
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
