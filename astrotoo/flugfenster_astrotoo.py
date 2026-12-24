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
import re
import sys
import time
import urllib.request
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from server import fetch_aircraft, fetch_route, passt  # noqa: E402  (gleiche Quellen wie die App)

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
AMBER, GREY, DIM, WHITE, INK = (255, 197, 61), (142, 142, 147), (99, 99, 102), (255, 255, 255), (20, 20, 24)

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
    m = re.match(r"^([A-Z]{2,3}|[A-Z]\d|\d[A-Z])(\d+[A-Z]?)$", code)   # auch Codes wie 3U oder 9W
    return f"{m.group(1)} {m.group(2)}" if m else code


def city(apt):
    c = (apt.get("city") or "").strip()
    c = c.split(",")[-1].strip() if "," in c else c        # „Jianyang, Chengdu“ -> „Chengdu“
    return c[:16]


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


# Zweitfarbe je Airline (Primärfarbe kommt aus AIR); fehlt sie, wird sie aus der Primärfarbe aufgehellt
ACCENT = {"THA": "#E2B65B", "UAE": "#D8B46A", "QTR": "#C9B37E", "SIA": "#F2C14E", "ETD": "#D9B26B", "AIQ": "#FF5A5F",
          "TVJ": "#FFD200", "VJC": "#FFD200", "BKP": "#7CC4FF", "NOK": "#FFE066", "CPA": "#5BD6C0", "ANA": "#7FB2FF",
          "JAL": "#FF6B6B", "KAL": "#8EC5FF", "EVA": "#5FD39A", "TGW": "#FFE066", "DLH": "#FFB300", "MAS": "#E85C5C"}


def mix(c1, c2, t):
    return tuple(int(a + (b - a) * t) for a, b in zip(c1, c2))


def theme(a):
    code = (a.get("flight") or "")[:3].upper() if a else ""
    p = hex_rgb(AIR.get(code, "#3A4252"))
    acc = hex_rgb(ACCENT[code]) if code in ACCENT else mix(p, (255, 255, 255), 0.45)
    return p, acc


def backdrop(p):
    """Verlauf in Airline-Farbe: oben links satt, unten rechts fast schwarz, dazu ein weicher Lichtfleck."""
    N = W * SS
    lum = (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255
    top, bottom = mix(p, (0, 0, 0), 0.25 + max(0, lum - 0.35) * 0.9), (8, 9, 13)   # helle Farben dunkler, damit Weiß lesbar bleibt
    g = Image.linear_gradient("L").resize((2 * N, 2 * N)).rotate(-35, resample=Image.BICUBIC)
    g = g.crop((N // 2, N // 2, N // 2 + N, N // 2 + N))
    img = Image.composite(Image.new("RGB", (N, N), bottom), Image.new("RGB", (N, N), top), g)
    glow = Image.new("L", (N, N), 0)
    ImageDraw.Draw(glow).ellipse((int(N * .45), -int(N * .35), int(N * 1.25), int(N * .45)), fill=int(150 - lum * 90))
    glow = glow.filter(ImageFilter.GaussianBlur(70 * SS))
    img = Image.composite(Image.new("RGB", (N, N), mix(p, (255, 255, 255), 0.25)), img, glow)
    return img.convert("RGBA")


def layer():
    return Image.new("RGBA", (W * SS, W * SS), (0, 0, 0, 0))


def bezier(p0, p1, p2, t):
    return ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])


def render(a, st, rt, count):
    p, acc = theme(a)
    img = backdrop(p)
    if a is None:
        L = layer(); d = ImageDraw.Draw(L)
        text(d, (32, 40), "FLUGFENSTER", font(15, "Semibold"), (255, 255, 255, 150), "lm")
        text(d, (32, 176), "Gerade ruhig", font(52, "Bold"), WHITE)
        text(d, (32, 244), f"{count} Flugzeuge im Umkreis" if count else "Kein Flugzeug im Umkreis",
             font(22, "Medium"), (255, 255, 255, 160))
        return Image.alpha_composite(img, L).convert("RGB").resize((W, W), Image.LANCZOS)

    # großer, kaum sichtbarer Flieger als Wasserzeichen, Nase in Flugrichtung
    L = layer(); d = ImageDraw.Draw(L)
    plane_icon(d, 360, 180, 330, (a.get("track") or 45), (255, 255, 255, 16))
    img = Image.alpha_composite(img, L)

    # Karten unten und Status-Pillen (eigene Ebene, damit Text darüber nicht durchstanzt)
    eta, prog = eta_text(st, rt)
    L = layer(); d = ImageDraw.Draw(L)
    for i in range(3):
        x = 24 + i * 148
        d.rounded_rectangle((x * SS, 378 * SS, (x + 136) * SS, 456 * SS), radius=18 * SS, fill=(255, 255, 255, 22))
    fe = font(19, "Semibold")
    ew = fe.getlength(eta) / SS
    d.rounded_rectangle((24 * SS, 320 * SS, (24 + ew + 46) * SS, 356 * SS), radius=18 * SS, fill=(255, 255, 255, 30))
    hear_x = 24 + ew + 46 + 10
    if st["audible"]:
        d.rounded_rectangle((hear_x * SS, 320 * SS, (hear_x + 128) * SS, 356 * SS), radius=18 * SS, fill=AMBER + (255,))
    img = Image.alpha_composite(img, L)

    L = layer(); d = ImageDraw.Draw(L)
    airline = ((rt or {}).get("airline") or "").upper()
    text(d, (26, 40), airline[:26] or "FLUG", font(15, "Semibold"), (255, 255, 255, 170), "lm")
    label = flight_label(a, rt)
    text(d, (22, 58), label, fit(label, 96, "Bold", 300), WHITE)
    sub = " · ".join(x for x in (a.get("t") or "", a.get("r") or "") if x)
    text(d, (26, 168), sub, font(17, "Medium"), (255, 255, 255, 150))

    # Route als Bogen
    if rt:
        o, de = rt["origin"], rt["destination"]
        oc, dc = o.get("iata") or o.get("icao") or "?", de.get("iata") or de.get("icao") or "?"
        fc = font(40, "Bold")
        text(d, (24, 222), oc, fc, WHITE)
        text(d, (456, 222), dc, fc, WHITE, "ra")
        text(d, (26, 270), city(o), font(15, "Medium"), (255, 255, 255, 150))
        text(d, (456, 270), city(de), font(15, "Medium"), (255, 255, 255, 150), "ra")
        x0 = 24 + fc.getlength(oc) / SS + 16
        x1 = 456 - fc.getlength(dc) / SS - 16
        P0, P2 = (x0, 250), (x1, 250)
        P1 = ((x0 + x1) / 2, 206)
        t0 = prog if prog is not None else 0.5
        pts = [bezier(P0, P1, P2, i / 60) for i in range(61)]
        k = int(round(t0 * 60))
        for i in range(60):                                       # Rest gestrichelt, Geflogenes durchgezogen
            a0, a1 = pts[i], pts[i + 1]
            if i < k:
                d.line((a0[0] * SS, a0[1] * SS, a1[0] * SS, a1[1] * SS), fill=acc + (255,), width=3 * SS)
            elif i % 3 == 0:
                d.line((a0[0] * SS, a0[1] * SS, a1[0] * SS, a1[1] * SS), fill=(255, 255, 255, 90), width=3 * SS)
        for P in (P0, P2):
            d.ellipse(((P[0] - 4) * SS, (P[1] - 4) * SS, (P[0] + 4) * SS, (P[1] + 4) * SS), fill=WHITE)
        pm = bezier(P0, P1, P2, t0)
        pn = bezier(P0, P1, P2, min(1, t0 + 0.02))
        ang = math.degrees(math.atan2(pn[1] - pm[1], pn[0] - pm[0])) + 90
        plane_icon(d, pm[0], pm[1], 28, ang, WHITE)
    else:
        text(d, (24, 226), "Route unbekannt", font(30, "Bold"), (255, 255, 255, 170))

    d.ellipse((40 * SS, 333 * SS, 50 * SS, 343 * SS), fill=acc + (255,))
    text(d, (60, 338), eta, fe, WHITE, "lm")
    if st["audible"]:
        cx = hear_x + 22
        for r in (5, 10, 15):                                     # kleine Schallwellen
            d.arc(((cx - r) * SS, (338 - r) * SS, (cx + r) * SS, (338 + r) * SS), -50, 50, fill=INK, width=2 * SS)
        text(d, (hear_x + 44, 338), "Zu hören", font(17, "Bold"), INK, "lm")

    facts = [("HÖHE", f"{de0(round(st['h'] / 10) * 10)} m"), ("ENTFERNUNG", km_text(st["d"])),
             ("RICHTUNG", DIRS8[round(st["b"] / 45) % 8])]
    for i, (kx, v) in enumerate(facts):
        x = 40 + i * 148
        text(d, (x, 394), kx, font(12, "Semibold"), (255, 255, 255, 150))
        text(d, (x, 416), v, fit(v, 24, "Semibold", 110), WHITE)
    img = Image.alpha_composite(img, L)
    return img.convert("RGB").resize((W, W), Image.LANCZOS)


# ---------- Stil „MUC“: hell wie munich-airport.de (Farben dort ausgelesen), Leuchten und Karten wie Flighty ----------
M_NAVY, M_BLUE, M_LAV, M_PALE, M_GREY, M_BG = (37, 41, 64), (62, 69, 168), (192, 195, 240), (236, 237, 249), (110, 112, 128), (247, 247, 251)
M_TIME = "#252940"                      # Farbe der Uhrzeit, die das Gerät selbst zeichnet
DIN = "/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf"
LOGOS = HERE / "logos"


FONTS = HERE / "fonts"            # Munich Airport Pro, nur lokal (lizenziert, nicht in Git)
MAP = {"rg": "MAP-Rg-TTF.ttf", "md": "MAP-Md-TTF.ttf", "sb": "MAP-SmBd-TTF.ttf"}


def dfont(size, w="sb"):
    """Hausschrift des Münchner Flughafens; fehlt sie, DIN Alternate, sonst SF."""
    key = ("map", size, w)
    if key not in _fcache:
        for path in (FONTS / MAP[w], DIN):
            try:
                _fcache[key] = ImageFont.truetype(str(path), size * SS)
                break
            except OSError:
                continue
        else:
            _fcache[key] = font(size, "Bold")
    return _fcache[key]


def spaced(d, xy, s, f, fill, track=1.5, anchor="l"):
    """Großbuchstaben mit Sperrung, wie die Reiter „ANKÜNFTE / ABFLÜGE“ auf der Webseite."""
    x, y = xy[0] * SS, xy[1] * SS
    w = sum(f.getlength(c) for c in s) + track * SS * (len(s) - 1)
    if anchor == "r":
        x -= w
    elif anchor == "m":
        x -= w / 2
    for c in s:
        d.text((x, y), c, font=f, fill=fill, anchor="lm")
        x += f.getlength(c) + track * SS


def soft(img, box, radius, color, alpha, blur, dy=0):
    """Weicher Schatten oder Schein (Flighty-Look)."""
    L = layer()
    x0, y0, x1, y1 = box
    ImageDraw.Draw(L).rounded_rectangle((x0 * SS, (y0 + dy) * SS, x1 * SS, (y1 + dy) * SS), radius=radius * SS,
                                        fill=color + (alpha,))
    return Image.alpha_composite(img, L.filter(ImageFilter.GaussianBlur(blur * SS)))


def card(img, box, radius=22, shadow=True):
    if shadow:
        img = soft(img, box, radius, M_NAVY, 34, 14, dy=6)
    L = layer()
    ImageDraw.Draw(L).rounded_rectangle(tuple(v * SS for v in box), radius=radius * SS, fill=(255, 255, 255, 255))
    return Image.alpha_composite(img, L)


LOGO_SRC = ["https://raw.githubusercontent.com/Jxck-S/airline-logos/main/flightaware_logos/{}.png",
            "https://raw.githubusercontent.com/Jxck-S/airline-logos/main/radarbox_logos/{}.png"]


def fetch_logo(icao):
    """Logo einmalig aus der öffentlichen Sammlung Jxck-S/airline-logos holen und lokal ablegen (nur privat)."""
    if not re.fullmatch(r"[A-Z]{3}", icao or ""):
        return None
    path = LOGOS / f"{icao}.png"
    miss = LOGOS / f"{icao}.fehlt"
    if path.is_file():
        return path
    if miss.is_file() and time.time() - miss.stat().st_mtime < 7 * 86400:
        return None
    LOGOS.mkdir(exist_ok=True)
    for url in LOGO_SRC:
        try:
            req = urllib.request.Request(url.format(icao), headers={"User-Agent": "flugfenster/0.1"})
            with urllib.request.urlopen(req, timeout=8) as r:
                data = r.read(300000)
            Image.open(io.BytesIO(data)).verify()
            path.write_bytes(data)
            return path
        except Exception:
            continue
    miss.write_text("")
    return None


def logo_tile(img, a, rt, x, y, size):
    """Nur das Airline-Logo. Liegt keins vor, steht der Airline-Code dort."""
    img = card(img, (x, y, x + size, y + size), 16)
    icao = (a.get("flight") or "")[:3].upper()
    path = fetch_logo(icao)
    if path:
        try:
            lg = Image.open(path).convert("RGBA")
            box = int((size - 12) * SS)
            lg.thumbnail((box, box), Image.LANCZOS)
            img.alpha_composite(lg, (int((x + size / 2) * SS - lg.width / 2), int((y + size / 2) * SS - lg.height / 2)))
            return img
        except Exception:
            pass
    code = ((rt or {}).get("iata") or icao or "?")
    m = re.match(r"^([A-Z]{2}|[A-Z]\d|\d[A-Z])\d", code)
    code = m.group(1) if m else code[:3]
    ImageDraw.Draw(img).text(((x + size / 2) * SS, (y + size / 2 + 2) * SS), code, font=dfont(28), fill=M_NAVY, anchor="mm")
    return img


def side_plane(d, cx, cy, size, angle, fill):
    """Flieger von der Seite als Piktogramm, Nase rechts; angle > 0 steigt, < 0 sinkt."""
    parts = [
        [(-11, -0.9), (8.5, -1.3), (11, -0.2), (11, 0.4), (8.5, 1.3), (-10, 1.3), (-11.5, 0.6)],   # Rumpf
        [(-1.5, 0.6), (3.5, 0.6), (-3.5, 6.5), (-6.2, 6.5)],                                         # Flügel
        [(-8.6, -0.8), (-11.3, -6.2), (-12.6, -6.2), (-11.4, -0.6)],                                  # Leitwerk
        [(-11, 0.2), (-7.5, 0.2), (-10.5, 2.8), (-12.2, 2.8)],                                       # Höhenruder
    ]
    a, k = math.radians(-angle), size / 24
    for poly in parts:
        d.polygon([((cx + (x * math.cos(a) - y * math.sin(a)) * k) * SS,
                    (cy + (x * math.sin(a) + y * math.cos(a)) * k) * SS) for x, y in poly], fill=fill)


ICONS = HERE / "icons"
_icache = {}


def muc_icon(img, name, x, cy, h, level=False):
    """Echte An-/Abflug-Symbole von munich-airport.de (aus deren SVG-Sprite, als PNG gerendert)."""
    key = (name, h, level)
    if key not in _icache:
        try:
            ic = Image.open(ICONS / f"muc-{name}.png").convert("RGBA")
            if level:                                   # Reiseflug: Abflug-Symbol waagerecht gedreht
                ic = ic.rotate(-28, resample=Image.BICUBIC, expand=True)
                ic = ic.crop(ic.getbbox())
            hh = int(h * SS)
            _icache[key] = ic.resize((int(ic.width * hh / ic.height), hh), Image.LANCZOS)
        except OSError:
            _icache[key] = None
    ic = _icache[key]
    if ic is not None:
        img.alpha_composite(ic, (int(x * SS), int(cy * SS - ic.height / 2)))
    return img


def backdrop_light():
    N = W * SS
    img = Image.new("RGBA", (N, N), M_BG + (255,))
    glow = Image.new("L", (N, N), 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse((int(N * .5), -int(N * .3), int(N * 1.3), int(N * .4)), fill=170)      # Lavendel-Schein oben rechts
    gd.ellipse((-int(N * .4), int(N * .55), int(N * .5), int(N * 1.3)), fill=90)      # zarter Schein unten links
    glow = glow.filter(ImageFilter.GaussianBlur(60 * SS))
    img = Image.composite(Image.new("RGBA", (N, N), M_LAV + (255,)), img, glow)
    d = ImageDraw.Draw(img)                                                            # Kopflinie wie auf der Webseite
    d.rectangle((0, 0, N, 6 * SS), fill=M_NAVY)
    d.rectangle((int(N * 0.68), 0, N, 6 * SS), fill=M_LAV)
    return img


def render_muc(a, st, rt, count):
    img = backdrop_light()
    if a is None:
        L = layer(); d = ImageDraw.Draw(L)
        spaced(d, (28, 46), "FLUGFENSTER", dfont(14, "md"), M_BLUE + (255,), 2)
        d.text((26 * SS, 160 * SS), "Gerade ruhig", font=dfont(58), fill=M_NAVY)
        spaced(d, (28, 246), (f"{count} FLUGZEUGE IM UMKREIS" if count else "KEIN FLUGZEUG IM UMKREIS"), dfont(15, "md"), M_GREY + (255,), 1.5)
        return Image.alpha_composite(img, L).convert("RGB").resize((W, W), Image.LANCZOS)

    img = logo_tile(img, a, rt, 22, 24, 68)
    L = layer(); d = ImageDraw.Draw(L)
    d.text((106 * SS, 26 * SS), flight_label(a, rt), font=dfont(46), fill=M_NAVY)
    typ = "  /  ".join(x for x in (a.get("t") or "", a.get("r") or "") if x)
    if typ:
        spaced(d, (108, 82), typ.upper(), dfont(13, "md"), M_GREY + (255,), 1.4)
    img = Image.alpha_composite(img, L)

    # Hauptkarte: Route, Fortschritt, Status
    img = card(img, (16, 112, 464, 318), 26)
    eta, prog = eta_text(st, rt)
    p = prog if prog is not None else 0.5
    x0, x1, yb = 40, 440, 236
    xm = x0 + (x1 - x0) * p
    bar = bool(rt) and prog is not None                                               # ohne Route kein Fortschritt
    if bar:
        img = soft(img, (x0, yb - 5, xm, yb + 5), 5, M_BLUE, 150, 9)                   # Leuchten unter dem Balken
        img = soft(img, (xm - 22, yb - 22, xm + 22, yb + 22), 22, M_BLUE, 120, 10)     # Schein um den Flieger
    L = layer(); d = ImageDraw.Draw(L)
    if rt:
        o, de = rt["origin"], rt["destination"]
        oc, dc = o.get("iata") or o.get("icao") or "?", de.get("iata") or de.get("icao") or "?"
        d.text((36 * SS, 122 * SS), oc, font=dfont(78), fill=M_NAVY)
        d.text((444 * SS, 122 * SS), dc, font=dfont(78), fill=M_NAVY, anchor="ra")
        spaced(d, (40, 206), city(o).upper(), dfont(14, "md"), M_GREY + (255,), 1.4)
        spaced(d, (440, 206), city(de).upper(), dfont(14, "md"), M_GREY + (255,), 1.4, "r")
    else:
        d.text((36 * SS, 140 * SS), "Route unbekannt", font=dfont(40), fill=M_GREY)
    if bar:
        d.rounded_rectangle((x0 * SS, (yb - 3) * SS, x1 * SS, (yb + 3) * SS), radius=3 * SS, fill=M_PALE + (255,))
        d.rounded_rectangle((x0 * SS, (yb - 3) * SS, xm * SS, (yb + 3) * SS), radius=3 * SS, fill=M_BLUE + (255,))
        d.ellipse(((xm - 17) * SS, (yb - 17) * SS, (xm + 17) * SS, (yb + 17) * SS), fill=M_NAVY + (255,))
        plane_icon(d, xm, yb, 20, 90, (255, 255, 255, 255))
    else:
        spaced(d, (40, 222), "KEINE ROUTE ZU DIESEM RUFZEICHEN", dfont(13, "md"), M_GREY + (255,), 1.3)
    spaced(d, (86, 287), eta.upper()[:26], dfont(16, "md"), M_NAVY + (255,), 1.4)
    img = Image.alpha_composite(img, L)
    landing = st["vs"] < -2.5 or eta.startswith(("Landet", "Zwischenlandung"))
    img = muc_icon(img, "arrival" if landing else "departure", 40, 286, 24 if landing else 22)
    if st["audible"]:
        img = soft(img, (322, 272, 444, 302), 15, M_BLUE, 150, 8)
        L = layer(); d = ImageDraw.Draw(L)
        d.rounded_rectangle((322 * SS, 272 * SS, 444 * SS, 302 * SS), radius=15 * SS, fill=M_NAVY + (255,))
        for r in (4, 8, 12):
            d.arc(((338 - r) * SS, (287 - r) * SS, (338 + r) * SS, (287 + r) * SS), -50, 50, fill=WHITE, width=2 * SS)
        spaced(d, (354, 288), "ZU HÖREN", dfont(13, "md"), WHITE, 1.2)
        img = Image.alpha_composite(img, L)

    # Werte in drei kleinen Karten
    facts = [("HÖHE", f"{de0(round(st['h'] / 10) * 10)} m"), ("ENTFERNUNG", km_text(st["d"])),
             ("RICHTUNG", DIRS8[round(st["b"] / 45) % 8])]
    for i in range(3):
        x = 16 + i * 152
        img = card(img, (x, 336, x + 144, 456), 22)
    L = layer(); d = ImageDraw.Draw(L)
    for i, (kx, v) in enumerate(facts):
        x = 32 + i * 152
        spaced(d, (x, 362), kx, dfont(12, "md"), M_BLUE + (255,), 1.5)
        size = 30
        while size > 16 and dfont(size).getlength(v) / SS > 116:          # lange Wörter kleiner, gleiche Schrift
            size -= 2
        d.text((x * SS, (384 + (30 - size) / 2) * SS), v, font=dfont(size), fill=M_NAVY)
    img = Image.alpha_composite(img, L)
    return img.convert("RGB").resize((W, W), Image.LANCZOS)


STYLES = {"muc": lambda *x: render_muc(*x), "modern": lambda *x: render(*x)}
STYLE = "muc"


def time_color():
    return M_TIME if STYLE == "muc" else "#FFFFFF"


def draw(a, st, rt, count):
    return STYLES[STYLE](a, st, rt, count)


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
                              "h": TIME_BOX[3], "size": 34, "alig": 1, "color_1": time_color(),
                              "color_2": "#000000", "item_id": "ff_time", "image_addr": ""}]}
        return self.multipart("/create_local_clock", meta, f"ff_{int(time.time())}.jpg", data)

    def time_color(self, clock_id, color):
        return self.cmd("Device/PatchLocalClockInfo", ClockId=clock_id,
                        ItemPatchList=[{"index": 0, "patch": {"color_1": color}}])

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
            gut = next((x for x in [rt, *rt.get("andere", [])] if passt(x, a)), None) if rt.get("found") else None
            rt = {**rt, "origin": gut["origin"], "destination": gut["destination"]} if gut else None
        except Exception:
            rt = None
    img = draw(a, st, rt, len(ac))
    # Schlüssel: nur neu senden, wenn sich sichtbar etwas geändert hat
    # Jede Uhr-Änderung zeigt auf dem Gerät kurz eine Warteseite (fest in Divooms Firmware).
    # Deshalb nur neu senden, wenn ein anderes Flugzeug dran ist oder es hörbar wird/aufhört.
    key = "ruhig" if a is None else "|".join(str(x) for x in (a.get("hex"), st["audible"]))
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
    ap.add_argument("--stil", choices=sorted(STYLES), default="muc", help="Layout")
    args = ap.parse_args()
    global STYLE
    STYLE = args.stil
    S = {"lat": args.lat, "lon": args.lon, "alt": args.alt, "rad": args.rad}

    if args.nur_bild or not args.ip:
        img, key, a = frame(S)
        out = HERE / "vorschau.jpg"
        out.write_bytes(jpeg(img))
        print(f"Bild: {out}  ({key})")
        return

    dev = Astrotoo(args.ip)
    state = load_state()
    if state.get("clock_id") and state.get("time_color") != time_color():
        r = dev.time_color(state["clock_id"], time_color())
        print(f"Uhrzeit-Farbe {time_color()}: {r.get('ReturnCode')} {r.get('ReturnMessage', '')}", flush=True)
        if r.get("ReturnCode") == 0:
            state["time_color"] = time_color()
            save_state(state)
    last_key, last_push = None, 0.0
    while True:
        try:
            img, key, a = frame(S)
            if key != last_key or time.time() - last_push > 600:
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
