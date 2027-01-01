#!/data/data/com.termux/files/usr/bin/bash
# Einmal in Termux auf dem Echo ausführen:  bash einrichten.sh [geraete-name] [zweig] [git-adresse]
# Ohne Angaben: öffentliches Repo, Zweig main. Nur bei einer git@-Adresse (privates Repo) wird ein Schlüssel gebraucht.
set -e
NAME="${1:-echo}"; ZWEIG="${2:-main}"; ADRESSE="${3:-https://github.com/m0kuza1/flugfenster.git}"
pkg install -y python git
case "$ADRESSE" in git@*|ssh://*)
  pkg install -y openssh
  [ -f ~/.ssh/id_ed25519 ] || ssh-keygen -q -t ed25519 -N "" -C "flugfenster-$NAME" -f ~/.ssh/id_ed25519
  echo "Diesen Schlüssel bei GitHub als Deploy Key OHNE Schreibrecht eintragen:"; cat ~/.ssh/id_ed25519.pub
  read -r -p "Fertig? Enter drücken. " _ ;;
esac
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
