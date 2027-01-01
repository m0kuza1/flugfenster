"""Musik vom Handy über die Box: liest auf dem Echo (LineageOS) die laufende Bluetooth-Wiedergabe und schickt Pause, Weiter, Koppeln.

Auf allen anderen Geräten meldet stand() nur {"da": False}, dann zeigt die Oberfläche nichts davon.
Es laufen ausschließlich die festen Befehle unten, nie Text von außen.
"""
import os
import re
import subprocess
import threading
import time

BEFEHLE = {"pause": "cmd media_session dispatch pause", "weiter": "cmd media_session dispatch play",
           "vor": "cmd media_session dispatch next", "zurueck": "cmd media_session dispatch previous",
           "koppeln": "am start --user 0 -a android.settings.BLUETOOTH_SETTINGS"}
ZURUECK = "am start --user 0 -n de.ozerov.fully/.MainActivity"
KOPPELZEIT = 180                                   # so lange bleibt die Bluetooth-Seite höchstens offen
_cover = None
_koppelt = False
_schloss = threading.Lock()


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
    """Eigener Name, Sichtbarkeit und das verbundene Handy aus "dumpsys bluetooth_manager"."""
    name = re.search(r"^  name: (.*)", text, re.M)
    teil = re.split(r"\n\s*Profile: ", text.partition("Profile: A2dpSinkService")[2])[0]
    dran = re.search(r"mDevice: \S{17} ?\((.*)\) .*state=Connected\b", teil)
    return {"name": name[1].strip()[:40] if name else "", "geraet": dran[1].strip()[:40] if dran else ""}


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
    return {"da": True, **b, "koppelt": _koppelt, **(s or {}), "bild": "/api/musik/bild?" + _cover[1] if _cover else ""}


def warte_auf_handy():
    """Holt das Flugfenster nach vorn, sobald das Handy verbunden ist, spätestens nach KOPPELZEIT."""
    global _koppelt
    ende = time.monotonic() + KOPPELZEIT
    try:
        while time.monotonic() < ende:
            time.sleep(2)
            try:
                if lies_bluetooth(ruf("dumpsys bluetooth_manager"))["geraet"]:
                    time.sleep(2)
                    break
            except (OSError, subprocess.SubprocessError):
                pass
        ruf(ZURUECK)
    finally:
        _koppelt = False


def tu(was):
    global _koppelt
    if was not in BEFEHLE or not kann():
        raise ValueError("unbekannter Befehl")
    with _schloss:
        ruf(BEFEHLE[was])
        if was == "koppeln" and not _koppelt:
            _koppelt = True
            threading.Thread(target=warte_auf_handy, daemon=True).start()
    return {"ok": True}
