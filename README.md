# Flugfenster

Zeigt die Flüge, die man gerade aus dem Fenster sieht: Flugnummer, Airline, woher und wohin, Höhe, Entfernung und wo am Himmel („30° links, 5° hoch“). Gedacht für einen Echo Show mit LineageOS, läuft aber in jedem Browser.

## Starten am Mac

```bash
python3 server.py
```

Dann http://127.0.0.1:8765 öffnen. Beim ersten Start öffnet sich „Ausrichten“: Standort, Blickrichtung des Fensters, Sichtfeld, Umkreis, eigene Höhe. Wird im Browser gespeichert.

Feste Werte per Link gehen auch: `?lat=13.7466&lon=100.5347&dir=90&fov=100&rad=30&alt=30`

## Datenquellen

- Flugzeuge: adsb.fi (1 Abruf/s, nur privat, Quelle nennen), Ersatz adsb.lol (500 Abrufe am Tag). Der Server reicht die Abfrage weiter.
- Route: adsbdb.com und hexdb.io über das Rufzeichen. Beide kennen nur die übliche Route und liegen teils daneben. Gezeigt wird die, die zu Ort, Flugrichtung und Höhe passt, sonst „Route unbekannt“.
- Alle 10 Sekunden neu, dazwischen werden die Positionen weitergerechnet.
- Kleine Karte rechts: Esri World Dark Gray. Große 3D-Karte: MapLibre 4.7.1 mit OpenFreeMap-Vektorkacheln (frei, ohne Schlüssel), eigener Apple-Maps-artiger Stil in `map3d.js`, tags hell, nachts dunkel.
- Karten der Echo-Ansicht (`echo/grund.js`): OpenFreeMap für Wasser, Orte und Straßen, Höhen aus den Terrain Tiles auf AWS (Terrarium-Format), Stadtlichter aus NASA Black Marble 2016 über GIBS. Alles frei und ohne Schlüssel. Flugzeugsymbole aus echten Maßen gezeichnet (`echo/formen.js`).
- 3D: three.js 0.160. `view3d.js` Fensterblick, `planes3d.js` Flugzeugtypen mit Airline-Lackierung (nur Farben, keine Logos), `modelle.html` zeigt alle Modelle zum Prüfen.
- Standard ist der Echo-Modus (leicht, ohne 3D): Fensterblick als 2D-Himmel, Karte mit MapLibre flach und leicht gekippt (`map2d.js`), Flugzeuge als Umrisse je Bauform. `?view=3d` schaltet die schwere 3D-Fassung ein (nur für starke Geräte), `?view=2d` nur den Himmel ohne Karte.
- Ansicht oben umschalten: Auto (Fenster, wenn etwas zu hören ist, sonst nach 20 s Karte), Fenster, Karte.
- Schrift: Inter Tight von Google Fonts.
- „Zu hören“ ist eine Schätzung: Lautstärke aus Luftlinie, Steigflug (+7 dB) und Größe (+3 dB), hörbar ab etwa 52 dB. Grenze `HEAR_DB` in `index.html`.
- Testzeit setzen: `&t=2026-11-29T15:30:00Z` (für Tag, Dämmerung, Nacht).

## Echo-Ansicht (`/echo/`)

München-Stil wie auf dem Astrotoo, für Touch. Mit `?demo` laufen feste Testflüge um Köln.

- Antippen: Details. Wischen links/rechts: nächster Flug. Wischen hoch oder Karte antippen: große Karte. Karte ziehen und mit zwei Fingern zoomen.
- Dock unten: Flug, große Karte, Liste (mit Anzahl), Einstellungen. Nach 60 s ohne Berührung geht es aus Details, Liste und Einstellungen zurück zum Flug, die große Karte bleibt.
- Glas: kein `backdrop-filter`, sondern eine einmal gerechnete unscharfe 320-px-Kopie der Karte, die hinter Dock und Insel mitwandert.
- Standort: Einstellungen → Ort oder Adresse eintippen. Beim Tippen Vorschläge von Photon, mit Enter Suche über OpenStreetMap (Nominatim, höchstens 1 Abruf/s). Der Echo hat kein GPS.
- Flug verfolgen (Reiter Liste): Flugnummer (LH 400), Rufzeichen (DLH9CJ) oder Kennzeichen (D-AIXE) eintippen, dann Weltkarte mit Strecke und Restzeit (`fern.js`). Der Flug bleibt über einen Neustart gespeichert (`flug` in den Einstellungen).
- Viele Airlines funken in Europa nicht ihre Flugnummer (Stichprobe 23.12.2026: nur 35 bis 37 % reine Ziffern um Köln und Frankfurt). Dann sucht `suche_strecke()` Flugzeuge derselben Airline auf derselben Strecke, und man wählt aus. Das ist eine Vermutung, keine sichere Zuordnung.
- Ohne Signal länger als 90 s (Ozean) wird die Position entlang der Strecke geschätzt und so beschriftet. Die geflogene Linie ist die kürzeste Strecke, nicht die echte Flugspur.
- Hell/Dunkel/Auto in den Einstellungen, Auto nach Sonnenstand am Standort. Zum Testen `?modus=dunkel`.
- `feder.js`: Federn werden vorberechnet und laufen auf der Grafikeinheit (nur transform/opacity). Keine Breiten, Höhen, Filter oder Canvas pro Bild animieren.
- `karte.js`: Karte wird je Standort einmal in sechs Maßstäben gerechnet und als Bild gespeichert. Nach Änderung am Aussehen `STIL` hochzählen.
- Routen werden gegen Ort, Flugrichtung und Höhe geprüft (`passung()` in `strecke.js`, gleiche Regel als `passt()` in `server.py`).
- Der Umkreis zählt nur waagerecht am Boden. Die Flughöhe spielt keine Rolle.
- Hausschrift liegt nur lokal (`astrotoo/fonts`, lizenziert, nicht in Git). Ohne sie erscheint Barlow.
- Standort, Umkreis, Karten, Logos und Fehler liegen in `daten/` (nicht in Git).

## Auf den Echo Show

Im Einsatz auf einem Echo Show 8 der 2. Generation (`athena`) mit LineageOS 18.1. Andere Modelle sind nicht getestet, ebenso wenig diese Schritte auf einem frischen Gerät.

**Achtung:** Entsperren und LineageOS löschen alles auf dem Echo und können ihn unbrauchbar machen. Ob es geht, hängt vom Modell und der Fire-OS-Version ab. Anleitung und Images: [lineageos-echo-kiosk-satellite](https://github.com/jxlarrea/lineageos-echo-kiosk-satellite).

1. Echo entsperren und LineageOS aufspielen (siehe oben).
2. Termux, Termux:Boot (beide aus F-Droid) und Fully Kiosk installieren, alle drei einmal öffnen.
3. In Termux, ohne Konto und ohne Schlüssel:

```bash
curl -fsSLO https://raw.githubusercontent.com/m0kuza1/flugfenster/main/geraet/einrichten.sh && bash einrichten.sh
```

4. Echo neu starten. Der erste Start lädt rund 60 MB.
5. Fully Kiosk: Startseite `http://127.0.0.1:8765/echo/`.
6. Auf dem Echo unter Einstellungen den eigenen Ort eintippen.

Für den Musikmodus (Musik vom Handy über Bluetooth) braucht Termux ein zusätzliches Recht, einmal vom Computer aus: `adb shell pm grant com.termux android.permission.DUMP`. Damit Titel und Tasten ankommen, war auf dem Show 8 außerdem `adb shell setprop persist.bluetooth.enablenewavrcp false` mit Root und ein Neustart nötig.

## Updates aus der Ferne

`geraet/waechter.py` fragt regelmäßig den Zweig `main` ab (normal stündlich), probiert die neue Version auf einem Nebenport, schaltet um und geht zurück, wenn die Oberfläche kein Lebenszeichen schickt. Wer keine Updates möchte, trägt in `~/flugfenster/geraet.json` einen anderen Zweig ein, zum Beispiel aus einer eigenen Kopie. Der Zweig `stable` ist zurzeit deutlich älter. Der Wächter selbst wird nicht automatisch erneuert.

## Grenzen

- Kein Kamerabild, sondern eine gezeichnete Himmel-Ansicht.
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
