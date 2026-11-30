#!/usr/bin/env python3
"""Zeigt das moderne Layout mit Beispieldaten verschiedener Airlines (entwuerfe/modern-*.png)."""
from PIL import Image, ImageDraw, ImageFont

import flugfenster_astrotoo as ff

APT = {"RGN": ("Yangon", 16.907, 96.133), "BKK": ("Bangkok", 13.690, 100.750), "DMK": ("Bangkok", 13.913, 100.607),
       "BLR": ("Bangalore", 13.198, 77.706), "DXB": ("Dubai", 25.253, 55.364), "SIN": ("Singapur", 1.350, 103.994),
       "HAN": ("Hanoi", 21.221, 105.807), "NRT": ("Tokio", 35.765, 140.386)}
MUSTER = [  # Rufzeichen, IATA, Airline, Typ, Kennung, von, nach, Höhe m, Steigrate m/s, Abstand m, Peilung, Fortschritt
    ("THA304", "TG304", "Thai Airways International", "A21N", "HS-TOE", "RGN", "BKK", 2340, -4, 3200, 95, .97),
    ("AIQ137", "FD137", "Thai AirAsia", "A20N", "HS-BBS", "DMK", "BLR", 1040, 8, 2600, 350, .02),
    ("UAE384", "EK384", "Emirates", "B77W", "A6-EGO", "DXB", "BKK", 3900, -6, 4100, 260, .93),
    ("SIA708", "SQ708", "Singapore Airlines", "A359", "9V-SMF", "SIN", "BKK", 9800, 0, 18000, 190, .7),
    ("VJC931", "VZ931", "Thai Vietjet Air", "A321", "HS-VKK", "HAN", "BKK", 6200, -9, 11000, 20, .82),
]


def fake(cs, iata, airline, typ, reg, fr, to, h, vs, dist, bear, prog):
    o, de = APT[fr], APT[to]
    lat = o[1] + (de[1] - o[1]) * prog
    lon = o[2] + (de[2] - o[2]) * prog
    a = {"hex": "abc123", "flight": cs, "t": typ, "r": reg, "track": ff.dist_bear(o[1], o[2], de[1], de[2])[1]}
    st = {"h": h, "vs": vs, "d": dist, "b": bear, "db": 74 - 20 * __import__("math").log10(max(.15, dist / 1000)) - 2 * dist / 1000,
          "gs": 230, "lat": lat, "lon": lon}
    st["audible"] = st["db"] >= ff.HEAR_DB
    rt = {"iata": iata, "airline": airline,
          "origin": {"iata": fr, "city": o[0], "lat": o[1], "lon": o[2]},
          "destination": {"iata": to, "city": de[0], "lat": de[1], "lon": de[2]}}
    return a, st, rt


def main():
    import sys
    ff.STYLE = sys.argv[1] if len(sys.argv) > 1 else "muc"
    out = ff.HERE / "entwuerfe"
    out.mkdir(exist_ok=True)
    imgs = []
    for m in MUSTER:
        im = ff.draw(*fake(*m), 0)
        im.save(out / f"{ff.STYLE}-{m[0][:3].lower()}.png")
        imgs.append((m[2], im))
    imgs.append(("Nichts in der Nähe", ff.draw(None, None, None, 14)))
    W, pad, lab = ff.W, 24, 40
    sheet = Image.new("RGB", (3 * W + 4 * pad, 2 * (W + lab) + 3 * pad), (22, 22, 24))
    sd = ImageDraw.Draw(sheet)
    fnt = ImageFont.truetype("/System/Library/Fonts/SFNS.ttf", 22)
    for i, (title, im) in enumerate(imgs):
        x, y = pad + (i % 3) * (W + pad), pad + (i // 3) * (W + lab + pad)
        sd.text((x, y + 6), title, font=fnt, fill=(235, 235, 240))
        sheet.paste(im, (x, y + lab))
    sheet.save(out / f"{ff.STYLE}-uebersicht.png")
    print(out / f"{ff.STYLE}-uebersicht.png")


if __name__ == "__main__":
    main()
