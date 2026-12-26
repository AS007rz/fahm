/* Moteur : progression, maîtrise, déblocage. Aucun contenu ici : tout vient de contenu.js. */
(function (g) {
  const C = g.CONTENU, R = C.reglages, CLE = 'fahm2', ANC = 'fahm1';
  const jour = (n = 0) => { const d = new Date(g.__jour ? g.__jour + 'T12:00' : Date.now()); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const vide = () => ({ v: 2, el: {}, le: {}, conf: {}, jours: {}, son: true, conv: 0, theme: 'clair' });
  let S = vide();
  const lire = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) { } };
  /* Ancienne progression : lue, jamais effacée. Un acquis ancien devient « à confirmer ». */
  function convertir(a) {
    let n = 0; const met = id => { S.el[id] = { j: ['ancien'], p: 0, due: jour(), last: 1 }; n++; };
    const srs = a.srs || {};
    for (const l in C.lettres) if (srs['l' + l]?.b > 0) met('l:' + l);
    for (const m in C.mots) if (srs['w' + C.mots[m].anc]?.b > 0) met('m:' + m);
    S.conv = n; return n;
  }
  function charger() { const s = lire(CLE); if (s && s.v === 2) S = { ...vide(), ...s }; else { S = vide(); const a = lire(ANC); if (a) convertir(a); sauver(); } reprendre(); }
  /* Découpage en une leçon par lettre : ce qui était acquis reste acquis. */
  function reprendre() { C.lecons.forEach(l => { if (S.le[l.id]?.fait || !l.el.every(i => vaut(i, 'acquis'))) return; if (!l.comp || (l.id === 'let-f1' && S.le['let-1'])) (S.le[l.id] = S.le[l.id] || {}).fait = 1; }); }
  const statut = id => { const e = S.el[id]; if (!e) return 'nouveau'; if (!e.j.length) return 'encours'; if (!e.last) return 'oublie'; return e.j.length >= R.joursPourMaitrise ? 'maitrise' : 'acquis'; };
  const vaut = (id, niv) => { const s = statut(id); return niv === 'maitrise' ? s === 'maitrise' : s === 'maitrise' || s === 'acquis'; };
  const lecon = id => C.lecons.find(l => l.id === id);
  /* Ce qui manque pour ouvrir une leçon. Une leçon déjà ouverte ne se referme jamais. */
  const manque = l => l.pre.flatMap(p => p.el.filter(i => !vaut(i, p.niveau)).map(i => ({ id: i, niveau: p.niveau, statut: statut(i) })));
  /* Catégories : chacune s’ouvre après une leçon précise. Ce qui a déjà été commencé reste ouvert, et qui connaît toutes les lettres passe. */
  const porte = m => { const p = (C.portes || {})[m]; if (!p || S.le[p]?.fait) return true; if (C.lecons.some(l => l.module === m && l.el.some(i => S.el[i])) || (m === 'ecriture' && S.ex && Object.keys(S.ex).length)) return true; return p.startsWith('let') && C.familles.every(f => f.l.every(k => vaut('l:' + k, 'acquis'))); };
  const ouverte = l => porte(l.module) && deja(l), deja = l => !!S.le[l.id]?.ouv || (!manque(l).length && (!l.ex || !!S.le[l.ex]?.fait)) || !!(l.lettre && S.el[l.el[0]]);
  const aRappeler = l => manque(l).map(m => m.id);
  function ouvrir(l) { (S.le[l.id] = S.le[l.id] || {}).ouv = 1; sauver(); }
  const faite = l => !!S.le[l.id]?.fait || !l.exam && l.el.every(i => vaut(i, l.comp ? 'maitrise' : 'acquis'));
  const finir = l => { (S.le[l.id] = S.le[l.id] || {}).fait = 1; sauver(); };
  const part = els => els.reduce((n, i) => n + ({ maitrise: 1, acquis: .6, oublie: .3, encours: .15 }[statut(i)] || 0), 0) / els.length;
  /* res : { id: {ok, n} } ; test : vrai pour un test de niveau */
  function noter(res, test) {
    const t = jour(), bilan = {};
    for (const id in res) {
      const r = res[id], bon = r.ok / r.n >= R.seuil, e = S.el[id] = S.el[id] || { j: [], p: 0, due: t, last: 0 };
      if (bon) {
        const aJour = e.due <= t; if (test) { if (!e.j.includes('test')) e.j.push('test'); while (e.j.length < R.joursPourMaitrise) e.j.push(t); }
        else if (!e.j.includes(t)) e.j.push(t);
        if (aJour || !e.last) { e.due = jour(R.ecarts[Math.min(e.p, R.ecarts.length - 1)]); e.p = Math.min(e.p + 1, R.ecarts.length); }
        e.last = 1;
      } else { e.last = 0; e.p = Math.max(0, e.p - 2); e.due = jour(1); }
      if (e.j.length > 12) e.j = e.j.slice(-12); bilan[id] = bon;
    }
    S.jours[t] = (S.jours[t] || 0) + 1; sauver(); return bilan;
  }
  const confondre = (a, b) => { const k = [a, b].sort().join('|'); S.conf[k] = (S.conf[k] || 0) + 1; sauver(); };
  const distinguer = (a, b) => { const k = [a, b].sort().join('|'); if (S.conf[k]) { S.conf[k] -= .5; if (S.conf[k] <= 0) delete S.conf[k]; sauver(); } };
  const confusions = () => Object.entries(S.conf).sort((a, b) => b[1] - a[1]).map(e => e[0].split('|'));
  const dues = () => Object.keys(S.el).filter(i => existe(i) && S.el[i].due <= jour()).sort((a, b) => S.el[a].last - S.el[b].last || (S.el[a].due < S.el[b].due ? -1 : 1));
  const existe = i => { const [t, k] = [i[0], i.slice(2)]; return !!({ l: C.lettres, s: C.signes, m: C.mots, r: C.regles, n: C.notions }[t] || {})[k]; };
  function serie() { let n = 0, i = S.jours[jour()] ? 0 : -1; while (S.jours[jour(i)]) { n++; i--; } return n; }
  /* Contrôle : prérequis inexistants, jamais enseignés, ou en boucle */
  function controler(L = C.lecons) {
    const err = [], ens = {}; L.forEach(l => l.el.forEach(i => { if (!existe(i)) err.push(l.id + ' : élément inconnu ' + i); ens[i] = ens[i] || l.id; }));
    L.forEach(l => l.pre.forEach(p => p.el.forEach(i => { if (!ens[i]) err.push(l.id + ' : ' + i + ' n’est enseigné nulle part'); })));
    const vu = {}; const va = (id, ch) => { if (ch.includes(id)) { err.push('boucle : ' + [...ch, id].join(' → ')); return; } if (vu[id]) return; const l = L.find(x => x.id === id); l.pre.forEach(p => p.el.forEach(i => ens[i] && va(ens[i], [...ch, id]))); vu[id] = 1; }; L.filter(l => !l.comp).forEach(l => va(l.id, []));
    L.filter(l => l.module === 'grammaire').forEach(l => l.el.filter(i => i[0] === 'r').forEach(i => C.regles[i.slice(2)].paires.flat().forEach(c => { const m = Object.keys(C.mots).find(k => C.mots[k].ex.includes(c)); if (!m || !l.pre.some(p => p.el.includes('m:' + m))) err.push(l.id + ' : mot non exigé ' + c); })));
    return err;
  }
  const M = { get S() { return S; }, set S(x) { S = x; }, C, R, jour, charger, sauver, statut, vaut, lecon, manque, ouverte, porte, aRappeler, ouvrir, faite, finir, reprendre, part, noter, confondre, distinguer, confusions, dues, existe, serie, controler, vide, CLE, ANC };
  g.M = M; if (typeof module !== 'undefined') module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
