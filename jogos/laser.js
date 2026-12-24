/* QuiPlus Games: Laser Tag do Sertão (só no celular, usa a câmera)
   - A câmera de trás é a mira. Cada jogador "calibra" a cor da roupa que está usando; ao atirar, o celular
     olha a cor que está bem no meio da mira e descobre em quem acertou.
   - Sala por link/QR Code (código começa com L): quem cria a sala é o anfitrião e guarda o placar.
   - Modo teste: drones de mentira aparecem em volta (giroscópio) para treinar sozinho.
   Rede: a mesma dos outros jogos (PeerJS direto, Firestore como reserva, BroadcastChannel para testes). */
(function () {
'use strict';

const PEER_PRE = 'quiplus-laser-';
const LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
const MAX_JOG = 8, VIDA = 100, VOLTA_MS = 6000, ESCUDO_MS = 3000, ESCUDO_RECARGA = 20000;
const ARMAS = [
  { id: 'pistola', nome: 'Pistola', em: '🔫', dano: 20, cad: 320, mun: 12, rec: 1600 },
  { id: 'rajada', nome: 'Rajada', em: '⚡', dano: 9, cad: 110, mun: 30, rec: 2200, auto: 1 },
  { id: 'canhao', nome: 'Canhão', em: '💥', dano: 55, cad: 1400, mun: 3, rec: 2600 }
];
const TIMES = [{ n: 'Time Sol', c: '#ffb020' }, { n: 'Time Mar', c: '#2f8cff' }];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ehCelular = () => window.matchMedia && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
function css(id, txt) { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = txt; document.head.appendChild(s); }
const carregados = {};
function script(src) { if (carregados[src]) return carregados[src]; return carregados[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error(src)); }; document.head.appendChild(s); }); }
const vibrar = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
function qrHTML(url) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 5, margin: 0, scalable: true }); } catch (e) { return ''; } }
const fmtT = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- som ---------- */
let AC = null;
function somIniciar() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function bip(f, d, tipo, vol, f2) { if (!AC) return; try { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || .12, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02); } catch (e) {} }
const SOM = {
  tiro: a => a === 'canhao' ? bip(160, .35, 'sawtooth', .2, 40) : a === 'rajada' ? bip(900, .06, 'square', .06, 500) : bip(1200, .14, 'square', .1, 300),
  acerto: () => { bip(880, .08, 'triangle', .16); setTimeout(() => bip(1320, .1, 'triangle', .16), 70); },
  dano: () => bip(140, .3, 'sawtooth', .18, 60), vazio: () => bip(300, .05, 'square', .05),
  escudo: () => bip(400, .4, 'sine', .14, 900), abate: () => { [523, 784, 1047].forEach((f, i) => setTimeout(() => bip(f, .15, 'triangle', .16), i * 90)); }
};

/* ---------- cor: calibração e comparação ---------- */
function hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return { h, s: mx ? d / mx : 0, v: mx }; }
const difH = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
/* lê os pixels do meio do vídeo (quadrado de "frac" do lado menor) */
function pixelsDoMeio(video, cv, frac, dy) {
  const W = video.videoWidth, H = video.videoHeight; if (!W || !H) return null;
  const lado = Math.min(W, H) * frac, x = (W - lado) / 2, y = (H - lado) / 2 + (dy || 0) * H; const N = 32;
  cv.width = N; cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(video, x, clamp(y, 0, H - lado), lado, lado, 0, 0, N, N);
  return g.getImageData(0, 0, N, N).data;
}
/* cor dominante (média dos pixels saturados, pela moda do matiz) */
function corDominante(px) {
  const bins = new Array(36).fill(0).map(() => ({ n: 0, r: 0, g: 0, b: 0, s: 0, v: 0 }));
  for (let i = 0; i < px.length; i += 4) { const c = hsv(px[i], px[i + 1], px[i + 2]); if (c.s < .22 || c.v < .18) continue; const b = bins[Math.floor(c.h / 10) % 36]; b.n++; b.r += px[i]; b.g += px[i + 1]; b.b += px[i + 2]; b.s += c.s; b.v += c.v; }
  let melhor = -1, mn = 0; for (let i = 0; i < 36; i++) { const n = bins[i].n + bins[(i + 35) % 36].n * .5 + bins[(i + 1) % 36].n * .5; if (n > mn) { mn = n; melhor = i; } }
  const tot = px.length / 4; if (melhor < 0 || bins[melhor].n < tot * .2) return null;
  const B = bins[melhor], r = Math.round(B.r / B.n), g = Math.round(B.g / B.n), b = Math.round(B.b / B.n), c = hsv(r, g, b);
  return { h: Math.round(c.h), s: +c.s.toFixed(2), v: +c.v.toFixed(2), r, g, b, frac: +(B.n / tot).toFixed(2) };
}
/* quanto dos pixels da mira tem a cor do jogador (0 a 1) */
function parecida(px, c) {
  let n = 0, t = 0; for (let i = 0; i < px.length; i += 4) { t++; const p = hsv(px[i], px[i + 1], px[i + 2]); if (p.s < .2 || p.v < .15) continue; if (difH(p.h, c.h) < 20 && Math.abs(p.s - c.s) < .38 && Math.abs(p.v - c.v) < .45) n++; }
  return t ? n / t : 0;
}
const rgb = c => c ? `rgb(${c.r},${c.g},${c.b})` : '#888';
const CORES_FIXAS = [{ nome: 'Vermelho', r: 220, g: 40, b: 50 }, { nome: 'Azul', r: 40, g: 90, b: 220 }, { nome: 'Verde', r: 40, g: 170, b: 80 }, { nome: 'Amarelo', r: 240, g: 200, b: 40 }, { nome: 'Laranja', r: 240, g: 120, b: 30 }, { nome: 'Roxo', r: 130, g: 60, b: 190 }, { nome: 'Rosa', r: 230, g: 80, b: 150 }, { nome: 'Ciano', r: 30, g: 190, b: 210 }]
  .map(c => { const h = hsv(c.r, c.g, c.b); return Object.assign(c, { h: Math.round(h.h), s: +h.s.toFixed(2), v: +h.v.toFixed(2) }); });

/* ---------- rede ---------- */
function redeTela(codigo, fb, aoReceber) {
  const ultimo = {}, p2p = new Map(), viaFs = new Set(); let bc = null, peer = null, unsub = null, parado = false, fsT = 0, fsPend = null, fsTimer = null;
  const receber = (m, envio) => { if (!m || !m.pid || typeof m.s !== 'number') return; if (envio) p2p.set(m.pid, envio); if (m.s <= (ultimo[m.pid] || 0)) return; ultimo[m.pid] = m.s; aoReceber(m); };
  try { bc = new BroadcastChannel('qp-laser-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'tela') receber(m, d => bc.postMessage(d)); }; } catch (e) {}
  const iniciarPeer = () => {
    if (parado || !window.Peer) return;
    try {
      peer = new window.Peer(PEER_PRE + codigo.toLowerCase(), { debug: 0 });
      peer.on('connection', conn => { conn.on('data', d => { let m = d; if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } } receber(m, x => { if (conn.open) conn.send(x); }); }); });
      peer.on('disconnected', () => { if (!parado) setTimeout(() => { try { peer.reconnect(); } catch (e) {} }, 1500); });
      peer.on('error', e => { console.warn('peer', e && e.type); if (e && (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error')) { try { peer.destroy(); } catch (x) {} setTimeout(iniciarPeer, 4000); } });
    } catch (e) { console.warn('peer', e); }
  };
  iniciarPeer();
  const f = fb && fb(); if (f && f.db) {
    const fs = f.fs;
    fs.setDoc(fs.doc(f.db, 'jogos', codigo), { jogo: 'laser', criado: Date.now(), st: '' }).catch(e => console.warn('jogos', e.code || e));
    try {
      unsub = fs.onSnapshot(fs.collection(f.db, 'jogos', codigo, 'c'), snap => {
        snap.docChanges().forEach(ch => { if (ch.type === 'removed') return; const d = ch.doc.data() || {}, pid = ch.doc.id; if ((d.t || 0) < Date.now() - 36e5) return; /* sobra de partida antiga com o mesmo código */ viaFs.add(pid); (d.q || []).forEach(m => receber(Object.assign({}, m, { pid }), null)); });
      }, e => console.warn('jogos fs', e.code || e));
    } catch (e) {}
  }
  const gravarFs = () => {
    fsTimer = null; const f2 = fb && fb(); if (!f2 || !f2.db || fsPend == null) return;
    fsT = Date.now(); const st = fsPend; fsPend = null;
    f2.fs.setDoc(f2.fs.doc(f2.db, 'jogos', codigo), { st, t: fsT }, { merge: true }).catch(() => {});
  };
  return {
    enviar(estado) { // estado (texto JSON) para todos os controles
      const m = { para: 'ctl', st: estado };
      p2p.forEach(fn => { try { fn(m); } catch (e) {} });
      if (viaFs.size) { fsPend = estado; if (!fsTimer) fsTimer = setTimeout(gravarFs, Math.max(0, 700 - (Date.now() - fsT))); }
    },
    parar() { parado = true; try { bc && bc.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {} try { unsub && unsub(); } catch (e) {} clearTimeout(fsTimer); if (f && f.db) viaFs.forEach(pid => f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo, 'c', pid)).catch(() => {})); },
    p2p: () => !!(peer && peer.open)
  };
}

function redeControle(codigo, pid, fb, aoEstado, aoStatus) {
  let s = Date.now() % 1e9, parado = false, bc = null, peer = null, conn = null, unsub = null, fsLigado = false, fila = [], fsTimer = null, fsT = 0, ultimoSt = 0, meuNome = null;
  const chegou = st => { ultimoSt = Date.now(); aoEstado(st); };
  try { bc = new BroadcastChannel('qp-laser-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'ctl' && m.st) chegou(m.st); }; } catch (e) {}
  const ligarPeer = () => {
    if (parado || !window.Peer) return;
    try {
      peer = new window.Peer({ debug: 0 });
      peer.on('open', () => {
        conn = peer.connect(PEER_PRE + codigo.toLowerCase(), { reliable: true, serialization: 'json' });
        conn.on('open', () => { aoStatus('p2p'); apresentar(); });
        conn.on('data', d => { let m = d; if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } } if (m && m.st) chegou(m.st); });
        conn.on('close', () => { conn = null; if (!parado) setTimeout(() => { try { peer.destroy(); } catch (e) {} ligarPeer(); }, 2000); });
      });
      peer.on('error', e => { console.warn('peer', e && e.type); if (e && e.type === 'peer-unavailable') aoStatus('sem-tela'); if (!parado && (!conn || !conn.open)) { try { peer.destroy(); } catch (x) {} setTimeout(ligarPeer, 3500); } });
    } catch (e) { console.warn(e); }
  };
  const ligarFs = () => {
    const f = fb && fb(); if (fsLigado || parado || !f || !f.db) return; fsLigado = true;
    try { unsub = f.fs.onSnapshot(f.fs.doc(f.db, 'jogos', codigo), d => { const v = d.exists() ? d.data() : null; if (v && v.st && (!conn || !conn.open)) chegou(v.st); }, e => { console.warn('jogos fs', e.code || e); aoStatus('fs-erro'); }); } catch (e) {}
    apresentar();
  };
  const gravarFs = () => {
    fsTimer = null; const f = fb && fb(); if (!f || !f.db || !fila.length) return; fsT = Date.now();
    f.fs.setDoc(f.fs.doc(f.db, 'jogos', codigo, 'c', pid), { q: fila.slice(-14), t: fsT }).catch(e => console.warn('jogos', e.code || e));
  };
  /* a conexão pode ligar depois que o jogador já disse o nome: ao ligar, repete */
  function apresentar() { enviar({ k: 'oi' }); if (meuNome) enviar(Object.assign({}, meuNome)); }
  function enviar(m) {
    if (m.k === 'nome') meuNome = Object.assign({}, m);
    m.pid = pid; m.s = ++s; m.para = 'tela';
    try { bc && bc.postMessage(m); } catch (e) {}
    if (conn && conn.open) { try { conn.send(m); } catch (e) {} }
    if (fsLigado) {
      if (m.k === 'mira') fila = fila.filter(x => x.k !== 'mira'); // só a última mira importa
      const c = Object.assign({}, m); delete c.pid; delete c.para; fila.push(c); if (fila.length > 30) fila = fila.slice(-30);
      if (!fsTimer) fsTimer = setTimeout(gravarFs, Math.max(0, (m.k === 'mira' ? 450 : 120) - (Date.now() - fsT)));
    }
  }
  ligarPeer();
  // se o direto não ligar em 5 s, usa também o Firestore
  const tFs = setTimeout(() => { if (!conn || !conn.open) ligarFs(); }, 5000);
  const tVivo = setInterval(() => { enviar({ k: 'ping' }); if (ultimoSt && Date.now() - ultimoSt > 12000) aoStatus('sem-sinal'); if (!fsLigado && (!conn || !conn.open) && Date.now() - ultimoSt > 6000) ligarFs(); }, conn && conn.open ? 3000 : 6000);
  return { enviar, parar() { parado = true; clearTimeout(tFs); clearInterval(tVivo); clearTimeout(fsTimer); try { bc && bc.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {} try { unsub && unsub(); } catch (e) {} } };
}





/* =====================================================================
   ESTILO
   ===================================================================== */
const CSS = `
.lt{position:fixed;inset:0;z-index:9000;background:#05060c;color:#fff;font-family:Poppins,Arial,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.lt *{box-sizing:border-box}
.lt-pg{position:absolute;inset:0;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:22px;text-align:center;background:radial-gradient(circle at 50% 0%,#3a0d4a,#120518 55%,#05060c)}
.lt h1{font-size:clamp(34px,10vw,64px);line-height:.95;margin:0;font-weight:800;letter-spacing:-.02em}.lt h1 span{color:#ff3b6b;text-shadow:0 0 24px #ff3b6b88}
.lt h2{margin:0;font-size:clamp(21px,6vw,30px)}.lt p{margin:0;color:#d6c8e6;font-size:15px;max-width:520px}
.lt-btn{font:800 18px Poppins,Arial;color:#1a0010;background:#ff3b6b;border:none;border-radius:16px;padding:15px 22px;cursor:pointer;box-shadow:0 5px 0 #a01a3e;width:min(100%,360px)}
.lt-btn.sec{background:#2a1838;color:#fff;box-shadow:0 5px 0 #120818}.lt-btn.ok{background:#2fd67a;box-shadow:0 5px 0 #1a8a4c}
.lt-btn:active{transform:translateY(4px);box-shadow:none}.lt-btn[disabled]{opacity:.4}
.lt input{font:600 20px Poppins,Arial;padding:13px 15px;border-radius:14px;border:2px solid #4a2a5e;background:#1a0f24;color:#fff;width:min(100%,360px);text-align:center}
.lt-x{position:absolute;top:10px;right:10px;z-index:30;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:999px;padding:7px 13px;font:600 13px Poppins,Arial;cursor:pointer}
.lt-lista{display:flex;flex-direction:column;gap:8px;width:min(100%,380px)}
.lt-jog{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.07);border-radius:14px;padding:10px 12px;text-align:left}
.lt-jog i{width:26px;height:26px;border-radius:50%;border:3px solid #fff;flex:none}.lt-jog b{flex:1}.lt-jog small{color:#cbb;font-size:12px}
.lt-qr{background:#fff;border-radius:14px;padding:10px;width:150px;height:150px}.lt-qr svg{width:100%;height:100%}
.lt-code{font-size:38px;font-weight:800;letter-spacing:.16em;color:#ff3b6b}
.lt-opc{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.lt-opc button{background:#2a1838;color:#fff;border:2px solid transparent;border-radius:12px;padding:9px 14px;font:700 14px Poppins,Arial}.lt-opc button.on{border-color:#ff3b6b;background:#4a1830}
.lt-cores{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:min(100%,320px)}.lt-cores button{aspect-ratio:1;border-radius:14px;border:3px solid rgba(255,255,255,.3)}
/* calibrar e jogo: câmera em tela cheia */
.lt video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.lt-cal-box{position:absolute;left:50%;top:58%;width:44vmin;height:44vmin;transform:translate(-50%,-50%);border:4px dashed #fff;border-radius:18px;box-shadow:0 0 0 100vmax rgba(0,0,0,.45)}
.lt-cal-ui{position:absolute;left:0;right:0;bottom:0;padding:16px 16px 26px;display:flex;flex-direction:column;align-items:center;gap:10px;background:linear-gradient(transparent,rgba(0,0,0,.85))}
.lt-cal-top{position:absolute;left:0;right:0;top:0;padding:16px 60px 16px 16px;background:linear-gradient(rgba(0,0,0,.8),transparent);text-align:left}
.lt-amostra{display:flex;align-items:center;gap:10px;font-weight:700}.lt-amostra i{width:44px;height:44px;border-radius:12px;border:3px solid #fff}
.lt-hud{position:absolute;inset:0;pointer-events:none}
.lt-pes{position:absolute;border:3px solid rgba(255,255,255,.55);border-radius:12px;box-shadow:0 0 0 1px rgba(0,0,0,.3)}.lt-pes.on{border-color:#2fff9a;box-shadow:0 0 18px #2fff9a}.lt-pes span{position:absolute;left:50%;top:-30px;transform:translateX(-50%);background:#2fff9a;color:#03120a;font-weight:800;font-size:14px;border-radius:8px;padding:2px 9px;white-space:nowrap}
.lt-ia{position:absolute;left:50%;top:62%;transform:translateX(-50%);background:rgba(0,0,0,.6);border-radius:999px;padding:6px 14px;font-size:13px;font-weight:700}.lt-ia:empty{display:none}
.lt-mira{position:absolute;left:50%;top:50%;width:min(24vmin,120px);height:min(24vmin,120px);transform:translate(-50%,-50%)}
.lt-mira:before,.lt-mira:after{content:'';position:absolute;background:#ff3b6b;box-shadow:0 0 8px #ff3b6b}
.lt-mira:before{left:50%;top:0;bottom:0;width:3px;margin-left:-1.5px}.lt-mira:after{top:50%;left:0;right:0;height:3px;margin-top:-1.5px}
.lt-mira b{position:absolute;inset:22%;border:3px solid #ff3b6b;border-radius:50%;box-shadow:0 0 10px #ff3b6b}
.lt-mira.alvo b{border-color:#2fff9a;box-shadow:0 0 16px #2fff9a}
.lt-topo{position:absolute;left:10px;right:70px;top:10px;display:flex;gap:6px;flex-wrap:wrap}
.lt-chip{background:rgba(0,0,0,.55);border-radius:999px;padding:5px 11px;font-size:13px;font-weight:700;display:inline-flex;gap:6px;align-items:center}
.lt-vida{position:absolute;left:12px;right:12px;top:52px;height:12px;border-radius:9px;background:rgba(0,0,0,.5);overflow:hidden;border:1px solid rgba(255,255,255,.3)}.lt-vida i{display:block;height:100%;background:linear-gradient(90deg,#2fd67a,#b6ff5c);transition:width .2s}
.lt-feed{position:absolute;right:10px;top:74px;display:flex;flex-direction:column;gap:4px;align-items:flex-end;max-width:70vw}.lt-feed span{background:rgba(0,0,0,.6);border-radius:8px;padding:3px 9px;font-size:12px}
.lt-ctl{position:absolute;left:0;right:0;bottom:0;padding:10px 12px 22px;display:flex;align-items:flex-end;gap:10px;pointer-events:auto;background:linear-gradient(transparent,rgba(0,0,0,.6))}
.lt-armas{display:flex;flex-direction:column;gap:6px}.lt-armas button{background:rgba(0,0,0,.6);color:#fff;border:2px solid rgba(255,255,255,.25);border-radius:12px;padding:6px 10px;font:700 12px Poppins,Arial;text-align:left}.lt-armas button.on{border-color:#ff3b6b;background:rgba(80,10,30,.8)}
.lt-fogo{margin-left:auto;width:min(34vw,140px);height:min(34vw,140px);border-radius:50%;border:5px solid #fff;background:radial-gradient(circle,#ff6b8b,#c4103e);color:#fff;font:800 18px Poppins,Arial;box-shadow:0 0 30px #ff3b6b88}
.lt-fogo:active{transform:scale(.94)}
.lt-mini{display:flex;flex-direction:column;gap:6px;align-items:center}.lt-mini button{width:62px;height:62px;border-radius:50%;border:3px solid rgba(255,255,255,.6);background:rgba(0,0,0,.55);color:#fff;font-size:24px}
.lt-mini button[disabled]{opacity:.35}.lt-mini small{font-size:11px;font-weight:700}
.lt-mun{font-weight:800;font-size:15px;text-shadow:0 1px 3px #000}
.lt-flash{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .25s}
.lt-flash.dano{background:radial-gradient(circle,transparent 40%,rgba(255,0,40,.75));opacity:1;transition:none}
.lt-flash.tiro{background:rgba(255,255,255,.18);opacity:1;transition:none}
.lt-flash.escudo{box-shadow:inset 0 0 60px 20px #4fc3ff;opacity:1}
.lt-msg{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);font-size:clamp(20px,6vw,30px);font-weight:800;text-shadow:0 2px 8px #000;white-space:nowrap;pointer-events:none}
.lt-morto{position:absolute;inset:0;background:rgba(40,0,10,.78);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;pointer-events:none;backdrop-filter:grayscale(1)}
.lt-alvo3d{position:absolute;width:70px;height:70px;margin:-35px 0 0 -35px;border-radius:50%;pointer-events:none;display:flex;align-items:center;justify-content:center;font-size:42px;filter:drop-shadow(0 0 10px #ff3b6b)}
.lt-alvo3d i{position:absolute;left:8px;right:8px;bottom:-8px;height:5px;background:#300;border-radius:3px;overflow:hidden}.lt-alvo3d i b{display:block;height:100%;background:#ff3b6b}
.lt-seta{position:absolute;font-size:28px;pointer-events:none;color:#ff3b6b;text-shadow:0 0 8px #000}
.lt-rank{width:min(100%,400px);border-collapse:collapse}.lt-rank td{padding:8px;border-bottom:1px solid rgba(255,255,255,.12);text-align:left}.lt-rank td.n{text-align:right;font-weight:800}
`;

/* =====================================================================
   O JOGO
   ===================================================================== */
function iniciar(op) {
  css('lt-css', CSS);
  const raiz = document.createElement('div'); raiz.className = 'lt'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let vivo = true, stream = null, video = null, rede = null, codigo = '', souHost = false, raf = 0, tVivo = 0;
  const cv = document.createElement('canvas');
  let pid = ''; try { pid = sessionStorage.getItem('qp-laser-pid') || ''; } catch (e) {}
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('qp-laser-pid', pid); } catch (e) {} }
  const L = { tela: 'inicio', nome: '', cor: null, teste: false, arma: 0, mun: ARMAS.map(a => a.mun), recarregando: 0, ultTiro: 0, escudoPronto: 0, msg: '', msgT: 0, st: null };
  try { L.nome = localStorage.getItem('qp-golf-nome') || ''; const c = JSON.parse(localStorage.getItem('qp-laser-cor') || 'null'); if (c && c.h != null) L.cor = c; } catch (e) {}
  /* estado da sala (só o anfitrião mexe) */
  const H = { tela: 'lobby', modo: 'todos', min: 3, fim: 0, jog: [], feed: [] };

  /* ---------- câmera ---------- */
  let camTok = 0;
  async function camera(lado) {
    pararCamera(); const tok = camTok;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Este navegador não deixa usar a câmera.');
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: lado, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (tok !== camTok || !vivo) { st.getTracks().forEach(t => t.stop()); throw new Error('cancelado'); }
    const v = document.createElement('video'); v.setAttribute('playsinline', ''); v.muted = true; v.srcObject = st; stream = st; video = v;
    if (lado === 'user') v.style.transform = 'scaleX(-1)';
    await v.play().catch(() => {});
    if (tok !== camTok) throw new Error('cancelado');
    return v;
  }
  function pararCamera() { camTok++; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } video = null; }

  /* ---------- telas ---------- */
  const x = '<button class="lt-x" data-a="sair">✕ Sair</button>';
  function pagina(h) { cancelAnimationFrame(raf); raiz.innerHTML = x + '<div class="lt-pg">' + h + '</div>'; }
  function inicio() {
    L.tela = 'inicio'; pararCamera();
    const aviso = ehCelular() ? '' : `<p style="background:rgba(255,59,107,.15);border:1px solid #ff3b6b;border-radius:14px;padding:12px">Este jogo é para celular: ele usa a câmera de trás como mira. Abra <b>${esc(location.host)}/games/laser-tag</b> no celular ou leia o QR Code.</p><div class="lt-qr">${qrHTML(location.origin + '/games/laser-tag')}</div>`;
    pagina(`<h1>Laser Tag<br><span>do Sertão</span></h1><p>A câmera do celular reconhece o rival: é só mirar e atirar. Crie uma sala, mande o link e que comece o duelo!</p>${aviso}
      <button class="lt-btn" data-a="criar">Criar sala</button><button class="lt-btn sec" data-a="teste">Modo teste (sozinho)</button>
      <div style="display:flex;gap:8px;width:min(100%,360px)"><input id="ltC" maxlength="4" placeholder="Código" style="flex:1;text-transform:uppercase;letter-spacing:.15em"><button class="lt-btn sec" data-a="entrarCod" style="width:auto">Entrar</button></div>
      <details style="max-width:520px;text-align:left;color:#d6c8e6;font-size:14px"><summary style="cursor:pointer;font-weight:700;color:#fff">Como jogar</summary><ol style="padding-left:20px;line-height:1.6"><li>A mira inteligente reconhece as pessoas pela câmera: mire no rival e aperte FOGO quando o quadro ficar verde.</li><li>No duelo (1 contra 1) é só isso. Com 3 ou mais, o jogo usa a cor da roupa para saber quem você acertou: cada um com uma cor forte e diferente.</li><li>Cada um tem 100 de vida. Quem zera volta em 6 segundos. Use o escudo para se proteger.</li><li>Joguem em lugar aberto e seguro, sem correr perto de escadas, ruas ou piscinas.</li></ol></details>`);
  }
  function pedirNome(depois) {
    pagina(`<h2>Seu nome no jogo</h2><input id="ltN" maxlength="14" placeholder="Seu nome" value="${esc(L.nome)}"><button class="lt-btn" id="ltOk">Continuar</button>`);
    const ok = () => { L.nome = (raiz.querySelector('#ltN').value || '').trim().slice(0, 14) || 'Jogador'; try { localStorage.setItem('qp-golf-nome', L.nome); } catch (e) {} calibrar(depois); };
    raiz.querySelector('#ltOk').onclick = ok; raiz.querySelector('#ltN').addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
  }
  /* calibrar: câmera da frente, a roupa no quadrado */
  async function calibrar(depois) {
    L.tela = 'calibrar'; cancelAnimationFrame(raf);
    raiz.innerHTML = x + `<div class="lt-cal-top"><h2 style="font-size:20px">Qual é a cor da sua roupa?</h2><p style="font-size:13px">Segure o celular à sua frente e enquadre a sua camisa no quadrado. Os outros vão mirar nessa cor.</p></div><div class="lt-cal-box"></div>
      <div class="lt-cal-ui"><div class="lt-amostra"><i id="ltAm"></i><span id="ltAmT">Procurando uma cor forte…</span></div><button class="lt-btn ok" id="ltUsar" disabled>Usar esta cor</button><button class="lt-btn sec" id="ltMan">Escolher a cor na mão</button><button class="lt-btn sec" id="ltPular">Pular (no duelo de 2 não precisa)</button></div>`;
    raiz.querySelector('#ltMan').onclick = () => escolherCor(depois);
    raiz.querySelector('#ltPular').onclick = () => { L.cor = null; pararCamera(); depois(); };
    try { const v = await camera('user'); if (!vivo || L.tela !== 'calibrar') return; raiz.insertBefore(v, raiz.firstChild); }
    catch (e) { if (e.message === 'cancelado' || L.tela !== 'calibrar') return; return escolherCor(depois, 'Não consegui abrir a câmera (' + esc(e.message || e.name) + '). Escolha a cor da sua roupa:'); }
    let atual = null;
    const passo = () => {
      if (!vivo || L.tela !== 'calibrar') return;
      const px = video && pixelsDoMeio(video, cv, .44, .08); const c = px && corDominante(px);
      const am = raiz.querySelector('#ltAm'), t = raiz.querySelector('#ltAmT'), b = raiz.querySelector('#ltUsar');
      if (c && c.s >= .3 && c.v >= .25) { atual = c; am.style.background = rgb(c); t.textContent = 'Cor encontrada!'; b.disabled = false; }
      else { t.textContent = c ? 'Cor fraca demais: prefira roupa colorida' : 'Procurando uma cor forte…'; }
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    raiz.querySelector('#ltUsar').onclick = () => { if (!atual) return; L.cor = atual; try { localStorage.setItem('qp-laser-cor', JSON.stringify(atual)); } catch (e) {} pararCamera(); depois(); };
  }
  function escolherCor(depois, aviso) {
    pararCamera();
    pagina(`<h2>Cor da sua roupa</h2><p>${aviso || 'Toque na cor que mais parece com a sua roupa. Calibrar pela câmera funciona melhor.'}</p><div class="lt-cores">${CORES_FIXAS.map((c, i) => `<button data-cor="${i}" style="background:${rgb(c)}" aria-label="${c.nome}"></button>`).join('')}</div><button class="lt-btn sec" data-a="recal">Tentar pela câmera</button>`);
    raiz.querySelectorAll('[data-cor]').forEach(b => b.onclick = () => { const c = CORES_FIXAS[+b.dataset.cor]; L.cor = { h: c.h, s: c.s, v: c.v, r: c.r, g: c.g, b: c.b }; try { localStorage.setItem('qp-laser-cor', JSON.stringify(L.cor)); } catch (e) {} depois(); });
    raiz.querySelector('[data-a=recal]').onclick = () => calibrar(depois);
  }

  /* ---------- sala ---------- */
  function criarSala() {
    carregarMira();
    souHost = true; codigo = 'L'; for (let i = 0; i < 3; i++) codigo += LETRAS[Math.floor(Math.random() * LETRAS.length)];
    H.jog = [novoJog(pid, L.nome, L.cor)]; H.tela = 'lobby'; H.feed = [];
    rede = redeTela(codigo, op.fb, aoMsgHost); L.tela = 'lobby'; desenharLobby(); tVivo = setInterval(() => emitir(true), 1500);
  }
  function entrarSala(c) {
    carregarMira();
    souHost = false; codigo = String(c || '').toUpperCase().trim(); if (!/^L[A-Z0-9]{3}$/.test(codigo)) return inicio();
    L.tela = 'lobby'; pagina('<h2>Entrando na sala ' + esc(codigo) + '…</h2><p>Deixe o celular de quem criou a sala com o jogo aberto.</p>');
    rede = redeControle(codigo, pid, op.fb, s => { try { L.st = JSON.parse(s); L.stT = Date.now(); } catch (e) { return; } aoEstado(); }, s => { if (s === 'sem-tela' && !L.st) pagina(`<h2>Não achei a sala ${esc(codigo)}</h2><p>Confira o código com quem criou a sala.</p><button class="lt-btn sec" data-a="inicio">Voltar</button>`); });
    const oi = () => rede && rede.enviar({ k: 'nome', nome: L.nome, cor: L.cor });
    setTimeout(oi, 300); setTimeout(oi, 2500);
  }
  function novoJog(p, nome, cor) { const time = H.jog.length % 2; return { pid: p, n: String(nome || 'Jogador').slice(0, 14), cor, time, hp: VIDA, pts: 0, k: 0, d: 0, morto: 0, esc: 0, seq: 0, visto: Date.now() }; }
  function aoMsgHost(m) {
    let j = H.jog.find(q => q.pid === m.pid);
    if (m.k === 'nome') { if (m.cor && typeof m.cor.h !== 'number') m.cor = null;
      if (!j) { if (H.jog.length >= MAX_JOG) return; j = novoJog(m.pid, m.nome, m.cor); H.jog.push(j); addFeed(`${j.n} entrou`); SOM.acerto(); }
      else { j.n = String(m.nome || j.n).slice(0, 14); j.cor = m.cor; }
      return atualizarHost();
    }
    if (!j) return; j.visto = Date.now(); if (m.k === 'ping' || m.k === 'oi') return;
    acaoHost(j, m);
  }
  /* regras do jogo (no celular do anfitrião) */
  function acaoHost(j, m) {
    const agora = Date.now();
    if (m.k === 'tiro' && H.tela === 'jogo') {
      if (j.morto > agora) return; const arma = ARMAS.find(a => a.id === m.arma) || ARMAS[0];
      const alvo = H.jog.find(q => q.pid === m.alvo);
      if (!alvo || alvo === j || alvo.morto > agora) return;
      if (H.modo === 'times' && alvo.time === j.time) return;
      if (alvo.esc > agora) { aviso(j.pid, '🛡️ ' + alvo.n + ' está de escudo'); return; }
      alvo.hp -= arma.dano; j.pts += arma.dano; aviso(alvo.pid, 'dano:' + j.n); aviso(j.pid, 'acerto:' + alvo.n);
      if (alvo.hp <= 0 && H.modo === 'duelo') { alvo.hp = 0; alvo.d++; j.k++; j.pts += 100; j.rod = (j.rod || 0) + 1; aviso(j.pid, 'abate:' + alvo.n); aviso(alvo.pid, 'morte:' + j.n);
        if (j.rod >= 3) { addFeed(`🏆 ${j.n} venceu o duelo!`); H.tela = 'fim'; } else { addFeed(`${j.n} venceu a rodada (${j.rod} x ${alvo.rod || 0})`); alvo.morto = agora + 3500; j.hp = VIDA; }
        return atualizarHost(); }
      if (alvo.hp <= 0) { alvo.hp = 0; alvo.morto = agora + VOLTA_MS; alvo.d++; alvo.seq = 0; j.k++; j.seq++; j.pts += 100; let extra = ''; if (j.seq >= 3) { j.pts += 50; extra = ` · sequência de ${j.seq}! +50`; } addFeed(`${j.n} ${arma.em} ${alvo.n}${extra}`); aviso(j.pid, 'abate:' + alvo.n); aviso(alvo.pid, 'morte:' + j.n); }
      return atualizarHost();
    }
    if (m.k === 'escudo' && H.tela === 'jogo' && j.morto <= agora) { j.esc = agora + ESCUDO_MS; return atualizarHost(); }
  }
  const avisos = {}; function aviso(p, t) { (avisos[p] = avisos[p] || []).push({ t, id: Date.now() + Math.random() }); if (p === pid) mostrarAviso(t); }
  function addFeed(t) { H.feed.unshift({ t, h: Date.now() }); H.feed = H.feed.slice(0, 5); }
  function comecarPartida() {
    if (!souHost || H.jog.length < 1) return;
    H.jog.forEach((j, i) => { j.hp = VIDA; j.pts = 0; j.k = 0; j.d = 0; j.morto = 0; j.esc = 0; j.seq = 0; j.rod = 0; if (H.modo === 'times') j.time = i % 2; });
    H.tela = 'jogo'; H.fim = Date.now() + (H.modo === 'duelo' ? 60 : H.min) * 60000; H.feed = []; addFeed('Valendo! Boa sorte 🎯'); atualizarHost();
  }
  function atualizarHost() {
    const agora = Date.now();
    if (H.tela === 'jogo') { H.jog.forEach(j => { if (j.morto && j.morto <= agora && j.hp <= 0) { j.hp = VIDA; j.morto = 0; } }); if (agora >= H.fim) H.tela = 'fim'; }
    emitir(); L.st = estadoHost(); L.stT = Date.now(); aoEstado();
  }
  function estadoHost() { return { jogo: 'laser', tela: H.tela, modo: H.modo, min: H.min, resta: H.tela === 'jogo' ? H.fim - Date.now() : 0, host: pid, jog: H.jog.map(j => ({ pid: j.pid, n: j.n, cor: j.cor, time: j.time, hp: j.hp, pts: j.pts, k: j.k, d: j.d, morto: j.morto > Date.now() ? j.morto - Date.now() : 0, esc: j.esc > Date.now() ? 1 : 0, rod: j.rod || 0 })), feed: H.feed.map(f => f.t), av: avisos }; }
  let ultimoEnvio = 0;
  function emitir(forcar) {
    if (!rede || !souHost) return; if (!forcar && Date.now() - ultimoEnvio < 120) return; ultimoEnvio = Date.now();
    if (H.tela === 'jogo') { H.jog.forEach(j => { if (j.morto && j.morto <= Date.now() && j.hp <= 0) { j.hp = VIDA; j.morto = 0; } }); if (Date.now() >= H.fim) H.tela = 'fim'; }
    rede.enviar(JSON.stringify(estadoHost()));
    for (const k in avisos) avisos[k] = avisos[k].filter(a => Date.now() - a.id < 3000); // avisos ficam 3 s no estado (repete até chegar)
  }

  /* ---------- o que fazer quando o estado da sala muda ---------- */
  const avisosVistos = {};
  function aoEstado() {
    const st = L.st; if (!st || !vivo || L.teste) return;
    if (!souHost) { (st.av && st.av[pid] || []).forEach(a => { if (!avisosVistos[a.id]) { avisosVistos[a.id] = 1; mostrarAviso(a.t); } }); }
    if (st.tela === 'lobby' && L.tela !== 'lobby-ok') { L.tela = 'lobby'; desenharLobby(); }
    else if (st.tela === 'lobby') desenharLobby();
    else if (st.tela === 'jogo' && L.tela !== 'jogo') entrarJogo();
    else if (st.tela === 'fim' && L.tela !== 'fim') fimPartida();
    else if (st.tela === 'fim') fimPartida();
  }
  function desenharLobby() {
    const st = souHost ? estadoHost() : L.st; if (!st) return; L.tela = 'lobby-ok';
    const link = location.origin + '/jogar/' + codigo;
    const ativo = document.activeElement && document.activeElement.closest && document.activeElement.closest('.lt');
    pagina(`<h2>Sala de Laser Tag</h2>
      ${souHost ? `<div class="lt-qr">${qrHTML(link)}</div><div class="lt-code">${codigo}</div><button class="lt-btn sec" data-a="convidar">📲 Mandar o link da sala</button>` : `<div class="lt-code">${codigo}</div>`}
      <div class="lt-lista">${st.jog.map(j => `<div class="lt-jog"><i style="background:${rgb(j.cor)}"></i><b>${esc(j.n)}${j.pid === st.host ? ' 👑' : ''}${j.pid === pid ? ' (você)' : ''}</b>${st.modo === 'times' ? `<small style="color:${TIMES[j.time].c}">${TIMES[j.time].n}</small>` : ''}</div>`).join('')}</div>
      ${souHost ? `<div class="lt-opc"><button data-modo="todos" class="${st.modo === 'todos' ? 'on' : ''}">Todos contra todos</button><button data-modo="times" class="${st.modo === 'times' ? 'on' : ''}">Em times</button><button data-modo="duelo" class="${st.modo === 'duelo' ? 'on' : ''}">Duelo 1 contra 1</button></div>
        <div class="lt-opc" style="${st.modo === 'duelo' ? 'display:none' : ''}">${[2, 3, 5, 10].map(m => `<button data-min="${m}" class="${st.min === m ? 'on' : ''}">${m} min</button>`).join('')}</div>
        ${st.modo === 'duelo' ? '<p>Duelo: melhor de 5 rodadas. Quem zerar a vida do outro 3 vezes vence.</p>' : ''}<button class="lt-btn" data-a="comecar" ${st.jog.length < 2 || (st.modo === 'duelo' && st.jog.length !== 2) ? 'disabled' : ''}>${st.jog.length < 2 ? 'Espere alguém entrar' : st.modo === 'duelo' && st.jog.length !== 2 ? 'Duelo é só com 2 pessoas' : 'Começar a partida'}</button>`
      : '<p>Espere quem criou a sala começar.</p>'}
      ${(() => { const par = []; st.jog.forEach((j, i) => st.jog.slice(i + 1).forEach(k => { if (j.cor && k.cor && difH(j.cor.h, k.cor.h) < 25) par.push(esc(j.n) + ' e ' + esc(k.n)); })); return par.length ? `<p style="color:#ffd43b">⚠️ ${par.join(', ')} estão com cores de roupa parecidas: a mira pode confundir.${st.modo === 'times' ? ' Em times, tudo bem se forem do mesmo time.' : ''}</p>` : ''; })()}
      <p style="font-size:13px">Dica: cada um com uma cor de roupa bem diferente. Cores parecidas confundem a mira.</p>`);
    void ativo;
  }

  /* ---------- a partida (câmera de trás + mira) ---------- */
  async function entrarJogo() {
    L.tela = 'jogo'; L.mun = ARMAS.map(a => a.mun); L.recarregando = 0;
    raiz.innerHTML = x + `<div class="lt-hud"><div class="lt-topo" id="ltTopo"></div><div class="lt-vida"><i id="ltVida" style="width:100%"></i></div><div class="lt-feed" id="ltFeed"></div><div id="ltPessoas"></div><div class="lt-mira" id="ltMira"><b></b></div><div id="ltAlvos"></div><div class="lt-ia" id="ltIA"></div><div class="lt-msg" id="ltMsg"></div><div class="lt-flash" id="ltFlash"></div><div id="ltMorto"></div></div>
      <div class="lt-ctl"><div class="lt-armas">${ARMAS.map((a, i) => `<button data-arma="${i}" class="${i === L.arma ? 'on' : ''}">${a.em} ${a.nome}</button>`).join('')}</div>
      <div class="lt-mini"><span class="lt-mun" id="ltMun"></span><button data-a="recarregar" aria-label="Recarregar">🔄</button><small>Recarregar</small></div>
      <div class="lt-mini"><button data-a="escudo" id="ltEsc" aria-label="Escudo">🛡️</button><small id="ltEscT">Escudo</small></div>
      <button class="lt-fogo" id="ltFogo">FOGO</button></div>`;
    try { const v = await camera('environment'); if (!vivo || L.tela !== 'jogo') return; raiz.insertBefore(v, raiz.firstChild); }
    catch (e) { if (e.message !== 'cancelado') mostrarAviso('Sem câmera: ' + (e.message || e.name)); }
    ligarFogo(); if (L.teste) iniciarTeste(); loopJogo();
    if (!IA.det && !IA.falhou) { const e = raiz.querySelector('#ltIA'); if (e) e.textContent = 'Carregando a mira inteligente…'; carregarMira().then(d => { const e2 = raiz.querySelector('#ltIA'); if (e2) { e2.textContent = d ? 'Mira inteligente pronta: mire na pessoa' : 'Mira pela cor da roupa'; setTimeout(() => { if (e2) e2.textContent = ''; }, 2500); } }); }
  }
  function ligarFogo() {
    const f = raiz.querySelector('#ltFogo'); let segurando = null;
    const solta = () => { clearInterval(segurando); segurando = null; };
    f.addEventListener('pointerdown', e => { e.preventDefault(); somIniciar(); atirar(); if (ARMAS[L.arma].auto) { solta(); segurando = setInterval(atirar, ARMAS[L.arma].cad); } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => f.addEventListener(ev, solta));
  }
  function eu() { const st = L.st; return st && st.jog ? st.jog.find(j => j.pid === pid) : null; }
  function atirar() {
    const agora = Date.now(), a = ARMAS[L.arma], me = eu();
    if (!L.teste && (!me || me.morto)) return;
    if (L.teste && T.morto > agora) return;
    if (agora - L.ultTiro < a.cad || L.recarregando > agora) return;
    if (L.mun[L.arma] <= 0) { SOM.vazio(); recarregar(); return; }
    L.ultTiro = agora; L.mun[L.arma]--; SOM.tiro(a.id); vibrar(25); piscar('tiro', 60);
    if (L.teste) return tiroTeste(a);
    const alvo = quemEstaNaMira();
    if (alvo) rede && (souHost ? acaoHost(H.jog.find(j => j.pid === pid), { k: 'tiro', alvo: alvo.pid, arma: a.id }) : rede.enviar({ k: 'tiro', alvo: alvo.pid, arma: a.id }));
    if (L.mun[L.arma] <= 0) recarregar();
    hud();
  }
  function recarregar() { const a = ARMAS[L.arma]; if (L.recarregando > Date.now() || L.mun[L.arma] === a.mun) return; L.recarregando = Date.now() + a.rec; const i = L.arma; setTimeout(() => { if (!vivo) return; L.mun[i] = ARMAS[i].mun; hud(); }, a.rec); hud(); }
  /* quem está no meio da mira (pela cor da roupa) */
  /* ---------- mira inteligente: a câmera reconhece pessoas (MediaPipe, modelo servido pelo próprio site) ---------- */
  const IA = { det: null, carregando: null, pessoas: [], ult: 0, falhou: false };
  function carregarMira() {
    if (IA.carregando) return IA.carregando; const base = location.origin + '/jogos/lib/mediapipe';
    return IA.carregando = (new Function('u', 'return import(u)'))(base + '/vision_bundle.mjs').then(async V => {
      const fs = await V.FilesetResolver.forVisionTasks(base);
      const opc = d => ({ baseOptions: { modelAssetPath: base + '/efficientdet_lite0.tflite', delegate: d }, runningMode: 'VIDEO', scoreThreshold: .35, maxResults: 6, categoryAllowlist: ['person'] });
      try { IA.det = await V.ObjectDetector.createFromOptions(fs, opc('GPU')); } catch (e) { IA.det = await V.ObjectDetector.createFromOptions(fs, opc('CPU')); }
      return IA.det;
    }).catch(e => { console.warn('mira inteligente', e); IA.falhou = true; return null; });
  }
  let tsIA = 0;
  function detectar(agora) {
    if (!IA.det || !video || video.readyState < 2 || !video.videoWidth || agora - IA.ult < 80) return; IA.ult = agora;
    try { let ts = performance.now(); if (ts <= tsIA) ts = tsIA + 1; tsIA = ts; const r = IA.det.detectForVideo(video, ts); IA.pessoas = (r.detections || []).filter(d => d.categories && d.categories[0] && d.categories[0].categoryName === 'person').map(d => d.boundingBox); } catch (e) {}
  }
  /* caixa do vídeo para a tela (o vídeo cobre a tela inteira) */
  function paraTela(b) { const W = raiz.clientWidth, Hh = raiz.clientHeight, vw = video.videoWidth, vh = video.videoHeight, k = Math.max(W / vw, Hh / vh), ox = (W - vw * k) / 2, oy = (Hh - vh * k) / 2; return { x: ox + b.originX * k, y: oy + b.originY * k, w: b.width * k, h: b.height * k }; }
  function pessoaNaMira() { if (!video) return null; const cx = raiz.clientWidth / 2, cy = raiz.clientHeight / 2; let m = null, area = 1e12; IA.pessoas.forEach(b => { const t = paraTela(b), mx = t.w * .1; if (cx > t.x + mx && cx < t.x + t.w - mx && cy > t.y && cy < t.y + t.h && t.w * t.h < area) { area = t.w * t.h; m = b; } }); return m; }
  /* pixels do peito da pessoa (para saber quem é pela cor da roupa) */
  function pixelsDoPeito(b) { const N = 32; cv.width = N; cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(video, b.originX + b.width * .25, b.originY + b.height * .22, b.width * .5, b.height * .35, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; }
  function quemEstaNaMira() {
    const st = L.st; if (!video || !st) return null; const me = eu();
    const cands = st.jog.filter(j => j.pid !== pid && !j.morto && !(st.modo === 'times' && me && j.time === me.time));
    if (!cands.length) return null;
    if (IA.det) {
      const b = pessoaNaMira(); if (!b) return null;
      if (cands.length === 1) return cands[0]; // duelo (ou só sobrou um rival): pessoa na mira = o rival
      const px = pixelsDoPeito(b); let melhor = null, mv = 0;
      cands.forEach(j => { if (!j.cor) return; const v = parecida(px, j.cor); if (v > mv) { mv = v; melhor = j; } });
      return mv >= .12 ? melhor : null;
    }
    // sem a mira inteligente (celular antigo): só pela cor no meio da mira
    const px = pixelsDoMeio(video, cv, .12); if (!px) return null; let melhor = null, mv = 0;
    cands.forEach(j => { if (!j.cor) return; const v = parecida(px, j.cor); if (v > mv) { mv = v; melhor = j; } });
    return mv >= .3 ? melhor : null;
  }
  let alvoAtual = null;
  function desenharPessoas() {
    const box = raiz.querySelector('#ltPessoas'); if (!box || !video) return; const na = pessoaNaMira();
    box.innerHTML = IA.pessoas.map(b => { const t = paraTela(b), on = b === na; return `<div class="lt-pes ${on ? 'on' : ''}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px">${on && alvoAtual ? `<span>${esc(alvoAtual.n)}</span>` : ''}</div>`; }).join('');
  }
  function mostrarAviso(t) {
    const [tipo, quem] = String(t).split(':');
    if (tipo === 'dano') { SOM.dano(); vibrar([60, 40, 60]); piscar('dano', 300); msg('Atingido por ' + quem + '!', '#ff6b8b'); }
    else if (tipo === 'acerto') { SOM.acerto(); vibrar(40); msg('Acertou ' + quem + '!', '#2fff9a'); }
    else if (tipo === 'abate') { SOM.abate(); vibrar([40, 30, 40, 30, 80]); msg('Derrubou ' + quem + '! +100', '#ffd43b'); }
    else if (tipo === 'morte') { vibrar(400); }
    else msg(t, '#fff');
  }
  function msg(t, cor) { L.msg = t; L.msgT = Date.now(); const e = raiz.querySelector('#ltMsg'); if (e) { e.textContent = t; e.style.color = cor || '#fff'; } }
  function piscar(cl, ms) { const f = raiz.querySelector('#ltFlash'); if (!f) return; f.className = 'lt-flash ' + cl; setTimeout(() => { if (f.className === 'lt-flash ' + cl) f.className = 'lt-flash'; }, ms); }
  let ultHud = '';
  function hud() {
    if (L.tela !== 'jogo') return; const st = L.st, agora = Date.now(), a = ARMAS[L.arma];
    const me = L.teste ? { hp: T.hp, pts: T.pts, esc: T.esc > agora, morto: T.morto > agora ? T.morto - agora : 0 } : eu();
    const topo = L.teste ? `<span class="lt-chip">🎯 ${T.pts} pts</span><span class="lt-chip">Onda ${T.onda}</span><span class="lt-chip">Drones ${T.alvos.length}</span>`
      : st && st.modo === 'duelo' && me ? (() => { const r = st.jog.find(j => j.pid !== pid) || {}; return `<span class="lt-chip">Você ${me.rod} x ${r.rod || 0} ${esc(r.n || 'Rival')}</span><span class="lt-chip">Rodada ${Math.min(5, me.rod + (r.rod || 0) + 1)}</span>`; })()
      : st ? `<span class="lt-chip">⏱ ${fmtT(st.resta - (agora - (L.stT || agora)))}</span>${me ? `<span class="lt-chip">⭐ ${me.pts}</span><span class="lt-chip">🎯 ${me.k} · 💀 ${me.d}</span>` : ''}${st.modo === 'times' && me ? `<span class="lt-chip" style="color:${TIMES[me.time].c}">${TIMES[me.time].n}</span>` : ''}` : '';
    const feed = L.teste ? '' : (st && st.feed || []).map(t => `<span>${esc(t)}</span>`).join('');
    const mun = L.recarregando > agora ? 'Recarregando…' : `${a.em} ${L.mun[L.arma]}/${a.mun}`;
    const escP = L.escudoPronto > agora ? Math.ceil((L.escudoPronto - agora) / 1000) + 's' : 'Escudo';
    const morto = me && me.morto ? `<div class="lt-morto"><h2>Você caiu!</h2><p>Volta em ${Math.ceil(me.morto / 1000)}s</p></div>` : '';
    const chave = [topo, feed, mun, escP, morto, me && me.hp, me && me.esc].join('|'); if (chave === ultHud) return; ultHud = chave;
    const q = s => raiz.querySelector(s);
    q('#ltTopo').innerHTML = topo; q('#ltFeed').innerHTML = feed; q('#ltMun').textContent = mun; q('#ltEscT').textContent = escP; q('#ltEsc').disabled = L.escudoPronto > agora;
    q('#ltVida').style.width = clamp(me ? me.hp : 0, 0, 100) + '%'; q('#ltMorto').innerHTML = morto;
    raiz.querySelectorAll('[data-arma]').forEach(b => b.classList.toggle('on', +b.dataset.arma === L.arma));
    const fl = q('#ltFlash'); if (me && me.esc && fl.className === 'lt-flash') fl.className = 'lt-flash escudo'; else if (!(me && me.esc) && fl.className === 'lt-flash escudo') fl.className = 'lt-flash';
  }
  let ultMira = 0, ultCaixas = 0;
  function loopJogo() {
    if (!vivo || L.tela !== 'jogo') return;
    const agora = Date.now();
    if (souHost && !L.teste) { if (agora - ultimoEnvio > 400) atualizarHost(); }
    detectar(agora);
    if (!L.teste && agora - ultMira > 120) { ultMira = agora; alvoAtual = quemEstaNaMira(); const m = raiz.querySelector('#ltMira'); if (m) m.classList.toggle('alvo', !!alvoAtual); }
    if (agora - ultCaixas > 90) { ultCaixas = agora; desenharPessoas(); }
    if (L.teste) passoTeste(agora);
    if (L.msg && agora - L.msgT > 1400) { L.msg = ''; const e = raiz.querySelector('#ltMsg'); if (e) e.textContent = ''; }
    hud(); raf = requestAnimationFrame(loopJogo);
  }
  function fimPartida() {
    L.tela = 'fim'; pararCamera(); cancelAnimationFrame(raf); const st = souHost ? estadoHost() : L.st; if (!st) return;
    let corpo;
    if (st.modo === 'times') { const pts = [0, 1].map(t => st.jog.filter(j => j.time === t).reduce((a, j) => a + j.pts, 0)); const v = pts[0] === pts[1] ? -1 : pts[0] > pts[1] ? 0 : 1; corpo = `<h1>${v < 0 ? 'Empate!' : `<span style="color:${TIMES[v].c}">${TIMES[v].n}</span> venceu!`}</h1><p>${TIMES[0].n}: ${pts[0]} · ${TIMES[1].n}: ${pts[1]}</p>`; }
    else if (st.modo === 'duelo') { const o = st.jog.slice().sort((a, b) => b.rod - a.rod); corpo = `<h1><span>${esc(o[0].n)}</span> venceu o duelo!</h1><p style="font-size:22px;font-weight:800">${o[0].rod} x ${(o[1] || {}).rod || 0}</p>`; }
    else { const o = st.jog.slice().sort((a, b) => b.pts - a.pts); corpo = `<h1><span>${esc(o[0].n)}</span> venceu!</h1>`; }
    const o = st.jog.slice().sort((a, b) => b.pts - a.pts);
    pagina(`${corpo}<table class="lt-rank">${o.map((j, i) => `<tr><td>${i + 1}º</td><td><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${rgb(j.cor)};vertical-align:middle"></span> ${esc(j.n)}</td><td class="n">🎯${j.k} 💀${j.d}</td><td class="n">${j.pts}</td></tr>`).join('')}</table>
      ${souHost ? '<button class="lt-btn" data-a="revanche">Revanche</button>' : '<p>Espere quem criou a sala chamar a revanche.</p>'}<button class="lt-btn sec" data-a="sair">Sair</button>`);
  }

  /* ---------- modo teste: drones em volta de você (giroscópio) ---------- */
  const T = { alvos: [], onda: 1, pts: 0, hp: VIDA, morto: 0, esc: 0, yaw: 0, pitch: 0, temGiro: false, t0: 0, prox: 0 };
  let ori = null;
  function iniciarTeste() {
    Object.assign(T, { alvos: [], onda: 1, pts: 0, hp: VIDA, morto: 0, esc: 0, t0: Date.now(), prox: Date.now() + 800 });
    const ligar = () => { ori = e => { if (e.alpha == null) return; T.temGiro = true; T.yaw = e.alpha; T.pitch = e.beta - 90; }; addEventListener('deviceorientation', ori); };
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') DeviceOrientationEvent.requestPermission().then(r => { if (r === 'granted') ligar(); }).catch(() => {}); else ligar(); } catch (e) {}
    msg('Onda 1: derrube os drones!', '#ffd43b');
  }
  function novoDrone() { const em = ['🛸', '🤖', '👾', '🦂'][Math.floor(Math.random() * 4)]; T.alvos.push({ em, yaw: (T.temGiro ? T.yaw : 0) + (Math.random() * 140 - 70), pitch: Math.random() * 40 - 15, dist: 1, hp: 30 + T.onda * 10, hpMax: 30 + T.onda * 10, vy: (Math.random() - .5) * 12, nasce: Date.now() }); }
  function projetar(d) {
    const W = raiz.clientWidth, Hh = raiz.clientHeight, fov = 60;
    let dy = d.yaw - T.yaw; dy = ((dy + 540) % 360) - 180; const dp = d.pitch - T.pitch;
    if (!T.temGiro) { dy = d.yaw; } // sem giroscópio, os drones ficam passeando pela tela
    return { x: W / 2 - dy / fov * W, y: Hh / 2 - dp / fov * W, fora: Math.abs(dy) > fov / 2 + 5 || Math.abs(dp) > 50, dy };
  }
  function passoTeste(agora) {
    if (agora > T.prox && T.alvos.length < 2 + T.onda) { novoDrone(); T.prox = agora + Math.max(700, 2600 - T.onda * 250); }
    const dt = 1 / 60; let html = '';
    T.alvos.forEach(d => {
      d.dist = Math.max(.25, d.dist - dt * (.035 + T.onda * .01)); d.yaw += d.vy * dt; if (!T.temGiro) { if (Math.abs(d.yaw) > 40) d.vy = -d.vy; }
      const p = projetar(d), sz = 70 / d.dist;
      if (p.fora) html += `<div class="lt-seta" style="left:${p.dy < 0 ? 'calc(100% - 40px)' : '10px'};top:${clamp(p.y, 90, raiz.clientHeight - 200)}px">${p.dy < 0 ? '▶' : '◀'}</div>`;
      else html += `<div class="lt-alvo3d" style="left:${p.x}px;top:${p.y}px;transform:scale(${clamp(1 / d.dist, .6, 3.5)})">${d.em}<i><b style="width:${d.hp / d.hpMax * 100}%"></b></i></div>`;
      d._p = p; void sz;
      if (d.dist <= .26 && !d.atacou && T.morto < agora) { d.atacou = agora; }
      if (d.atacou && agora - d.atacou > 1200 && T.morto < agora) { d.atacou = agora; if (T.esc > agora) return; T.hp -= 10; SOM.dano(); vibrar(80); piscar('dano', 250); if (T.hp <= 0) { T.hp = 0; T.morto = agora + 4000; msg('Os drones te pegaram!', '#ff6b8b'); setTimeout(() => { T.hp = VIDA; T.alvos = []; }, 4000); } }
    });
    const al = raiz.querySelector('#ltAlvos'); if (al) al.innerHTML = html;
    const m = raiz.querySelector('#ltMira'); if (m) m.classList.toggle('alvo', !!droneNaMira());
  }
  function droneNaMira() { const W = raiz.clientWidth, Hh = raiz.clientHeight; let melhor = null, md = 1e9; T.alvos.forEach(d => { if (!d._p || d._p.fora) return; const r = 40 * clamp(1 / d.dist, .6, 3.5), dd = Math.hypot(d._p.x - W / 2, d._p.y - Hh / 2); if (dd < r && dd < md) { md = dd; melhor = d; } }); return melhor; }
  function tiroTeste(a) {
    const d = droneNaMira(); if (!d) { if (pessoaNaMira()) { T.pts += 20; SOM.acerto(); msg('Acertou a pessoa! +20', '#2fff9a'); } hud(); if (L.mun[L.arma] <= 0) recarregar(); return; }
    d.hp -= a.dano; SOM.acerto(); vibrar(30);
    if (d.hp <= 0) { T.alvos.splice(T.alvos.indexOf(d), 1); T.pts += 100; SOM.abate(); msg('+100', '#ffd43b'); if (T.pts >= T.onda * 600) { T.onda++; msg('Onda ' + T.onda + '!', '#ffd43b'); } }
    if (L.mun[L.arma] <= 0) recarregar(); hud();
  }

  /* ---------- toques ---------- */
  raiz.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-modo],[data-min],[data-arma]'); if (!b) return; somIniciar(); const a = b.dataset.a;
    if (a === 'sair') return op.sair && op.sair();
    if (a === 'inicio') return inicio();
    if (a === 'criar') return pedirNome(criarSala);
    if (a === 'teste') { L.teste = true; L.st = null; return entrarJogo(); }
    if (a === 'entrarCod') { const c = (raiz.querySelector('#ltC').value || '').toUpperCase(); return pedirNome(() => entrarSala(c)); }
    if (a === 'convidar') { const link = location.origin + '/jogar/' + codigo, txt = 'Bora jogar Laser Tag no QuiPlus! Entre na minha sala: '; try { if (navigator.share) navigator.share({ title: 'Laser Tag do Sertão', text: txt, url: link }).catch(() => {}); else { navigator.clipboard.writeText(txt + link); msg('Link copiado!'); } } catch (er) {} return; }
    if (a === 'comecar') return comecarPartida();
    if (a === 'revanche' && souHost) { H.tela = 'lobby'; atualizarHost(); return; }
    if (a === 'recarregar') return recarregar();
    if (a === 'escudo') { const agora = Date.now(); if (L.escudoPronto > agora) return; L.escudoPronto = agora + ESCUDO_RECARGA; SOM.escudo(); if (L.teste) T.esc = agora + ESCUDO_MS; else if (souHost) acaoHost(H.jog.find(j => j.pid === pid), { k: 'escudo' }); else rede && rede.enviar({ k: 'escudo' }); return; }
    if (b.dataset.modo && souHost) { H.modo = b.dataset.modo; H.jog.forEach((j, i) => { j.time = i % 2; }); return atualizarHost(); }
    if (b.dataset.min && souHost) { H.min = +b.dataset.min; return atualizarHost(); }
    if (b.dataset.arma) { L.arma = +b.dataset.arma; return hud(); }
  });
  /* guarda quando o estado chegou (para o relógio andar entre uma mensagem e outra) */
  const aoEstadoOrig = aoEstado; void aoEstadoOrig;

  if (op.codigo) pedirNome(() => entrarSala(op.codigo)); else inicio();
  raiz._t = { L, H, T, IA, criarSala, comecarPartida, acaoHost, quemEstaNaMira, corDominante, parecida, droneNaMira };
  return function parar() { vivo = false; cancelAnimationFrame(raf); clearInterval(tVivo); pararCamera(); if (ori) removeEventListener('deviceorientation', ori); rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; const f = op.fb && op.fb(); if (souHost && codigo && f && f.db) f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo)).catch(() => {}); };
}

window.QPLaser = {
  carregarLibs(base) { return Promise.all([script(base + 'lib/qrcode.js').catch(() => {}), script(base + 'lib/peerjs.min.js').catch(() => {})]); },
  mesa: op => iniciar(op), controle: op => iniciar(op),
  _teste: { corDominante, parecida, hsv }
};
})();
