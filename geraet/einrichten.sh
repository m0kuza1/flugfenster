#!/data/data/com.termux/files/usr/bin/bash
# Einmal in Termux auf dem Echo ausführen:  bash einrichten.sh <git-adresse> <geraete-name> <zweig>
# Noch nicht auf einem echten Echo getestet.
set -e
ADRESSE="$1"; NAME="$2"; ZWEIG="${3:-stable}"
[ -n "$ADRESSE" ] && [ -n "$NAME" ] || { echo "Aufruf: bash einrichten.sh <git-adresse> <geraete-name> <zweig>"; exit 1; }
pkg install -y python git openssh
[ -f ~/.ssh/id_ed25519 ] || ssh-keygen -q -t ed25519 -N "" -C "flugfenster-$NAME" -f ~/.ssh/id_ed25519
echo "Diesen Schlüssel bei GitHub als Deploy Key OHNE Schreibrecht eintragen:"; cat ~/.ssh/id_ed25519.pub
read -r -p "Fertig? Enter drücken. " _
mkdir -p ~/flugfenster ~/.termux/boot; cd ~/flugfenster
[ -d repo.git ] || git clone --bare --depth 1 --single-branch -b "$ZWEIG" "$ADRESSE" repo.git
git --git-dir=repo.git show "$ZWEIG:geraet/waechter.py" > waechter.py
printf '{"id": "%s", "zweig": "%s"}\n' "$NAME" "$ZWEIG" > geraet.json
cat > ~/.termux/boot/flugfenster <<'S'
#!/data/data/com.termux/files/usr/bin/sh
termux-wake-lock
while true; do python ~/flugfenster/waechter.py; sleep 10; done
S
chmod +x ~/.termux/boot/flugfenster
echo "Fertig. Echo neu starten, dann in Fully Kiosk http://127.0.0.1:8765/echo/ als Startseite eintragen."
