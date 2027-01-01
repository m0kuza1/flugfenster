#!/usr/bin/env python3
"""Flugfenster: kleiner Server für die Fluganzeige.

Liefert index.html aus und reicht zwei Abfragen weiter, weil die Quellen
keinen direkten Browser-Abruf (CORS) erlaubt:

  /api/ac?lat=..&lon=..&dist=..   Flugzeuge im Umkreis (adsb.fi, Ersatz adsb.lol, dist in Seemeilen)
  /api/route?cs=THA318            Start- und Zielflughafen (adsbdb.com)
  /api/suche?q=LH400              Flug weltweit finden (Flugnummer, Rufzeichen oder Kennzeichen), &strecke=1 sucht auf der Strecke
  /api/strecke?von=FRA&nach=IAD   Alle Flüge, die gerade auf dieser Strecke unterwegs sind (&mehr=1: auch unbekannte Rufzeichen)
  /api/flug?hex=3c6705            Position eines verfolgten Flugzeugs, egal wo

Für die Echo-Ansicht (/echo/) dazu: Airline-Logos, Ortssuche, Einstellungen,
gespeicherte Kartenbilder sowie Lebenszeichen und Fehler für den Wächter.
Alles Gerätebezogene liegt in FLUGFENSTER_DATEN (sonst app/daten), damit es
Updates übersteht.

Nur Python-Standardbibliothek. Start:  python3 server.py [--port 8765] [--lan]
--lan macht die Seite im WLAN erreichbar (z. B. für den Echo Show).
"""
import argparse
import csv
import gzip
import io
import json
import math
import os
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor, TimeoutError as Wartezeit
from datetime import date
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

import musik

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
EINST_FELDER = {"lat": (-85, 85), "lon": (-180, 180), "alt": (0, 5000), "rad": (1, 80), "blick": (0, 359)}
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


_fi_lock = threading.Lock()
_fi_zuletzt = [0.0]


def get_json(url, timeout=10, versuche=3):
    fi = "opendata.adsb.fi" in url
    for versuch in range(versuche if fi else 1):
        if fi:                              # erlaubt ist 1 Abruf/s, Umkreis und verfolgter Flug teilen sich das
            with _fi_lock:
                time.sleep(max(0, _fi_zuletzt[0] + 1.15 - time.monotonic()))
                _fi_zuletzt[0] = time.monotonic()
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            # Zu schnell gefragt: kurz warten statt gleich die Ersatzquelle zu verbrauchen (500 Abrufe am Tag)
            if not (fi and e.code == 429 and versuch < versuche - 1):
                raise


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
    return {"now": data.get("now"), "ac": schlank(data)}, None


def schlank(data):
    keep = ("hex", "flight", "r", "t", "desc", "ownOp", "year", "alt_baro", "alt_geom", "gs", "track",
            "baro_rate", "geom_rate", "lat", "lon", "seen_pos", "category", "squawk", "true_heading")
    out = []
    for a in data.get("ac") or []:
        if a.get("lat") is None or a.get("lon") is None:
            continue
        out.append({k: a.get(k) for k in keep if a.get(k) is not None})
    return out


# Städte zu Flughäfen, die hexdb nur mit vollem Namen kennt
STADT = dict(p.split(":") for p in (
    "AMS:Amsterdam|RTM:Rotterdam|EIN:Eindhoven|BRU:Brüssel|CRL:Charleroi|LGG:Lüttich|LUX:Luxemburg|DUS:Düsseldorf|NRN:Weeze|CGN:Köln|DTM:Dortmund|"
    "FMO:Münster|PAD:Paderborn|HAJ:Hannover|HAM:Hamburg|BRE:Bremen|BER:Berlin|LEJ:Leipzig|DRS:Dresden|FRA:Frankfurt|HHN:Hahn|STR:Stuttgart|FKB:Karlsruhe|"
    "FDH:Friedrichshafen|FMM:Memmingen|NUE:Nürnberg|MUC:München|SCN:Saarbrücken|GWT:Westerland|LHR:London|LGW:London|STN:London|LTN:London|LCY:London|SEN:London|"
    "BHX:Birmingham|MAN:Manchester|LPL:Liverpool|EMA:East Midlands|LBA:Leeds|NCL:Newcastle|BRS:Bristol|EDI:Edinburgh|GLA:Glasgow|BFS:Belfast|DUB:Dublin|ORK:Cork|"
    "SNN:Shannon|CDG:Paris|ORY:Paris|BVA:Paris|LYS:Lyon|NCE:Nizza|MRS:Marseille|TLS:Toulouse|BOD:Bordeaux|NTE:Nantes|BSL:Basel|ZRH:Zürich|GVA:Genf|VIE:Wien|"
    "SZG:Salzburg|INN:Innsbruck|GRZ:Graz|LNZ:Linz|KLU:Klagenfurt|PRG:Prag|BTS:Bratislava|KSC:Košice|BUD:Budapest|WAW:Warschau|WMI:Warschau|KRK:Krakau|GDN:Danzig|"
    "KTW:Kattowitz|WRO:Breslau|POZ:Posen|CPH:Kopenhagen|BLL:Billund|ARN:Stockholm|NYO:Stockholm|GOT:Göteborg|OSL:Oslo|TRF:Oslo|BGO:Bergen|SVG:Stavanger|HEL:Helsinki|"
    "TLL:Tallinn|RIX:Riga|VNO:Vilnius|KUN:Kaunas|KEF:Reykjavik|MAD:Madrid|BCN:Barcelona|GRO:Girona|VLC:Valencia|ALC:Alicante|AGP:Málaga|SVQ:Sevilla|BIO:Bilbao|"
    "PMI:Palma|IBZ:Ibiza|MAH:Menorca|TFS:Teneriffa|TFN:Teneriffa|LPA:Gran Canaria|FUE:Fuerteventura|ACE:Lanzarote|LIS:Lissabon|OPO:Porto|FAO:Faro|FNC:Funchal|"
    "MXP:Mailand|LIN:Mailand|BGY:Bergamo|TRN:Turin|VCE:Venedig|TSF:Treviso|BLQ:Bologna|PSA:Pisa|FLR:Florenz|FCO:Rom|CIA:Rom|NAP:Neapel|BRI:Bari|BDS:Brindisi|"
    "CTA:Catania|PMO:Palermo|SUF:Lamezia|CAG:Cagliari|OLB:Olbia|MLA:Malta|LJU:Ljubljana|ZAG:Zagreb|SPU:Split|DBV:Dubrovnik|PUY:Pula|ZAD:Zadar|SJJ:Sarajevo|"
    "BEG:Belgrad|PRN:Pristina|SKP:Skopje|TIA:Tirana|SOF:Sofia|VAR:Varna|BOJ:Burgas|OTP:Bukarest|CLJ:Cluj|TSR:Timișoara|IAS:Iași|CRA:Craiova|SBZ:Sibiu|RMO:Chișinău|"
    "ATH:Athen|SKG:Thessaloniki|HER:Heraklion|CHQ:Chania|RHO:Rhodos|KGS:Kos|CFU:Korfu|JTR:Santorin|JMK:Mykonos|LCA:Larnaka|PFO:Paphos|IST:Istanbul|SAW:Istanbul|"
    "AYT:Antalya|ADB:Izmir|ESB:Ankara|DLM:Dalaman|BJV:Bodrum|ASR:Kayseri|ADA:Adana|TLV:Tel Aviv|AMM:Amman|BEY:Beirut|DAM:Damaskus|CAI:Kairo|HRG:Hurghada|"
    "RMF:Marsa Alam|SSH:Sharm el-Sheikh|TUN:Tunis|ALG:Algier|CMN:Casablanca|RAK:Marrakesch|AGA:Agadir|NDR:Nador|TNG:Tanger|DXB:Dubai|DWC:Dubai|AUH:Abu Dhabi|"
    "DOH:Doha|BAH:Bahrain|KWI:Kuwait|RUH:Riad|JED:Dschidda|MCT:Maskat|EBL:Erbil|TBS:Tiflis|EVN:Eriwan|GYD:Baku|DEL:Delhi|BOM:Mumbai|BLR:Bengaluru|BKK:Bangkok|"
    "DMK:Bangkok|HKT:Phuket|SIN:Singapur|KUL:Kuala Lumpur|CGK:Jakarta|DPS:Bali|SGN:Ho-Chi-Minh|HAN:Hanoi|HKG:Hongkong|PVG:Shanghai|PEK:Peking|PKX:Peking|CAN:Guangzhou|"
    "ICN:Seoul|NRT:Tokio|HND:Tokio|KIX:Osaka|TPE:Taipeh|JFK:New York|EWR:New York|LGA:New York|BOS:Boston|IAD:Washington|PHL:Philadelphia|ATL:Atlanta|MIA:Miami|"
    "MCO:Orlando|ORD:Chicago|DTW:Detroit|DFW:Dallas|IAH:Houston|DEN:Denver|LAS:Las Vegas|LAX:Los Angeles|SFO:San Francisco|SEA:Seattle|YYZ:Toronto|YUL:Montreal|"
    "YVR:Vancouver|MEX:Mexiko-Stadt|CUN:Cancún|PUJ:Punta Cana|HAV:Havanna|GRU:São Paulo|GIG:Rio de Janeiro|EZE:Buenos Aires|BOG:Bogotá|JNB:Johannesburg|"
    "CPT:Kapstadt|NBO:Nairobi|ADD:Addis Abeba|LOS:Lagos|MRU:Mauritius|MLE:Malé|SYD:Sydney|MEL:Melbourne").split("|"))
FLUGHAFEN_TTL = 30 * 86400


def flughafen(icao):
    def hole():
        a = get_json(f"https://hexdb.io/api/v1/airport/icao/{icao}", timeout=6)
        name = a.get("airport") or ""
        return {"iata": a.get("iata") or None, "icao": icao, "name": name, "country": a.get("country_code"), "land": a.get("country_code"),
                "city": STADT.get(a.get("iata")) or re.split(r" (?:International|Intl|Regional|Airport|Air Base)", name)[0],
                "lat": a["latitude"], "lon": a["longitude"]}, None
    return cached(("fh2", icao), FLUGHAFEN_TTL, hole)


# Rufkürzel, die adsbdb noch einer früheren Airline zuordnet: Name und Kürzel der heutigen
FIRMA_NEU = {"CXI": ("Corendon Airlines", "XR", "8C")}
# Billigflieger und Fracht fliegen oft, ohne ihr Heimatland zu berühren
OHNE_HEIMAT = set("RYR RUK RYS MAY LDA EZY EJU EZS WZZ WMT WUK WAZ WAS VLG VOE EWG EWE TRA TVF NOZ NSZ NAX IBK TUI TOM BCS DHK DHL DHX ABD FDX UPS TAY ABR SWN MSX QTR GTI CKS CLX NJE VJT CXI".split())


def heimat_merken(routen, icao):
    """Vermerkt je Strecke, ob sie das Heimatland der Airline berührt. Turkish fliegt nicht Lissabon-Madrid, auch wenn eine Quelle es sagt."""
    if len(routen) < 2 or icao[:3] in OHNE_HEIMAT:
        return
    try:
        land = cached(("firma", icao[:3]), FLUGHAFEN_TTL, lambda: (get_json(f"https://api.adsbdb.com/v0/airline/{icao[:3]}")["response"][0], None))["country_iso"]
    except Exception:
        return
    for r in routen:
        # Zwischenstopps zählen mit: Hongkong-Bangkok-Addis Abeba ist auch auf dem ersten Stück ein Ethiopian-Flug
        laender = [r["origin"].get("land"), r["destination"].get("land"), *r.pop("kette", [])]
        if land and all(laender):
            r["heim"] = land in laender


def route_adsbdb(cs):
    try:
        data = get_json(f"https://api.adsbdb.com/v0/callsign/{cs}")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    fr = (data.get("response") or {}).get("flightroute")
    if not isinstance(fr, dict):
        return None

    def apt(x):
        x = x or {}
        return {"iata": x.get("iata_code"), "icao": x.get("icao_code"),
                "city": x.get("municipality"), "name": x.get("name"),
                "country": x.get("country_name"), "land": x.get("country_iso_name"),
                "lat": x.get("latitude"), "lon": x.get("longitude"), "hoehe": round((x.get("elevation") or 0) * .3048)}
    iata, firma = fr.get("callsign_iata"), (fr.get("airline") or {}).get("name")
    if cs[:3] in FIRMA_NEU:
        firma, neu, alt = FIRMA_NEU[cs[:3]]
        iata = re.sub("^" + alt, neu, iata or "") or None
    return {"iata": iata, "icao": fr.get("callsign_icao"), "airline": firma,
            "origin": apt(fr.get("origin")), "destination": apt(fr.get("destination"))}


def route_hexdb(cs):
    try:
        ks = str(get_json(f"https://hexdb.io/api/v1/route/icao/{cs}", timeout=6).get("route") or "").split("-")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return []
        raise
    if len(ks) < 2 or not all(re.fullmatch(r"[A-Z0-9]{4}", k) for k in ks):
        return []
    # Mit Zwischenstopp (A-B-C) kann jedes Teilstück gemeint sein
    hs = [flughafen(k) for k in ks[:5]]
    return [{"origin": a, "destination": b, "kette": [h.get("land") for h in hs]} for a, b in zip(hs, hs[1:])]


def route_vrs(cs):
    """Von Freiwilligen gepflegte Strecken (adsb.lol), kennt auch viele asiatische Airlines."""
    try:
        d = get_json(f"https://vrs-standing-data.adsb.lol/routes/{cs[:2]}/{cs}.json", timeout=6)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return []
        raise
    hs = [{"iata": a.get("iata") or None, "icao": a["icao"], "name": a.get("name") or "", "country": a.get("countryiso2"), "land": a.get("countryiso2"),
           "city": STADT.get(a.get("iata")) or a.get("location") or a.get("name") or "", "lat": a["lat"], "lon": a["lon"], "hoehe": round(a.get("alt_meters") or 0)}
          for a in (d.get("_airports") or [])[:5]]
    return [{"origin": a, "destination": b, "kette": [h.get("land") for h in hs]} for a, b in zip(hs, hs[1:])]


def fetch_route(cs):
    """Drei Quellen fragen. Welche Strecke stimmt, entscheidet die Anzeige nach Ort, Richtung und Höhe (strecke.js)."""
    haupt, mehr, gestoert = None, [], 0
    try:
        haupt = route_adsbdb(cs)
    except Exception:
        gestoert += 1
    icao = (haupt or {}).get("icao") or cs
    if re.match(r"[A-Z]{3}[0-9]", icao):
        with ThreadPoolExecutor(2) as ex:
            for a in [ex.submit(route_hexdb, icao), ex.submit(route_vrs, icao)]:
                try:
                    mehr += a.result()
                except Exception:
                    gestoert += 1
    if gestoert == 3:
        raise RuntimeError("Streckendaten nicht erreichbar")
    if not haupt and not mehr:
        return {"cs": cs, "found": False}, 120 if gestoert else MISS_TTL
    if not haupt:
        haupt = {"iata": None, "icao": icao, "airline": None, **mehr.pop(0)}
        try:
            firma = cached(("firma", icao[:3]), FLUGHAFEN_TTL, lambda: (get_json(f"https://api.adsbdb.com/v0/airline/{icao[:3]}")["response"][0], None))
            haupt.update(airline=firma["name"], iata=(firma.get("iata") or icao[:3]) + icao[3:])
        except Exception:
            pass
    gleich = {(haupt["origin"]["icao"], haupt["destination"]["icao"]): haupt}
    haupt["andere"] = []
    for r in mehr:
        k = (r["origin"]["icao"], r["destination"]["icao"])
        if k not in gleich:
            gleich[k] = r
            haupt["andere"].append(r)
        else:
            gleich[k]["kette"] = gleich[k].get("kette", []) + r["kette"]
    heimat_merken([haupt, *haupt["andere"]], icao)
    return {"cs": cs, "found": True, **haupt}, 600 if gestoert else None


# ---------- Alle Flugzeuge der Welt auf einmal (OpenSky) ----------
# Ein Abruf bringt rund 8.000 Flugzeuge und kostet 4 von 400 Punkten am Tag (ohne Konto, je Internetanschluss).
SKY_URL = "https://opensky-network.org/api/states/all"
_sky_lock = threading.Lock()
_sky = {"geholt": 0.0, "stand": 0, "ac": {}, "pause": 0.0, "rest": 400}


def welt(alter, sparsam=False):
    """Hex zu Zustand, höchstens so viele Sekunden alt. Ohne frische Daten: leer. sparsam lässt Punkte für die Suche übrig."""
    with _sky_lock:
        jetzt = time.time()
        if jetzt - _sky["geholt"] > alter and jetzt > _sky["pause"] and not (sparsam and _sky["rest"] < 100 and jetzt - _sky["geholt"] < 3600):
            try:
                req = urllib.request.Request(SKY_URL, headers={"User-Agent": UA, "Accept": "application/json"})
                with urllib.request.urlopen(req, timeout=9) as r:
                    d = json.loads(r.read())
                    _sky["rest"] = int(r.headers.get("X-Rate-Limit-Remaining") or 400)
                _sky.update(geholt=time.time(), stand=d["time"], ac={x[0]: x for x in d.get("states") or [] if x[1] and x[5] is not None and x[6] is not None})
            except urllib.error.HTTPError as e:
                warten = e.headers.get("X-Rate-Limit-Retry-After-Seconds") or ""
                _sky["pause"] = jetzt + (min(3600, int(warten)) if e.code == 429 and warten.isdigit() else 120)
            except Exception:
                _sky["pause"] = jetzt + 30
        return _sky["ac"] if time.time() - _sky["geholt"] < max(alter, 120) else {}


def sky_nah(hx, la, lo):
    """Ein Flugzeug in seiner Gegend suchen: kostet nur 1 Punkt statt 4 für die ganze Welt."""
    if _sky["rest"] < 60 and time.time() - _sky["geholt"] < 3600 or time.time() < _sky["pause"]:
        return None, None
    try:
        req = urllib.request.Request(f"{SKY_URL}?lamin={la - 2.4:.2f}&lamax={la + 2.4:.2f}&lomin={lo - 2.5:.2f}&lomax={lo + 2.5:.2f}", headers={"User-Agent": UA, "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=8) as r:
            d = json.loads(r.read())
            _sky["rest"] = int(r.headers.get("X-Rate-Limit-Remaining") or 400)
        x = next((x for x in d.get("states") or [] if x[0] == hx and x[5] is not None and x[6] is not None), None)
        return ({**aus_sky(x), "zeit": x[3] or x[4]} if x else None), None
    except Exception:
        return None, None


def aus_sky(x):
    """OpenSky rechnet in Metern, der Rest der App in Fuß und Knoten wie adsb.fi."""
    fuss = lambda m: None if m is None else round(m / .3048)
    a = {"hex": x[0], "flight": (x[1] or "").strip(), "lat": x[6], "lon": x[5], "alt_baro": "ground" if x[8] else fuss(x[7] if x[7] is not None else x[13]),
         "alt_geom": None if x[8] else fuss(x[13]), "gs": None if x[9] is None else round(x[9] * 1.94384, 1), "track": x[10],
         "baro_rate": None if x[11] is None else round(x[11] * 196.85), "seen_pos": max(0, round(_sky["stand"] - (x[3] or x[4]) + time.time() - _sky["geholt"], 1))}
    return {k: v for k, v in a.items() if v is not None}


def mit_typ(a):
    """OpenSky nennt weder Typ noch Kennzeichen."""
    if a.get("t") and a.get("r"):
        return a
    try:
        d = cached(("typ", a["hex"]), 86400, lambda: (get_json(f"https://api.adsbdb.com/v0/aircraft/{a['hex']}", timeout=5)["response"]["aircraft"], None))
        return {**a, "t": a.get("t") or d.get("icao_type") or "", "r": a.get("r") or d.get("registration") or ""}
    except Exception:
        return a


def zusammen(*listen):
    """Dieselbe Maschine aus mehreren Quellen: die frischeste Position zählt, Typ und Kennzeichen aus allen."""
    alle = {}
    for a in (a for l in listen for a in l):
        b = alle.get(a["hex"])
        alle[a["hex"]] = a if not b else {**a, **b} if b.get("seen_pos", 0) <= a.get("seen_pos", 0) else {**b, **a}
    return alle


def rufzeichen_live(cs):
    """Viele Rufzeichen auf einmal, drei Quellen gleichzeitig. Dazu: Hat überhaupt eine geantwortet?"""
    cs, ok = sorted(cs), []

    def reihe(url):
        funde = []
        for i in range(0, len(cs), 80):
            try:
                funde += schlank(get_json(url + quote(",".join(cs[i:i + 80]), safe=","), timeout=6, versuche=1))
                ok.append(1)
            except Exception:
                pass
        return funde

    def sky():
        w, wahl = welt(45), set(cs)
        if w:
            ok.append(1)
        return [aus_sky(x) for x in w.values() if x[1].strip() in wahl]
    ex = ThreadPoolExecutor(3)
    fi, lol, alle = ex.submit(reihe, "https://opendata.adsb.fi/api/v2/callsign/"), ex.submit(reihe, "https://api.adsb.lol/v2/callsign/"), ex.submit(sky)
    listen = [lol.result(), alle.result()]
    try:                                                   # adsb.fi steht oft hinter der Karte an: haben die anderen schon etwas, nicht lange warten
        listen.append(fi.result(timeout=.7 if any(listen) else None))
    except Wartezeit:
        pass
    ex.shutdown(wait=False)
    if not ok:                                             # alle drei zu schnell gefragt oder gestört: einmal in Ruhe
        time.sleep(1.2)
        listen.append(reihe("https://opendata.adsb.fi/api/v2/callsign/"))
    return zusammen(*listen), bool(ok)


def ohne_spruenge(ps):
    """Gestörtes GPS (Schwarzes Meer, Kaukasus, Baltikum) versetzt Flieger um Hunderte Kilometer. Solche Stücke erkennt man am
    unmöglichen Tempo beim Zurückspringen und lässt sie weg, die Karte zeigt dort dann nur die vermutete Linie."""
    def sprung(a, b):
        d = km(a[1], a[2], b[1], b[2])
        return d > 20 and d / max(1, (b[0] - a[0]) / 1000) > .5              # über 1.800 km/h
    teile = [[]]
    for p in ps:
        if teile[-1] and (p[0] - teile[-1][-1][0] > 1080000 or sprung(teile[-1][-1], p)):
            teile.append([])
        teile[-1].append(p)
    while len(teile) > 2:
        kante = [sprung(a[-1], b[0]) for a, b in zip(teile, teile[1:])]
        beide = [i for i in range(1, len(teile) - 1) if kante[i - 1] and kante[i]]
        eine = [i if i else 1 for i, k in enumerate(kante) if k]             # Start und jetzige Position gelten als richtig
        if not beide and not eine:
            break
        teile.pop((beide or eine)[0])
    return [p for t in teile for p in t]


def spur(hx, cs):
    """Der wirklich geflogene Weg seit dem Start: [Zeit in ms, Breite, Länge]. Kostet 4 von 400 Punkten am Tag, darum lange gemerkt."""
    if time.time() < _spur_pause[0]:
        return [], 60
    try:
        req = urllib.request.Request(f"https://opensky-network.org/api/tracks/all?icao24={hx}&time=0", headers={"User-Agent": UA, "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=10) as r:
            d = json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code == 429:
            _spur_pause[0] = time.time() + 900
        return [], 600
    except Exception:
        return [], 60
    if (d.get("callsign") or "").strip() != cs:              # noch der vorige Flug dieser Maschine
        return [], 600
    return ohne_spruenge([[int(p[0] * 1000), p[1], p[2]] for p in d.get("path") or [] if p[0] and p[1] is not None and p[2] is not None]), 1800


_spur_pause = [0.0]


# ---------- Einen Flug weltweit verfolgen ----------
_orte = {}                                                  # Hex zu letzter Position und Zeit


def weltweit(art, wert):
    """art: callsign, reg oder hex. Findet adsb.fi nichts, kennt adsb.lol den Flug manchmal trotzdem."""
    if art == "callsign":                                  # alle Quellen gleichzeitig, auch OpenSky
        ac, ok = rufzeichen_live([wert])
        if not ok:
            raise RuntimeError("Flugdaten nicht erreichbar")
        return [mit_typ(a) for a in ac.values()]
    fi = {"reg": "registration"}.get(art, art)
    geantwortet, funde = False, []
    for url in (f"https://opendata.adsb.fi/api/v2/{fi}/{quote(wert)}", f"https://api.adsb.lol/v2/{art}/{quote(wert)}"):
        try:
            ac = schlank(get_json(url, timeout=7))
        except Exception:
            continue
        geantwortet = True
        funde += ac
        if ac and (art != "hex" or ac[0].get("seen_pos", 0) < 75):
            break
    # OpenSky hat andere Empfänger, gerade in Asien. Beim Verfolgen reicht dafür ein Blick alle fünf Minuten in die Gegend,
    # wo er zuletzt war, sonst alle zehn Minuten auf die ganze Welt.
    w = {}
    if art == "hex" and not any(a.get("seen_pos", 0) < 75 for a in funde):
        la, lo, wann = _orte.get(wert, (0, 0, 0))
        if time.time() - wann < 900:
            x = cached(("kasten", wert), 300, lambda: sky_nah(wert, la, lo))
            if x:
                funde.append({**{k: v for k, v in x.items() if k != "zeit"}, "seen_pos": max(0, round(time.time() - x["zeit"], 1))})
        else:
            w = welt(600, True)
            if wert in w:
                funde.append(aus_sky(w[wert]))
    if funde:
        ac = list(zusammen(funde).values())
        if art == "hex":
            _orte[wert] = (ac[0]["lat"], ac[0]["lon"], time.time() - ac[0].get("seen_pos", 0))
        return [mit_typ(a) for a in ac]
    if not geantwortet and not w:
        raise RuntimeError("Flugdaten nicht erreichbar")
    return []


def km(la1, lo1, la2, lo2):
    p1, p2 = math.radians(la1), math.radians(la2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(a)))


def zwischenpunkt(o, z, f):
    """Punkt auf der kürzesten Strecke, f von 0 (Start) bis 1 (Ziel)."""
    la1, lo1, la2, lo2 = (math.radians(v) for v in (o["lat"], o["lon"], z["lat"], z["lon"]))
    d = km(o["lat"], o["lon"], z["lat"], z["lon"]) / 6371
    if d < 1e-6:
        return o["lat"], o["lon"]
    a, b = math.sin((1 - f) * d) / math.sin(d), math.sin(f * d) / math.sin(d)
    x = a * math.cos(la1) * math.cos(lo1) + b * math.cos(la2) * math.cos(lo2)
    y = a * math.cos(la1) * math.sin(lo1) + b * math.cos(la2) * math.sin(lo2)
    return math.degrees(math.atan2(a * math.sin(la1) + b * math.sin(la2), math.hypot(x, y))), math.degrees(math.atan2(y, x))


def richtung(la1, lo1, la2, lo2):
    p1, p2, dl = math.radians(la1), math.radians(la2), math.radians(lo2 - lo1)
    return math.degrees(math.atan2(math.sin(dl) * math.cos(p2), math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl))) % 360


def passt(r, a):
    """Passt die Strecke zu Ort, Richtung und Höhe? Gleiche Regel wie passung() in echo/strecke.js."""
    o, z = r["origin"], r["destination"]
    if None in (o["lat"], o["lon"], z["lat"], z["lon"]):
        return False
    ganz, weg, rest = km(o["lat"], o["lon"], z["lat"], z["lon"]), km(o["lat"], o["lon"], a["lat"], a["lon"]), km(a["lat"], a["lon"], z["lat"], z["lon"])
    if ganz < 20 or weg + rest - ganz > 40 + .15 * ganz + max(0, ganz - 4000) * .15 + (40 if min(weg, rest) < 80 else 0):
        return False
    h = a.get("alt_geom") if isinstance(a.get("alt_geom"), (int, float)) else a.get("alt_baro")
    h = h * .3048 if isinstance(h, (int, float)) else 0
    ab = abs((a.get("track", 0) - richtung(a["lat"], a["lon"], z["lat"], z["lon"]) + 540) % 360 - 180)
    if h > 3000 and weg > 40 and rest > 120 and ab > 100:
        return False
    return not (h > 6000 and (rest < h / 90 or weg < h / 200))


def route_zu(cs):
    return cached(("rt2", cs), ROUTE_TTL, lambda: fetch_route(cs))


def suche_strecke(kuerzel, route):
    """Viele Airlines funken in Europa nicht die Flugnummer, sondern Kürzel wie DLH9CJ. Dann suchen wir alle
    Flugzeuge der Airline, die gerade auf derselben Strecke unterwegs sind. Dazu: Wurde die ganze Strecke abgesucht?"""
    o, z = route["origin"], route["destination"]
    if None in (o["lat"], o["lon"], z["lat"], z["lon"]):
        return [], False
    ganz, schluss = True, time.monotonic() + 20
    # nur Ziffern hieße: ein anderer Flug, der seine Nummer offen funkt
    gut = lambda cs, a: cs[:3] in kuerzel and not cs[3:].isdigit() and a.get("alt_baro") != "ground" and passt(route, a)
    funde = {x[0]: aus_sky(x) for x in welt(45).values() if x[1][:3] in kuerzel and gut(x[1].strip(), aus_sky(x))}
    n = 0 if _sky["ac"] and time.time() - _sky["geholt"] < 120 else max(1, math.ceil(km(o["lat"], o["lon"], z["lat"], z["lon"]) / 750))
    for i in range(n):
        if time.monotonic() > schluss:
            ganz = False
            break
        la, lo = zwischenpunkt(o, z, (i + .5) / n)
        try:
            ac = cached(("ac", round(la, 3), round(lo, 3), 250), 20, lambda: fetch_aircraft(la, lo, 250))["ac"]
        except Exception:
            ganz = False
            continue
        for a in ac:
            cs = (a.get("flight") or "").strip()
            if gut(cs, a):
                funde[a["hex"]] = a

    def gleiche_strecke(a):
        try:
            r = route_zu(a["flight"].strip())
        except Exception:
            return False
        return r["found"] and any((x["origin"]["icao"], x["destination"]["icao"]) == (o["icao"], z["icao"]) for x in [r, *r["andere"]])
    liste = list(funde.values())
    with ThreadPoolExecutor(4) as ex:
        return list(ex.map(mit_typ, [a for a, ja in zip(liste, ex.map(gleiche_strecke, liste)) if ja][:6])), ganz


def suche_flug(text, strecke=False):
    """Erst nur unter der Nummer selbst suchen (schnell). Mit strecke=True danach auf der ganzen Strecke, das dauert."""
    roh = text.upper().strip()
    q = re.sub(r"[^A-Z0-9]", "", roh)
    nummer = re.fullmatch(r"([A-Z]{2}|[A-Z][0-9]|[0-9][A-Z])0*([1-9][0-9]{0,3})", q)
    if ("-" in roh and not nummer) or re.fullmatch(r"N[1-9][0-9]{0,4}[A-Z]{0,2}", q) and not nummer:
        reg = re.sub(r"[^A-Z0-9-]", "", roh)
        ac = weltweit("reg", reg)
        if not ac:                                         # OpenSky kennt nur den Funkcode der Maschine
            try:
                hx = get_json(f"https://api.adsbdb.com/v0/aircraft/{reg}", timeout=5)["response"]["aircraft"]["mode_s"].lower()
                ac = [mit_typ(aus_sky(x)) for x in [welt(45).get(hx)] if x]
            except Exception:
                pass
        return {"nr": reg, "route": None, "sicher": True, "ac": ac[:1]}, None
    # Auch so, wie die Anzeige es schreibt: KL 35G
    nummer = nummer or re.fullmatch(r"([A-Z]{2}|[A-Z][0-9]|[0-9][A-Z])0*([1-9][0-9]{0,3}[A-Z]{1,2})", q)
    if re.fullmatch(r"[A-Z]{3}[0-9][A-Z0-9]{0,4}", q):
        r = route_zu(q)
        return {"nr": r.get("iata") or q, "route": r if r["found"] else None, "sicher": True, "ac": weltweit("callsign", q)[:1]}, None
    if not nummer:
        raise ValueError("keine Flugnummer")
    nr = nummer[1] + nummer[2]
    r = route_zu(nr)
    try:
        firmen = [a["icao"] for a in get_json(f"https://api.adsbdb.com/v0/airline/{nummer[1]}")["response"] if a.get("icao")]
    except Exception:
        firmen = []
    versuche = [r["icao"]] if r.get("icao") else [f + nummer[2] for f in firmen[:3]]
    antwort = {"nr": nr, "route": r if r["found"] else None}
    if strecke:
        ac, ganz = suche_strecke({r["icao"][:3], *firmen}, r) if r.get("icao") else ([], False)
        return {**antwort, "sicher": False, "ac": ac[:6], "ganz": ganz}, None
    for cs in versuche:
        ac = weltweit("callsign", cs)
        if ac:
            return {**antwort, "sicher": True, "ac": ac[:1]}, None
    # bekannt: Gibt es zu der Nummer überhaupt eine Airline? weiter: Lohnt die Suche auf der Strecke?
    return {**antwort, "sicher": False, "ac": [], "bekannt": bool(versuche), "weiter": bool(r.get("icao"))}, None


# ---------- Alle Flüge einer Strecke ----------
# Offene Liste (VRS, gepflegt von Freiwilligen): welches Rufzeichen fliegt welche Strecke. Rund 5 MB, wird alle zwei Wochen neu geholt
VRS = "https://vrs-standing-data.adsb.lol/"
_vrs_lock = threading.Lock()


def vrs_datei(name):
    pfad = DATEN / "strecken" / name
    with _vrs_lock:
        if pfad.is_file() and time.time() - pfad.stat().st_mtime < 14 * 86400:
            return pfad
        try:
            req = urllib.request.Request(VRS + name, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                roh = r.read()
            gzip.decompress(roh)                           # kaputte Datei gar nicht erst ablegen
            schreibe(pfad, roh)
        except Exception:
            if not pfad.is_file():
                raise
    return pfad


def flughaefen(codes):
    """IATA- oder ICAO-Kürzel zu Flughäfen."""
    funde = {}
    with gzip.open(vrs_datei("airports.csv.gz"), "rt", encoding="utf-8-sig", newline="") as f:
        for a in csv.DictReader(f):
            for c in codes:
                if c in (a["IATA"], a["ICAO"]) and (c not in funde or a["ICAO"] == c):
                    funde[c] = {"iata": a["IATA"] or None, "icao": a["ICAO"], "name": a["Name"], "country": a["CountryISO2"],
                                "city": STADT.get(a["IATA"]) or a["Location"] or a["Name"], "lat": float(a["Latitude"]),
                                "lon": float(a["Longitude"]), "hoehe": round(float(a["AltitudeFeet"] or 0) * .3048)}
    return funde


def rufzeichen(o, z):
    paar, funde = f"{o['icao']}-{z['icao']}".encode(), set()
    with gzip.open(vrs_datei("routes.csv.gz"), "rb") as f:
        for zeile in f:
            if paar in zeile:
                funde.add(zeile.split(b",", 1)[0].decode().strip())
    return funde


def airline(icao):
    try:
        return cached(("firma", icao), FLUGHAFEN_TTL, lambda: (get_json(f"https://api.adsbdb.com/v0/airline/{icao}", timeout=5)["response"][0], None))
    except Exception:
        return {}


def suche_paar(von, nach, mehr=False):
    """Alle Flugzeuge, die gerade von A nach B unterwegs sind. Erst die bekannten Rufzeichen der Strecke (unter einer Sekunde),
    mit mehr=True dazu fremde Rufzeichen derselben Airlines, die zur Strecke passen."""
    ap = cached(("orte", von, nach), 86400, lambda: (flughaefen({von, nach}), None))
    if von not in ap or nach not in ap:
        return {"fehlt": [c for c in (von, nach) if c not in ap], "ac": []}, 3600
    o, z = ap[von], ap[nach]
    bekannt = cached(("paar", o["icao"], z["icao"]), 86400, lambda: (rufzeichen(o, z), None))
    if not bekannt:
        return {"von": o, "nach": z, "ac": [], "ganz": True, "bekannt": 0}, 3600
    strecke = {"origin": o, "destination": z}
    alle, ok = cached(("live", o["icao"], z["icao"]), 20, lambda: (rufzeichen_live(bekannt), None))
    funde = {}
    for h, a in alle.items():
        # am Start zählt mit, am Ziel ist er schon da
        if km(o["lat"], o["lon"], a["lat"], a["lon"]) < 8 if a.get("alt_baro") == "ground" else passt(strecke, a):
            funde[h] = a
    ziel = lambda a: km(a["lat"], a["lon"], z["lat"], z["lon"])
    fremd = []
    if mehr:
        firmen = {c[:3] for c in bekannt}
        for x in welt(60).values():
            cs = x[1].strip()
            if cs[:3] in firmen and len(cs) > 3 and cs not in bekannt and not x[8] and x[0] not in funde and passt(strecke, aus_sky(x)):
                fremd.append(aus_sky(x))
        fremd = sorted(fremd, key=ziel)[:24]

    def mit_route(a):
        cs, r = a["flight"].strip(), {"found": False}
        if a["hex"] not in funde:
            try:
                r = route_zu(cs)
            except Exception:
                return None
            if not (r["found"] and any((x["origin"]["icao"], x["destination"]["icao"]) == (o["icao"], z["icao"]) for x in [r, *r["andere"]])):
                return None
        firma = {} if r.get("iata") else airline(cs[:3])
        return {**mit_typ(a), "route": {"found": True, "iata": r.get("iata") or firma.get("iata") and firma["iata"] + cs[3:], "icao": cs, "airline": r.get("airline") or firma.get("name"), "origin": o, "destination": z, "andere": []}}
    with ThreadPoolExecutor(6) as ex:
        ac = [a for a in ex.map(mit_route, sorted(funde.values(), key=ziel)[:20] + fremd) if a]
    return {"von": o, "nach": z, "ac": sorted(ac, key=ziel)[:20], "ganz": ok, "bekannt": len(bekannt)}, None if ok else 5


def sauberer_flug(f):
    """Der verfolgte Flug übersteht einen Neustart. Nur bekannte Felder, begrenzte Länge."""
    if f is None:
        return None
    if not isinstance(f, dict) or not re.fullmatch(r"[0-9a-f~]{6,7}", str(f.get("hex"))) or len(json.dumps(f)) > 4000:
        raise ValueError("Flug ungültig")
    return {k: f[k] for k in ("hex", "nr", "cs", "reg", "typ", "desc", "route", "letzte") if k in f}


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
    if neu.get("ansicht") in ("karte", "gross"):
        e["ansicht"] = neu["ansicht"]
    if "ort" in neu:
        e["ort"] = str(neu["ort"])[:80]
    if "flug" in neu:
        e["flug"] = sauberer_flug(neu["flug"])
    if "fluege" in neu:                                     # alle verfolgten Flüge; "flug" bleibt für ältere Fassungen
        if not isinstance(neu["fluege"], list) or len(neu["fluege"]) > 8:
            raise ValueError("Flugliste ungültig")
        e["fluege"] = [x for x in map(sauberer_flug, neu["fluege"]) if x]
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
        self.send_header("Content-Type", "image/jpeg" if bild.startswith(b"\xff\xd8") else "image/png")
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
                if not roh.startswith((b"\x89PNG", b"\xff\xd8")):        # Endung bleibt .png, der Inhalt sagt, was es ist
                    raise ValueError("kein Bild")
                blick = lambda n: re.findall(r"_g\d+|_s\d+", n)
                ort = karte.name.split("_")[0], blick(karte.name)          # Karten alter Standorte, Blickrichtungen und Fassungen wegräumen
                if karte.parent.is_dir():
                    for alt in karte.parent.glob("*.png"):
                        if (alt.name.split("_")[0], blick(alt.name)) != ort:
                            alt.unlink()
                schreibe(karte, roh)
                return self.send_json(200, {"ok": True})
            j = json.loads(roh.decode("utf-8") or "{}")
            if u.path == "/api/einstellungen":
                return self.send_json(200, speichere_einstellungen(j))
            if u.path == "/api/musik":
                return self.send_json(200, musik.tu(j.get("tun")))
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
                return self.send_json(200, cached(("rt2", cs), ROUTE_TTL, lambda: fetch_route(cs)))
            if u.path == "/api/suche":
                text = q.get("q", "").strip()[:20]
                strecke = q.get("strecke") == "1"
                return self.send_json(200, cached(("suche", text.upper(), strecke), 15, lambda: suche_flug(text, strecke)))
            if u.path == "/api/strecke":
                von, nach = (re.sub(r"[^A-Z]", "", q.get(k, "").upper()) for k in ("von", "nach"))
                if not all(re.fullmatch(r"[A-Z]{3,4}", c) for c in (von, nach)) or von == nach:
                    return self.send_json(400, {"error": "zwei Flughäfen angeben"})
                mehr = q.get("mehr") == "1"
                return self.send_json(200, cached(("strecke", von, nach, mehr), 20, lambda: suche_paar(von, nach, mehr)))
            if u.path == "/api/flug":
                hx = q.get("hex", "").lower()
                if not re.fullmatch(r"[0-9a-f~]{6,7}", hx):
                    return self.send_json(400, {"error": "ICAO-Code fehlt"})
                return self.send_json(200, cached(("flug", hx), 8, lambda: ({"ac": weltweit("hex", hx)[:1]}, None)))
            if u.path == "/api/spur":
                hx, cs = q.get("hex", "").lower(), q.get("cs", "").upper()
                if not re.fullmatch(r"[0-9a-f]{6}", hx) or not re.fullmatch(r"[A-Z0-9]{2,8}", cs):
                    return self.send_json(400, {"error": "ICAO-Code und Rufzeichen angeben"})
                return self.send_json(200, {"punkte": cached(("spur", hx, cs), 1800, lambda: spur(hx, cs))})
            if u.path == "/api/musik/bild":
                bild = musik.bild()
                return self.send_png(bild) if bild else self.send_json(404, {"error": "kein Cover"})
            if u.path == "/api/musik":
                return self.send_json(200, cached(("musik",), 1, lambda: (musik.stand(), None)))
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
    ThreadingHTTPServer.request_queue_size = 128             # sonst kappt Python ab 5 wartenden Verbindungen, und fehlt ein Skript, bleibt die Anzeige leer
    srv = ThreadingHTTPServer((host, a.port), Handler)
    print(f"Flugfenster läuft auf http://{'<IP-dieses-Geräts>' if a.lan else '127.0.0.1'}:{a.port}", flush=True)
    musik.starte()
    srv.serve_forever()


if __name__ == "__main__":
    main()
