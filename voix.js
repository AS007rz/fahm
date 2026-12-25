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
/* 1 reconnu, 0 non reconnu, -1 non évalué */
const seuil = (v, conf) => conf < .6 ? -1 : v >= .6 ? 1 : v < .45 ? 0 : -1;
const juger = (mots, e) => { const ref = mots.join(''), { B } = lev(ref, e.s); let k = 0; return mots.map(m => { const a = B[k], b = B[k += m.length]; return m ? seuil(proche(m, e.s.slice(a, b)), e.conf) : -1; }); };
/* Enregistrement : renvoie { stop(), fini: Promise<{ x, url }> } */
async function ecouter(max = 20) {
  const f = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) { }
  const type = ['audio/mp4', 'audio/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)), r = new MediaRecorder(f, type ? { mimeType: type } : {}), M = []; r.ondataavailable = e => e.data.size && M.push(e.data);
  const fini = new Promise((ok, ko) => r.onstop = async () => { f.getTracks().forEach(t => t.stop()); try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { } try { const b = new Blob(M, { type: r.mimeType }), url = URL.createObjectURL(b); let x = null; try { x = await decoder(await b.arrayBuffer()); } catch (e) { } ok({ x, url }); } catch (e) { ko(e); } });
  r.start(); const t = setTimeout(() => r.state === 'recording' && r.stop(), max * 1000); return { stop() { clearTimeout(t); if (r.state === 'recording') r.stop(); }, fini };
}
async function decoder(buf) { const A = window.AudioContext || window.webkitAudioContext, c = new A(), b = await c.decodeAudioData(buf); c.close(); const o = new OfflineAudioContext(1, Math.ceil(b.duration * 16000), 16000), n = o.createBufferSource(); n.buffer = b; n.connect(o.destination); n.start(); return (await o.startRendering()).getChannelData(0); }
window.VOIX = { ecouter, entendre, juger, preparer, decoder, mel, proche, court, pret: () => !!sess };
})();
