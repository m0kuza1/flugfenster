"""Führt feste Befehle mit den Rechten der Android-Shell aus, über adb auf dem Gerät selbst (127.0.0.1:5555).

Nur Standardbibliothek: spricht das adb-Protokoll direkt und meldet sich mit einem eigenen Schlüssel an.
Der Schlüssel liegt in FLUGFENSTER_DATEN/adb und gilt erst, wenn er auf dem Gerät einmal zugelassen wurde.
"""
import base64
import socket
import struct
import subprocess

CNXN, AUTH, OPEN, OKAY, CLSE, WRTE = (int.from_bytes(n, "little") for n in (b"CNXN", b"AUTH", b"OPEN", b"OKAY", b"CLSE", b"WRTE"))
SHA1 = bytes.fromhex("3021300906052b0e03021a05000414")


class Zugang(Exception):
    """Das Gerät lässt diesen Schlüssel (noch) nicht zu."""


def schluessel(ordner):
    """n, e, d aus dem Schlüssel; legt ihn beim ersten Mal an."""
    pfad = ordner / "adb" / "schluessel"
    if not pfad.is_file():
        pfad.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ssh-keygen", "-q", "-t", "rsa", "-b", "2048", "-m", "PEM", "-N", "", "-C", "flugfenster", "-f", str(pfad)], check=True, timeout=60)
    der = base64.b64decode("".join(z for z in pfad.read_text("ascii").splitlines() if "-----" not in z))
    zahlen, i = [], 0

    def laenge(i):
        n = der[i]
        return (n, i + 1) if n < 128 else (int.from_bytes(der[i + 1:i + 1 + (n & 127)], "big"), i + 1 + (n & 127))
    _, i = laenge(1)                                       # Hülle, darin: Fassung, n, e, d, ...
    while len(zahlen) < 4:
        n, i = laenge(i + 1)
        zahlen.append(int.from_bytes(der[i:i + n], "big"))
        i += n
    return tuple(zahlen[1:])


def oeffentlich(ordner):
    """Der öffentliche Teil als Zeile für /data/misc/adb/adb_keys."""
    n, e, _ = schluessel(ordner)
    roh = struct.pack("<II", 64, -pow(n, -1, 1 << 32) % (1 << 32)) + n.to_bytes(256, "little") + pow(2, 4096, n).to_bytes(256, "little") + struct.pack("<I", e)
    return base64.b64encode(roh).decode() + " flugfenster"


def unterschrift(token, n, d):
    block = b"\0\1" + b"\xff" * (256 - 3 - len(SHA1) - len(token)) + b"\0" + SHA1 + token
    return pow(int.from_bytes(block, "big"), d, n).to_bytes(256, "big")


def shell(befehl, ordner, port=5555, frist=6):
    n, _, d = schluessel(ordner)
    with socket.create_connection(("127.0.0.1", port), timeout=frist) as s:
        def sende(art, a, b, daten=b""):
            s.sendall(struct.pack("<6I", art, a, b, len(daten), sum(daten) & 0xFFFFFFFF, art ^ 0xFFFFFFFF) + daten)

        def lies(anzahl):
            teile = b""
            while len(teile) < anzahl:
                t = s.recv(anzahl - len(teile))
                if not t:
                    raise ConnectionError("adb hat aufgelegt")
                teile += t
            return teile

        def hol():
            art, a, b, laenge, _, _ = struct.unpack("<6I", lies(24))
            if laenge > 1 << 20:
                raise ConnectionError("unerwartete Antwort")
            return art, a, b, lies(laenge)
        sende(CNXN, 0x01000000, 1 << 18, b"host::flugfenster\0")
        versucht = False
        while True:
            art, a, b, daten = hol()
            if art == CNXN:
                break
            if art == AUTH and a == 1 and not versucht:
                versucht = True
                sende(AUTH, 2, 0, unterschrift(daten, n, d))
            else:
                raise Zugang("Schlüssel nicht zugelassen")
        sende(OPEN, 1, 0, b"exec:" + befehl.encode() + b"\0")
        aus = b""
        while True:
            art, a, b, daten = hol()
            if art == WRTE:
                aus += daten
                sende(OKAY, 1, a)
            elif art == CLSE:
                return aus
