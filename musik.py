"""Musik vom Handy über die Box: liest auf dem Echo (LineageOS) die laufende Bluetooth-Wiedergabe, schickt Pause und Weiter
und hält den Echo auffindbar, solange kein Handy verbunden ist.

Auf allen anderen Geräten meldet stand() nur {"da": False}, dann zeigt die Oberfläche nichts davon.
Es laufen ausschließlich die festen Befehle unten, nie Text von außen.
"""
import os
import re
import subprocess
import threading
import time

BEFEHLE = {"pause": "cmd media_session dispatch pause", "weiter": "cmd media_session dispatch play",
           "vor": "cmd media_session dispatch next", "zurueck": "cmd media_session dispatch previous"}
# Macht den Echo für 5 Minuten auffindbar, ohne Android-Menü. Braucht WRITE_SECURE_SETTINGS, das Termux auf dem Echo hat.
SICHTBAR = ("am broadcast --user 0 -a me.jxl.echo.service.COMMAND -n me.jxl.echo.service/.Commands"
            " --ei argc 2 --es arg0 bt --es arg1 pair")
_cover = None


def kann():
    return os.path.exists("/system/bin/echo_service")


def ruf(befehl, roh=False):
    """Läuft mit den normalen Rechten der App (dazu einmalig DUMP), ohne Shell dazwischen."""
    teile = befehl.split()
    umgebung = {k: v for k, v in os.environ.items() if not k.startswith("LD_")} | {"PATH": "/system/bin"}
    ort = "/system/bin/"
    if teile[0] == "am":                           # das am von Android verweigert sich einer App, das von Termux nicht
        ort = os.environ.get("PREFIX", "/data/data/com.termux/files/usr") + "/bin/"
        umgebung["PATH"] = ort + ":/system/bin"
    aus = subprocess.run([ort + teile[0], *teile[1:]], capture_output=True, timeout=15, env=umgebung, cwd="/").stdout
    return aus if roh else aus.decode("utf-8", "replace")


def lies_sitzung(text, laufzeit):
    """Die Bluetooth-Wiedergabe aus "dumpsys media_session". laufzeit = Sekunden seit dem Einschalten."""
    for block in re.split(r"\n(?=    \S.*\(userId=)", text):
        if "package=com.android.bluetooth" not in block:
            continue
        m = re.search(r"state=PlaybackState \{state=(\d+), position=(-?\d+).*?speed=([\d.]+), updated=(\d+)", block)
        art, pos, tempo, seit = (int(m[1]), int(m[2]) / 1000, float(m[3]), int(m[4]) / 1000) if m else (0, 0, 0, 0)
        laeuft = art == 3
        if laeuft and seit:
            pos += max(0, laufzeit - seit) * (tempo or 1)
        d = re.search(r"metadata: ?size=\d+, description=(.*)", block)
        teile = [t.strip() for t in d[1].split(", ")] if d else []
        teile = ["" if t == "null" else t for t in teile]
        # Titel, Künstler, Album sind mit Komma getrennt. Hat der Titel selbst Kommas, gehören die vorderen Teile zu ihm.
        titel, artist, album = (", ".join(teile[:-2]), teile[-2], teile[-1]) if len(teile) >= 3 else (*teile, "", "", "")[:3]
        return {"laeuft": laeuft, "titel": titel, "artist": artist, "album": album, "pos": round(max(0, pos), 1)}
    return None


def lies_bluetooth(text):
    """Eigener Name, Auffindbarkeit und das verbundene Handy aus "dumpsys bluetooth_manager"."""
    name = re.search(r"^  name: (.*)", text, re.M)
    teil = re.split(r"\n\s*Profile: ", text.partition("Profile: A2dpSinkService")[2])[0]
    dran = re.search(r"mDevice: \S{17} ?\((.*)\) .*state=Connected\b", teil)
    return {"name": name[1].strip()[:40] if name else "", "geraet": dran[1].strip()[:40] if dran else "",
            "sichtbar": "ScanMode: SCAN_MODE_CONNECTABLE_DISCOVERABLE" in text}


def lies_cover(text):
    """Adresse des Handys und Kennung des Covers aus "dumpsys bluetooth_manager". Nur wenn es eindeutig ist, sonst lieber keins."""
    teil = text.partition("CoverArtStorage:")[2]
    funde = re.findall(r"^\s*((?:[0-9A-F]{2}:){5}[0-9A-F]{2}) \(1\):\s*\n\s+([0-9a-f-]{36})\b", teil, re.M)
    return funde[0] if len(funde) == 1 else None


def bild():
    """Das Cover als Bilddatei oder None."""
    f = _cover
    if not f or not kann():
        return None
    b = ruf(f"content read --uri content://com.android.bluetooth.avrcpcontroller.AvrcpCoverArtProvider?device={f[0]}&uuid={f[1]}", True)
    return b if b.startswith((b"\x89PNG", b"\xff\xd8")) else None


def stand():
    global _cover
    if not kann():
        return {"da": False}
    try:
        text = ruf("dumpsys bluetooth_manager")
        b = lies_bluetooth(text)
        if not b["name"]:
            return {"da": False}                   # Bluetooth aus oder keine Leserechte
        s = lies_sitzung(ruf("dumpsys media_session"), time.clock_gettime(time.CLOCK_BOOTTIME)) if b["geraet"] else None
        _cover = lies_cover(text) if s and s["titel"] else None
    except (OSError, subprocess.SubprocessError):
        return {"da": False}
    return {"da": True, **b, **(s or {}), "bild": "/api/musik/bild?" + _cover[1] if _cover else ""}


def halte_sichtbar():
    """Läuft im Hintergrund: Ohne verbundenes Handy ist der Echo immer auffindbar, mit Handy lässt er es in Ruhe."""
    while True:
        try:
            b = lies_bluetooth(ruf("dumpsys bluetooth_manager"))
            if b["name"] and not b["geraet"] and not b["sichtbar"]:
                ruf(SICHTBAR)
        except (OSError, subprocess.SubprocessError):
            pass
        time.sleep(20)


def starte():
    if kann():
        threading.Thread(target=halte_sichtbar, daemon=True).start()


def tu(was):
    if was not in BEFEHLE or not kann():
        raise ValueError("unbekannter Befehl")
    ruf(BEFEHLE[was])
    return {"ok": True}
