#!/usr/bin/env python3
"""Layout-Entwürfe fürs Astrotoo (480 × 480), angelehnt an das Lufthansa-Design der 1960er
(Otl Aicher: Nachtblau, Melonengelb, Helvetica, Raster). Kein Logo, kein Kranich.

  python entwuerfe.py   ->  entwuerfe/*.png und entwuerfe/uebersicht.png
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE / "entwuerfe"
W = 480
NAVY, MELON, PAPER, WHITE, INK = (18, 30, 72), (244, 169, 0), (236, 228, 208), (255, 255, 255), (12, 14, 22)
HELV = "/System/Library/Fonts/Helvetica.ttc"           # 0 Regular, 1 Bold, 4 Light
HNEUE = "/System/Library/Fonts/HelveticaNeue.ttc"      # 4 Condensed Bold, 9 Condensed Black

# Beispiel mit echten Werten von heute Abend (TG 304 im Anflug auf Bangkok)
F = {"flight": "TG 304", "airline": "Thai Airways", "type": "A321neo", "from": "RGN", "from_city": "Yangon",
     "to": "BKK", "to_city": "Bangkok", "eta": "Landet in 6 Min", "eta_min": 6, "prog": 0.86,
     "alt": "2.340 m", "dist": "13 km", "dir": "Osten", "dir_short": "OST", "audible": True}

PLANE = [(0, -10.5), (1.6, -7), (1.6, -2.4), (10, 2.6), (10, 4.8), (1.6, 2.4), (1.2, 7.2), (4.2, 9.4),
         (4.2, 10.8), (0, 9.8), (-4.2, 10.8), (-4.2, 9.4), (-1.2, 7.2), (-1.6, 2.4), (-10, 4.8), (-10, 2.6),
         (-1.6, -2.4), (-1.6, -7)]


def f(path, size, idx=0):
    return ImageFont.truetype(path, size, index=idx)


def plane(d, cx, cy, size, ang, fill):
    a, k = math.radians(ang), size / 21
    d.polygon([(cx + (x * math.cos(a) - y * math.sin(a)) * k, cy + (x * math.sin(a) + y * math.cos(a)) * k)
               for x, y in PLANE], fill=fill)


def grain(img, amount=10, seed=3):
    """Leichtes Papierkorn für den Vintage-Look."""
    rnd = random.Random(seed)
    noise = Image.new("L", (img.width // 2, img.height // 2))
    noise.putdata([128 + rnd.randint(-amount, amount) for _ in range(noise.width * noise.height)])
    noise = noise.resize(img.size, Image.BILINEAR).convert("RGB")
    return Image.blend(img, Image.composite(img, noise, Image.new("L", img.size, 235)), 0.5)


def time_hint(d, x, y, col, font):
    """Platzhalter für die Uhrzeit, die das Gerät selbst zeichnet."""
    d.text((x, y), "20:28", font=font, fill=col, anchor="ra")


# ---------- A: Ticket 1962 ----------
def ticket():
    S = 2
    img = Image.new("RGB", (W * S, W * S), MELON)
    d = ImageDraw.Draw(img)
    plane(d, 120 * S, 330 * S, 300 * S, 45, (255, 236, 190))       # großer heller Flieger wie auf dem Ticketumschlag
    d.rectangle((18 * S, 18 * S, 462 * S, 462 * S), outline=NAVY, width=2 * S)
    d.line((18 * S, 72 * S, 462 * S, 72 * S), fill=NAVY, width=2 * S)
    d.text((34 * S, 45 * S), "Flugfenster", font=f(HELV, 22 * S, 1), fill=NAVY, anchor="lm")
    time_hint(d, 446 * S, 30 * S, NAVY, f(HELV, 30 * S, 1))
    d.text((446 * S, 96 * S), F["flight"], font=f(HELV, 78 * S, 1), fill=NAVY, anchor="ra")
    d.text((446 * S, 184 * S), f"{F['airline']} · {F['type']}", font=f(HELV, 18 * S), fill=NAVY, anchor="ra")
    d.text((446 * S, 222 * S), f"{F['from']} – {F['to']}", font=f(HELV, 40 * S, 1), fill=NAVY, anchor="ra")
    d.text((446 * S, 268 * S), f"{F['from_city']} nach {F['to_city']}", font=f(HELV, 18 * S), fill=NAVY, anchor="ra")
    if F["audible"]:
        d.rounded_rectangle((300 * S, 306 * S, 446 * S, 338 * S), radius=16 * S, fill=NAVY)
        d.text((373 * S, 322 * S), "ZU HÖREN", font=f(HELV, 15 * S, 1), fill=MELON, anchor="mm")
    d.line((18 * S, 360 * S, 462 * S, 360 * S), fill=NAVY, width=2 * S)
    for i, (k, v) in enumerate((("Höhe", F["alt"]), ("Entfernung", F["dist"]), ("Landung", f"{F['eta_min']} Min"))):
        x = 34 + i * 144
        if i:
            d.line((x - 14) * S, 360 * S, (x - 14) * S, 462 * S) if False else d.line(((x - 14) * S, 360 * S, (x - 14) * S, 462 * S), fill=NAVY, width=2 * S)
        d.text((x * S, 378 * S), k.upper(), font=f(HELV, 13 * S, 1), fill=NAVY)
        d.text((x * S, 402 * S), v, font=f(HELV, 28 * S, 1), fill=NAVY)
    img = img.resize((W, W), Image.LANCZOS)
    return grain(img, 14)


# ---------- B: Nachtblau-Plakat ----------
def plakat():
    S = 2
    img = Image.new("RGB", (W * S, W * S), NAVY)
    d = ImageDraw.Draw(img)
    d.text((32 * S, 30 * S), F["flight"], font=f(HELV, 24 * S, 1), fill=MELON)
    time_hint(d, 448 * S, 30 * S, WHITE, f(HELV, 30 * S, 1))
    y = 92
    for i, (code, city) in enumerate(((F["from"], F["from_city"]), (F["to"], F["to_city"]))):
        d.text((32 * S, y * S), city, font=f(HELV, 58 * S, 1), fill=WHITE if i else (150, 160, 200))
        y += 66
    d.text((32 * S, (y + 6) * S), f"{F['airline']}  ·  {F['type']}", font=f(HELV, 18 * S), fill=(190, 198, 230))
    # gelber Kreis mit Minuten bis zur Landung
    cx, cy, r = 352, 352, 98
    d.ellipse(((cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S), fill=MELON)
    d.text((cx * S, (cy - 8) * S), str(F["eta_min"]), font=f(HELV, 112 * S, 1), fill=NAVY, anchor="mm")
    d.text((cx * S, (cy + 56) * S), "MIN BIS LANDUNG", font=f(HELV, 12 * S, 1), fill=NAVY, anchor="mm")
    for i, (k, v) in enumerate((("HÖHE", F["alt"]), ("ENTFERNUNG", F["dist"]), ("RICHTUNG", F["dir"]))):
        yy = 318 + i * 46
        d.text((32 * S, yy * S), k, font=f(HELV, 12 * S, 1), fill=MELON)
        d.text((32 * S, (yy + 16) * S), v, font=f(HELV, 22 * S, 1), fill=WHITE)
    if F["audible"]:
        d.ellipse((150 * S, 34 * S, 162 * S, 46 * S), fill=MELON)
        d.text((170 * S, 40 * S), "zu hören", font=f(HELV, 18 * S), fill=MELON, anchor="lm")
    return grain(img.resize((W, W), Image.LANCZOS), 8)


# ---------- C: Fallblatt-Anzeige ----------
def fallblatt():
    img = Image.new("RGB", (W, W), (14, 14, 16))
    d = ImageDraw.Draw(img)
    cols, tw, gap, x0 = 11, 38, 4, 9
    glyph = f(HNEUE, 36, 4)
    small = f(HELV, 13, 1)

    def row(y, text, color=WHITE, h=52):
        text = text.upper().ljust(cols)[:cols]
        for i, ch in enumerate(text):
            x = x0 + i * (tw + gap)
            d.rounded_rectangle((x, y, x + tw, y + h), radius=4, fill=(34, 34, 38))
            d.rectangle((x, y + h // 2, x + tw, y + h), fill=(28, 28, 32))
            if ch != " ":
                d.text((x + tw / 2, y + h / 2 + 1), ch, font=glyph, fill=color, anchor="mm")
            d.line((x, y + h // 2, x + tw, y + h // 2), fill=(8, 8, 10), width=2)

    d.text((x0, 28), "ANKUNFT", font=f(HELV, 22, 1), fill=MELON, anchor="lm")
    time_hint(d, W - x0, 14, WHITE, f(HELV, 28, 1))
    labels = [(60, "FLUG", F["flight"].replace(" ", "")), (150, "VON", F["from_city"]),
              (240, "HÖHE", F["alt"].replace(".", "").replace(" ", "")), (330, "STATUS", f"IN {F['eta_min']} MIN")]
    for y, lab, val in labels:
        d.text((x0, y), lab, font=small, fill=(150, 150, 156))
        row(y + 20, val, MELON if lab == "STATUS" else WHITE)
    if F["audible"]:
        d.rounded_rectangle((x0, 430, x0 + 120, 458), radius=14, fill=MELON)
        d.text((x0 + 60, 444), "ZU HÖREN", font=small, fill=INK, anchor="mm")
    d.text((W - x0, 444), f"{F['dist']} · {F['dir']}", font=f(HELV, 16), fill=(190, 190, 196), anchor="rm")
    return img


# ---------- D: Pixel ----------
def pixel():
    P = 160                                   # kleine Leinwand, danach ×3 ohne Glätten
    img = Image.new("RGB", (P, P), NAVY)
    d = ImageDraw.Draw(img)
    try:
        bm = ImageFont.load_default_imagefont()
    except AttributeError:
        bm = ImageFont.load_default()

    def txt(x, y, s, col, scale=1):
        if scale == 1:
            d.text((x, y), s, font=bm, fill=col)
            return
        l, t, r, b = d.textbbox((0, 0), s, font=bm)
        tmp = Image.new("L", (r + 1, b + 1), 0)
        ImageDraw.Draw(tmp).text((0, 0), s, font=bm, fill=255)
        tmp = tmp.resize((tmp.width * scale, tmp.height * scale), Image.NEAREST)
        img.paste(Image.new("RGB", tmp.size, col), (x, y), tmp)

    txt(6, 5, "FLUGFENSTER", MELON)
    txt(6, 18, F["flight"].replace(" ", ""), WHITE, 3)
    txt(6, 52, F["airline"].upper(), (170, 180, 220))
    # Route als Pixel-Linie mit Flieger
    txt(6, 70, F["from"], WHITE, 2)
    txt(P - 6 - 2 * 6 * len(F["to"]), 70, F["to"], WHITE, 2)
    y, xa, xb = 79, 46, P - 46
    for x in range(xa, xb, 3):
        d.point((x, y), fill=(120, 132, 180))
    xm = int(xa + (xb - xa) * F["prog"])
    d.line((xa, y, xm, y), fill=MELON)
    sprite = ["....#....", "....#....", "...###...", "#########", "....#....", "....#....", "...###..."]
    for j, rowp in enumerate(sprite):          # Flieger von oben, Nase nach rechts
        for i, c in enumerate(rowp):
            if c == "#":
                d.point((xm - 3 + (6 - j), y - 4 + i), fill=WHITE)
    txt(6, 96, F["eta"].upper().replace("Ä", "AE"), MELON)
    d.line((6, 112, P - 6, 112), fill=(60, 72, 120))
    for i, (k, v) in enumerate((("HOEHE", F["alt"].replace(" ", "")), ("KM", F["dist"].split()[0]), ("RICHT", F["dir_short"]))):
        x = 6 + i * 52
        txt(x, 118, k, (150, 160, 200))
        txt(x, 132, v, WHITE, 2 if len(v) < 5 else 1)
    if F["audible"]:
        d.rectangle((P - 54, 4, P - 6, 14), fill=MELON)
        txt(P - 52, 4, "HOERBAR", NAVY)
    return img.resize((W, W), Image.NEAREST)


def main():
    OUT.mkdir(exist_ok=True)
    versions = [("a-ticket-1962", "A  Ticket 1962", ticket()), ("b-nachtblau-plakat", "B  Nachtblau-Plakat", plakat()),
                ("c-fallblatt", "C  Fallblatt", fallblatt()), ("d-pixel", "D  Pixel", pixel())]
    for name, _, im in versions:
        im.save(OUT / f"{name}.png")
    pad, lab = 28, 44
    sheet = Image.new("RGB", (2 * W + 3 * pad, 2 * (W + lab) + 2 * pad), (24, 24, 26))
    sd = ImageDraw.Draw(sheet)
    for i, (_, title, im) in enumerate(versions):
        x, y = pad + (i % 2) * (W + pad), pad + (i // 2) * (W + lab + pad // 2)
        sd.text((x, y + 8), title, font=f(HELV, 24, 1), fill=WHITE)
        sheet.paste(im, (x, y + lab))
    sheet.save(OUT / "uebersicht.png")
    print(OUT / "uebersicht.png")


if __name__ == "__main__":
    main()
