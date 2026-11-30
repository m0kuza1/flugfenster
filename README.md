# Flugfenster

Zeigt die Flüge, die man gerade aus dem Fenster sieht: Flugnummer, Airline, woher und wohin, Höhe, Entfernung und wo am Himmel („30° links, 5° hoch“). Gedacht für einen gejailbreakten Echo Show 5 oder 8 (1. Generation) mit LineageOS, läuft aber in jedem Browser.

## Starten am Mac

```bash
python3 server.py
```

Dann http://127.0.0.1:8765 öffnen. Beim ersten Start öffnet sich „Ausrichten“: Standort, Blickrichtung des Fensters, Sichtfeld, Umkreis, eigene Höhe. Wird im Browser gespeichert.

Feste Werte per Link gehen auch: `?lat=13.7466&lon=100.5347&dir=90&fov=100&rad=30&alt=30`

## Datenquellen

- Flugzeuge: adsb.lol (frei, ohne Schlüssel). Der Server reicht die Abfrage weiter, weil adsb.lol keinen direkten Browser-Abruf erlaubt.
- Route: adsbdb.com über das Rufzeichen. Das ist die übliche Route der Flugnummer, nicht immer der heutige Flug.
- Alle 10 Sekunden neu, dazwischen werden die Positionen weitergerechnet.
- Kleine Karte rechts: Esri World Dark Gray. Große 3D-Karte: MapLibre 4.7.1 mit OpenFreeMap-Vektorkacheln (frei, ohne Schlüssel), eigener Apple-Maps-artiger Stil in `map3d.js`, tags hell, nachts dunkel.
- 3D: three.js 0.160. `view3d.js` Fensterblick, `planes3d.js` Flugzeugtypen mit Airline-Lackierung (nur Farben, keine Logos), `modelle.html` zeigt alle Modelle zum Prüfen.
- Standard ist der Echo-Modus (leicht, ohne 3D): Fensterblick als 2D-Himmel, Karte mit MapLibre flach und leicht gekippt (`map2d.js`), Flugzeuge als Umrisse je Bauform. `?view=3d` schaltet die schwere 3D-Fassung ein (nur für starke Geräte), `?view=2d` nur den Himmel ohne Karte.
- Ansicht oben umschalten: Auto (Fenster, wenn etwas zu hören ist, sonst nach 20 s Karte), Fenster, Karte.
- Schrift: Inter Tight von Google Fonts.
- „Zu hören“ ist eine Schätzung: Lautstärke aus Luftlinie, Steigflug (+7 dB) und Größe (+3 dB), hörbar ab etwa 52 dB. Grenze `HEAR_DB` in `index.html`.
- Testzeit setzen: `&t=2026-11-29T15:30:00Z` (für Tag, Dämmerung, Nacht).

## Auf den Echo Show

1. Jailbreak und LineageOS nach der Anleitung von Derek Seaman (nur Echo Show 5 Gen 1/2 und 8 Gen 1, Fire OS 6.5.7.1).
2. Variante A: `server.py` läuft auf einem Rechner im WLAN mit `python3 server.py --lan`, der Echo öffnet `http://<IP>:8765` in Fully Kiosk Browser.
3. Variante B: Termux auf dem Echo, dort `pkg install python`, Ordner kopieren, `python server.py` per Termux:Boot beim Start, Fully Kiosk auf `http://127.0.0.1:8765`.
4. Blickrichtung einmal mit dem Kompass am Handy messen und unter „Ausrichten“ eintragen.

## Grenzen

- Kein Kamerabild (Kamera läuft unter LineageOS nicht), deshalb Himmel-Ansicht statt AR.
- Echo hat keinen Kompass: Richtung wird einmal eingestellt.
- Flugzeuge ohne ADS-B-Empfänger in der Nähe fehlen. Route kann bei Sonderflügen falsch sein.

## Auf dem Divoom Astrotoo

Das Astrotoo hat keinen Browser. `astrotoo/flugfenster_astrotoo.py` malt deshalb alle 20 Sekunden eine Flugkarte (480 × 480) und tauscht damit den Hintergrund einer eigenen Uhr „Flugfenster“ auf dem Gerät. Die Uhrzeit oben rechts zeichnet das Gerät selbst.

```bash
~/.venvs/flugfenster/bin/python astrotoo/flugfenster_astrotoo.py --ip 192.168.1.111
```

- Einmalig: `python3 -m venv ~/.venvs/flugfenster && ~/.venvs/flugfenster/bin/pip install Pillow`
- Nur Bild malen ohne Gerät: `--nur-bild` (schreibt `astrotoo/vorschau.jpg`). Standort und Umkreis: `--lat --lon --alt --rad`.
- Schnittstelle: Divoom LAN-API auf Port 9000 (`Device/CreateLocalClock`, `Device/ReplaceClockDialBgFile`), siehe github.com/DivoomDevelop/divoom-wifi-python.
- Wiederherstellbar: Es wird nur eine neue Uhr angelegt (Nummer steht in `astrotoo/zustand.json`, erste war 60001). Nichts Vorhandenes wird geändert oder gelöscht. Zurück: in der Divoom-App eine andere Uhr wählen. Zustand vor dem ersten Schreiben liegt in `astrotoo/sicherung/`.
- Neues Bild wird nur gesendet, wenn sich sichtbar etwas ändert, spätestens alle 5 Minuten.
