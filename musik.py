"""Musik vom Handy über die Box: liest auf dem Echo (LineageOS) die laufende Bluetooth-Wiedergabe und schickt Pause, Weiter, Koppeln.

Auf allen anderen Geräten meldet stand() nur {"da": False}, dann zeigt die Oberfläche nichts davon.
Es laufen ausschließlich die festen Befehle unten, nie Text von außen.
"""
import os
import re
import shutil
import subprocess
import threading
import time

BEFEHLE = {"pause": "cmd media_session dispatch pause", "weiter": "cmd media_session dispatch play",
           "vor": "cmd media_session dispatch next", "zurueck": "cmd media_session dispatch previous",
           "koppeln": "echo_service bt pair"}
KOPPELZEIT = 300                                   # so lange bleibt der Echo nach "Verbinden" sichtbar
_koppelt = 0
_schloss = threading.Lock()


def kann():
    return os.path.exists("/system/bin/echo_service")


def ruf(befehl):
    """Über den eigenen adb-Zugang des Geräts (Rechte der Shell), sonst direkt."""
    adb = shutil.which("adb")
    if adb:
        r = subprocess.run([adb, "-s", "127.0.0.1:5555", "shell", befehl], capture_output=True, timeout=6)
        if r.returncode == 0:
            return r.stdout.decode("utf-8", "replace")
        subprocess.run([adb, "connect", "127.0.0.1:5555"], capture_output=True, timeout=6)
    r = subprocess.run(["/system/bin/sh", "-c", befehl], capture_output=True, timeout=6)
    return r.stdout.decode("utf-8", "replace")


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


def lies_geraet(text):
    """Name des verbundenen Handys aus "echo_service bt"."""
    m = re.search(r"^\s*(.+?)\s*[,:(-]+\s*connected\b", text, re.M | re.I)
    return m[1].strip()[:40] if m and not m[1].lower().startswith(("not", "no ")) else ""


def stand():
    global _koppelt
    if not kann():
        return {"da": False}
    with open("/proc/uptime", encoding="ascii") as f:
        laufzeit = float(f.read().split()[0])
    s = lies_sitzung(ruf("dumpsys media_session"), laufzeit) or {}
    geraet = lies_geraet(ruf("echo_service bt")) or ("Handy" if s.get("titel") else "")
    if geraet:
        _koppelt = 0
    return {"da": True, "geraet": geraet, "koppelt": time.time() - _koppelt < KOPPELZEIT, **s}


def tu(was):
    global _koppelt
    if was not in BEFEHLE or not kann():
        raise ValueError("unbekannter Befehl")
    with _schloss:
        ruf(BEFEHLE[was])
        if was == "koppeln":
            _koppelt = time.time()
    return {"ok": True}
