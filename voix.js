/* Micro : enregistre, transforme en sons et compare avec le mot attendu. Rien ne quitte le téléphone. */
(() => {
const DOS = 'micro/'; let sess = null, charge = null, cos, sin, fen;
const lev = (a, b) => { // alignement : b[i] = position entendue correspondant à la position i attendue
  const n = a.length, m = b.length, D = Array.from({ length: n + 1 }, (_, i) => { const l = new Uint16Array(m + 1); l[0] = i; return l; }); for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const B = new Array(n + 1); let i = n, j = m; B[n] = m; while (i > 0) { if (j > 0 && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { i--; j--; } else if (D[i][j] === D[i - 1][j] + 1) i--; else { j--; continue; } B[i] = j; } return { d: D[n][m], B };
};
const LONG = new Set('اۥۦںڇ۾'), court = s => { let o = '', p = ''; for (const c of s) { if (c !== p && !LONG.has(c)) o += c; p = c; } return o; };
const proche = (a, b) => { if (!a.length || !b.length) return 0; const n = a.length, m = b.length; let P = new Array(m + 1).fill(0); for (let i = 1; i <= n; i++) { const Q = [0]; for (let j = 1; j <= m; j++) Q[j] = a[i - 1] === b[j - 1] ? P[j - 1] + 1 : Math.max(P[j], Q[j - 1]); P = Q; } return 2 * P[m] / (n + m); };
/* Spectrogramme mel, identique à celui de l’entraînement du modèle (fenêtre 400, pas 160, 80 bandes) */
function mel(x) {
  const N = 400, H = 160, K = 201, lead = 6400, y = new Float32Array(x.length + 2 * lead); y.set(x, lead);
  if (!cos) { cos = new Float32Array(N); sin = new Float32Array(N); fen = new Float32Array(N); for (let i = 0; i < N; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); fen[i] = .5 - .5 * cos[i]; } }
  let T = Math.floor(y.length / H); T = Math.min(3000, T - T % 2); const F = PHONO.mel, out = new Float32Array(80 * T), pw = new Float32Array(K), s = new Float32Array(N); let mx = -1e9;
  const at = i => i < 0 ? y[-i] : i >= y.length ? y[2 * y.length - 2 - i] : y[i];
  for (let t = 0; t < T; t++) { for (let i = 0; i < N; i++) s[i] = at(t * H - 200 + i) * fen[i];
    for (let k = 0; k < K; k++) { let a = 0, b = 0, q = 0; for (let i = 0; i < N; i++) { a += s[i] * cos[q]; b += s[i] * sin[q]; q += k; if (q >= N) q -= N; } pw[k] = a * a + b * b; }
    for (let m = 0; m < 80; m++) { const [d, w] = F[m]; let v = 0; for (let i = 0; i < w.length; i++) v += w[i] * pw[d + i]; v = Math.log10(Math.max(v, 1e-10)); out[m * T + t] = v; if (v > mx) mx = v; } }
  for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], mx - 8) + 4) / 4; return { d: out, T };
}
const script = u => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = ko; document.head.append(s); });
const gros = async (f, n) => new Uint8Array(await new Blob(await Promise.all([...Array(n)].map(async (_, i) => { const r = await fetch(`${DOS}${f}.${i}`); if (!r.ok) throw Error(f); return r.blob(); }))).arrayBuffer());
  const preparer = () => charge = charge || (async () => { if (!window.ort) await script(DOS + 'ort.wasm.min.js'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL(DOS, location.href).href; ort.env.wasm.wasmBinary = (await gros('ort-wasm-simd-threaded.wasm', 5)).buffer; sess = await ort.InferenceSession.create(await gros('modele.onnx', 7)); })().catch(e => { charge = null; throw e; });
async function entendre(x) {
  await preparer(); const { d, T } = mel(x), r = await sess.run({ mel: new ort.Tensor('float32', d, [1, 80, T]), riwaya: new ort.Tensor('int64', BigInt64Array.from([0n]), [1]) }), o = r.logprobs || Object.values(r)[0], [, L, C] = o.dims; let s = '', p = 0, n = 0, av = 0;
  for (let t = 0; t < L; t++) { let b = 0, v = -1e9; for (let c = 0; c < C; c++) { const z = o.data[t * C + c]; if (z > v) { v = z; b = c; } } if (b !== av && b) { s += PHONO.sons[b - 1]; p += Math.exp(v); n++; } av = b; } return { s: court(s), conf: n ? p / n : 0 };
}
/* Lecture longue : découpée aux moments les plus calmes, en morceaux de 25 s au plus */
async function entendreLong(x, etape) {
  const S = 16000, P = []; let i = 0; while (x.length - i > 25 * S) { let b = 0, mn = 1e9; for (let j = i + 13 * S; j < i + 25 * S; j += 800) { let e = 0; for (let k = -2400; k < 2400; k += 4) e += Math.abs(x[j + k] || 0); if (e < mn) { mn = e; b = j; } } P.push([i, b]); i = b; } P.push([i, x.length]);
  let s = '', c = 0, n = 0; for (let k = 0; k < P.length; k++) { etape?.(k + 1, P.length); await new Promise(o => setTimeout(o, 30)); const e = await entendre(x.subarray(...P[k])); s += e.s; c += e.conf * e.s.length; n += e.s.length; } return { s, conf: n ? c / n : 0 };
}
/* 1 reconnu, 0 non reconnu, -1 non évalué */
const seuil = (v, conf) => conf < .6 ? -1 : v >= .6 ? 1 : v < .45 ? 0 : -1;
const juger = (mots, e) => { const ref = mots.join(''), { B } = lev(ref, e.s); let k = 0; return mots.map(m => { const a = B[k], b = B[k += m.length]; return m ? seuil(proche(m, e.s.slice(a, b)), e.conf) : -1; }); };
/* Enregistrement : renvoie { stop(), fini: Promise<{ x, url }> } */
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) { } };
async function ouvrir() {
  /* iPhone : en mode « playback », Safari refuse le micro même autorisé. Il faut changer de mode avant de le demander. */
  session('play-and-record'); let f;
  if (!navigator.mediaDevices?.getUserMedia) { session('playback'); throw Object.assign(Error('micro absent'), { name: 'Absent' }); }
  try {
    try { f = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } }); }
    catch (e) { if (e.name === 'NotFoundError') throw e; session('auto'); f = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  } catch (e) { session('playback'); throw e; } return f;
}
async function ecouter(max = 20) {
  const f = await ouvrir();
  const type = ['audio/mp4', 'audio/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)), r = new MediaRecorder(f, type ? { mimeType: type } : {}), M = []; r.ondataavailable = e => e.data.size && M.push(e.data);
  const fini = new Promise((ok, ko) => r.onstop = async () => { f.getTracks().forEach(t => t.stop()); session('playback'); try { const b = new Blob(M, { type: r.mimeType }), url = URL.createObjectURL(b); let x = null; try { x = await decoder(await b.arrayBuffer()); } catch (e) { } ok({ x, url }); } catch (e) { ko(e); } });
  r.start(); const t = setTimeout(() => r.state === 'recording' && r.stop(), max * 1000); return { stop() { clearTimeout(t); if (r.state === 'recording') r.stop(); }, fini };
}
async function decoder(buf) { const A = window.AudioContext || window.webkitAudioContext, c = new A(), b = await c.decodeAudioData(buf); c.close(); const o = new OfflineAudioContext(1, Math.ceil(b.duration * 16000), 16000), n = o.createBufferSource(); n.buffer = b; n.connect(o.destination); n.start(); return (await o.startRendering()).getChannelData(0); }
/* Où en est l’élève : début du verset qui correspond le mieux à ce qui a été entendu, puis un avis par mot déjà lu */
function suivre(mots, e) {
  const ref = mots.join(''), n = ref.length, h = e.s, m = h.length; let P = new Uint16Array(n + 1); for (let i = 0; i <= n; i++) P[i] = i;
  for (let j = 1; j <= m; j++) { const Q = new Uint16Array(n + 1); Q[0] = j; for (let i = 1; i <= n; i++) Q[i] = Math.min(P[i] + 1, Q[i - 1] + 1, P[i - 1] + (ref[i - 1] === h[j - 1] ? 0 : 1)); P = Q; }
  let b = 0; for (let i = 1; i <= n; i++) if (P[i] < P[b]) b = i; let k = 0, d = 0; while (d < mots.length && k + mots[d].length <= b) k += mots[d++].length;
  const V = d ? juger(mots.slice(0, d), { s: k === b ? h : h.slice(0, lev(ref.slice(0, b), h).B[k]), conf: e.conf }) : []; return { V, lus: d, part: d < mots.length ? (b - k) / Math.max(1, mots[d].length) : 0 };
}
/* Fin de lecture : le dernier mot commencé est jugé lui aussi ; les mots non lus valent -1 */
function conclure(mots, e, x) {
  const V = [...x.V], d = V.length; if (d < mots.length && e.s) { const fait = mots.slice(0, d).join(''), i = d ? lev(fait + mots[d], e.s).B[fait.length] : 0, q = e.s.slice(i); if (q.length >= mots[d].length * .5) V.push(seuil(proche(mots[d], q), e.conf)); }
  while (V.length < mots.length) V.push(-1); return V;
}
/* Lettres entendues à la place d’une autre, dans les mots à peu près reconnus : [index du mot, attendue, entendue] ; tot : lettres lues */
function echanges(mots, V, e) {
  const { B } = lev(mots.join(''), e.s), X = [], tot = {}; let k = 0; mots.forEach((m, w) => { const a = k; k += m.length; if (V[w] === -1 || !m || proche(m, e.s.slice(B[a], B[k])) < .4) return; for (let i = a; i < k; i++) { const c = m[i - a]; tot[c] = (tot[c] || 0) + 1; const h = e.s.slice(B[i], B[i + 1]); if (h.length === 1 && h !== c) X.push([w, c, h]); } }); return { X, tot };
}
const wav = x => { const b = new DataView(new ArrayBuffer(44 + x.length * 2)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + x.length * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, x.length * 2, true); for (let i = 0; i < x.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
/* Correction en direct : l’enregistrement est coupé aux petits silences, chaque morceau est analysé pendant que l’élève continue. maj({ V, lus }) après chacun. */
async function direct(mots, maj, max = 240) {
  const S = 16000, A = window.AudioContext || window.webkitAudioContext, ctx = new A(); ctx.resume?.(); let f; try { f = await ouvrir(); } catch (e) { ctx.close(); throw e; } await ctx.resume?.();
  const X = new Float32Array((max + 2) * S); let n = 0, reste = new Float32Array(0), pos = 0; const pas = ctx.sampleRate / S, L = Math.ceil(8 * Math.max(1, pas)), g = Math.min(1, 1 / pas);
  const noyau = d => { if (Math.abs(d) >= L) return 0; const a = Math.PI * d * g; return (d ? Math.sin(a) / a : 1) * g * (.5 + .5 * Math.cos(Math.PI * d / L)); };
  const recu = b => { const y = new Float32Array(reste.length + b.length); y.set(reste); y.set(b, reste.length); while (pos + L + 1 < y.length && n < X.length) { const c = Math.floor(pos); let v = 0; for (let i = Math.max(0, c - L + 1); i <= c + L; i++) v += y[i] * noyau(i - pos); X[n++] = v; pos += pas; } const o = Math.max(0, Math.floor(pos) - L); reste = y.slice(o); pos -= o; };
  const src = ctx.createMediaStreamSource(f), nul = ctx.createGain(); nul.gain.value = 0; let nd;
  try { const u = URL.createObjectURL(new Blob(["registerProcessor('capte',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const c=i[0][0];if(c)for(const v of c){this.b[this.n++]=v;if(this.n===2048){this.port.postMessage(this.b);this.b=new Float32Array(2048);this.n=0}}return true}})"], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(u); nd = new AudioWorkletNode(ctx, 'capte'); nd.port.onmessage = e => recu(e.data); }
  catch (e) { nd = ctx.createScriptProcessor(4096, 1, 1); nd.onaudioprocess = e => recu(new Float32Array(e.inputBuffer.getChannelData(0))); }
  src.connect(nd); nd.connect(nul); nul.connect(ctx.destination);
  let fin = 0, c = 0, fort = 0, s = '', co = 0, etat = { V: [], lus: 0 }; const W = 2400, niv = j => { let e = 0; for (let k = 0; k < W; k += 3) e += Math.abs(X[j + k] || 0); return e / (W / 3); };
  const couper = () => { // fin du prochain morceau, ou 0 s’il faut attendre
    const d = n - c; if (fin) return d <= 5 * S ? n : c + plusCalme(c + 2.5 * S, c + 5 * S); if (d < 1.2 * S) return 0; const hi = d > 7 * S ? 7 : 3.5, b = plusCalme(c + 1 * S, Math.min(n - W, c + hi * S)); return niv(b + c) < fort * .16 || d >= hi * S + W ? c + b : 0;
  }, plusCalme = (a, z) => { let b = a, mn = 1e9; for (let j = a | 0; j < z; j += 480) { const e = niv(j); if (e < mn) { mn = e; b = j; } } return Math.round(b + W / 2) - c; };
  const fini = (async () => {
    const t0 = Date.now(); let vu = 0; for (;;) {
      if (Date.now() - t0 > max * 1000) fin = 1; for (; vu + W < n; vu += W) fort = Math.max(fort, niv(vu)); let z = couper(); if (z > n) z = n;
      if (z > c + 800) {
        const m = X.subarray(c, z); let pic = 0; for (let i = 0; i < m.length; i += 5) pic = Math.max(pic, Math.abs(m[i])); c = z;
        if (pic > Math.max(.008, fort * .5)) { const e = await entendre(m); s += e.s; co += e.conf * e.s.length; etat = suivre(mots, { s, conf: s ? co / s.length : 0 }); maj(etat); }
      } else if (fin) break;
      if (!fin && etat.lus === mots.length && n > 1.1 * S && c + .9 * S < n && [1, 2, 3, 4, 5, 6].every(k => niv(n - k * W) < fort * .16)) { fin = 1; }
      await new Promise(o => setTimeout(o, fin ? 0 : 120));
    }
    const x = X.slice(0, n); const e = { s, conf: s ? co / s.length : 0 }, V = conclure(mots, e, etat); return { x, url: wav(x), V, lus: etat.lus, ...echanges(mots, V, e) };
  })().finally(() => { f.getTracks().forEach(t => t.stop()); try { src.disconnect(); nd.disconnect(); ctx.close(); } catch (e) { } session('playback'); });
  return { stop() { setTimeout(() => { fin = 1; f.getTracks().forEach(t => t.stop()); }, 180); }, fini };
}
window.VOIX = { direct, suivre, ecouter, entendre, entendreLong, juger, preparer, decoder, mel, proche, court, pret: () => !!sess };
})();
