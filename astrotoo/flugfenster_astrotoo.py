#!/usr/bin/env python3
"""Flugfenster fürs Divoom Astrotoo.

Holt alle paar Sekunden die Flugzeuge in der Nähe (adsb.lol, Route über adsbdb),
malt das wichtigste als Karte mit 480 × 480 Pixeln und tauscht damit den
Hintergrund einer eigenen Uhr „Flugfenster“ auf dem Astrotoo aus.

Wiederherstellbar: Es wird nur EINE neue Uhr angelegt (Divoom vergibt die
Nummer ab 60001). Vorhandene Uhren, Alben und Fotos werden nie geändert oder
gelöscht. Zurück zur alten Anzeige: in der Divoom-App eine andere Uhr wählen.

Start:
  python flugfenster_astrotoo.py --nur-bild          # nur Bild malen (vorschau.jpg)
  python flugfenster_astrotoo.py --ip 192.168.1.111  # dauerhaft aufs Gerät
"""
import argparse
import hashlib
import io
import json
import math
import sys
import time
import urllib.request
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from server import fetch_aircraft, fetch_route  # noqa: E402  (gleiche Quellen wie die App)

STATE = HERE / "zustand.json"
DEFAULTS = {"lat": 13.7466, "lon": 100.5347, "alt": 30, "rad": 30}
FT, KN, HEAR_DB = 0.3048, 0.514444, 52
W = 480
SS = 2                      # doppelt so groß malen, dann verkleinern: glatte Kanten
CLOCK_NAME = "Flugfenster"
# Platz oben rechts, dort zeichnet das Gerät selbst die Uhrzeit
TIME_BOX = (320, 22, 140, 44)

AIR = {"THA": "#8E3AA8", "AIQ": "#E31837", "AXM": "#E31837", "TVJ": "#E8112D", "VJC": "#E8112D", "BKP": "#1673C9",
       "TLM": "#E2231A", "NOK": "#F5B700", "KMI": "#2F5FB3", "AIC": "#D7261E", "IGO": "#3949AB", "QTR": "#7A1238",
       "UAE": "#D71921", "SIA": "#E0A100", "CPA": "#00796B", "ANA": "#1E5BB8", "JAL": "#C8102E", "KAL": "#2C7BE5",
       "ETD": "#B8862B", "MAS": "#1B4FA0", "HVN": "#1C7CB8", "CSN": "#1565C0", "CES": "#283593", "CCA": "#C8102E",
       "DLH": "#2B3A67", "BAW": "#1F5FAF", "AFR": "#1D3F8F", "KLM": "#00A1DE", "THY": "#C70A0C", "EVA": "#0B7A4B",
       "CAL": "#D81B7F", "GIA": "#0094D3", "PAL": "#1E4FBF", "FDX": "#6A3DB8", "UPS": "#8B5E34", "BOX": "#2D5DA8",
       "ETH": "#1B8A3A", "SVA": "#0E7A45", "FIN": "#2A3C8F", "SWR": "#E2001A", "ALK": "#7B2C6E", "BBC": "#0A7A3C",
       "UAL": "#1F5FAF", "DAL": "#C8102E", "AAL": "#7A8B99", "CXA": "#1666B0", "CSH": "#C8102E", "HKE": "#7E2A8C",
       "CRK": "#2C6FB7", "APJ": "#D6006F", "JJP": "#E3006C", "TGW": "#F5B700", "SJX": "#B4975A", "VIR": "#C8102E",
       "OMA": "#8B6B3A", "GFA": "#B8862B", "KAC": "#1C6CB0", "RJA": "#B8862B", "ELY": "#1C4E9C"}
DIRS8 = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"]
AMBER, GREY, DIM, WHITE = (255, 197, 61), (142, 142, 147), (99, 99, 102), (255, 255, 255)

# ---------- Schrift ----------
_FONT_FILES = ["/System/Library/Fonts/SFNS.ttf",                     # Mac: SF Pro
               "/usr/share/fonts/truetype/inter/InterVariable.ttf",  # Raspberry Pi (fonts-inter)
               "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
_fcache = {}


def font(size, weight="Regular"):
    key = (size, weight)
    if key in _fcache:
        return _fcache[key]
    f = None
    for path in _FONT_FILES:
        try:
            f = ImageFont.truetype(path, size * SS)
            try:
                f.set_variation_by_name(weight)
            except Exception:
                pass
            break
        except OSError:
            continue
    _fcache[key] = f or ImageFont.load_default()
    return _fcache[key]


# ---------- Geometrie (wie in index.html) ----------
def dist_bear(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl, dp = math.radians(lon2 - lon1), p2 - p1
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    d = 2 * 6371000 * math.asin(math.sqrt(min(1, a)))
    b = math.degrees(math.atan2(math.sin(dl) * math.cos(p2),
                                math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)))
    return d, (b + 360) % 360


def state_of(a, S):
    alt = a.get("alt_geom") if isinstance(a.get("alt_geom"), (int, float)) else a.get("alt_baro")
    h = alt * FT if isinstance(alt, (int, float)) else 0.0
    vs = (a.get("geom_rate") or a.get("baro_rate") or 0) * FT / 60
    d, b = dist_bear(S["lat"], S["lon"], a["lat"], a["lon"])
    slant = math.hypot(d, h - S["alt"]) / 1000
    cat = a.get("category") or ""
    db = 74 + (7 if vs > 2.5 and h < 3500 else 0) + (3 if cat in ("A4", "A5") else 0) \
        - 20 * math.log10(max(0.15, slant)) - 2 * slant
    return {"h": h, "vs": vs, "d": d, "b": b, "db": db, "audible": db >= HEAR_DB and alt != "ground",
            "gs": (a.get("gs") or 0) * KN, "lat": a["lat"], "lon": a["lon"]}


def pick(aircraft, S):
    """Lautestes hörbares Flugzeug, sonst das nächste im Umkreis."""
    best = None
    for a in aircraft:
        if a.get("alt_baro") == "ground":
            continue
        st = state_of(a, S)
        if st["d"] > S["rad"] * 1000:
            continue
        score = (1, st["db"]) if st["audible"] else (0, -st["d"])
        if best is None or score > best[0]:
            best = (score, a, st)
    return (best[1], best[2]) if best else (None, None)


# ---------- Texte ----------
def de0(x):
    return f"{x:,.0f}".replace(",", ".")


def km_text(d):
    km = d / 1000
    return (f"{km:.1f}".replace(".", ",") if km < 10 else de0(km)) + " km"


def flight_label(a, rt):
    iata = rt.get("iata") if rt and rt.get("iata") and any(c.isalpha() for c in rt["iata"]) else None
    code = iata or (a.get("flight") or "").strip() or a.get("r") or a["hex"].upper()
    i = 0
    while i < len(code) and not code[i].isdigit():
        i += 1
    if 2 <= i <= 3 and i < len(code):
        return code[:i] + " " + code[i:]
    return code


def eta_text(st, rt):
    ph = "up" if st["vs"] > 2.5 else "down" if st["vs"] < -2.5 else "level"
    if not rt or rt["origin"].get("lat") is None or rt["destination"].get("lat") is None:
        return {"up": "Im Steigflug", "down": "Im Sinkflug", "level": "Im Reiseflug"}[ph], None
    o, de = rt["origin"], rt["destination"]
    to_go = dist_bear(st["lat"], st["lon"], de["lat"], de["lon"])[0]
    flown = dist_bear(o["lat"], o["lon"], st["lat"], st["lon"])[0]
    prog = max(0.0, min(1.0, flown / max(1, flown + to_go)))
    if st["h"] < 2500 and ph == "up":
        return ("Gerade gestartet" if flown < 80000 else "Startet nach Zwischenstopp"), prog
    if st["h"] < 2500 and ph == "down":
        return ("Landet gleich" if to_go < 60000 else "Zwischenlandung"), prog
    mins = to_go / 235 / 60 + 15 if to_go > 300000 else (to_go / st["gs"] / 60 * 1.08 if st["gs"] > 30 else None)
    if mins is None:
        return f"noch {km_text(to_go)}", prog
    m = round(mins)
    if m <= 2:
        return "Landet gleich", prog
    if m < 60:
        return f"Landet in {m} Min", prog
    at = (datetime.now() + timedelta(minutes=mins)).strftime("%H:%M")
    return f"Landet in {m // 60} Std {m % 60} Min · {at} hier", prog


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# ---------- Malen ----------
def plane_icon(d, cx, cy, size, angle_deg, fill):
    """Flugzeug von oben, Nase zeigt nach angle_deg (0 = oben)."""
    pts = [(0, -10.5), (1.6, -7), (1.6, -2.4), (10, 2.6), (10, 4.8), (1.6, 2.4), (1.2, 7.2), (4.2, 9.4),
           (4.2, 10.8), (0, 9.8), (-4.2, 10.8), (-4.2, 9.4), (-1.2, 7.2), (-1.6, 2.4), (-10, 4.8), (-10, 2.6),
           (-1.6, -2.4), (-1.6, -7)]
    a = math.radians(angle_deg)
    k = size / 21 * SS
    out = [(cx * SS + (x * math.cos(a) - y * math.sin(a)) * k, cy * SS + (x * math.sin(a) + y * math.cos(a)) * k)
           for x, y in pts]
    d.polygon(out, fill=fill)


def text(d, xy, s, f, fill, anchor="la"):
    d.text((xy[0] * SS, xy[1] * SS), s, font=f, fill=fill, anchor=anchor)


def fit(s, size, weight, maxw):
    while size > 12 and font(size, weight).getlength(s) > maxw * SS:
        size -= 2
    return font(size, weight)


def render(a, st, rt, count):
    img = Image.new("RGB", (W * SS, W * SS), (0, 0, 0))
    d = ImageDraw.Draw(img)
    if a is None:
        text(d, (32, 40), "FLUGFENSTER", font(18, "Semibold"), GREY)
        text(d, (32, 190), "Gerade ruhig", font(46, "Bold"), WHITE)
        text(d, (32, 246), f"{count} Flugzeuge im Umkreis" if count else "Kein Flugzeug im Umkreis",
             font(22), GREY)
        return img.resize((W, W), Image.LANCZOS)

    col = hex_rgb(AIR.get((a.get("flight") or "")[:3].upper(), "#5A5F6B"))
    # Airline-Farbe als weicher Schein oben links
    glow = Image.new("RGB", img.size, (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-260 * SS, -300 * SS, 420 * SS, 300 * SS), fill=tuple(int(c * 0.55) for c in col))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(110 * SS)), 1.0)
    d = ImageDraw.Draw(img)

    # Kopf: hörbar oder nur in der Nähe
    if st["audible"]:
        d.ellipse((32 * SS, 34 * SS, 44 * SS, 46 * SS), fill=AMBER)
        text(d, (54, 40), "ZU HÖREN", font(18, "Bold"), AMBER, "lm")
    else:
        text(d, (32, 40), "IN DER NÄHE", font(18, "Semibold"), GREY, "lm")

    label = flight_label(a, rt)
    airline = (rt or {}).get("airline") or ""
    text(d, (32, 70), label, fit(label, 64, "Bold", 416), WHITE)
    sub = " · ".join(x for x in (airline, a.get("t") or "") if x)
    if sub:
        text(d, (32, 146), sub, fit(sub, 22, "Medium", 416), (225, 225, 230))

    # Route mit Fortschritt
    eta, prog = eta_text(st, rt)
    y = 196
    if rt:
        o, de = rt["origin"], rt["destination"]
        oc, dc = o.get("iata") or o.get("icao") or "?", de.get("iata") or de.get("icao") or "?"
        text(d, (32, y), oc, font(52, "Bold"), WHITE)
        text(d, (448, y), dc, font(52, "Bold"), WHITE, "ra")
        text(d, (32, y + 62), (o.get("city") or "")[:18], font(18), GREY)
        text(d, (448, y + 62), (de.get("city") or "")[:18], font(18), GREY, "ra")
        fc = font(52, "Bold")
        x0 = 32 + fc.getlength(oc) / SS + 26
        x1 = 448 - fc.getlength(dc) / SS - 26
        ly = y + 30
        p = prog if prog is not None else 0.5
        xm = x0 + (x1 - x0) * p
        x1 = int(x1)
        d.line((x0 * SS, ly * SS, xm * SS, ly * SS), fill=WHITE, width=3 * SS)
        for xx in range(int(xm) + 8, x1, 10):
            d.line((xx * SS, ly * SS, min(xx + 4, x1) * SS, ly * SS), fill=DIM, width=3 * SS)
        plane_icon(d, xm, ly, 26, 90, WHITE)
    else:
        text(d, (32, y + 10), "Route unbekannt", font(30, "Semibold"), GREY)
    text(d, (32, y + 98), eta, fit(eta, 24, "Semibold", 416), AMBER if st["audible"] else WHITE)

    # Fakten unten
    d.line((32 * SS, 362 * SS, 448 * SS, 362 * SS), fill=(44, 44, 46), width=SS)
    facts = [("HÖHE", f"{de0(round(st['h'] / 10) * 10)} m"),
             ("ENTFERNUNG", km_text(st["d"])),
             ("RICHTUNG", DIRS8[round(st["b"] / 45) % 8])]
    for i, (k, v) in enumerate(facts):
        x = 32 + i * 146
        text(d, (x, 380), k, font(14, "Semibold"), GREY)
        text(d, (x, 402), v, fit(v, 26, "Semibold", 136), WHITE)
    return img.resize((W, W), Image.LANCZOS)


def jpeg(img):
    for q in (90, 82, 74):
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=q, optimize=True)
        if buf.tell() < 500000:
            return buf.getvalue()
    return buf.getvalue()


# ---------- Gerät ----------
class Astrotoo:
    def __init__(self, ip):
        self.base = f"http://{ip}:9000"

    def cmd(self, command, **kw):
        body = json.dumps({"Command": command, **kw}).encode()
        req = urllib.request.Request(self.base + "/divoom_api", data=body,
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.loads(r.read().decode("utf-8"))

    def multipart(self, path, meta, filename, data):
        """JSON zuerst, dann die Datei; jeder Teil mit eigener Länge (so verlangt es Divoom)."""
        bnd = "Flugfenster" + uuid.uuid4().hex
        blob = json.dumps(meta, ensure_ascii=False).encode()
        body = (f"--{bnd}\r\nContent-Disposition: form-data; name=\"json\"\r\n"
                f"Content-Type: application/json; charset=utf-8\r\nContent-Length: {len(blob)}\r\n\r\n").encode() \
            + blob + b"\r\n" \
            + (f"--{bnd}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
               f"Content-Type: image/jpeg\r\nContent-Length: {len(data)}\r\n\r\n").encode() \
            + data + f"\r\n--{bnd}--\r\n".encode()
        req = urllib.request.Request(self.base + path, data=body, method="POST",
                                     headers={"Content-Type": f"multipart/form-data; boundary={bnd}",
                                              "Content-Length": str(len(body))})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode("utf-8"))

    def create_clock(self, data):
        meta = {"Command": "Device/CreateLocalClock", "ReturnCode": 0, "ClockName": CLOCK_NAME,
                "DialAssets": "image",
                "ItemList": [{"disp": 4, "font": 28, "x": TIME_BOX[0], "y": TIME_BOX[1], "w": TIME_BOX[2],
                              "h": TIME_BOX[3], "size": 34, "alig": 1, "color_1": "#FFFFFF",
                              "color_2": "#000000", "item_id": "ff_time", "image_addr": ""}]}
        return self.multipart("/create_local_clock", meta, f"ff_{int(time.time())}.jpg", data)

    def replace_bg(self, clock_id, data):
        meta = {"Command": "Device/ReplaceClockDialBgFile", "ClockId": clock_id}
        return self.multipart("/replace_clock_dial_bg", meta, f"ff_{int(time.time())}.jpg", data)


def load_state():
    try:
        return json.loads(STATE.read_text())
    except Exception:
        return {}


def save_state(s):
    STATE.write_text(json.dumps(s, indent=2))


# ---------- Ablauf ----------
def frame(S):
    data, _ = fetch_aircraft(S["lat"], S["lon"], max(1, round(S["rad"] / 1.852)))
    ac = data.get("ac", [])
    a, st = pick(ac, S)
    rt = None
    if a and (a.get("flight") or "").strip():
        try:
            rt, _ = fetch_route((a.get("flight") or "").strip())
            rt = rt if rt.get("found") else None
        except Exception:
            rt = None
    img = render(a, st, rt, len(ac))
    # Schlüssel: nur neu senden, wenn sich sichtbar etwas geändert hat
    key = "ruhig" if a is None else "|".join(str(x) for x in (
        a.get("hex"), st["audible"], round(st["h"] / 100), round(st["d"] / 500), round(st["b"] / 45) % 8,
        eta_text(st, rt)[0], rt and rt.get("iata")))
    return img, key, a


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ip", default=None, help="IP des Astrotoo (ohne: nur Bild malen)")
    ap.add_argument("--lat", type=float, default=DEFAULTS["lat"])
    ap.add_argument("--lon", type=float, default=DEFAULTS["lon"])
    ap.add_argument("--alt", type=float, default=DEFAULTS["alt"], help="eigene Höhe in m")
    ap.add_argument("--rad", type=float, default=DEFAULTS["rad"], help="Umkreis in km")
    ap.add_argument("--takt", type=int, default=20, help="Sekunden zwischen Abfragen (min. 10)")
    ap.add_argument("--nur-bild", action="store_true", help="einmal malen, als vorschau.jpg speichern")
    ap.add_argument("--einmal", action="store_true", help="einmal senden und beenden")
    args = ap.parse_args()
    S = {"lat": args.lat, "lon": args.lon, "alt": args.alt, "rad": args.rad}

    if args.nur_bild or not args.ip:
        img, key, a = frame(S)
        out = HERE / "vorschau.jpg"
        out.write_bytes(jpeg(img))
        print(f"Bild: {out}  ({key})")
        return

    dev = Astrotoo(args.ip)
    state = load_state()
    last_key, last_push = None, 0.0
    while True:
        try:
            img, key, a = frame(S)
            if key != last_key or time.time() - last_push > 300:
                data = jpeg(img)
                cid = state.get("clock_id")
                if cid:
                    r = dev.replace_bg(cid, data)
                else:
                    r = dev.create_clock(data)
                    if r.get("ReturnCode") == 0 and r.get("ClockId"):
                        state["clock_id"] = r["ClockId"]
                        state["angelegt"] = datetime.now().isoformat(timespec="seconds")
                        save_state(state)
                ok = r.get("ReturnCode") == 0
                print(f"{datetime.now():%H:%M:%S} {'gesendet' if ok else 'FEHLER'} {key} {'' if ok else r}",
                      flush=True)
                if ok:
                    last_key, last_push = key, time.time()
        except Exception as e:
            print(f"{datetime.now():%H:%M:%S} Problem: {e.__class__.__name__}: {e}", flush=True)
        if args.einmal:
            return
        time.sleep(max(10, args.takt))


if __name__ == "__main__":
    main()
