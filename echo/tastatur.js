// Eigene Bildschirmtastatur für Geräte mit Touch. Die von Android schrumpft das Fenster, und die Kiosk-App (Fully) macht es
// danach oft nicht wieder groß: dann bleibt die untere Hälfte schwarz. Mit inputmode="none" geht sie gar nicht erst auf.
const ORT = ['1234567890-', 'QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', 'YXCVBNMß.,'], FLUG = ['1234567890', 'QWERTZUIOP', 'ASDFGHJKL', 'YXCVBNM-'];
const PFEIL = '<svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg>', WEG = '<svg viewBox="0 0 24 24"><path d="M9 5.500h10a2 2 0 012 2v9a2 2 0 01-2 2H9L3 12ZM11.500 9.500l5 5M16.500 9.500l-5 5"/></svg>';
export function tastatur(felder){
  const el = document.createElement('div'); el.id = 'tastatur'; el.setAttribute('aria-label', 'Tastatur'); document.body.append(el);
  let feld = null, zu = 0, halten = 0, art = null;
  const ruhe = () => { clearTimeout(zu); zu = setTimeout(() => feld && feld.blur(), 90000); };      // niemand tippt mehr: zurück zur Anzeige
  const meld = () => feld.dispatchEvent(new Event('input', { bubbles: true }));
  const schreib = t => { const [a, b] = [feld.selectionStart, feld.selectionEnd]; if (feld.maxLength > 0 && feld.value.length - (b - a) + t.length > feld.maxLength) return;
    if (art === ORT && a && !/[\s-]/.test(feld.value[a - 1])) t = t.toLowerCase(); feld.setRangeText(t, a, b, 'end'); meld(); };
  const loesch = () => { const [a, b] = [feld.selectionStart, feld.selectionEnd]; if (!b) return; feld.setRangeText('', a === b ? a - 1 : a, b, 'end'); meld(); };
  const taste = (t, k, h) => `<button type="button" tabindex="-1" data-t="${t}" class="${k || ''}"${h ? ` aria-label="${h[1]}"` : ''}>${h ? h[0] : t}</button>`;
  function male(){
    el.innerHTML = art.map((z, i) => `<div>${[...z].map(t => taste(t)).join('')}${i === 0 ? taste('weg', 'neben', [WEG, 'Löschen']) : ''}</div>`).join('') + `<div>${taste('zu', 'neben', [PFEIL, 'Tastatur schließen'])}${taste('leer', 'leer', ['', 'Leerzeichen'])}${taste('los', 'los', ['Suchen', 'Suchen'])}</div>`;
  }
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); const b = e.target.closest('button'); if (!b || !feld) return; ruhe(); b.classList.add('an'); setTimeout(() => b.classList.remove('an'), 130);
    const t = b.dataset.t;
    if (t === 'weg') { loesch(); clearTimeout(halten); const w = () => { if (feld) loesch(); halten = setTimeout(w, 70); }; halten = setTimeout(w, 450); }
    else if (t === 'leer') schreib(' '); else if (t === 'zu') feld.blur();
    else if (t === 'los') { const f = feld; f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); f.blur(); }
    else schreib(t);
  });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, e => { e.stopPropagation(); clearTimeout(halten); });
  for (const n of ['mousedown', 'touchstart', 'click', 'contextmenu']) el.addEventListener(n, e => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, { passive: false });
  for (const [f, a] of felder) {
    f.inputMode = 'none';
    f.addEventListener('focus', () => { feld = f; const l = a === 'ort' ? ORT : FLUG; if (art !== l) { art = l; male(); } el.classList.add('auf'); ruhe();
      const r = f.getBoundingClientRect(); if (r.bottom > innerHeight - el.offsetHeight - 10) f.scrollIntoView({ block: 'start' }); });
    f.addEventListener('blur', () => { if (feld !== f) return; feld = null; clearTimeout(zu); clearTimeout(halten); el.classList.remove('auf'); });
  }
}
