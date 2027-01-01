// Musik vom Handy über die Box des Echo: Reiter mit Player, kleiner Player beim Flug, Koppeln.
// Der Server sagt, ob das Gerät das kann (/api/musik). Kann er es nicht, sieht man nichts davon.
// ?musik=probe zeigt erfundene Titel zum Ausprobieren, ?musik=neu die Seite zum Koppeln.
const $ = id => document.getElementById(id), zeit = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export class Musik {
  constructor(post, wechsel){
    this.post = post; this.wechsel = wechsel; this.da = false; this.j = {}; this.stand = 0; this.offen = false; this.bild = null; this.probe = new URLSearchParams(location.search).get('musik'); this.e = {};
    for (const k of ['Titel', 'Wer', 'Geraet', 'Lauf', 'Ist', 'Soll', 'Cover', 'Spielt', 'Koppeln', 'Hilfe', 'Mini', 'MiniTitel', 'MiniCover', 'Zeile']) this.e[k] = $('mu' + k);
    document.querySelectorAll('[data-mu]').forEach(b => { b.onclick = e => { e.stopPropagation(); this.tu(b.dataset.mu); }; });
    this.hole(); setInterval(() => { if (this.offen || this.j.laeuft) this.male(); }, 1000);
  }
  setz(el, t){ if (el.textContent !== t) el.textContent = t; }
  async hole(){
    clearTimeout(this.t);
    try { this.nimm(this.probe ? this.muster() : await (await fetch('/api/musik')).json()); } catch (e) { /* nächstes Mal */ }
    this.t = setTimeout(() => this.hole(), !this.da ? 60000 : this.offen ? 1500 : this.j.laeuft ? 4000 : 2500);
  }
  muster(){ this.p = this.p || { da: true, geraet: this.probe === 'neu' ? '' : 'iPhone', titel: 'Nachtflug', artist: 'Beispielband', laeuft: this.probe !== 'neu', pos: 84, dauer: 221, name: 'Flugfenster' }; if (this.p.laeuft && this.stand) this.p.pos = this.pos(); return { ...this.p }; }
  pos(){ const j = this.j, p = (j.pos || 0) + (j.laeuft ? (Date.now() - this.stand) / 1000 : 0); return j.dauer ? Math.min(p, j.dauer) : p; }
  nimm(j){
    const vor = this.da, hatte = this.j.geraet; if (vor && j.da && !hatte !== !j.geraet) { this.klang(!!j.geraet); this.sage(j.geraet || hatte, !!j.geraet); }
    this.j = j; this.stand = Date.now(); this.da = !!j.da; if (j.laeuft) this.zuletzt = Date.now();
    if (vor !== this.da) { document.body.classList.toggle('musikDa', this.da); this.wechsel(this.da); }
    if (this.da) { this.male(); this.cover(j.bild || ''); }
  }
  male(){
    const j = this.j, e = this.e, aktiv = !!j.geraet, p = this.pos();
    e.Spielt.hidden = !aktiv; e.Koppeln.hidden = aktiv; e.Geraet.hidden = !aktiv; this.setz(e.Geraet.lastElementChild, j.geraet || '');
    this.setz(e.Titel, j.titel || (aktiv ? 'Bereit' : '')); e.Titel.classList.toggle('lang', (j.titel || '').length > 20); this.setz(e.Wer, j.artist || (j.titel ? '' : 'Starte die Musik am Handy'));
    e.Zeile.style.opacity = j.dauer ? 1 : 0; if (j.dauer) { e.Lauf.style.transform = `translateX(${(p / j.dauer * 100 - 100).toFixed(2)}%)`; this.setz(e.Ist, zeit(p)); this.setz(e.Soll, zeit(j.dauer)); }
    document.body.classList.toggle('muLaeuft', !!j.laeuft); this.setz(e.MiniTitel, j.titel || 'Musik');
    // kleiner Player: solange etwas läuft, nach einer Pause noch fünf Minuten
    document.body.classList.toggle('muMini', aktiv && !!(j.titel || j.laeuft) && (j.laeuft || Date.now() - (this.zuletzt || 0) < 300000));
    this.setz(e.Hilfe, `Öffne am Handy Bluetooth und wähle „${j.name || 'Flugfenster'}“`);
  }
  cover(u){
    if (u === this.bild) return; this.bild = u; const e = this.e, los = b => { e.Cover.style.backgroundImage = e.MiniCover.style.backgroundImage = b ? `url("${u}")` : ''; e.Cover.classList.toggle('leer', !b); e.MiniCover.classList.toggle('leer', !b); };
    if (!u) { los(false); $('aMusik').style.removeProperty('--mf'); return; }
    const i = new Image(); i.onerror = () => { if (this.bild === u) los(false); };
    i.onload = () => { if (this.bild !== u) return; los(true); try { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 1; g.drawImage(i, 0, 0, 1, 1); const [r, gr, b] = g.getImageData(0, 0, 1, 1).data; $('aMusik').style.setProperty('--mf', `rgba(${r},${gr},${b},.5)`); } catch (x) { /* Farbe bleibt */ } };
    i.src = u;
  }
  sage(wer, an){ const b = $('muSagt'); this.setz(b.children[1], wer); this.setz(b.children[2], an ? 'verbunden' : 'getrennt'); b.classList.toggle('weg', !an); b.classList.add('da'); clearTimeout(this.sagt); this.sagt = setTimeout(() => b.classList.remove('da'), 3500); }
  klang(an){                                               // verbunden: zwei Töne hoch, getrennt: zwei Töne runter
    try {
      const a = this.ton = this.ton || new AudioContext(), los = () => (an ? [587.33, 880] : [880, 587.33]).forEach((f, i) => {
        const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + .05 + i * .14; o.type = 'sine'; o.frequency.value = f; o.connect(g).connect(a.destination);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.start(t); o.stop(t + .52);
      });
      (a.state === 'running' ? Promise.resolve() : a.resume()).then(() => { los(); clearTimeout(this.tonAus); this.tonAus = setTimeout(() => a.suspend(), 1500); }).catch(() => {});
    } catch (e) { /* ohne Ton geht es auch */ }
  }
  async tu(was){
    if (was === 'spiel') was = this.j.laeuft ? 'pause' : 'weiter';
    if (was === 'pause' || was === 'weiter') { this.j.pos = this.pos(); this.stand = Date.now(); this.j.laeuft = was === 'weiter'; if (this.p) Object.assign(this.p, { laeuft: this.j.laeuft, pos: this.j.pos }); this.male(); }      // sofort zeigen, der Echo bestätigt gleich
    if (this.probe) { if (was === 'vor' || was === 'zurueck') { this.p.pos = 0; this.stand = 0; } return this.hole(); }
    try { await fetch('/api/musik', { ...this.post, body: JSON.stringify({ tun: was }) }); } catch (e) { /* gleich noch mal gefragt */ }
    clearTimeout(this.t); this.t = setTimeout(() => this.hole(), 350);
  }
  zeige(an){ if (this.offen === an) return; this.offen = an; if (an) this.hole(); }
}
