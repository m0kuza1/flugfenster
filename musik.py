"""Musik vom Handy über die Box: liest auf dem Echo (LineageOS) die laufende Bluetooth-Wiedergabe und schickt Pause, Weiter, Koppeln.

Auf allen anderen Geräten meldet stand() nur {"da": False}, dann zeigt die Oberfläche nichts davon.
Es laufen ausschließlich die festen Befehle unten, nie Text von außen.
"""
import os
import re
import subprocess
import threading
from pathlib import Path

import geraeteshell

DATEN = Path(os.environ.get("FLUGFENSTER_DATEN") or Path(__file__).resolve().parent / "daten")
BEFEHLE = {"pause": "cmd media_session dispatch pause", "weiter": "cmd media_session dispatch play",
           "vor": "cmd media_session dispatch next", "zurueck": "cmd media_session dispatch previous",
           "koppeln": "echo_service bt pair"}
_cover = None
_schloss = threading.Lock()


def kann():
    return os.path.exists("/system/bin/echo_service")


def ruf(befehl, roh=False):
    aus = geraeteshell.shell(befehl, DATEN)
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
    """Aus "echo_service bt": on as <Name>, plays what phones send, discoverable, paired with <Handy> (connected), <anderes>"""
    m = re.match(r"\s*on as (.*?), plays (?:what phones send|to headphones and speakers)(, discoverable)?(?:, paired with (.*))?", text)
    if not m:
        return {"name": "", "koppelt": False, "geraet": ""}
    dran = re.search(r"(?:^|\), |, )?([^,()]+(?:\([^()]*\))?[^,()]*?) \(connected\)", m[3] or "")
    return {"name": m[1], "koppelt": bool(m[2]), "geraet": dran[1].strip()[:40] if dran else ""}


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
    b = ruf(f"content read --uri 'content://com.android.bluetooth.avrcpcontroller.AvrcpCoverArtProvider?device={f[0]}&uuid={f[1]}'", True)
    return b if b.startswith((b"\x89PNG", b"\xff\xd8")) else None


def stand():
    global _cover
    if not kann():
        return {"da": False}
    try:
        b = lies_bluetooth(ruf("echo_service bt"))
        s = lies_sitzung(ruf("dumpsys media_session"), float(ruf("cat /proc/uptime").split()[0])) if b["geraet"] else None
        _cover = lies_cover(ruf("dumpsys bluetooth_manager")) if s and s["titel"] else None
    except (OSError, geraeteshell.Zugang, subprocess.SubprocessError):
        return {"da": False}                       # ohne Zugang gibt es keinen Musikmodus
    return {"da": True, **b, **(s or {}), "bild": "/api/musik/bild?" + _cover[1] if _cover else ""}


def tu(was):
    if was not in BEFEHLE or not kann():
        raise ValueError("unbekannter Befehl")
    with _schloss:
        ruf(BEFEHLE[was])
    return {"ok": True}
