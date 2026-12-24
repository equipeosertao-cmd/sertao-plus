/* QuiPlus Games: Trenó do Noel (jogo de Natal)
   O Papai Noel voa com as renas sem fim pela noite. Toque/clique/espaço dá um impulso para cima;
   no modo voz, enquanto você fala (ou grita), o trenó sobe. Bateu em chaminé ou nuvem de gelo, acabou.
   Quanto mais longe, mais rápido e mais apertado. Sozinho em qualquer aparelho, ou na TV com até 4
   celulares (todos voando ao mesmo tempo; cada celular é o controle, com toque ou voz). Código começa com N. */
(function () {
'use strict';

const PEER_PRE = 'quiplus-natal-';
const LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
const CORES = ['#ff4d5e', '#3f8cff', '#ffd43b', '#2fd67a'];
const NOMES_COR = ['vermelho', 'azul', 'amarelo', 'verde'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ehCelular = () => window.matchMedia && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
function css(id, txt) { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = txt; document.head.appendChild(s); }
const carregados = {};
function script(src) { if (carregados[src]) return carregados[src]; return carregados[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error(src)); }; document.head.appendChild(s); }); }
function qrHTML(url) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e) { return ''; } }
const vibrar = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
function novoCodigo() { let s = 'N'; for (let i = 0; i < 3; i++) s += LETRAS[Math.floor(Math.random() * LETRAS.length)]; return s; }
const LS = 'qp-natal'; let D = {}; try { D = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) {}
const gravar = () => { try { localStorage.setItem(LS, JSON.stringify(D)); } catch (e) {} };

/* ---------- som (só efeitos) ---------- */
let AC = null;
function somIniciar() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function bip(f, d, tipo, vol, f2, atraso) { if (!AC) return; try { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + (atraso || 0); o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || .1, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02); } catch (e) {} }
const SOM = {
  pulo: () => bip(660, .08, 'triangle', .06, 990),
  sino: () => { [1568, 2093, 1568].forEach((f, i) => bip(f, .25, 'sine', .08, 0, i * .07)); },
  bate: () => { bip(180, .5, 'sawtooth', .15, 40); bip(90, .6, 'square', .08, 30); },
  fim: () => { [784, 659, 587, 523].forEach((f, i) => bip(f, .25, 'triangle', .12, 0, i * .18)); },
  ponto: () => bip(1320, .05, 'sine', .04)
};

/* ---------- microfone: volume da voz ---------- */
function criarVoz(aoVolume) {
  let st = null, an = null, buf = null, raf = 0, piso = .01, soma = 0, nAm = 0, t0 = 0, vivo = true;
  return {
    async ligar() {
      somIniciar(); st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      try { if (AC.state !== 'running') await AC.resume(); } catch (e) {} const src = AC.createMediaStreamSource(st); an = AC.createAnalyser(); an.fftSize = 512; src.connect(an); buf = new Float32Array(an.fftSize); t0 = performance.now();
      const passo = () => { if (!vivo) return; an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; const rms = Math.sqrt(s / buf.length);
        if (performance.now() - t0 < 900) { soma += rms; nAm++; piso = Math.min(.05, soma / nAm); } const lim = clamp(piso * 2.6, .03, .13); aoVolume(rms, rms > lim, lim); raf = requestAnimationFrame(passo); };
      raf = requestAnimationFrame(passo);
    },
    parar() { vivo = false; cancelAnimationFrame(raf); if (st) st.getTracks().forEach(t => t.stop()); }
  };
}

/* ---------- rede ---------- */
function redeTela(codigo, fb, aoReceber) {
  const ultimo = {}, p2p = new Map(), viaFs = new Set(); let bc = null, peer = null, unsub = null, parado = false, fsT = 0, fsPend = null, fsTimer = null;
  const receber = (m, envio) => { if (!m || !m.pid || typeof m.s !== 'number') return; if (envio) p2p.set(m.pid, envio); if (m.s <= (ultimo[m.pid] || 0)) return; ultimo[m.pid] = m.s; aoReceber(m); };
  try { bc = new BroadcastChannel('qp-natal-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'tela') receber(m, d => bc.postMessage(d)); }; } catch (e) {}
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
    fs.setDoc(fs.doc(f.db, 'jogos', codigo), { jogo: 'natal', criado: Date.now(), st: '' }).catch(e => console.warn('jogos', e.code || e));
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
  try { bc = new BroadcastChannel('qp-natal-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'ctl' && m.st) chegou(m.st); }; } catch (e) {}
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


/* ---------- o mundo do jogo (mesmo para solo e TV) ---------- */
const VH = 600; // altura virtual
function novoMundo(seed) {
  let a = seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { x: 0, vel: 230, obs: [], prox: 700, r, tempo: 0, estrelas: Array.from({ length: 90 }, () => ({ x: Math.random() * 2000, y: Math.random() * 380, s: Math.random() * 1.6 + .4 })) };
}
function passoMundo(M, dt) {
  M.tempo += dt; M.vel = Math.min(520, 230 + M.tempo * 5.5); M.x += M.vel * dt;
  while (M.prox < M.x + 1400) {
    const dist = Math.min(M.tempo / 90, 1), gap = 250 - dist * 95, meio = 150 + M.r() * (VH - 300 - 70), larg = 70 + M.r() * 30;
    M.obs.push({ x: M.prox, w: larg, cima: meio - gap / 2, baixo: meio + gap / 2, presente: M.r() < .55, pegou: {}, tipo: M.r() < .5 ? 0 : 1 });
    M.prox += Math.max(300, 430 - dist * 120) + M.r() * 80;
  }
  M.obs = M.obs.filter(o => o.x + o.w > M.x - 400);
}
const SX = 120; // posição do trenó na tela (em unidades virtuais)
function bateu(M, j) {
  if (j.y < 14 || j.y > VH - 40) return true;
  for (const o of M.obs) { const ox = o.x - M.x + SX; if (ox > SX + 46 || ox + o.w < SX - 40) continue; if (j.y - 12 < o.cima || j.y + 12 > o.baixo) return true; }
  return false;
}
/* ---------- desenho ---------- */
function desenharMundo(g, W, H, M, jogs, extra) {
  const k = Math.min(H / VH, W / 560), oy = (H / k - VH) / 2; g.save(); g.scale(k, k); const Wv = W / k, Hv = H / k;
  g.translate(0, oy); // em pé: o mundo fica no meio e o céu e a neve completam em cima e embaixo
  const cu = g.createLinearGradient(0, 0, 0, VH); cu.addColorStop(0, '#050a24'); cu.addColorStop(.6, '#142a5c'); cu.addColorStop(1, '#2a3f7a'); g.fillStyle = '#050a24'; g.fillRect(0, -oy, Wv, oy + 2); g.fillStyle = cu; g.fillRect(0, 0, Wv, VH);
  g.fillStyle = '#fff'; M.estrelas.forEach(e => { const x = ((e.x - M.x * .05) % 2000 + 2000) % 2000; if (x < Wv) { g.globalAlpha = .4 + .6 * Math.abs(Math.sin(M.tempo * 1.5 + e.x)); g.fillRect(x, e.y, e.s, e.s); } }); g.globalAlpha = 1;
  g.fillStyle = '#fff6d0'; const lx = Wv - Math.min(120, Wv * .2), ly = Math.max(70, 90 - oy * .5); g.beginPath(); g.arc(lx, ly, 42, 0, 7); g.fill(); g.fillStyle = '#e8ddb0'; g.beginPath(); g.arc(lx - 12, ly - 10, 8, 0, 7); g.arc(lx + 14, ly + 12, 6, 0, 7); g.fill();
  // montanhas e cidadezinha ao fundo (parallax)
  g.fillStyle = '#1b2d5e'; g.beginPath(); g.moveTo(0, VH); for (let x = 0; x <= Wv + 40; x += 40) { const xx = x + M.x * .15; g.lineTo(x, VH - 150 - 50 * Math.sin(xx / 170) - 30 * Math.sin(xx / 63)); } g.lineTo(Wv, VH); g.fill();
  g.fillStyle = '#e9f1ff'; g.fillRect(0, VH - 28, Wv, 28 + oy + 2);
  // obstáculos: prédio com chaminé (baixo) e nuvem de gelo com pingentes (cima)
  M.obs.forEach(o => {
    const x = o.x - M.x + SX; if (x > Wv + 20 || x + o.w < -20) return;
    // baixo
    g.fillStyle = o.tipo ? '#7a2e2e' : '#5a3a6e'; g.fillRect(x, o.baixo, o.w, VH - o.baixo + oy + 2);
    g.fillStyle = '#ffd76a'; for (let yy = o.baixo + 40; yy < VH - 40; yy += 46) for (let xx = x + 12; xx < x + o.w - 20; xx += 28) g.fillRect(xx, yy, 14, 18);
    g.fillStyle = '#fff'; g.fillRect(x - 6, o.baixo - 10, o.w + 12, 14);
    g.fillStyle = '#8a3b2a'; g.fillRect(x + o.w * .6, o.baixo - 36, 18, 28); g.fillStyle = '#fff'; g.fillRect(x + o.w * .6 - 3, o.baixo - 40, 24, 7);
    // cima
    g.fillStyle = '#c9d8ef'; g.fillRect(x, -oy - 2, o.w, o.cima - 18 + oy + 2);
    g.fillStyle = '#e8f0ff'; g.beginPath(); for (let i = 0; i < 4; i++) g.arc(x + o.w * (i + .5) / 4, o.cima - 22, o.w / 5, 0, 7); g.fill();
    g.fillStyle = '#bfe6ff'; for (let i = 0; i < 4; i++) { const px = x + 6 + i * (o.w - 12) / 3; g.beginPath(); g.moveTo(px - 6, o.cima - 10); g.lineTo(px + 6, o.cima - 10); g.lineTo(px, o.cima + 2); g.fill(); }
    // presente no vão
    if (o.presente) { const py = (o.cima + o.baixo) / 2, px = x + o.w / 2; if (!(extra && extra.pegou && o.pegou[extra.pegou])) desenharPresente(g, px, py + Math.sin(M.tempo * 4 + o.x) * 6); }
  });
  jogs.forEach((j, i) => desenharTreno(g, SX + (jogs.length > 1 ? (i - (jogs.length - 1) / 2) * 18 : 0), j.y, j.vy, j.cor || CORES[0], j.morto, M.tempo, j.nome && jogs.length > 1 ? j.nome : ''));
  g.restore();
}
function desenharPresente(g, x, y) { g.fillStyle = '#2fae5a'; g.fillRect(x - 11, y - 11, 22, 22); g.fillStyle = '#ffd43b'; g.fillRect(x - 2.5, y - 11, 5, 22); g.fillRect(x - 11, y - 2.5, 22, 5); g.beginPath(); g.arc(x - 5, y - 13, 5, 0, 7); g.arc(x + 5, y - 13, 5, 0, 7); g.fill(); }
function desenharTreno(g, x, y, vy, cor, morto, t, nome) {
  g.save(); g.translate(x, y); g.rotate(clamp(vy / 900, -.5, .7) + (morto ? t * 6 : 0)); if (morto) g.globalAlpha = .55;
  // renas
  for (let i = 1; i < 2; i++) { const rx = 62, ry = -6 + Math.sin(t * 10 + i) * 3; g.fillStyle = '#8b5a2b'; g.beginPath(); g.ellipse(rx, ry, 15, 8, 0, 0, 7); g.fill(); g.beginPath(); g.arc(rx + 15, ry - 8, 6, 0, 7); g.fill();
    g.strokeStyle = '#6b3f1a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(rx + 14, ry - 13); g.lineTo(rx + 10, ry - 24); g.moveTo(rx + 17, ry - 13); g.lineTo(rx + 22, ry - 23); g.moveTo(rx - 8, ry + 6); g.lineTo(rx - 12 + Math.sin(t * 14 + i) * 4, ry + 16); g.moveTo(rx + 8, ry + 6); g.lineTo(rx + 10 - Math.sin(t * 14 + i) * 4, ry + 16); g.stroke();
    if (i === 1) { g.fillStyle = '#ff2b2b'; g.beginPath(); g.arc(rx + 21, ry - 7, 3.2, 0, 7); g.fill(); } }
  g.strokeStyle = '#d9b46a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(30, 0); g.lineTo(50, -6); g.stroke();
  // trenó
  g.fillStyle = cor; g.beginPath(); g.moveTo(-40, -8); g.lineTo(26, -8); g.quadraticCurveTo(38, -8, 36, 8); g.lineTo(-34, 8); g.quadraticCurveTo(-44, 4, -40, -8); g.fill();
  g.strokeStyle = '#ffd43b'; g.lineWidth = 3; g.beginPath(); g.moveTo(-42, 14); g.lineTo(32, 14); g.quadraticCurveTo(42, 14, 42, 6); g.stroke();
  // presente e Noel
  g.fillStyle = '#2fae5a'; g.fillRect(-36, -22, 14, 14); g.fillStyle = '#ffd43b'; g.fillRect(-30, -22, 3, 14);
  g.fillStyle = '#d11a2a'; g.fillRect(-14, -24, 20, 16); g.fillStyle = '#ffd9b8'; g.beginPath(); g.arc(-4, -32, 9, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-4, -27, 8, 0, Math.PI); g.fill();
  g.fillStyle = '#d11a2a'; g.beginPath(); g.moveTo(-13, -36); g.quadraticCurveTo(-4, -52, 8, -40); g.lineTo(5, -36); g.fill(); g.fillStyle = '#fff'; g.fillRect(-14, -38, 20, 4); g.beginPath(); g.arc(9, -40, 3, 0, 7); g.fill();
  g.restore();
  if (nome) { g.fillStyle = cor; g.font = '700 14px Poppins, Arial'; g.textAlign = 'center'; g.fillText(nome, x, y - 58); }
}

/* ---------- estilo ---------- */
const CSS = `
.nt{position:fixed;inset:0;z-index:9000;background:#050a24;color:#fff;font-family:Poppins,Arial,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.nt *{box-sizing:border-box}.nt canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.nt-x{position:absolute;top:10px;right:10px;z-index:20;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:999px;padding:7px 14px;font:600 13px Poppins,Arial;cursor:pointer}
.nt-pg{position:absolute;inset:0;z-index:10;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:22px;text-align:center;background:rgba(5,10,36,.62)}
.nt h1{margin:0;font-size:clamp(36px,7vw,80px);line-height:1;font-weight:800;text-shadow:0 4px 18px #000}.nt h1 span{color:#ff4d5e}
.nt h2{margin:0;font-size:clamp(20px,3vw,34px)}.nt p{margin:0;color:#dbe6ff;font-size:clamp(14px,1.5vw,19px);max-width:640px}
.nt-btn{font:800 clamp(16px,1.8vw,22px) Poppins,Arial;color:#2a0007;background:#ffd43b;border:none;border-radius:16px;padding:14px 24px;cursor:pointer;box-shadow:0 5px 0 #b8901a;min-width:min(100%,300px)}
.nt-btn.sec{background:#1f3558;color:#fff;box-shadow:0 5px 0 #0d1b31}.nt-btn.red{background:#ff4d5e;color:#fff;box-shadow:0 5px 0 #a01a2e}
.nt-btn:active{transform:translateY(4px);box-shadow:none}
.nt-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.nt-hud{position:absolute;left:12px;top:10px;z-index:5;display:flex;gap:8px;flex-wrap:wrap;pointer-events:none}
.nt-chip{background:rgba(0,0,0,.5);border-radius:999px;padding:6px 13px;font-weight:700;font-size:clamp(13px,1.4vw,18px)}
.nt-dica{position:absolute;left:50%;bottom:14%;transform:translateX(-50%);z-index:5;font-weight:700;font-size:clamp(16px,2.2vw,26px);text-shadow:0 2px 8px #000;pointer-events:none;text-align:center}
.nt-mic{position:absolute;left:12px;bottom:12px;z-index:5;width:140px;height:12px;border-radius:9px;background:rgba(0,0,0,.5);overflow:hidden;border:1px solid rgba(255,255,255,.3)}.nt-mic i{display:block;height:100%;background:#2fd67a;width:0}.nt-mic b{position:absolute;top:-2px;bottom:-2px;width:2px;background:#fff}
.nt-lobby{display:grid;grid-template-columns:auto 1fr;gap:clamp(16px,3vw,40px);align-items:center;text-align:left;background:rgba(10,20,50,.8);border:1px solid rgba(255,255,255,.15);border-radius:24px;padding:clamp(16px,3vw,36px)}
.nt-qr{background:#fff;border-radius:16px;padding:12px;width:clamp(160px,20vw,260px);aspect-ratio:1}.nt-qr svg{width:100%;height:100%}
.nt-code{font-size:clamp(30px,4vw,56px);font-weight:800;letter-spacing:.18em;color:#ffd43b}
.nt-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}.nt-slot{border:2px dashed rgba(255,255,255,.25);border-radius:12px;padding:10px 4px;text-align:center;font-size:13px;color:#9fb3cf}.nt-slot.on{border-style:solid;color:#fff}
.nt-rank{border-collapse:collapse;min-width:min(100%,420px)}.nt-rank td{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.12);text-align:left}.nt-rank td.n{text-align:right;font-weight:800}
@media (max-width:700px){.nt-lobby{grid-template-columns:1fr;justify-items:center;text-align:center}.nt-slots{grid-template-columns:repeat(2,1fr)}}
/* controle */
.ntc{position:fixed;inset:0;z-index:9500;background:#071233;color:#fff;font-family:Poppins,Arial,sans-serif;display:flex;flex-direction:column;user-select:none;-webkit-user-select:none;touch-action:none}
.ntc *{box-sizing:border-box}
.ntc-top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:4px solid var(--c,#555)}.ntc-top b{display:block}.ntc-top small{color:#9fb3cf;font-size:12px}.ntc-top button{margin-left:auto;background:none;border:1px solid rgba(255,255,255,.3);color:#ddd;border-radius:999px;padding:5px 11px;font:500 12px Poppins,Arial}
.ntc-c{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px;text-align:center}
.ntc-sobe{width:min(78vw,340px);aspect-ratio:1;border-radius:50%;border:6px solid #fff;background:radial-gradient(circle,#ff7a8a,#c4102b);color:#fff;font:800 34px Poppins,Arial;box-shadow:0 0 40px #ff4d5e88}
.ntc-sobe:active,.ntc-sobe.on{transform:scale(.95);background:radial-gradient(circle,#ffd43b,#e0a800);color:#2a0007}
.ntc input{font:600 22px Poppins,Arial;padding:14px;border-radius:14px;border:2px solid #2a4570;background:#13233d;color:#fff;width:min(100%,340px);text-align:center}
`;

/* =====================================================================
   TELA (solo ou TV)
   ===================================================================== */
function iniciarMesa(op) {
  css('nt-css', CSS);
  const raiz = document.createElement('div'); raiz.className = 'nt'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  const cv = document.createElement('canvas'); raiz.appendChild(cv); const g = cv.getContext('2d');
  const camada = document.createElement('div'); raiz.appendChild(camada);
  let vivo = true, raf = 0, ult = 0, rede = null, codigo = '', voz = null;
  const S = { tela: 'inicio', modo: 'solo', ctl: 'toque', M: novoMundo(Date.now()), jog: [], cont: 0, vozOn: false, vol: 0, lim: .05 };
  const W = () => raiz.clientWidth, H = () => raiz.clientHeight;
  function tamanho() { const dp = Math.min(2, devicePixelRatio || 1); cv.width = W() * dp; cv.height = H() * dp; g.setTransform(dp, 0, 0, dp, 0, 0); }
  addEventListener('resize', tamanho); tamanho();
  const novoJog = (pid, nome, slot) => ({ pid, nome: String(nome || 'Jogador').slice(0, 12), slot, cor: CORES[slot], y: VH / 2, vy: 0, morto: false, pts: 0, presentes: 0, voz: false, visto: Date.now() });

  function pagina(h) { camada.innerHTML = '<button class="nt-x" data-a="sair">✕ Sair</button><div class="nt-pg">' + h + '</div>'; }
  function inicio() {
    S.tela = 'inicio'; S.M = novoMundo(Date.now()); S.jog = [];
    pagina(`<h1>Trenó do <span>Noel</span></h1><p>Ajude o Papai Noel a voar a noite inteira! Desvie das chaminés e das nuvens de gelo e pegue os presentes. A rota não tem fim: quanto mais longe, mais difícil.</p>
      <div class="nt-row"><button class="nt-btn ${S.ctl === 'toque' ? '' : 'sec'}" data-ctl="toque">👆 Por toque ou clique</button><button class="nt-btn ${S.ctl === 'voz' ? '' : 'sec'}" data-ctl="voz">🎤 Pela voz</button></div>
      <p style="font-size:14px">${S.ctl === 'voz' ? 'Enquanto você fala ou grita, o trenó sobe. Ficou em silêncio, ele desce.' : 'Cada toque (ou clique, ou espaço) dá um impulso para cima.'}</p>
      <div class="nt-row"><button class="nt-btn red" data-a="solo">Jogar neste aparelho</button>${ehCelular() ? '<button class="nt-btn sec" data-a="entrar">Entrar no jogo da TV</button>' : '<button class="nt-btn sec" data-a="grupo">Jogar na TV com celulares</button>'}</div>
      ${D.recorde ? `<p>🏆 Seu recorde: <b>${D.recorde}</b> pontos</p>` : ''}`);
  }
  async function solo() {
    S.modo = 'solo'; S.jog = [novoJog('local', 'Você', 0)];
    if (S.ctl === 'voz') { try { voz = voz || criarVoz((v, alto, lim) => { S.vol = v; S.lim = lim; S.jog[0] && (S.jog[0].voz = alto); }); await voz.ligar(); S.vozOn = true; } catch (e) { S.ctl = 'toque'; alert('Não consegui usar o microfone. Vamos de toque!'); } }
    contagem();
  }
  function grupo() { S.modo = 'grupo'; S.jog = []; codigo = novoCodigo(); rede && rede.parar(); rede = redeTela(codigo, op.fb, aoMsg); S.tela = 'lobby'; lobby(); }
  function lobby() {
    const url = location.origin + '/jogar/' + codigo;
    pagina(`<div class="nt-lobby"><div class="nt-qr">${qrHTML(url)}</div><div><h2>Corrida de trenós</h2><p style="margin-top:6px">Leia o QR Code com o celular ou abra <b>${esc(location.host)}/jogar</b> e digite:</p><div class="nt-code">${codigo}</div><p>Todos voam ao mesmo tempo. No celular dá para usar toque ou voz. Quem for mais longe vence.</p>
      <div class="nt-slots">${[0, 1, 2, 3].map(s => { const j = S.jog.find(x => x.slot === s); return `<div class="nt-slot ${j ? 'on' : ''}" style="${j ? 'border-color:' + CORES[s] : ''}">${j ? esc(j.nome) : 'Trenó ' + NOMES_COR[s]}</div>`; }).join('')}</div>
      <div class="nt-row" style="justify-content:flex-start;margin-top:14px">${S.jog.length ? '<button class="nt-btn red" data-a="comecar">Começar</button>' : ''}<button class="nt-btn sec" data-a="voltar">Voltar</button></div></div></div>`);
    emitir(true);
  }
  function contagem() { S.M = novoMundo(Date.now()); S.jog.forEach(j => { j.y = VH / 2; j.vy = 0; j.morto = false; j.pts = 0; j.presentes = 0; }); S.tela = 'contagem'; S.cont = performance.now() + 3000; camada.innerHTML = '<button class="nt-x" data-a="sair">✕ Sair</button><div class="nt-hud" id="ntHud"></div><div class="nt-dica" id="ntDica"></div>' + (S.vozOn ? '<div class="nt-mic"><i id="ntMic"></i><b id="ntLim"></b></div>' : ''); emitir(true); }
  function terminar() {
    S.tela = 'fim'; SOM.fim(); emitir(true);
    if (S.modo === 'solo') { const j = S.jog[0], novo = j.pts > (D.recorde || 0); if (novo) D.recorde = j.pts; gravar();
      pagina(`<h1>${novo ? 'Novo <span>recorde!</span>' : 'O trenó <span>caiu!</span>'}</h1><h2>${j.pts} pontos</h2><p>${Math.floor(S.M.x / 50)} metros voados e ${j.presentes} presente${j.presentes === 1 ? '' : 's'}. Recorde: ${D.recorde}.</p><div class="nt-row"><button class="nt-btn red" data-a="denovo">Voar de novo</button><button class="nt-btn sec" data-a="inicio">Início</button></div>`); }
    else { const o = S.jog.slice().sort((a, b) => b.pts - a.pts);
      const emp = o.length > 1 && o[1].pts === o[0].pts; pagina(`<h1>${emp ? '<span>Empate!</span>' : `<span style="color:${o[0].cor}">${esc(o[0].nome)}</span> venceu!`}</h1><table class="nt-rank">${o.map((j, i) => `<tr><td>${i + 1}º</td><td style="color:${j.cor}">● ${esc(j.nome)}</td><td>🎁 ${j.presentes}</td><td class="n">${j.pts}</td></tr>`).join('')}</table><div class="nt-row"><button class="nt-btn red" data-a="denovo">Correr de novo</button><button class="nt-btn sec" data-a="sair">Sair</button></div>`); }
  }
  function pulo(j) { if (!j || j.morto || (S.tela !== 'jogo' && S.tela !== 'contagem')) return; if (S.tela === 'contagem') return; j.vy = -400; SOM.pulo(); }

  function passo(agora) {
    if (!vivo) return; const dt = Math.min(.05, (agora - (ult || agora)) / 1000); ult = agora;
    if (S.tela === 'contagem') { const r = Math.ceil((S.cont - agora) / 1000); const d = camada.querySelector('#ntDica'); if (d) d.textContent = r > 0 ? r + '…' : 'Voa!'; S.M.tempo += dt * .3; if (agora >= S.cont) { S.tela = 'jogo'; emitir(true); setTimeout(() => { const d2 = camada.querySelector('#ntDica'); if (d2) d2.textContent = ''; }, 700); } }
    if (S.tela === 'jogo') {
      passoMundo(S.M, dt);
      S.jog.forEach(j => {
        if (j.morto) { j.vy += 1400 * dt; j.y = Math.min(VH + 80, j.y + j.vy * dt); return; }
        if (j.voz) j.vy = Math.max(-330, j.vy - 2600 * dt); else j.vy += 1300 * dt;
        j.vy = Math.min(j.vy, 620); j.y += j.vy * dt;
        S.M.obs.forEach(o => { if (!o.presente || o.pegou[j.pid]) return; const ox = o.x - S.M.x + SX + o.w / 2, oy = (o.cima + o.baixo) / 2; if (Math.abs(ox - SX) < 40 && Math.abs(oy - j.y) < 34) { o.pegou[j.pid] = 1; j.presentes++; j.pts += 10; SOM.sino(); } });
        j.pts = Math.floor(S.M.x / 50) + j.presentes * 10;
        if (bateu(S.M, j)) { j.morto = true; j.vy = -200; SOM.bate(); vibrar(200); emitir(true); }
      });
      if (S.jog.every(j => j.morto)) { S.tela = 'caindo'; setTimeout(terminar, 1100); }
      const h = camada.querySelector('#ntHud'); if (h) h.innerHTML = S.modo === 'solo' ? `<span class="nt-chip">⭐ ${S.jog[0].pts}</span><span class="nt-chip">🎁 ${S.jog[0].presentes}</span><span class="nt-chip">🏆 ${D.recorde || 0}</span>` : S.jog.map(j => `<span class="nt-chip" style="color:${j.cor}">${esc(j.nome)} ${j.morto ? '💥' : ''} ${j.pts}</span>`).join('');
    }
    if (S.tela === 'caindo') { S.jog.forEach(j => { j.vy += 1400 * dt; j.y = Math.min(VH + 80, j.y + j.vy * dt); }); }
    if (S.vozOn) { const m = camada.querySelector('#ntMic'), l = camada.querySelector('#ntLim'); if (m) m.style.width = clamp(S.vol * 600, 0, 100) + '%'; if (l) l.style.left = clamp(S.lim * 600, 0, 100) + '%'; }
    if (S.tela !== 'jogo' && S.tela !== 'caindo' && S.tela !== 'contagem') { S.M.x += 60 * dt; S.M.tempo += dt; }
    desenharMundo(g, W(), H(), S.M, S.tela === 'inicio' || S.tela === 'lobby' ? [{ y: VH / 2 + Math.sin(agora / 500) * 30, vy: Math.cos(agora / 500) * 60, cor: CORES[0] }] : S.jog, null);
    if (S.modo === 'grupo' && S.tela === 'jogo') emitir();
    raf = requestAnimationFrame(passo);
  }
  raf = requestAnimationFrame(passo);

  /* toque / clique / teclado: impulso (no grupo, a tela controla o Jogador 1 se quiser) */
  const tocar = e => { if (e.target.closest('button,a,input')) return; somIniciar(); if (S.tela === 'jogo') { e.preventDefault(); pulo(S.modo === 'solo' ? S.jog[0] : null); } };
  raiz.addEventListener('pointerdown', tocar);
  const kd = e => { if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter') && S.tela === 'jogo' && S.modo === 'solo') { e.preventDefault(); pulo(S.jog[0]); } };
  addEventListener('keydown', kd);
  camada.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-ctl]'); if (!b) return; somIniciar(); const a = b.dataset.a;
    if (b.dataset.ctl) { S.ctl = b.dataset.ctl; return inicio(); }
    if (a === 'sair') return op.sair && op.sair();
    if (a === 'entrar') return op.entrar && op.entrar();
    if (a === 'solo') return solo();
    if (a === 'grupo') return grupo();
    if (a === 'voltar' || a === 'inicio') { rede && rede.parar(); rede = null; return inicio(); }
    if (a === 'comecar' && S.jog.length) return contagem();
    if (a === 'denovo') return S.modo === 'grupo' ? contagem() : contagem();
  });
  function aoMsg(m) {
    let j = S.jog.find(x => x.pid === m.pid);
    if (m.k === 'oi' || m.k === 'nome') { if (!j && S.tela === 'lobby') { const livres = [0, 1, 2, 3].filter(s => !S.jog.some(x => x.slot === s)); if (livres.length && m.nome) { S.jog.push(novoJog(m.pid, m.nome, livres[0])); SOM.sino(); lobby(); } } else if (j && m.nome) { j.nome = String(m.nome).slice(0, 12); } emitir(true); return; }
    if (!j) return; j.visto = Date.now(); if (m.k === 'ping') return;
    if (m.k === 'pulo') pulo(j);
    if (m.k === 'voz') j.voz = !!m.d;
    if (m.k === 'comecar' && S.tela === 'lobby' && S.jog[0] && (S.jog.slice().sort((a, b) => a.slot - b.slot)[0].pid === m.pid)) contagem();
    if (m.k === 'denovo' && S.tela === 'fim') contagem();
  }
  let ultimo = '', ultimoT = 0;
  function emitir(forcar) {
    if (!rede || S.modo !== 'grupo') return; if (!forcar && Date.now() - ultimoT < 300) return;
    const p1 = S.jog.slice().sort((a, b) => a.slot - b.slot)[0];
    const s = JSON.stringify({ jogo: 'natal', tela: S.tela, p1: p1 ? p1.pid : '', jog: S.jog.map(j => ({ pid: j.pid, n: j.nome, s: j.slot, pts: j.pts, m: j.morto ? 1 : 0 })) });
    if (s === ultimo && !forcar && Date.now() - ultimoT < 2500) return; ultimo = s; ultimoT = Date.now(); rede.enviar(s);
  }
  const tVivo = setInterval(() => emitir(true), 2000);
  inicio();
  raiz._t = { S, pulo, solo, contagem };
  return function parar() { vivo = false; cancelAnimationFrame(raf); clearInterval(tVivo); removeEventListener('keydown', kd); removeEventListener('resize', tamanho); voz && voz.parar(); rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; const f = op.fb && op.fb(); if (codigo && f && f.db) f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo)).catch(() => {}); };
}

/* =====================================================================
   CONTROLE NO CELULAR (toque ou voz)
   ===================================================================== */
function iniciarControle(op) {
  css('nt-css', CSS);
  const raiz = document.createElement('div'); raiz.className = 'ntc'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let pid = ''; try { pid = sessionStorage.getItem('qp-natal-pid') || ''; } catch (e) {}
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('qp-natal-pid', pid); } catch (e) {} }
  let nome = ''; try { nome = localStorage.getItem('qp-golf-nome') || ''; } catch (e) {}
  const codigo = String(op.codigo || '').toUpperCase(); let rede = null, est = null, status = '', vivo = true, voz = null, usarVoz = false, vozAlto = false, ultimoHTML = '';
  const enviar = (k, d) => rede && rede.enviar({ k, d });
  function entrar() {
    raiz.innerHTML = `<div class="ntc-c"><h2 style="margin:0">🎅 Trenó do Noel</h2><p style="color:#9fb3cf;margin:0">Seu nome na corrida:</p><input id="ntN" maxlength="12" value="${esc(nome)}" placeholder="Seu nome"><button class="nt-btn red" id="ntOk">Entrar</button></div>`;
    const ok = () => { nome = (raiz.querySelector('#ntN').value || '').trim().slice(0, 12) || 'Jogador'; try { localStorage.setItem('qp-golf-nome', nome); } catch (e) {} ligar(); };
    raiz.querySelector('#ntOk').onclick = ok;
  }
  function ligar() { rede = redeControle(codigo, pid, op.fb, s => { try { est = JSON.parse(s); } catch (e) { return; } desenhar(); }, s => { status = s; desenhar(); }); const oi = () => rede && rede.enviar({ k: 'nome', nome }); setTimeout(oi, 300); setTimeout(oi, 2500); desenhar(); }
  function desenhar() {
    if (!vivo || !rede) return; const eu = est && est.jog ? est.jog.find(j => j.pid === pid) : null; let c = '';
    if (!est || !eu) c = `<h2>${status === 'sem-tela' ? 'Não achei a TV ' + esc(codigo) : 'Conectando…'}</h2><p>Deixe o jogo aberto na TV.</p>`;
    else if (est.tela === 'lobby') c = `<h2>Você é o trenó ${NOMES_COR[eu.s]}!</h2><div class="nt-row"><button class="nt-btn ${usarVoz ? 'sec' : ''}" data-k="modo" data-d="toque">👆 Toque</button><button class="nt-btn ${usarVoz ? '' : 'sec'}" data-k="modo" data-d="voz">🎤 Voz</button></div>${est.p1 === pid ? '<button class="nt-btn red" data-k="comecar">Começar</button>' : '<p>Espere o Jogador 1 começar.</p>'}`;
    else if (est.tela === 'jogo' || est.tela === 'contagem' || est.tela === 'caindo') c = eu.m ? '<h2>💥 Seu trenó caiu!</h2><p>Torça pelos outros na TV.</p>' : usarVoz ? `<h2>🎤 Fale ou grite para subir!</h2><div class="ntc-sobe ${vozAlto ? 'on' : ''}" style="display:flex;align-items:center;justify-content:center">${vozAlto ? 'SUBINDO' : 'FALE!'}</div>` : '<button class="ntc-sobe" data-k="pulo">SOBE!</button><p>Toque para subir. Olhe a TV!</p>';
    else if (est.tela === 'fim') { const o = est.jog.slice().sort((a, b) => b.pts - a.pts); const emp = o.length > 1 && o[1].pts === o[0].pts; c = `<h2>${emp ? (o.filter(x => x.pts === o[0].pts).some(x => x.pid === pid) ? 'Empate no 1º lugar!' : 'Deu empate!') : o[0].pid === pid ? 'Você venceu! 🏆' : esc(o[0].n) + ' venceu!'}</h2><p>Você fez ${eu.pts} pontos.</p>${est.p1 === pid ? '<button class="nt-btn red" data-k="denovo">Correr de novo</button>' : ''}`; }
    const cor = eu ? CORES[eu.s] : '#555';
    const html = `<div class="ntc-top" style="--c:${cor}"><span style="width:24px;height:24px;border-radius:50%;background:${cor}"></span><div><b>${eu ? esc(eu.n) : 'Trenó do Noel'}</b><small>${eu ? eu.pts + ' pontos' : 'Código ' + esc(codigo)}</small></div><button data-k="sair">Sair</button></div><div class="ntc-c">${c}</div>`;
    if (html !== ultimoHTML) { ultimoHTML = html; raiz.innerHTML = html; }
  }
  raiz.addEventListener('pointerdown', e => { const b = e.target.closest('[data-k="pulo"]'); if (b) { e.preventDefault(); somIniciar(); enviar('pulo'); vibrar(15); } });
  raiz.addEventListener('click', async e => {
    const b = e.target.closest('[data-k]'); if (!b || b.dataset.k === 'pulo') return; const k = b.dataset.k;
    if (k === 'sair') return op.sair && op.sair();
    if (k === 'modo') { usarVoz = b.dataset.d === 'voz'; if (usarVoz && !voz) { try { voz = criarVoz((v, alto) => { if (alto !== vozAlto) { vozAlto = alto; enviar('voz', alto ? 1 : 0); desenhar(); } }); await voz.ligar(); } catch (er) { usarVoz = false; voz = null; alert('Não consegui usar o microfone.'); } } if (!usarVoz && vozAlto) { vozAlto = false; enviar('voz', 0); } return desenhar(); }
    enviar(k, b.dataset.d);
  });
  if (nome) ligar(); else entrar();
  return function parar() { vivo = false; voz && voz.parar(); rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; };
}

window.QPNatal = {
  carregarLibs(base) { return Promise.all([script(base + 'lib/qrcode.js').catch(() => {}), script(base + 'lib/peerjs.min.js').catch(() => {})]); },
  mesa: iniciarMesa, controle: iniciarControle
};
})();
