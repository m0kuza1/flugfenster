#!/usr/bin/env python3
"""Wächter: hält das Flugfenster am Laufen und holt neue Versionen selbst.

Läuft getrennt von der App. Ist die App kaputt, kann er trotzdem die Reparatur laden.

Ordner auf dem Gerät (~/flugfenster):
  waechter.py   dieses Skript, außerhalb der Versionen
  geraet.json   {"id": "kollege", "zweig": "stable"}
  repo.git      Spiegel des GitHub-Repos (Schlüssel darf nur lesen)
  versionen/    fertige Versionen, "aktuell" zeigt auf die laufende
  daten/        Einstellungen, Karten, Logos, Fehler: überstehen jedes Update

Ablauf eines Updates: holen, auf einem Testport starten und prüfen, umschalten, beobachten.
Meldet sich die Oberfläche danach nicht, geht er zurück und fasst diese Version nie wieder an.
Aus der Ferne einstellen: geraete/<id>.json im Repo, z. B. {"rev": 2, "lat": 50.94, "lon": 6.96}.
"""
import io
import json
import os
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.request
from pathlib import Path

BASIS = Path(os.environ.get("FLUGFENSTER_BASIS") or Path(__file__).resolve().parent)
PORT = int(os.environ.get("FLUGFENSTER_PORT", 8765))
ABSTAND = int(os.environ.get("FLUGFENSTER_ABSTAND", 3600))        # Sekunden zwischen zwei Nachfragen
GEDULD = int(os.environ.get("FLUGFENSTER_GEDULD", 150))           # so lange darf die neue Oberfläche brauchen
REPO, VERSIONEN, DATEN, AKTUELL = BASIS / "repo.git", BASIS / "versionen", BASIS / "daten", BASIS / "aktuell"


def log(text):
    zeile = time.strftime("%Y-%m-%d %H:%M:%S ") + text
    print(zeile, flush=True)
    DATEN.mkdir(parents=True, exist_ok=True)
    datei = DATEN / "waechter.log"
    if datei.is_file() and datei.stat().st_size > 200_000:
        os.replace(datei, DATEN / "waechter.alt.log")
    with datei.open("a", encoding="utf-8") as f:
        f.write(zeile + "\n")


def lies(pfad, sonst):
    try:
        return json.loads(Path(pfad).read_text("utf-8"))
    except (OSError, ValueError):
        return sonst


def schreib(pfad, wert):
    tmp = Path(str(pfad) + ".neu")
    tmp.write_text(json.dumps(wert, ensure_ascii=False), "utf-8")
    os.replace(tmp, pfad)


def git(*a, roh=False):
    r = subprocess.run(["git", f"--git-dir={REPO}", *a], capture_output=True, timeout=300, check=True,
                       env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
    return r.stdout if roh else r.stdout.decode().strip()


def hol(port, pfad):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}{pfad}", timeout=5) as r:
        return r.read()


def status(port):
    try:
        return json.loads(hol(port, "/api/status"))
    except Exception:
        return None


def starte(sha, port, daten=DATEN):
    env = {**os.environ, "FLUGFENSTER_DATEN": str(daten), "FLUGFENSTER_VERSION": sha, "PYTHONDONTWRITEBYTECODE": "1"}
    ordner = VERSIONEN / sha
    with open(os.devnull, "w") as weg:
        return subprocess.Popen([sys.executable, "server.py", "--port", str(port)], cwd=ordner, env=env, stdout=weg, stderr=weg)


def stoppe(p):
    if p and p.poll() is None:
        p.terminate()
        try:
            p.wait(8)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


def antwortet(p, port, sha, sek=25):
    ende = time.time() + sek
    while time.time() < ende and p.poll() is None:
        s = status(port)
        if s and s.get("version") == sha:
            return True
        time.sleep(.5)
    return False


def auspacken(sha):
    ziel = VERSIONEN / sha
    if ziel.is_dir():
        return
    tmp = VERSIONEN / (sha + ".teil")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    with tarfile.open(fileobj=io.BytesIO(git("archive", "--format=tar", sha, roh=True))) as t:
        t.extractall(tmp)                                          # nur unser eigenes Repo
    os.replace(tmp, ziel)


def probe(sha):
    """Neue Version auf einem Nebenport starten, ohne die laufende anzufassen."""
    daten = BASIS / "probe-daten"
    p = starte(sha, PORT + 1, daten)
    try:
        return antwortet(p, PORT + 1, sha) and all(hol(PORT + 1, x) for x in ("/echo/", "/echo/app.js", "/echo/feder.js", "/echo/karte.js"))
    except Exception:
        return False
    finally:
        stoppe(p)
        shutil.rmtree(daten, ignore_errors=True)


def laufende():
    return AKTUELL.resolve().name if AKTUELL.exists() else None


def umschalten(sha):
    tmp = BASIS / "aktuell.neu"
    if tmp.is_symlink():
        tmp.unlink()
    tmp.symlink_to(VERSIONEN / sha)
    os.replace(tmp, AKTUELL)


def oberflaeche_lebt(p, sha):
    ende = time.time() + GEDULD
    while time.time() < ende and p.poll() is None:
        s = status(PORT)
        if s and s["puls"]["version"] == sha:
            return True
        time.sleep(1)
    return False


def fernwerte(sha, gid):
    """Einstellungen aus dem Repo übernehmen, jede Nummer (rev) genau einmal."""
    try:
        neu = json.loads(git("show", f"{sha}:geraete/{gid}.json"))
    except (subprocess.SubprocessError, ValueError):
        return
    merk = DATEN / "fernwerte.json"
    if neu.get("rev", 0) <= lies(merk, {}).get("rev", 0):
        return
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}/api/einstellungen", headers={"X-Flugfenster": "1"},
                                 data=json.dumps({k: v for k, v in neu.items() if k != "rev"}).encode())
    urllib.request.urlopen(req, timeout=5).read()
    schreib(merk, {"rev": neu["rev"]})
    log(f"Einstellungen aus der Ferne übernommen (Nr. {neu['rev']})")


def update(prozess, cfg):
    """Gibt den danach laufenden Prozess zurück."""
    zweig = cfg.get("zweig", "stable")
    git("fetch", "--quiet", "origin", f"+refs/heads/{zweig}:refs/heads/{zweig}")
    neu, alt = git("rev-parse", f"refs/heads/{zweig}"), laufende()
    schlecht = lies(DATEN / "schlecht.json", [])
    if neu != alt and neu not in schlecht:
        auspacken(neu)
        if not probe(neu):
            schreib(DATEN / "schlecht.json", (schlecht + [neu])[-50:])
            log(f"{neu[:8]} startet nicht, bleibe bei {str(alt)[:8]}")
        else:
            s = status(PORT)
            schaut_zu = bool(s and time.time() - s["puls"]["zeit"] < 90)  # Ist gerade eine Oberfläche offen?
            stoppe(prozess)
            umschalten(neu)
            prozess = starte(neu, PORT)
            gut = antwortet(prozess, PORT, neu) and (not schaut_zu or oberflaeche_lebt(prozess, neu))
            if gut or not alt:
                log(f"Neue Version {neu[:8]} läuft")
                behalten = {neu, alt}
                for v in VERSIONEN.iterdir():
                    if v.name not in behalten:
                        shutil.rmtree(v, ignore_errors=True)
            else:
                schreib(DATEN / "schlecht.json", (schlecht + [neu])[-50:])
                stoppe(prozess)
                umschalten(alt)
                prozess = starte(alt, PORT)
                antwortet(prozess, PORT, alt)
                log(f"{neu[:8]} zeigt nichts an, zurück auf {alt[:8]}")
    if prozess and status(PORT):
        fernwerte(neu, cfg.get("id", ""))
    return prozess


def main():
    DATEN.mkdir(parents=True, exist_ok=True)
    VERSIONEN.mkdir(exist_ok=True)
    prozess, naechstes, start = None, 0, 0
    if laufende():
        prozess, start = starte(laufende(), PORT), time.time()
        antwortet(prozess, PORT, laufende())
    log(f"Wächter gestartet, Version {str(laufende())[:8]}")
    try:
        while True:
            if prozess and prozess.poll() is not None and time.time() - start > 10:
                log("App war weg, starte neu")
                prozess, start = starte(laufende(), PORT), time.time()
            if time.time() >= naechstes:
                try:
                    prozess = update(prozess, lies(BASIS / "geraet.json", {}))
                    naechstes = time.time() + ABSTAND
                except Exception as e:                             # kein Netz, GitHub weg: später nochmal
                    log(f"Update gerade nicht möglich: {e.__class__.__name__}")
                    naechstes = time.time() + min(ABSTAND, 300)
                if laufende() and (prozess is None or prozess.poll() is not None):
                    prozess, start = starte(laufende(), PORT), time.time()
            time.sleep(1)
    finally:
        stoppe(prozess)


if __name__ == "__main__":
    import signal
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    main()
