/* Prononciation en lettres latines, déduite signe par signe du texte vocalisé. Mêmes conventions que les noms des lettres : ḥ, ṣ, ʿ, kh, ch… Voyelles longues : â, î, oû. */
(function (g) {
  const K = { 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'ḥ', 'خ': 'kh', 'د': 'd', 'ذ': 'dh', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'ch', 'ص': 'ṣ', 'ض': 'ḍ', 'ط': 'ṭ', 'ظ': 'ẓ', 'ع': 'ʿ', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'y', 'ة': 't', 'ء': '’', 'أ': '’', 'إ': '’', 'ؤ': '’', 'ئ': '’', 'ٔ': '’' };
  const V = { '\u064e': 'a', '\u0650': 'i', '\u064f': 'ou', '\u064b': 'an', '\u064d': 'in', '\u064c': 'oun', '\u08f0': 'an', '\u08f2': 'in', '\u08f1': 'oun' }, L = { a: 'â', i: 'î', ou: 'oû' }, SOL = 'تثدذرزسشصضطظلن';
  function phon(t) {
    if (!/[\u064b-\u0650\u0652\u06e1\u0670]/.test(t)) return '';                              // lettres isolées en début de sourate
    const S = []; for (const c of t.replace(/\u0640/g, '')) { if (/[\u0621-\u064a\u0671\u0654]/.test(c) && !(c === '\u0654' && S.length && K[S.at(-1).c] === '’')) S.push({ c, m: '' }); else if (S.length) S.at(-1).m += c; }
    let o = '', i = 0, der = '';
    const all = t.replace(/[^\u0621-\u064a\u0671]/g, '').replace(/^[وفبل]?ٱ?لله$/, 'X');
    const pose = v => { o += v; der = v; };
    for (; i < S.length; i++) {
      const { c, m } = S[i], v = [...m].map(x => V[x]).find(Boolean) || '', dbl = m.includes('\u0651'), nx = S[i + 1];
      if (m.includes('\u06df') || m.includes('\u06e0')) continue;                                    // écrite, jamais prononcée
      if (c === 'ٱ') { if (nx?.c === 'ل' && i + 2 < S.length) { const s = S[i + 2], sol = nx.m.includes('\u0651') ? 0 : s.m.includes('\u0651') && SOL.includes(s.c); if (all === 'X') { o += 'all'; i += 2; if (S[i].c !== 'ه') i++; o += 'âh' + ([...S[i].m].map(x => V[x]).find(Boolean) || ''); return o; } o += (i ? '' : 'a') + (sol ? K[s.c] : 'l') + '-'; if (nx.m.includes('\u0651')) { S[i + 1] = { c: 'ل', m: nx.m.replace('\u0651', '') }; } else { S[i + 2] = { c: s.c, m: sol ? s.m.replace('\u0651', '') : s.m }; i++; } der = ''; continue; } if (!i) pose('i'); continue; }
      const lg = L[der]; 
      if (c === 'ا' && !v) { if (der === 'a') { o = o.slice(0, -1) + 'â'; der = 'â'; } continue; }    // alif : allonge le a ; après un tanwin, muet
      if ((c === 'ى' || c === 'و' || c === 'ي') && !v && !dbl && !/[\u0652\u06e1]/.test(m)) {
        if (der === 'a' && (c === 'ى' || m.includes('\u0670'))) { o = o.slice(0, -1) + 'â'; der = 'â'; continue; }
        if (der === 'i' && c !== 'و') { o = o.slice(0, -1) + 'î'; der = 'î'; continue; }
        if (der === 'ou' && c === 'و') { o = o.slice(0, -2) + 'oû'; der = 'oû'; continue; }
        if (der === 'an') continue;
      }
      const k = K[c] || ''; if (!(k === '’' && !i)) o += k; if (dbl && i) o += k.length > 1 ? k : k; der = '';
      if (v) pose(v);
      if (m.includes('\u0670') && der === 'a') { o = o.slice(0, -1) + 'â'; der = 'â'; }
      if (m.includes('\u06e5') && der === 'ou') { o = o.slice(0, -2) + 'oû'; der = 'oû'; } if (/[\u06e6\u06e7]/.test(m) && der === 'i') { o = o.slice(0, -1) + 'î'; der = 'î'; }
    }
    return o.replace(/^al-ladh/, 'alladh').replace(/^al-lat/, 'allat');
  }
  g.phonetique = phon; if (typeof module !== 'undefined') module.exports = phon;
})(typeof window !== 'undefined' ? window : globalThis);
