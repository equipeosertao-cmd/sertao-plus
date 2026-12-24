/* QuiPlus Games: Mandíbula (terror, 16 anos)
   De 2 a 6 jogadores numa mesa. No meio, uma boca de metal com dentes afiados e um teclado de botões dentro.
   Na sua vez o seu boneco se levanta (você vê em primeira pessoa) e aperta um botão. Alguns botões fecham a
   boca pela metade; um fecha de vez e despedaça o boneco, que sai do jogo. Sem botões, tudo volta com quem
   sobrou. Com 2 jogadores, a primeira mordida encerra. Sala por código/link (cada um no seu aparelho, em
   qualquer lugar). Só celular, tablet e computador. Três cenários (quarto, floresta, fábrica), cada um com a
   sua música, que liga e desliga. Código começa com T. */
(function () {
'use strict';

const PEER_PRE = 'quiplus-terror-';
const LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
const MAX_JOG = 6, VEZ_MS = 25000;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ehTV = () => /SMART-TV|SmartTV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|AFT[A-Z]|GoogleTV|Android TV|CrKey|Roku|VIDAA|TV Safari/i.test(navigator.userAgent);
function css(id, txt) { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = txt; document.head.appendChild(s); }
const carregados = {};
function script(src) { if (carregados[src]) return carregados[src]; return carregados[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error(src)); }; document.head.appendChild(s); }); }
function qrHTML(url) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 5, margin: 0, scalable: true }); } catch (e) { return ''; } }
const vibrar = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
const sorteio = (n) => Math.floor(Math.random() * n);

/* ---------- bonecos ---------- */
const PELES = ['#efe3d6', '#d9b99b', '#a87652', '#6b4a35', '#b9b4ae'];
const CABELOS = [['careca', 'Careca'], ['curto', 'Curto'], ['longo', 'Longo'], ['rabo', 'Rabo de cavalo'], ['coque', 'Coque']];
const CORES_CAB = ['#1a1110', '#5a3a22', '#c9a15a', '#9b2c2c', '#e8e4dc', '#3b3f8f'];
const CORES_ROUPA = ['#7a1f2b', '#22324f', '#2f4a2c', '#4b2a5a', '#d8d2c4', '#1c1c1c', '#8a5a1d'];
const BONECO_PADRAO = () => ({ g: Math.random() < .5 ? 'f' : 'm', pele: sorteio(PELES.length), cab: 1 + sorteio(4), cc: sorteio(CORES_CAB.length), roupa: sorteio(CORES_ROUPA.length) });
const limpaBoneco = b => { b = b || {}; return { g: b.g === 'm' ? 'm' : 'f', pele: clamp(b.pele | 0, 0, PELES.length - 1), cab: clamp(b.cab | 0, 0, CABELOS.length - 1), cc: clamp(b.cc | 0, 0, CORES_CAB.length - 1), roupa: clamp(b.roupa | 0, 0, CORES_ROUPA.length - 1) }; };
const NOMES_BOT = ['Boneca Rosa', 'Sr. Pano', 'Menina do Poço', 'Zé Costura', 'Dona Porcelana', 'Menino Oco'];

/* ---------- som: efeitos + música de cada cenário (tudo sintetizado) ---------- */
let AC = null, MASTER = null, MUS = null;
function somIniciar() { try { if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); MASTER = AC.createGain(); MASTER.gain.value = 1.8; const comp = AC.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6; MASTER.connect(comp); comp.connect(AC.destination); } if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function osc(f, d, tipo, vol, f2, atraso, destino) { if (!AC) return; try { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + (atraso || 0); o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol || .1, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(destino || MASTER); o.start(t); o.stop(t + d + .05); } catch (e) {} }
let RUIDO = null;
function ruidoBuf() { if (RUIDO || !AC) return RUIDO; const n = AC.sampleRate * 2, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return RUIDO = b; }
function ruido(d, vol, filtro, freq, q, atraso, destino, f2) { if (!AC) return; try { const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime + (atraso || 0); s.buffer = ruidoBuf(); s.loop = true; f.type = filtro || 'lowpass'; f.frequency.setValueAtTime(freq || 1000, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + d); f.Q.value = q || 1; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol || .2, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f); f.connect(g); g.connect(destino || MASTER); s.start(t); s.stop(t + d + .05); } catch (e) {} }
const SOM = {
  clique: () => { osc(1800, .06, 'square', .15); ruido(.08, .3, 'highpass', 2500); },
  estalo: () => { ruido(.12, .35, 'bandpass', 1500, 6); osc(300, .15, 'sawtooth', .06, 120); },
  rangido: () => { osc(90, .9, 'sawtooth', .05, 60); ruido(.9, .05, 'bandpass', 700, 8, 0, null, 300); },
  meia: () => { ruido(.35, .5, 'lowpass', 2500, 1, 0, null, 200); osc(70, .4, 'square', .25, 35); osc(1200, .25, 'sawtooth', .05, 300); },
  fatal: () => { ruido(.5, .7, 'lowpass', 4000, 1, 0, null, 150); osc(55, .7, 'square', .35, 25); ruido(1.2, .35, 'bandpass', 900, 3, .12, null, 200); osc(620, 1.3, 'sawtooth', .16, 180, .05); osc(660, 1.3, 'sawtooth', .1, 200, .05); },
  coracao: () => { osc(70, .2, 'sine', .7, 45); osc(62, .2, 'sine', .55, 40, .22); ruido(.08, .2, 'lowpass', 200); },
  sino: () => { [0, .4, .8].forEach(t => osc(196, 1.6, 'triangle', .08, 0, t)); },
  vez: () => { osc(146.8, 1.2, 'sine', .1); osc(155.6, 1.2, 'sine', .08); }
};
/* música: cada cenário tem a sua; botão liga/desliga guardado no aparelho */
function musicaParar() { if (!MUS) return; const m = MUS; MUS = null; clearInterval(m.t); try { m.g.gain.setTargetAtTime(.0001, AC.currentTime, .4); setTimeout(() => { m.nos.forEach(n => { try { n.stop(); } catch (e) {} }); try { m.g.disconnect(); } catch (e) {} }, 1500); } catch (e) {} }
function musicaTocar(cen) {
  musicaParar(); if (!AC) return;
  const g = AC.createGain(); g.gain.value = .0001; g.connect(MASTER); g.gain.setTargetAtTime(.55, AC.currentTime, 1.2);
  const m = { g, nos: [], t: 0, cen }; MUS = m;
  const drone = (f, tipo, vol, lfoF) => { const o = AC.createOscillator(), gg = AC.createGain(), fl = AC.createBiquadFilter(); o.type = tipo; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 1400; gg.gain.value = vol; o.connect(fl); fl.connect(gg); gg.connect(g); if (lfoF) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = lfoF; lg.gain.value = 180; l.connect(lg); lg.connect(fl.frequency); l.start(); m.nos.push(l); } o.start(); m.nos.push(o); };
  const vento = (vol, f) => { const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), gg = AC.createGain(), l = AC.createOscillator(), lg = AC.createGain(); s.buffer = ruidoBuf(); s.loop = true; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = .8; gg.gain.value = vol; l.frequency.value = .07; lg.gain.value = f * .6; l.connect(lg); lg.connect(fl.frequency); s.connect(fl); fl.connect(gg); gg.connect(g); s.start(); l.start(); m.nos.push(s, l); };
  let passo = 0;
  if (cen === 'quarto') { // caixinha de música desafinada + zumbido grave
    drone(110, 'sawtooth', .07, .05); drone(116.5, 'sawtooth', .05); drone(220, 'triangle', .04, .08);
    const mel = [659, 622, 659, 494, 587, 523, 440, 0, 262, 330, 440, 494, 0, 330, 415, 494, 523, 0];
    m.t = setInterval(() => { const f = mel[passo % mel.length]; if (f) { const desaf = 1 + (Math.random() - .5) * .025; osc(f * desaf, 1.6, 'sine', .16, 0, 0, g); osc(f * 2 * desaf, .6, 'triangle', .05, 0, 0, g); } if (passo % 24 === 20) ruido(1.2, .05, 'bandpass', 500, 9, 0, g, 250); passo++; }, 420);
  } else if (cen === 'floresta') { // vento, galhos, coruja e sussurros
    vento(.22, 500); vento(.12, 1500); drone(82.4, 'sawtooth', .06, .04); drone(123.5, 'triangle', .06, .03);
    m.t = setInterval(() => { passo++; if (passo % 9 === 3) { osc(420, .35, 'sine', .05, 380, 0, g); osc(400, .5, 'sine', .05, 360, .45, g); } if (Math.random() < .25) ruido(.08, .08, 'highpass', 2000, 1, Math.random(), g); if (passo % 13 === 7) ruido(2.2, .05, 'bandpass', 1800, 12, 0, g, 900); if (passo % 6 === 0) { const f = [110, 103.8, 98, 92.5][(passo / 6) % 4]; osc(f * 2, 3, 'triangle', .12, 0, 0, g); } }, 700);
  } else { // fábrica: batida de metal, vapor, motor
    drone(73.4, 'sawtooth', .09, .11); drone(146.8, 'square', .025); vento(.07, 3000);
    m.t = setInterval(() => { passo++; if (passo % 4 === 0) { ruido(.18, .4, 'bandpass', 260, 4, 0, g); osc(90, .3, 'sine', .35, 45, 0, g); } if (passo % 4 === 2) osc(48, .2, 'sine', .12, 30, 0, g); if (passo % 16 === 9) { ruido(.5, .09, 'bandpass', 1600 + Math.random() * 1500, 25, 0, g); ruido(.5, .06, 'bandpass', 2600, 30, .03, g); } if (passo % 22 === 5) ruido(1.8, .07, 'highpass', 4000, 1, 0, g); }, 330);
  }
}

/* ---------- rede ---------- */
function redeTela(codigo, fb, aoReceber) {
  const ultimo = {}, p2p = new Map(), viaFs = new Set(); let bc = null, peer = null, unsub = null, parado = false, fsT = 0, fsPend = null, fsTimer = null;
  const receber = (m, envio) => { if (!m || !m.pid || typeof m.s !== 'number') return; if (envio) p2p.set(m.pid, envio); if (m.s <= (ultimo[m.pid] || 0)) return; ultimo[m.pid] = m.s; aoReceber(m); };
  try { bc = new BroadcastChannel('qp-terror-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'tela') receber(m, d => bc.postMessage(d)); }; } catch (e) {}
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
    fs.setDoc(fs.doc(f.db, 'jogos', codigo), { jogo: 'terror', criado: Date.now(), st: '' }).catch(e => console.warn('jogos', e.code || e));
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
  try { bc = new BroadcastChannel('qp-terror-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'ctl' && m.st) chegou(m.st); }; } catch (e) {}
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


/* ---------- estilo ---------- */
const CSS = `
.trm{position:fixed;inset:0;z-index:9000;background:#040303;color:#eee;font-family:Poppins,Arial,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none}
.trm *{box-sizing:border-box}.trm canvas.tr3d{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.tr-x{position:absolute;top:10px;right:10px;z-index:30;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.25);color:#ddd;border-radius:999px;padding:7px 14px;font:600 13px Poppins,Arial;cursor:pointer}
.tr-mus{position:absolute;top:10px;right:92px;z-index:30;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.25);color:#ddd;border-radius:999px;padding:7px 12px;font:600 13px Poppins,Arial;cursor:pointer}
.tr-pg{position:absolute;inset:0;z-index:20;overflow:auto;display:flex;flex-direction:column;align-items:center;gap:14px;padding:56px 18px 30px;text-align:center;background:radial-gradient(ellipse at 50% 30%,#2a0a0acc,#030202f2 70%)}
.tr-pg>*{flex:none}.tr-pg::before,.tr-pg::after{content:"";margin:auto}
.trm h1{margin:0;font-size:clamp(46px,9vw,96px);line-height:.95;font-weight:900;letter-spacing:.04em;color:#d9d2c5;text-shadow:0 0 18px #a00,0 6px 0 #300;font-family:Georgia,'Times New Roman',serif}
.trm h2{margin:0;font-size:clamp(20px,3vw,32px);color:#e8dcd0;font-family:Georgia,serif}.trm p{margin:0;color:#bfb3a8;font-size:clamp(14px,1.5vw,17px);max-width:620px;line-height:1.5}
.tr-16{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:8px;background:#d1121b;color:#fff;font:800 20px Poppins,Arial}
.tr-btn{font:800 17px Poppins,Arial;color:#fff;background:#8a0f14;border:1px solid #c42a2f;border-radius:12px;padding:13px 22px;cursor:pointer;min-width:min(100%,300px);box-shadow:0 0 22px #8a0f1466}
.tr-btn.sec{background:#1b1514;border-color:#3a2b28;box-shadow:none;color:#ddd}.tr-btn:disabled{opacity:.4;cursor:default}
.tr-btn:active{transform:translateY(2px)}
.trm input{font:600 19px Poppins,Arial;padding:12px;border-radius:12px;border:1px solid #4a3530;background:#140e0d;color:#fff;width:min(100%,320px);text-align:center}
.tr-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%}
.tr-cust{display:grid;grid-template-columns:minmax(200px,300px) minmax(260px,420px);gap:18px;align-items:center;text-align:left}
.tr-prev{width:100%;aspect-ratio:3/4;border-radius:16px;background:#0c0808;border:1px solid #3a2b28;overflow:hidden;position:relative}.tr-prev canvas{width:100%;height:100%;display:block}
.tr-op{margin:0 0 12px}.tr-op b{display:block;font-size:13px;color:#a99;margin-bottom:6px;text-transform:uppercase;letter-spacing:.08em}
.tr-op .ops{display:flex;flex-wrap:wrap;gap:6px}.tr-op button{border:1px solid #3a2b28;background:#1b1514;color:#ddd;border-radius:10px;padding:7px 11px;font:600 13px Poppins,Arial;cursor:pointer}
.tr-op button.on{border-color:#e33;background:#4a0d10;color:#fff}.tr-op button.cor{width:32px;height:32px;padding:0;border-radius:50%}.tr-op button.cor.on{outline:2px solid #fff;outline-offset:2px}
.tr-lobby{display:grid;grid-template-columns:auto 1fr;gap:20px;align-items:start;text-align:left;background:#0d0909e6;border:1px solid #3a2b28;border-radius:20px;padding:20px;max-width:900px;width:100%}
.tr-qr{background:#fff;border-radius:12px;padding:10px;width:150px;aspect-ratio:1}.tr-qr svg{width:100%;height:100%}
.tr-code{font-size:42px;font-weight:900;letter-spacing:.2em;color:#e33;font-family:Georgia,serif}
.tr-jogs{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin:12px 0}.tr-jog{border:1px solid #3a2b28;border-radius:12px;padding:9px;font-size:14px;display:flex;align-items:center;gap:8px}
.tr-jog i{width:22px;height:22px;border-radius:50%;flex:none;border:2px solid #0008}.tr-jog small{color:#977;font-size:11px;display:block}
.tr-cens{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}.tr-cen{border:1px solid #3a2b28;border-radius:12px;padding:10px 8px;background:#140e0d;color:#ddd;font:700 14px Poppins,Arial;cursor:pointer;text-align:center}.tr-cen span{display:block;font-size:26px}.tr-cen.on{border-color:#e33;background:#3a0b0d}
.tr-top{position:absolute;left:10px;top:10px;right:190px;z-index:10;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}
.tr-chip{background:rgba(0,0,0,.6);border:1px solid #3a2b28;border-radius:999px;padding:5px 11px;font-size:13px;font-weight:600;display:flex;gap:6px;align-items:center}.tr-chip.morto{opacity:.45;text-decoration:line-through}.tr-chip.vez{border-color:#e33;box-shadow:0 0 12px #e336}
.tr-chip i{width:12px;height:12px;border-radius:50%}
.tr-msg{position:absolute;left:50%;top:22%;transform:translateX(-50%);z-index:10;font:900 clamp(22px,4.4vw,48px) Georgia,serif;color:#f1e6da;text-shadow:0 0 16px #a00,0 3px 0 #000;text-align:center;pointer-events:none;width:92%;transition:opacity .4s}
.tr-baixo{position:absolute;left:0;right:0;bottom:0;z-index:10;padding:12px 12px max(12px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:8px;background:linear-gradient(0deg,#000d,transparent)}
.tr-baixo p{color:#e8dcd0;font-weight:700}
.tr-teclas{display:flex;flex-wrap:wrap;justify-content:center;gap:7px;max-width:560px}.tr-teclas button{width:46px;height:46px;border-radius:50%;border:2px solid #f55;background:radial-gradient(circle at 40% 35%,#e0393f,#6a0b0f);color:#fff;font:800 16px Poppins,Arial;cursor:pointer;box-shadow:0 3px 0 #300}
.tr-teclas button:active{transform:translateY(2px)}
.tr-tempo{height:5px;width:min(90%,420px);background:#3a2b28;border-radius:9px;overflow:hidden}.tr-tempo i{display:block;height:100%;background:#e33}
.tr-grao{position:absolute;inset:0;z-index:8;pointer-events:none;width:100%;height:100%;opacity:.09;mix-blend-mode:overlay}.tr-vinheta{position:absolute;inset:0;z-index:8;pointer-events:none;background:radial-gradient(ellipse at center,transparent 45%,#000c 100%)}
.tr-sangue{position:absolute;inset:0;z-index:9;pointer-events:none;background:radial-gradient(ellipse at center,transparent 30%,#a0000aee 100%);opacity:0;transition:opacity .25s}
.tr-preto{position:absolute;inset:0;z-index:9;pointer-events:none;background:#000;opacity:0;transition:opacity .6s}
@media (max-width:720px){.tr-cust,.tr-lobby{grid-template-columns:1fr;justify-items:center;text-align:center}.tr-prev{max-width:220px}.tr-op .ops{justify-content:center}.tr-top{right:10px;top:52px}.tr-teclas button{width:42px;height:42px}}
`;

/* ---------- cena 3D ---------- */
function mat(cor, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: cor, roughness: .8, metalness: 0 }, o || {})); }
/* bonecos de porcelana: cabeça esculpida (órbitas fundas e vazias, rachaduras, boca costurada),
   corpo torneado, articulações de bola, dedos compridos e cabelo em mechas. Texturas pintadas em canvas. */
const TEX = {};
function texCanvas(chave, w, h, pinta) { if (TEX[chave]) return TEX[chave]; const c = document.createElement('canvas'); c.width = w; c.height = h; pinta(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace || t.colorSpace; t.anisotropy = 4; return TEX[chave] = t; }
function semente(s) { let a = 0; for (const ch of String(s)) a = (a * 31 + ch.charCodeAt(0)) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function rachadura(x, rnd, x0, y0, passos, ang, larg) { x.beginPath(); x.moveTo(x0, y0); let px = x0, py = y0; for (let i = 0; i < passos; i++) { ang += (rnd() - .5) * 1.1; px += Math.cos(ang) * 9; py += Math.sin(ang) * 9; x.lineTo(px, py); if (rnd() < .18) rachadura(x, rnd, px, py, passos / 2 | 0, ang + (rnd() - .5) * 2, larg * .6); } x.lineWidth = larg; x.stroke(); }
function texRosto(peleHex, chave) {
  return texCanvas('rosto' + chave, 1024, 512, (x, W, H) => {
    const rnd = semente(chave);
    x.fillStyle = peleHex; x.fillRect(0, 0, W, H);
    // manchas e sujeira
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${60 + rnd() * 40 | 0},${40 + rnd() * 30 | 0},${30 + rnd() * 20 | 0},${rnd() * .07})`; x.beginPath(); x.arc(rnd() * W, rnd() * H, 4 + rnd() * 40, 0, 7); x.fill(); }
    const fx = W * .25, fy = H * .5; // centro do rosto
    // órbitas vazias: fundo preto, borda roxa e escorrido escuro
    [-1, 1].forEach(l => { const ex = fx + l * 58, ey = fy - 26;
      const g = x.createRadialGradient(ex, ey, 4, ex, ey, 58); g.addColorStop(0, '#000'); g.addColorStop(.38, '#0a0405'); g.addColorStop(.6, 'rgba(70,25,40,.75)'); g.addColorStop(1, 'rgba(70,25,40,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(ex, ey, 60, 46, 0, 0, 7); x.fill();
      x.strokeStyle = 'rgba(20,5,8,.85)'; for (let k = 0; k < 3; k++) { x.lineWidth = 3 + rnd() * 4; x.beginPath(); const sx = ex - 14 + rnd() * 28; x.moveTo(sx, ey + 20); x.bezierCurveTo(sx + rnd() * 8 - 4, ey + 60, sx + rnd() * 10 - 5, ey + 90, sx + rnd() * 6 - 3, ey + 100 + rnd() * 60); x.stroke(); } });
    // bochechas rosadas de boneca antiga
    [-1, 1].forEach(l => { const g = x.createRadialGradient(fx + l * 70, fy + 38, 2, fx + l * 70, fy + 38, 40); g.addColorStop(0, 'rgba(200,70,80,.45)'); g.addColorStop(1, 'rgba(200,70,80,0)'); x.fillStyle = g; x.beginPath(); x.arc(fx + l * 70, fy + 38, 40, 0, 7); x.fill(); });
    // boca costurada
    x.strokeStyle = '#3a0a0e'; x.lineWidth = 6; x.beginPath(); x.moveTo(fx - 44, fy + 74); x.quadraticCurveTo(fx, fy + 84, fx + 44, fy + 74); x.stroke();
    x.strokeStyle = '#1a0405'; x.lineWidth = 3.5; for (let k = -4; k <= 4; k++) { const sx = fx + k * 10; x.beginPath(); x.moveTo(sx - 2, fy + 64); x.lineTo(sx + 2, fy + 92); x.stroke(); }
    x.fillStyle = 'rgba(110,0,8,.6)'; x.beginPath(); x.ellipse(fx + 10, fy + 96, 5, 14, 0, 0, 7); x.fill();
    // nariz pequeno
    x.fillStyle = 'rgba(120,70,60,.35)'; x.beginPath(); x.ellipse(fx, fy + 30, 9, 5, 0, 0, 7); x.fill();
    // rachaduras
    x.strokeStyle = 'rgba(25,12,10,.85)'; for (let k = 0; k < 4; k++) rachadura(x, rnd, fx - 120 + rnd() * 240, fy - 150 + rnd() * 120, 18, rnd() * 7, 2.6);
    x.strokeStyle = 'rgba(25,12,10,.6)'; for (let k = 0; k < 6; k++) rachadura(x, rnd, rnd() * W, rnd() * H, 12, rnd() * 7, 1.6);
  });
}
function texPano(corHex, chave, sangue) {
  return texCanvas('pano' + chave + corHex + (sangue ? 's' : ''), 512, 512, (x, W, H) => {
    const rnd = semente(chave + corHex); x.fillStyle = corHex; x.fillRect(0, 0, W, H);
    x.globalAlpha = .05; for (let i = 0; i < W; i += 4) { x.fillStyle = i % 8 ? '#000' : '#fff'; x.fillRect(i, 0, 2, H); x.fillRect(0, i, W, 2); } x.globalAlpha = 1;
    for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(20,14,10,${rnd() * .18})`; x.beginPath(); x.arc(rnd() * W, rnd() * H, 6 + rnd() * 50, 0, 7); x.fill(); }
    if (sangue) for (let i = 0; i < 9; i++) { const sx = rnd() * W, sy = rnd() * H * .7; x.fillStyle = `rgba(${90 + rnd() * 40 | 0},0,6,.8)`; x.beginPath(); x.arc(sx, sy, 8 + rnd() * 22, 0, 7); x.fill(); x.fillRect(sx - 3, sy, 6, 40 + rnd() * 120); }
    x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2; x.setLineDash([6, 6]); for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(rnd() * W, 0); x.lineTo(rnd() * W, H); x.stroke(); }
  });
}
function cabecaGeo() { // esfera esculpida: rosto mais comprido, queixo fino, órbitas afundadas
  const g = new THREE.SphereGeometry(.17, 56, 40), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i);
    const y = v.y / .17, z = v.z / .17, x = v.x / .17;
    let s = 1; if (y < 0) { s *= 1 - (-y) * .18 * Math.max(0, z); v.x *= 1 - (-y) * .22; } v.y *= y < 0 ? 1.12 : 1.04;
    [-1, 1].forEach(l => { const dx = x - l * .36, dy = y - .16, dz = z - .9; const d = Math.sqrt(dx * dx + dy * dy * 1.6 + dz * dz); if (d < .42) s -= (1 - d / .42) * .2; });
    if (z > .7 && Math.abs(x) < .12 && y > -.25 && y < .05) s += .06 * (1 - Math.abs(x) / .12);
    v.multiplyScalar(s); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
function torneado(perfil, segs) { return new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), segs || 28); }
function criarBoneco(b, chave) {
  b = limpaBoneco(b); const T = THREE, g = new T.Group(); chave = chave || JSON.stringify(b);
  const peleHex = PELES[b.pele], roupaHex = CORES_ROUPA[b.roupa], rnd = semente(chave);
  const pele = new T.MeshStandardMaterial({ color: '#ffffff', map: texRosto(peleHex, chave + 'r'), roughness: .38, metalness: 0 });
  const peleCorpo = new T.MeshStandardMaterial({ color: peleHex, roughness: .42 });
  const junta = new T.MeshStandardMaterial({ color: new T.Color(peleHex).multiplyScalar(.7), roughness: .5 });
  const roupa = new T.MeshStandardMaterial({ color: '#ffffff', map: texPano(roupaHex, chave, rnd() < .6), roughness: .95, side: T.DoubleSide });
  const cabM = new T.MeshStandardMaterial({ color: CORES_CAB[b.cc], roughness: .9, side: T.DoubleSide });
  const partes = [];
  const add = (geo, m, x, y, z, pai) => { const me = new T.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; (pai || g).add(me); partes.push(me); return me; };
  // pernas com joelhos de bola
  const perna = l => { add(new T.CapsuleGeometry(.05, .26, 6, 12), b.g === 'm' ? roupa : peleCorpo, l * .085, .5, 0); add(new T.SphereGeometry(.05, 14, 10), junta, l * .085, .34, 0); add(new T.CapsuleGeometry(.042, .24, 6, 12), peleCorpo, l * .085, .18, 0); add(new T.SphereGeometry(.05, 12, 8), new T.MeshStandardMaterial({ color: '#1a1412', roughness: .6 }), l * .085, .03, .03).scale.set(1, .6, 1.7); };
  perna(-1); perna(1);
  // corpo torneado
  if (b.g === 'f') { const saia = add(torneado([[.06, 1.1], [.17, 1.02], [.19, .92], [.24, .76], [.3, .6], [.33, .5]], 30), roupa, 0, 0, 0); const pa = saia.geometry.attributes.position; for (let i = 0; i < pa.count; i++) if (pa.getY(i) < .52) pa.setY(i, pa.getY(i) - rnd() * .06); saia.geometry.computeVertexNormals();
    add(torneado([[.001, 1.38], [.12, 1.36], [.17, 1.3], [.15, 1.18], [.13, 1.08], [.001, 1.06]], 24), roupa, 0, 0, 0); }
  else add(torneado([[.001, 1.38], [.13, 1.37], [.19, 1.31], [.17, 1.15], [.15, .98], [.16, .78], [.001, .74]], 26), roupa, 0, 0, 0);
  // braços com cotovelo de bola e dedos compridos
  const braco = lado => { const piv = new T.Group(); piv.position.set(lado * .2, 1.31, 0); g.add(piv);
    add(new T.SphereGeometry(.055, 14, 10), junta, 0, 0, 0, piv); add(new T.CapsuleGeometry(.042, .2, 6, 12), roupa, 0, -.14, 0, piv);
    const cot = new T.Group(); cot.position.set(0, -.28, 0); piv.add(cot); add(new T.SphereGeometry(.042, 12, 8), junta, 0, 0, 0, cot); add(new T.CapsuleGeometry(.034, .2, 6, 12), peleCorpo, 0, -.13, 0, cot);
    const mao = add(new T.SphereGeometry(.04, 12, 8), peleCorpo, 0, -.27, 0, cot); mao.scale.set(1, 1.3, .55);
    for (let k = 0; k < 4; k++) { const d = add(new T.CapsuleGeometry(.007, .075, 3, 6), peleCorpo, (k - 1.5) * .016, -.34, .004, cot); d.rotation.z = (k - 1.5) * .08; }
    piv.rotation.z = lado * .1; piv.userData.cot = cot; return piv; };
  const bE = braco(-1), bD = braco(1);
  add(new T.CylinderGeometry(.038, .045, .1, 12), junta, 0, 1.42, 0);
  const cab = new T.Group(); cab.position.set(0, 1.6, 0); g.add(cab);
  const cabeca = add(cabecaGeo(), pele, 0, 0, 0, cab); void cabeca;
  // cabelo em mechas
  const tipo = CABELOS[b.cab][0];
  if (tipo !== 'careca') { const topo = add(new T.SphereGeometry(.182, 32, 18, 0, Math.PI * 2, 0, Math.PI * .5), cabM, 0, .012, -.012, cab); topo.scale.set(1, 1.08, 1.04); topo.rotation.x = -.18;
    const n = tipo === 'longo' ? 46 : tipo === 'curto' ? 26 : 18, comp = tipo === 'longo' ? .42 : tipo === 'curto' ? .12 : .08;
    for (let k = 0; k < n; k++) { const a = (rnd() - .5) * Math.PI * (tipo === 'curto' ? 1.5 : 1.25), L = comp * (.7 + rnd() * .6); const m = add(new T.CylinderGeometry(.012, .004, L, 5), cabM, Math.sin(a) * .17, .02 - L / 2, -Math.cos(a) * .15 - .02, cab); m.rotation.z = Math.sin(a) * (.12 + rnd() * .1); m.rotation.x = -Math.cos(a) * (.1 + rnd() * .1); m.userData.mecha = rnd() * 6; }
    if (tipo === 'rabo') { add(new T.SphereGeometry(.05, 10, 8), cabM, 0, .03, -.19, cab); for (let k = 0; k < 10; k++) { const m = add(new T.CylinderGeometry(.012, .003, .32, 5), cabM, (rnd() - .5) * .04, -.13, -.21 - rnd() * .03, cab); m.rotation.x = .15 + rnd() * .1; } }
    if (tipo === 'coque') add(new T.TorusKnotGeometry(.05, .02, 40, 6), cabM, 0, .2, -.07, cab); }
  g.userData = { bD, bE, cab, partes, fase: rnd() * 10 };
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
const CENARIOS = { quarto: { nome: 'Quarto', ic: '🛏️' }, floresta: { nome: 'Floresta', ic: '🌲' }, fabrica: { nome: 'Fábrica abandonada', ic: '🏭' } };
function montarCenario(cena, cen) {
  const T = THREE, luzes = [];
  if (cen === 'quarto') {
    cena.fog = new T.FogExp2('#0a0605', .07); cena.background = new T.Color('#050302');
    const papel = mat('#3a2620', { roughness: 1 }), chao = mat('#22150e', { roughness: .9 });
    const sala = new T.Mesh(new T.BoxGeometry(14, 5, 14), papel); sala.material.side = T.BackSide; sala.position.y = 2.5; cena.add(sala);
    const p = new T.Mesh(new T.PlaneGeometry(14, 14), chao); p.rotation.x = -Math.PI / 2; p.position.y = .01; cena.add(p);
    for (let i = 0; i < 10; i++) { const f = new T.Mesh(new T.PlaneGeometry(.3, 4.8), mat(i % 2 ? '#2c1b16' : '#40291f')); f.position.set(-6.99, 2.4, -6 + i * 1.3); f.rotation.y = Math.PI / 2; cena.add(f); }
    // cama velha e berço
    const cama = new T.Mesh(new T.BoxGeometry(2, .5, 3), mat('#4a4038')); cama.position.set(-5, .45, -4.5); cena.add(cama);
    const lenc = new T.Mesh(new T.BoxGeometry(2.05, .1, 2.2), mat('#8d857a')); lenc.position.set(-5, .75, -4.1); lenc.rotation.z = .03; cena.add(lenc);
    for (let i = 0; i < 7; i++) { const g = new T.Mesh(new T.CylinderGeometry(.03, .03, 1, 6), mat('#3d2a1d')); g.position.set(4 + i * .25, .9, -5.5); cena.add(g); }
    const jan = new T.Mesh(new T.PlaneGeometry(1.6, 1.2), new T.MeshBasicMaterial({ color: '#33405a' })); jan.position.set(0, 2.8, -6.98); cena.add(jan);
    const lua = new T.DirectionalLight('#6d7fb0', .35); lua.position.set(0, 4, -8); cena.add(lua);
    // lâmpada pendurada balançando
    const fio = new T.Mesh(new T.CylinderGeometry(.01, .01, 1.6, 4), mat('#111')); const lamp = new T.Mesh(new T.SphereGeometry(.09, 10, 8), new T.MeshBasicMaterial({ color: '#ffd9a0' }));
    const piv = new T.Group(); piv.position.set(0, 5, 0); fio.position.y = -.8; lamp.position.y = -1.6; piv.add(fio, lamp); cena.add(piv);
    const luz = new T.PointLight('#ffb870', 2.2, 12, 1.6); luz.position.y = -1.7; piv.add(luz);
    luzes.push((t) => { piv.rotation.z = Math.sin(t * .7) * .18; piv.rotation.x = Math.sin(t * .5) * .1; luz.intensity = Math.random() < .015 ? .2 : 2.2 + Math.sin(t * 40) * .1; lamp.material.color.set(luz.intensity < .5 ? '#553' : '#ffd9a0'); });
  } else if (cen === 'floresta') {
    cena.fog = new T.FogExp2('#05080a', .09); cena.background = new T.Color('#030506');
    const p = new T.Mesh(new T.PlaneGeometry(80, 80), mat('#0d140d', { roughness: 1 })); p.rotation.x = -Math.PI / 2; cena.add(p);
    const tronco = mat('#1b130e'), copa = mat('#07110a');
    for (let i = 0; i < 46; i++) { const a = Math.random() * Math.PI * 2, r = 5 + Math.random() * 16, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 5 + Math.random() * 5;
      const t = new T.Mesh(new T.CylinderGeometry(.12 + Math.random() * .15, .3, h, 7), tronco); t.position.set(x, h / 2, z); t.rotation.z = (Math.random() - .5) * .12; cena.add(t);
      if (Math.random() < .6) { const c = new T.Mesh(new T.ConeGeometry(1.4, 3.5, 7), copa); c.position.set(x, h - .5, z); cena.add(c); }
      if (Math.random() < .3) { const gal = new T.Mesh(new T.CylinderGeometry(.03, .06, 1.6, 4), tronco); gal.position.set(x + .5, h * .6, z); gal.rotation.z = 1.1; cena.add(gal); } }
    const lua = new T.DirectionalLight('#5a74a8', .45); lua.position.set(-6, 10, -4); cena.add(lua);
    const lampiao = new T.PointLight('#ff8a3c', 2, 9, 1.8); lampiao.position.set(0, 2.2, 0); cena.add(lampiao);
    const vag = []; for (let i = 0; i < 14; i++) { const v = new T.Mesh(new T.SphereGeometry(.025, 6, 4), new T.MeshBasicMaterial({ color: '#c8ff7a' })); v.userData.o = [Math.random() * 30, 3 + Math.random() * 6, Math.random() * 6]; cena.add(v); vag.push(v); }
    luzes.push((t) => { lampiao.intensity = 1.8 + Math.sin(t * 13) * .15 + Math.sin(t * 7.3) * .15; vag.forEach(v => { const [o, r, h] = v.userData.o; v.position.set(Math.cos(t * .2 + o) * r, .5 + h * .3 + Math.sin(t + o) * .3, Math.sin(t * .17 + o) * r); v.visible = Math.sin(t * 2 + o * 3) > -.2; }); });
  } else {
    cena.fog = new T.FogExp2('#0b0a09', .06); cena.background = new T.Color('#060605');
    const sala = new T.Mesh(new T.BoxGeometry(30, 10, 30), mat('#2b2a27', { roughness: 1 })); sala.material.side = T.BackSide; sala.position.y = 5; cena.add(sala);
    const p = new T.Mesh(new T.PlaneGeometry(30, 30), mat('#1e1d1b', { roughness: 1 })); p.rotation.x = -Math.PI / 2; p.position.y = .01; cena.add(p);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const c = new T.Mesh(new T.BoxGeometry(.8, 10, .8), mat('#3a3833')); c.position.set(Math.cos(a) * 9, 5, Math.sin(a) * 9); cena.add(c); }
    const ferr = mat('#5a2e17', { roughness: .7, metalness: .4 });
    for (let i = 0; i < 5; i++) { const cano = new T.Mesh(new T.CylinderGeometry(.18, .18, 30, 10), ferr); cano.rotation.z = Math.PI / 2; cano.position.set(0, 7 + i * .5, -10 + i * 5); cena.add(cano); }
    const corr = []; for (let i = 0; i < 8; i++) { const c = new T.Mesh(new T.CylinderGeometry(.02, .02, 3 + Math.random() * 3, 4), mat('#444', { metalness: .6 })); c.position.set((Math.random() - .5) * 12, 8, (Math.random() - .5) * 12); cena.add(c); corr.push(c); }
    const caixa = mat('#4a3b26'); for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.BoxGeometry(1.2, 1.2, 1.2), caixa); b.position.set(-8 + Math.random() * 3, .6 + (i % 2) * 1.2, 6 + Math.random() * 2); b.rotation.y = Math.random(); cena.add(b); }
    const tubo = new T.Mesh(new T.BoxGeometry(2.2, .08, .2), new T.MeshBasicMaterial({ color: '#e6f2ff' })); tubo.position.set(0, 5.2, 0); cena.add(tubo);
    const fluo = new T.PointLight('#cfe4ff', 2.2, 14, 1.4); fluo.position.set(0, 5, 0); cena.add(fluo);
    const verm = new T.PointLight('#ff2a1a', .8, 16, 1.5); verm.position.set(8, 3, -8); cena.add(verm);
    luzes.push((t) => { const pis = Math.random() < .04 || (Math.sin(t * 3) > .97); fluo.intensity = pis ? .1 : 2.2; tubo.material.color.set(pis ? '#333' : '#e6f2ff'); verm.intensity = .5 + Math.max(0, Math.sin(t * 2)) * .8; corr.forEach((c, i) => { c.rotation.z = Math.sin(t * .6 + i) * .05; }); });
  }
  return luzes;
}
function texFerrugem() { return texCanvas('ferrugem', 512, 256, (x, W, H) => { const rnd = semente('fer'); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#a9adb2'); g.addColorStop(1, '#6a6e74'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${70 + rnd() * 40 | 0},${38 + rnd() * 20 | 0},${22 + rnd() * 12 | 0},${rnd() * .22})`; x.beginPath(); x.arc(rnd() * W, rnd() * H, 2 + rnd() * 14, 0, 7); x.fill(); } x.strokeStyle = 'rgba(40,30,25,.25)'; for (let i = 0; i < 14; i++) { x.lineWidth = 1 + rnd() * 2; x.beginPath(); const sx = rnd() * W; x.moveTo(sx, 0); x.lineTo(sx + (rnd() - .5) * 20, H); x.stroke(); }  }); }
function criarBoca() {
  const T = THREE, g = new T.Group(), metal = new T.MeshStandardMaterial({ color: '#ffffff', map: texFerrugem(), roughness: .55, metalness: .5 }), escuro = mat('#2a2c30', { roughness: .5, metalness: .6 }), dente = mat('#ddd3bd', { roughness: .3, metalness: .35 }), gengiva = mat('#3a0a0c', { roughness: .6 });
  const base = new T.Mesh(new T.CylinderGeometry(1, 1.05, .28, 36), metal); base.scale.z = .82; base.position.y = .14; g.add(base);
  const fundo = new T.Mesh(new T.CylinderGeometry(.92, .92, .02, 36), gengiva); fundo.scale.z = .82; fundo.position.y = .285; g.add(fundo);
  const dentesB = [];
  for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, hD = .18 + Math.random() * .14, d = new T.Mesh(new T.ConeGeometry(.055 + Math.random() * .025, hD, 5), dente); d.position.set(Math.cos(a) * .93, .29 + hD / 2, Math.sin(a) * .93 * .82); d.rotation.z = -Math.cos(a) * .15; d.rotation.x = Math.sin(a) * .15; g.add(d); dentesB.push(d); }
  // rebites
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = new T.Mesh(new T.SphereGeometry(.03, 6, 4), escuro); r.position.set(Math.cos(a) * 1.04, .14, Math.sin(a) * 1.04 * .82); g.add(r); }
  // mandíbula de cima, presa na dobradiça de trás
  const piv = new T.Group(); piv.position.set(0, .3, -.82); g.add(piv);
  const cup = new T.Group(); cup.position.set(0, 0, .82); piv.add(cup);
  const domo = new T.Mesh(new T.SphereGeometry(1.03, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), metal); domo.scale.set(1, .5, .82); domo.material = metal; cup.add(domo);
  const dentro = new T.Mesh(new T.SphereGeometry(.98, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), gengiva); dentro.scale.set(1, .46, .8); dentro.material = gengiva.clone(); dentro.material.side = T.BackSide; cup.add(dentro);
  const aro = new T.Mesh(new T.TorusGeometry(1.02, .05, 8, 40), escuro); aro.rotation.x = Math.PI / 2; aro.scale.y = .82; cup.add(aro);
  const dentesC = [];
  for (let i = 0; i < 22; i++) { const a = (i + .5) / 22 * Math.PI * 2, d = new T.Mesh(new T.ConeGeometry(.065, .26, 5), dente); d.position.set(Math.cos(a) * .93, -.11, Math.sin(a) * .93 * .82); d.rotation.x = Math.PI; cup.add(d); dentesC.push(d); }
  for (let i = 0; i < 3; i++) { const dob = new T.Mesh(new T.CylinderGeometry(.07, .07, .3, 10), escuro); dob.rotation.z = Math.PI / 2; dob.position.set(-.5 + i * .5, 0, 0); piv.add(dob); }
  g.userData = { piv, dentesB, dentesC, dente, botoes: [] };
  return g;
}
let GOTA = null;
function gota() { if (GOTA) return GOTA; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 2, 16, 16, 15); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.beginPath(); x.arc(16, 16, 15, 0, 7); x.fill(); return GOTA = new THREE.CanvasTexture(c); }
function texNumero(n, cor) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = cor; x.beginPath(); x.arc(32, 32, 31, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = 'bold 34px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 32, 34); const t = new THREE.CanvasTexture(c); return t; }
function posBotoes(n) { // grade dentro da boca
  const out = [], cols = Math.ceil(Math.sqrt(n * 1.25)), rows = Math.ceil(n / cols), dx = Math.min(.26, 1.25 / cols), dz = Math.min(.24, 1.0 / rows);
  for (let i = 0; i < n; i++) { const r = Math.floor(i / cols), c = i % cols, naLinha = Math.min(cols, n - r * cols); out.push([(c - (naLinha - 1) / 2) * dx, (r - (rows - 1) / 2) * dz]); }
  return out;
}

/* =====================================================================
   O JOGO
   ===================================================================== */
function iniciar(op) {
  css('tr-css', CSS);
  const raiz = document.createElement('div'); raiz.className = 'trm'; raiz.style.background = '#040303'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let vivo = true, rede = null, codigo = '', souHost = false, tVivo = 0, raf = 0;
  let pid = ''; try { pid = sessionStorage.getItem('qp-terror-pid') || ''; } catch (e) {}
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('qp-terror-pid', pid); } catch (e) {} }
  const L = { nome: '', boneco: null, musica: true, idade: false, st: null, ultEv: -1, tela: 'inicio' };
  try { L.nome = localStorage.getItem('qp-golf-nome') || ''; L.boneco = JSON.parse(localStorage.getItem('qp-terror-boneco') || 'null'); L.musica = localStorage.getItem('qp-terror-musica') !== '0'; L.idade = localStorage.getItem('qp-terror-16') === '1'; } catch (e) {}
  L.boneco = L.boneco ? limpaBoneco(L.boneco) : BONECO_PADRAO();
  /* estado da sala: só o anfitrião mexe */
  const H = { tela: 'lobby', cen: 'quarto', jog: [], vez: '', fase: '', ate: 0, bot: [], tipo: [], ev: { s: 0 }, msg: '', venc: '', rodada: 1 };

  const topo = () => `<button class="tr-x" data-a="sair">✕ Sair</button><button class="tr-mus" data-a="musica">${L.musica ? '🔊 Música' : '🔇 Música'}</button>`;
  function pagina(h) { pararPrevia(); fecharCena(); raiz.innerHTML = topo() + '<div class="tr-pg">' + h + '</div>'; }
  function inicio() {
    L.tela = 'inicio'; musicaParar();
    if (ehTV()) return pagina(`<h1>MANDÍBULA</h1><p>Este jogo não roda na TV. Jogue no celular, no tablet ou no computador: abra <b>${esc(location.host)}/games/mandibula</b>.</p><button class="tr-btn sec" data-a="sair">Voltar</button>`);
    if (!L.idade) return pagina(`<span class="tr-16">16</span><h1>MANDÍBULA</h1><p><b>Jogo de terror não recomendado para menores de 16 anos.</b> Tem violência, sustos e bonecos despedaçados.</p><div class="tr-row"><button class="tr-btn" data-a="idade">Tenho 16 anos ou mais</button><button class="tr-btn sec" data-a="sair">Sair</button></div>`);
    pagina(`<span class="tr-16">16</span><h1>MANDÍBULA</h1><p>Uma boca de metal no meio da mesa. Dentro dela, botões. Um deles fecha a boca de vez. Na sua vez, seu boneco se levanta e aperta um. Boa sorte.</p>
      <button class="tr-btn" data-a="criar">Criar sala</button>
      <div class="tr-row" style="width:auto"><input id="trC" maxlength="4" placeholder="Código" style="width:150px;text-transform:uppercase;letter-spacing:.18em"><button class="tr-btn sec" data-a="entrarCod" style="min-width:0">Entrar</button></div>
      <button class="tr-btn sec" data-a="boneco">Personalizar meu boneco</button>
      <details style="max-width:560px;text-align:left;color:#bfb3a8;font-size:14px"><summary style="cursor:pointer;font-weight:700;color:#eee">Como jogar</summary><ol style="padding-left:20px;line-height:1.6"><li>Crie a sala e mande o código ou o link. Cada um joga no seu aparelho, de onde estiver. De 2 a 6 jogadores.</li><li>Na sua vez, seu boneco se levanta: escolha um botão dentro da boca.</li><li>Alguns botões fecham a boca pela metade. Um fecha de vez: quem apertou é despedaçado e sai.</li><li>A boca abre de novo e o jogo segue com os botões que sobraram. Acabaram os botões? Todos voltam, com quem sobreviveu.</li><li>Com 2 jogadores, a primeira mordida acaba o jogo. Vence quem sobrar.</li></ol></details>`);
  }
  /* ---------- personalizar boneco (prévia 3D girando) ---------- */
  let previa = null;
  function pararPrevia() { if (!previa) return; cancelAnimationFrame(previa.raf); try { previa.r.dispose(); } catch (e) {} previa = null; }
  function personalizar(depois) {
    L.tela = 'boneco'; const b = L.boneco;
    const ops = (rot, chave, lista) => `<div class="tr-op"><b>${rot}</b><div class="ops">${lista.map(([v, t]) => `<button data-bk="${chave}" data-bv="${v}" class="${String(b[chave]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
    const cores = (rot, chave, lista) => `<div class="tr-op"><b>${rot}</b><div class="ops">${lista.map((c, i) => `<button class="cor ${b[chave] === i ? 'on' : ''}" data-bk="${chave}" data-bv="${i}" style="background:${c}" aria-label="${rot} ${i + 1}"></button>`).join('')}</div></div>`;
    pagina(`<h2>Seu boneco</h2><p>Os bonecos não têm olhos. Os outros vão ver o seu; você não, porque joga em primeira pessoa.</p><div class="tr-cust"><div class="tr-prev" id="trPrev"></div><div>
      ${L.nome ? '' : '<div class="tr-op"><b>Seu nome</b><input id="trN" maxlength="14" placeholder="Seu nome"></div>'}
      ${ops('Boneco', 'g', [['f', 'Feminino'], ['m', 'Masculino']])}${cores('Pele', 'pele', PELES)}${ops('Cabelo', 'cab', CABELOS.map((c, i) => [i, c[1]]))}${cores('Cor do cabelo', 'cc', CORES_CAB)}${cores('Roupa', 'roupa', CORES_ROUPA)}
      <div class="tr-row" style="justify-content:flex-start"><button class="tr-btn sec" data-a="aleatorio" style="min-width:0">🎲 Sortear</button><button class="tr-btn" data-a="bonecoOk" style="min-width:0">Pronto</button></div></div></div>`);
    L.depois = depois || inicio;
    const el = raiz.querySelector('#trPrev'); if (!window.THREE) return;
    const T = THREE, r = new T.WebGLRenderer({ antialias: true }); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); el.appendChild(r.domElement);
    const cena = new T.Scene(); cena.background = new T.Color('#0c0808'); cena.add(new T.AmbientLight('#fff', .35)); const sp = new T.SpotLight('#ffd0a0', 30, 10, .6, .5); sp.position.set(1.5, 3.5, 2.5); cena.add(sp); const fr = new T.PointLight('#a01010', 3, 6); fr.position.set(-2, 1, -1); cena.add(fr);
    const cam = new T.PerspectiveCamera(30, 3 / 4, .1, 50); cam.position.set(0, 1.15, 3.6); cam.lookAt(0, .95, 0);
    let bon = criarBoneco(b); cena.add(bon);
    previa = { r, raf: 0, refazer() { cena.remove(bon); bon = criarBoneco(L.boneco); cena.add(bon); } };
    const pass = (t) => { if (!previa) return; const w = el.clientWidth, h = el.clientHeight; if (r.domElement.width !== Math.floor(w * r.getPixelRatio())) r.setSize(w, h, false); bon.rotation.y = Math.sin(t / 1400) * .9; bon.userData.cab.rotation.z = Math.sin(t / 900) * .06; r.render(cena, cam); previa.raf = requestAnimationFrame(pass); };
    previa.raf = requestAnimationFrame(pass);
  }
  function salvarBoneco() { try { localStorage.setItem('qp-terror-boneco', JSON.stringify(L.boneco)); } catch (e) {} }
  function precisaNome(depois) { if (L.nome) return depois(); personalizar(depois); }

  /* ---------- sala ---------- */
  function criarSala() {
    souHost = true; codigo = 'T'; for (let i = 0; i < 3; i++) codigo += LETRAS[sorteio(LETRAS.length)];
    H.jog = [novoJog(pid, L.nome, L.boneco)]; H.tela = 'lobby'; H.ev = { s: 0 };
    rede = redeTela(codigo, op.fb, aoMsgHost); tVivo = setInterval(() => emitir(true), 1500); atualizarHost();
  }
  function entrarSala(c) {
    souHost = false; codigo = String(c || '').toUpperCase().trim(); if (!/^T[A-Z0-9]{3}$/.test(codigo)) return inicio();
    L.tela = 'entrando'; pagina('<h2>Entrando na sala ' + esc(codigo) + '…</h2><p>Quem criou a sala precisa estar com o jogo aberto.</p>');
    rede = redeControle(codigo, pid, op.fb, s => { try { L.st = JSON.parse(s); } catch (e) { return; } aoEstado(); }, s => { if (s === 'sem-tela' && !L.st) pagina(`<h2>Não achei a sala ${esc(codigo)}</h2><p>Confira o código com quem criou a sala.</p><button class="tr-btn" data-a="inicio">Voltar</button>`); });
    const oi = () => rede && rede.enviar({ k: 'nome', nome: L.nome, b: L.boneco });
    setTimeout(oi, 300); setTimeout(oi, 2500); setTimeout(oi, 6000);
  }
  function novoJog(p, nome, b, bot) { return { pid: p, n: String(nome || 'Jogador').slice(0, 14), b: limpaBoneco(b), vivo: true, bot: !!bot, visto: Date.now() }; }
  function aoMsgHost(m) {
    let j = H.jog.find(q => q.pid === m.pid);
    if (m.k === 'nome') { if (!j) { if (H.jog.length >= MAX_JOG || H.tela !== 'lobby') return; j = novoJog(m.pid, m.nome, m.b); H.jog.push(j); SOM.sino(); } else { j.n = String(m.nome || j.n).slice(0, 14); j.b = limpaBoneco(m.b); } return atualizarHost(); }
    if (!j) return; j.visto = Date.now();
    if (m.k === 'botao') apertar(j.pid, m.d | 0);
  }
  /* ---------- regras (no aparelho de quem criou a sala) ---------- */
  function distribuir() { // um botão fatal, cerca de 1/3 fecham pela metade
    const n = H.jog.length * 2 + 4; H.bot = Array(n).fill(1); H.tipo = Array(n).fill(0);
    const idx = [...Array(n).keys()].sort(() => Math.random() - .5); H.tipo[idx[0]] = 2; for (let i = 1; i <= Math.round(n / 3); i++) H.tipo[idx[i]] = 1;
  }
  const vivos = () => H.jog.filter(j => j.vivo);
  function comecar() {
    if (!souHost || H.jog.length < 2) return;
    H.jog.forEach(j => j.vivo = true); H.tela = 'jogo'; H.rodada = 1; H.venc = ''; distribuir();
    const v = vivos(); H.vez = v[sorteio(v.length)].pid; novaVez(true);
  }
  let tBot = 0, tFase = 0;
  function novaVez(primeira) {
    clearTimeout(tBot); clearTimeout(tFase);
    if (!primeira) { const v = vivos(), i = v.findIndex(j => j.pid === H.vez); const ordem = H.jog.filter(j => j.vivo); const atual = H.jog.findIndex(j => j.pid === H.vez); let prox = null; for (let k = 1; k <= H.jog.length; k++) { const c = H.jog[(atual + k) % H.jog.length]; if (c.vivo) { prox = c; break; } } void i; void ordem; H.vez = prox ? prox.pid : (v[0] && v[0].pid); }
    H.fase = 'escolher'; H.ate = Date.now() + VEZ_MS; H.msg = '';
    const j = H.jog.find(q => q.pid === H.vez);
    if (j && j.bot) tBot = setTimeout(() => apertar(j.pid, botaoAleatorio()), 1800 + Math.random() * 2500);
    tFase = setTimeout(() => { if (H.fase === 'escolher') apertar(H.vez, botaoAleatorio()); }, VEZ_MS + 300);
    atualizarHost();
  }
  function botaoAleatorio() { const l = H.bot.map((a, i) => a ? i : -1).filter(i => i >= 0); return l[sorteio(l.length)]; }
  function apertar(quem, id) {
    if (H.tela !== 'jogo' || H.fase !== 'escolher' || quem !== H.vez || !H.bot[id]) return;
    clearTimeout(tBot); clearTimeout(tFase);
    const r = H.tipo[id]; H.bot[id] = 0; H.fase = 'anim'; H.ev = { s: H.ev.s + 1, pid: quem, id, r };
    atualizarHost();
    const dur = r === 2 ? 6200 : r === 1 ? 3800 : 2900;
    tFase = setTimeout(() => resolver(quem, r), dur);
  }
  function resolver(quem, r) {
    const j = H.jog.find(q => q.pid === quem);
    if (r === 2 && j) j.vivo = false;
    const v = vivos();
    if (v.length <= 1) { H.tela = 'fim'; H.venc = v[0] ? v[0].pid : ''; H.fase = ''; return atualizarHost(); }
    if (!H.bot.some(Boolean)) { H.rodada++; distribuir(); H.msg = 'Todos os botões voltaram. Rodada ' + H.rodada + '.'; }
    novaVez(false); if (H.msg) atualizarHost();
  }
  function estado() { return { jogo: 'terror', tela: H.tela, cen: H.cen, host: pid, jog: H.jog.map(j => ({ pid: j.pid, n: j.n, b: j.b, v: j.vivo ? 1 : 0, bot: j.bot ? 1 : 0 })), vez: H.vez, fase: H.fase, resta: H.fase === 'escolher' ? Math.max(0, H.ate - Date.now()) : 0, bot: H.bot, ev: H.ev, msg: H.msg, venc: H.venc, rodada: H.rodada }; }
  let ultimo = '', ultimoT = 0;
  function emitir(forcar) { if (!rede || !souHost) return; const s = JSON.stringify(estado()); if (!forcar && s === ultimo) return; ultimo = s; ultimoT = Date.now(); rede.enviar(s); }
  function atualizarHost() { L.st = JSON.parse(JSON.stringify(estado())); emitir(true); aoEstado(); }

  /* ---------- telas a partir do estado ---------- */
  function aoEstado() {
    const st = L.st; if (!st || !vivo) return;
    if (!souHost && !st.jog.some(j => j.pid === pid) && st.tela !== 'lobby') { if (L.tela !== 'cheia') { L.tela = 'cheia'; pagina('<h2>A partida já começou</h2><p>Espere acabar e entre de novo.</p><button class="tr-btn" data-a="inicio">Voltar</button>'); } return; }
    if (st.tela === 'lobby') return lobby(st);
    if (st.tela === 'jogo' || st.tela === 'fim') return jogo(st);
  }
  let ultLobby = '';
  function lobby(st) {
    const k = JSON.stringify([st.jog, st.cen, souHost]); if (L.tela === 'lobby' && k === ultLobby) return; ultLobby = k; L.tela = 'lobby';
    if (L.musica && AC && (!MUS || MUS.cen !== st.cen)) musicaTocar(st.cen);
    const link = location.origin + '/jogar/' + codigo;
    pagina(`<div class="tr-lobby"><div class="tr-qr">${qrHTML(link)}</div><div><h2>Sala</h2><div class="tr-code">${esc(codigo)}</div><p>Mande o código ou o link: cada um entra do seu celular, tablet ou computador, de onde estiver. De 2 a 6 jogadores.</p>
      <div class="tr-row" style="justify-content:flex-start;margin-top:10px"><button class="tr-btn sec" data-a="convidar" style="min-width:0">📨 Convidar</button><button class="tr-btn sec" data-a="boneco" style="min-width:0">Meu boneco</button></div>
      <div class="tr-jogs">${st.jog.map(j => `<div class="tr-jog"><i style="background:${CORES_ROUPA[j.b.roupa]}"></i><span>${esc(j.n)}<small>${j.pid === st.host ? 'criou a sala' : j.bot ? 'boneco da casa' : j.pid === pid ? 'você' : 'jogador'}</small></span>${souHost && j.pid !== pid ? `<button class="tr-btn sec" data-tirar="${esc(j.pid)}" style="min-width:0;padding:2px 8px;margin-left:auto;font-size:12px">✕</button>` : ''}</div>`).join('')}</div>
      <b style="font-size:13px;color:#a99;text-transform:uppercase;letter-spacing:.08em">Cenário</b><div class="tr-cens">${Object.entries(CENARIOS).map(([c, v]) => `<button class="tr-cen ${st.cen === c ? 'on' : ''}" ${souHost ? `data-cen="${c}"` : 'disabled'}><span>${v.ic}</span>${v.nome}</button>`).join('')}</div>
      ${souHost ? `<div class="tr-row" style="justify-content:flex-start">${st.jog.length < MAX_JOG ? '<button class="tr-btn sec" data-a="bot" style="min-width:0">+ Boneco da casa</button>' : ''}<button class="tr-btn" data-a="comecar" ${st.jog.length < 2 ? 'disabled' : ''} style="min-width:0">${st.jog.length < 2 ? 'Precisa de 2 jogadores' : 'Começar'}</button></div>` : '<p>Esperando quem criou a sala começar…</p>'}
    </div></div>`);
  }

  /* ---------- 3D da partida ---------- */
  let C = null; // { r, cena, cam, boca, bonecos:{pid:grupo}, luzes:[], ... }
  function fecharCena() { if (!C) return; cancelAnimationFrame(raf); removeEventListener('resize', C.tam); try { C.r.dispose(); } catch (e) {} C = null; }
  function lugar(i, n) { const a = Math.PI / 2 + i / n * Math.PI * 2; return { a, x: Math.cos(a), z: Math.sin(a) }; }
  function montarJogo(st) {
    fecharCena(); pararPrevia(); const T = THREE;
    raiz.innerHTML = topo() + '<canvas class="tr3d"></canvas><canvas class="tr-grao" width="160" height="90"></canvas><div class="tr-vinheta"></div><div class="tr-sangue"></div><div class="tr-preto"></div><div class="tr-top" id="trTop"></div><div class="tr-msg" id="trMsg"></div><div class="tr-baixo" id="trBaixo"></div>';
    const cv = raiz.querySelector('canvas'); const r = new T.WebGLRenderer({ canvas: cv, antialias: true }); r.setPixelRatio(Math.min(1.6, devicePixelRatio || 1));
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const cena = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .05, 120);
    cena.add(new T.AmbientLight('#ffffff', .2)); cena.add(new T.HemisphereLight('#7a6a7a', '#140a0a', .4));
    const luzes = montarCenario(cena, st.cen);
    const foco = new T.SpotLight('#fff1dd', 26, 14, .5, .6, 1.4); foco.position.set(.6, 7, .4); foco.target.position.set(0, 1, 0); foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); foco.shadow.bias = -.0004; foco.shadow.radius = 4; cena.add(foco, foco.target);
    const poeira = []; { const pg = new T.BufferGeometry(), pp = new Float32Array(240 * 3); for (let i = 0; i < 240; i++) { pp[i * 3] = (Math.random() - .5) * 4; pp[i * 3 + 1] = 1.2 + Math.random() * 5; pp[i * 3 + 2] = (Math.random() - .5) * 4; } pg.setAttribute('position', new T.BufferAttribute(pp, 3)); const po = new T.Points(pg, new T.PointsMaterial({ color: '#d8cbb0', size: .018, transparent: true, opacity: .55, map: gota(), depthWrite: false })); cena.add(po); poeira.push(po); }
    // mesa e cadeiras
    const n = st.jog.length, RM = 2.3;
    const mesa = new T.Mesh(new T.CylinderGeometry(RM, RM, .12, 48), mat('#2a1a12', { roughness: .6 })); mesa.position.y = 1; mesa.receiveShadow = true; cena.add(mesa);
    const pe = new T.Mesh(new T.CylinderGeometry(.25, .5, 1, 12), mat('#1a100b')); pe.position.y = .5; cena.add(pe);
    const pano = new T.Mesh(new T.CircleGeometry(RM - .1, 48), mat('#3b0d0f', { roughness: 1 })); pano.rotation.x = -Math.PI / 2; pano.position.y = 1.065; pano.receiveShadow = true; cena.add(pano);
    const boca = criarBoca(); boca.position.y = 1.06; boca.scale.setScalar(.78); boca.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); cena.add(boca);
    // botões
    const pos = posBotoes(st.bot.length), botoes = [];
    pos.forEach(([x, z], i) => { const m = new T.Mesh(new T.CylinderGeometry(.085, .095, .07, 18), [mat('#7a0d12', { roughness: .4 }), mat('#ffffff', { map: texNumero(i + 1, '#c4141c'), roughness: .4, emissive: '#300', emissiveMap: null }), mat('#300')]); m.position.set(x, .33, z * .9); m.userData.id = i; boca.add(m); botoes.push(m); });
    boca.userData.botoes = botoes;
    const bonecos = {}, cadeiras = [];
    st.jog.forEach((j, i) => { const l = lugar(i, n); const cad = new T.Group(); const ass = new T.Mesh(new T.BoxGeometry(.6, .08, .6), mat('#24160f')); ass.position.y = .55; const enc = new T.Mesh(new T.BoxGeometry(.6, 1.1, .08), mat('#24160f')); enc.position.set(0, 1.1, -.3); cad.add(ass, enc); cad.position.set(l.x * (RM + .55), 0, l.z * (RM + .55)); cad.lookAt(0, 0, 0); cena.add(cad); cadeiras.push(cad);
      const bo = criarBoneco(j.b); bo.position.set(l.x * (RM + .5), .12, l.z * (RM + .5)); bo.lookAt(0, .12, 0); bo.userData.base = bo.position.clone(); bo.userData.l = l; bo.visible = j.pid !== pid && !!j.v; cena.add(bo); bonecos[j.pid] = bo; });
    const tam = () => { const w = raiz.clientWidth, h = raiz.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 78 : 62; cam.updateProjectionMatrix(); };
    addEventListener('resize', tam);
    C = { r, cena, cam, boca, botoes, bonecos, luzes, tam, n, RM, poeira, grao: raiz.querySelector('.tr-grao'), olhar: null, proxOlhar: 6, chave: st.jog.map(j => j.pid).join(',') + '|' + st.cen + '|' + st.bot.length, abertura: 1.05, alvoAb: 1.05, yaw: 0, alvoYaw: 0, pedacos: [], sangue: null, tremor: 0, anim: null, euIdx: Math.max(0, st.jog.findIndex(j => j.pid === pid)), em_pe: 0, morri: false };
    tam();
    // tocar nos botões dentro da boca
    const ray = new T.Raycaster(), v2 = new T.Vector2();
    cv.addEventListener('pointerdown', e => { const s = L.st; if (!s || s.vez !== pid || s.fase !== 'escolher') return; const rc = cv.getBoundingClientRect(); v2.set((e.clientX - rc.left) / rc.width * 2 - 1, -(e.clientY - rc.top) / rc.height * 2 + 1); ray.setFromCamera(v2, cam); const hit = ray.intersectObjects(botoes.filter(b => b.visible), false)[0]; if (hit) escolher(hit.object.userData.id); });
    if (L.musica && AC) musicaTocar(st.cen);
    let t0 = performance.now(), ult = t0;
    const passo = (agora) => { if (!C || !vivo) return; const dt = Math.min(.05, (agora - ult) / 1000), t = (agora - t0) / 1000; ult = agora; quadro(dt, t); raf = requestAnimationFrame(passo); };
    raf = requestAnimationFrame(passo);
  }
  function escolher(id) { somIniciar(); const s = L.st; if (!s || s.vez !== pid || s.fase !== 'escolher' || !s.bot[id]) return; SOM.clique(); vibrar(20); if (souHost) apertar(pid, id); else rede && rede.enviar({ k: 'botao', d: id }); }
  const posBotaoMundo = (id) => { const b = C.botoes[id]; const v = new THREE.Vector3(); b.getWorldPosition(v); return v; };
  function quadro(dt, t) {
    const st = L.st; if (!st) return; const { cam, boca } = C;
    C.luzes.forEach(f => f(t));
    if (C.poeira[0]) C.poeira[0].rotation.y = t * .02;
    if (C.grao && (!C.graoT || t - C.graoT > .07)) { C.graoT = t; const gx = C.grao.getContext('2d'), im = gx.createImageData(160, 90); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255 | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } gx.putImageData(im, 0, 0); }
    if (t > C.proxOlhar && st.tela === 'jogo') { const outros = st.jog.filter(j => j.v && j.pid !== pid && j.pid !== st.vez && C.bonecos[j.pid]); if (outros.length) { C.olhar = { pid: outros[sorteio(outros.length)].pid, ate: t + 1.6 }; SOM.estalo(); } C.proxOlhar = t + 7 + Math.random() * 9; }
    if (C.olhar && t > C.olhar.ate) C.olhar = null;
    // boca vira para quem joga
    const iv = st.jog.findIndex(j => j.pid === st.vez); if (iv >= 0) { const l = lugar(iv, C.n); C.alvoYaw = Math.atan2(l.x, l.z); }
    let dy = C.alvoYaw - C.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; C.yaw += dy * Math.min(1, dt * 2.2); boca.rotation.y = C.yaw;
    // animação do evento (o boneco se levanta, estica o braço, a boca responde)
    const A = C.anim; let alvoAb = 1.05;
    st.jog.forEach(j => { const bo = C.bonecos[j.pid]; if (!bo) return; const ud = bo.userData; const ativo = j.pid === st.vez && st.tela === 'jogo' && !(A && A.feito && A.r === 2 && A.pid === j.pid); const alvo = ativo ? 1 : 0; ud.pe = (ud.pe || 0) + (alvo - (ud.pe || 0)) * Math.min(1, dt * 3);
      const inc = ud.pe; bo.position.set(ud.base.x * (1 - inc * .22), .12 + inc * .5, ud.base.z * (1 - inc * .22)); bo.rotation.x = 0; ud.cab.rotation.x = -.15 + Math.sin(t * .8 + ud.base.x) * .04 - inc * .2; ud.cab.rotation.z = Math.sin(t * .5 + ud.base.z) * .06 + (Math.sin(t * 7 + ud.fase) > .985 ? .35 : 0);
      { let alvoY = 0; if (C.olhar && C.olhar.pid === j.pid) { const v = new THREE.Vector3(); cam.getWorldPosition(v); bo.worldToLocal(v); alvoY = Math.atan2(v.x, v.z); ud.cab.rotation.z = .25; } else if (iv >= 0 && j.pid !== st.vez) { const ba = C.bonecos[st.vez]; if (ba) { const v = ba.position.clone(); bo.worldToLocal(v); alvoY = clamp(Math.atan2(v.x, v.z), -1.2, 1.2) * .8; } } const vel = C.olhar && C.olhar.pid === j.pid ? 18 : 2; ud.cab.rotation.y += (alvoY - ud.cab.rotation.y) * Math.min(1, dt * vel); } if (!A || A.pid !== j.pid) { ud.bD.rotation.x = -inc * .6; ud.bE.rotation.x = -inc * .3; } });
    if (A) {
      A.t += dt; const bo = C.bonecos[A.pid];
      const alcance = clamp(A.t / 1.1, 0, 1);
      if (bo && !A.despedacado) { bo.userData.bD.rotation.x = -.6 - alcance * 1.1; bo.userData.cab.rotation.x = -.35 - alcance * .25; const ud = bo.userData; bo.position.x = ud.base.x * (1 - .22 - alcance * .12); bo.position.z = ud.base.z * (1 - .22 - alcance * .12); }
      if (A.t > 1.1 && !A.apertou) { A.apertou = true; SOM.clique(); const b = C.botoes[A.id]; if (b) b.userData.afunda = 1; }
      if (A.r === 0) { alvoAb = A.t > 1.2 && A.t < 1.6 ? .95 : 1.05; if (A.t > 1.2 && !A.som) { A.som = 1; SOM.rangido(); mensagem('Nada aconteceu…', 1400); } }
      if (A.r === 1) { if (A.t > 1.25 && A.t < 2.4) { alvoAb = .5; if (!A.som) { A.som = 1; SOM.meia(); C.tremor = .25; vibrar(120); mensagem('A boca fechou pela metade!', 1600); } } }
      if (A.r === 2) { if (A.t > 1.3) { alvoAb = A.t < 3.6 ? 0 : 1.05; if (!A.som) { A.som = 1; SOM.fatal(); C.tremor = .9; vibrar([80, 40, 260]); despedacar(A.pid); const j = st.jog.find(q => q.pid === A.pid); const fem = j && j.b && j.b.g === 'f'; mensagem(A.pid === pid ? (fem ? 'VOCÊ FOI DEVORADA' : 'VOCÊ FOI DEVORADO') : esc(j ? j.n : '') + (fem ? ' foi despedaçada' : ' foi despedaçado'), 2600); if (A.pid === pid) { C.morri = true; raiz.querySelector('.tr-sangue').style.opacity = 1; setTimeout(() => { const s = raiz.querySelector('.tr-sangue'); if (s) s.style.opacity = .35; }, 1800); } else { const s = raiz.querySelector('.tr-sangue'); s.style.opacity = .55; setTimeout(() => { s.style.opacity = 0; }, 700); } } } }
      if (A.t > 7) C.anim = null;
    }
    // a boca: rápida para fechar, lenta para abrir
    const vel = alvoAb < C.abertura ? 14 : 1.6; C.abertura += (alvoAb - C.abertura) * Math.min(1, dt * vel); boca.userData.piv.rotation.x = -C.abertura;
    // botões apertados afundam e somem
    C.botoes.forEach((b, i) => { const on = !!st.bot[i]; if (b.userData.afunda) { b.position.y = Math.max(.27, b.position.y - dt * .2); } if (on && !b.userData.afunda) { b.visible = true; b.position.y = .33; } if (!on && !(A && A.id === i && !A.apertou)) { b.material[1].emissive.set('#000'); if (b.position.y <= .275 || !b.userData.afunda) b.visible = false; } if (on) { b.userData.afunda = 0; const minha = st.vez === pid && st.fase === 'escolher'; b.material[1].emissive.set(minha ? (Math.sin(t * 5) > 0 ? '#401010' : '#200') : '#000'); } });
    // pedaços e sangue
    C.pedacos.forEach(p => { if (p.parado) return; p.v.y -= 9.8 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.w.x * dt; p.m.rotation.y += p.w.y * dt; p.m.rotation.z += p.w.z * dt; const chao = Math.hypot(p.m.position.x, p.m.position.z) < C.RM ? 1.1 : .05; if (p.m.position.y < chao) { p.m.position.y = chao; p.v.multiplyScalar(.35); p.v.y = Math.abs(p.v.y) * .3; p.w.multiplyScalar(.5); if (p.v.length() < .2) p.parado = true; } });
    if (C.sangue) { const s = C.sangue, a = s.geometry.attributes.position; for (let i = 0; i < s.userData.v.length; i++) { const v = s.userData.v[i]; if (v[3]) continue; v[1] -= 9.8 * dt; a.array[i * 3] += v[0] * dt; a.array[i * 3 + 1] += v[1] * dt; a.array[i * 3 + 2] += v[2] * dt; if (a.array[i * 3 + 1] < 1.075) { a.array[i * 3 + 1] = 1.075; v[3] = 1; } } a.needsUpdate = true; }
    if (C.poca && C.poca.scale.x < 1) { C.poca.scale.x = C.poca.scale.y = Math.min(1, C.poca.scale.x + dt * .35); }
    // câmera em primeira pessoa no seu lugar (de pé e mais perto quando é a sua vez)
    const eu = lugar(C.euIdx, C.n), minhaVez = st.vez === pid && st.tela === 'jogo' && !C.morri; C.em_pe += ((minhaVez ? 1 : 0) - C.em_pe) * Math.min(1, dt * 2.5);
    const longe = cam.aspect < 1 ? .5 : 0, dist = (C.RM + 1.05 + longe) - C.em_pe * 1.2, alt = 2.75 + longe * .5 + C.em_pe * .35;
    const resp = Math.sin(t * 1.3) * .015;
    cam.position.set(eu.x * dist, alt + resp, eu.z * dist);
    if (C.tremor > 0) { cam.position.x += (Math.random() - .5) * C.tremor * .2; cam.position.y += (Math.random() - .5) * C.tremor * .2; C.tremor = Math.max(0, C.tremor - dt * 1.2); }
    const olhaY = minhaVez ? 1.05 : 1.15; cam.lookAt(0 + Math.sin(t * .4) * .03, olhaY, 0);
    if (C.morri) { cam.position.y = 4.2; cam.position.x = eu.x * (C.RM + 1.8); cam.position.z = eu.z * (C.RM + 1.8); cam.lookAt(0, 1.1, 0); }
    C.r.render(C.cena, cam);
    // relógio da vez
    const tm = raiz.querySelector('#trTempo'); if (tm && st.fase === 'escolher') { const resta = Math.max(0, (L.resta0 || 0) - (Date.now() - (L.restaT || 0))); tm.style.width = (resta / VEZ_MS * 100) + '%'; if (st.vez === pid && Math.floor(resta / 900) !== L.batida) { L.batida = Math.floor(resta / 900); SOM.coracao(); } }
  }
  function despedacar(quem) {
    const T = THREE, bo = C.bonecos[quem]; if (!bo) return; const anim = C.anim; if (anim) anim.despedacado = true;
    bo.visible = true; bo.updateMatrixWorld(true);
    const centro = new T.Vector3(0, 1.4, 0);
    bo.userData.partes.forEach(m => { const wp = new T.Vector3(), wq = new T.Quaternion(), ws = new T.Vector3(); m.matrixWorld.decompose(wp, wq, ws); C.cena.add(m); m.position.copy(wp); m.quaternion.copy(wq); m.scale.copy(ws); const dir = wp.clone().sub(centro); dir.y = 0; dir.normalize(); C.pedacos.push({ m, v: new T.Vector3(dir.x * (1 + Math.random() * 2.5) + (Math.random() - .5), 2 + Math.random() * 3, dir.z * (1 + Math.random() * 2.5) + (Math.random() - .5)), w: new T.Vector3(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5) }); });
    bo.visible = false;
    // sangue
    const n = 170, g = new T.BufferGeometry(), p = new Float32Array(n * 3), v = []; const b = posBotaoMundo(anim ? anim.id : 0);
    for (let i = 0; i < n; i++) { p[i * 3] = b.x + (Math.random() - .5) * .3; p[i * 3 + 1] = b.y + .2; p[i * 3 + 2] = b.z + (Math.random() - .5) * .3; const a = Math.random() * Math.PI * 2, s = Math.random() * 1.7; v.push([Math.cos(a) * s, .6 + Math.random() * 2.4, Math.sin(a) * s, 0]); }
    g.setAttribute('position', new T.BufferAttribute(p, 3)); if (C.sangue) C.cena.remove(C.sangue);
    C.sangue = new T.Points(g, new T.PointsMaterial({ color: '#8a000a', size: .035, map: gota(), transparent: true, alphaTest: .4, depthWrite: false })); C.sangue.userData.v = v; C.cena.add(C.sangue);
    const poca = new T.Mesh(new T.CircleGeometry(.9 + Math.random() * .4, 20), new T.MeshStandardMaterial({ color: '#4a0006', roughness: .15, metalness: .1, transparent: true, opacity: .92 })); poca.rotation.x = -Math.PI / 2; poca.position.set(b.x * .6, 1.068 + C.pedacos.length * .0001, b.z * .6); poca.scale.set(.1, .1, 1); C.cena.add(poca); C.poca = poca;
    C.boca.userData.dentesC.concat(C.boca.userData.dentesB).forEach(d => { d.material = d.material.clone(); d.material.color.set(Math.random() < .6 ? '#8a1a1a' : '#c9b8a8'); });
  }
  let tMsg = 0;
  function mensagem(txt, ms) { const el = raiz.querySelector('#trMsg'); if (!el) return; el.innerHTML = txt; el.style.opacity = 1; clearTimeout(tMsg); tMsg = setTimeout(() => { if (el) el.style.opacity = 0; }, ms || 2000); }
  function jogo(st) {
    if (!window.THREE) { pagina('<h2>Este aparelho não conseguiu abrir o 3D.</h2><button class="tr-btn" data-a="inicio">Voltar</button>'); return; }
    const chave = st.jog.map(j => j.pid).join(',') + '|' + st.cen + '|' + st.bot.length;
    if (!C || C.chave !== chave || L.tela !== 'jogo') { L.tela = 'jogo'; L.ultEv = st.ev ? st.ev.s : 0; montarJogo(st); if (st.jog.find(j => j.pid === pid && !j.v)) C.morri = true; }
    // evento novo: animar
    if (st.ev && st.ev.s > L.ultEv) { L.ultEv = st.ev.s; C.anim = { t: 0, pid: st.ev.pid, id: st.ev.id, r: st.ev.r }; }
    if (st.fase === 'escolher') { L.resta0 = st.resta; L.restaT = Date.now(); }
    if (st.vez !== L.ultVez && st.fase === 'escolher') { L.ultVez = st.vez; const j = st.jog.find(q => q.pid === st.vez); if (st.vez === pid) { SOM.vez(); mensagem('Sua vez.', 1600); vibrar(60); } else if (j) mensagem('Vez de ' + esc(j.n), 1500); if (st.msg) setTimeout(() => mensagem(esc(st.msg), 2200), 1600); }
    // placar de cima
    raiz.querySelector('#trTop').innerHTML = st.jog.map(j => `<span class="tr-chip ${j.v ? '' : 'morto'} ${j.pid === st.vez && st.tela === 'jogo' ? 'vez' : ''}"><i style="background:${CORES_ROUPA[j.b.roupa]}"></i>${esc(j.n)}${j.pid === pid ? ' (você)' : ''}</span>`).join('') + `<span class="tr-chip">Botões: ${st.bot.filter(Boolean).length}</span>`;
    const baixo = raiz.querySelector('#trBaixo');
    if (st.tela === 'fim') {
      const v = st.jog.find(j => j.pid === st.venc); const euVenci = st.venc === pid;
      setTimeout(() => { if (!C || L.st.tela !== 'fim') return; baixo.innerHTML = `<h2 style="font-size:clamp(26px,5vw,46px)">${euVenci ? 'Você sobreviveu.' : v ? esc(v.n) + ' sobreviveu.' : 'Ninguém sobreviveu.'}</h2>${souHost ? '<div class="tr-row"><button class="tr-btn" data-a="denovo" style="min-width:0">Jogar de novo</button><button class="tr-btn sec" data-a="sair" style="min-width:0">Sair</button></div>' : '<p>Esperando quem criou a sala…</p>'}`; }, C.anim ? 3500 : 0);
      return;
    }
    if (st.vez === pid && st.fase === 'escolher') baixo.innerHTML = `<p>Escolha um botão (toque nele dentro da boca ou aqui embaixo)</p><div class="tr-teclas">${st.bot.map((a, i) => a ? `<button data-bt="${i}">${i + 1}</button>` : '').join('')}</div><div class="tr-tempo"><i id="trTempo"></i></div>`;
    else if (st.fase === 'escolher') { const j = st.jog.find(q => q.pid === st.vez); baixo.innerHTML = `<p>${C.morri ? 'Você foi devorado. Assista até o fim. ' : ''}Vez de ${esc(j ? j.n : '')}…</p><div class="tr-tempo"><i id="trTempo"></i></div>`; }
    else baixo.innerHTML = C.morri ? '<p>Você foi devorado. Assista até o fim.</p>' : '';
  }

  /* ---------- toques ---------- */
  raiz.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-bk],[data-cen],[data-bt],[data-tirar]'); if (!b) return; somIniciar(); const a = b.dataset.a;
    if (a === 'sair') return op.sair && op.sair();
    if (a === 'inicio') { rede && rede.parar(); rede = null; souHost = false; clearInterval(tVivo); return inicio(); }
    if (a === 'idade') { L.idade = true; try { localStorage.setItem('qp-terror-16', '1'); } catch (e) {} return op.codigo ? precisaNome(() => entrarSala(op.codigo)) : inicio(); }
    if (a === 'musica') { L.musica = !L.musica; try { localStorage.setItem('qp-terror-musica', L.musica ? '1' : '0'); } catch (e) {} b.textContent = L.musica ? '🔊 Música' : '🔇 Música'; if (L.musica) musicaTocar(L.st ? L.st.cen : 'quarto'); else musicaParar(); return; }
    if (a === 'criar') return precisaNome(criarSala);
    if (a === 'entrarCod') { const c = (raiz.querySelector('#trC').value || '').toUpperCase(); return precisaNome(() => entrarSala(c)); }
    if (a === 'boneco') return personalizar(L.tela === 'lobby' ? () => { ultLobby = ''; if (souHost) { const j = H.jog.find(q => q.pid === pid); if (j) j.b = limpaBoneco(L.boneco); atualizarHost(); } else { rede && rede.enviar({ k: 'nome', nome: L.nome, b: L.boneco }); aoEstado(); } } : inicio);
    if (a === 'aleatorio') { const n = BONECO_PADRAO(); Object.assign(L.boneco, n); return personalizar(L.depois); }
    if (a === 'bonecoOk') { const inp = raiz.querySelector('#trN'); if (inp) { L.nome = (inp.value || '').trim().slice(0, 14); if (!L.nome) { inp.focus(); inp.placeholder = 'Digite seu nome'; return; } try { localStorage.setItem('qp-golf-nome', L.nome); } catch (er) {} } salvarBoneco(); const d = L.depois || inicio; L.depois = null; return d(); }
    if (b.dataset.bk) { const k = b.dataset.bk, v = b.dataset.bv; L.boneco[k] = k === 'g' ? v : +v; salvarBoneco(); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); if (previa) previa.refazer(); return; }
    if (a === 'convidar') { const link = location.origin + '/jogar/' + codigo, txt = 'Você tem coragem? Entre na minha sala do Mandíbula no QuiPlus (16+): '; try { if (navigator.share) navigator.share({ title: 'Mandíbula', text: txt, url: link }).catch(() => {}); else { navigator.clipboard.writeText(txt + link); b.textContent = '✔ Link copiado'; } } catch (er) {} return; }
    if (b.dataset.cen && souHost) { H.cen = b.dataset.cen; if (L.musica) musicaTocar(H.cen); return atualizarHost(); }
    if (a === 'bot' && souHost && H.jog.length < MAX_JOG) { const usados = H.jog.map(j => j.n); const nome = NOMES_BOT.find(x => !usados.includes(x)) || 'Boneco'; H.jog.push(novoJog('bot' + Math.random().toString(36).slice(2, 7), nome, BONECO_PADRAO(), true)); SOM.sino(); return atualizarHost(); }
    if (b.dataset.tirar && souHost) { H.jog = H.jog.filter(j => j.pid !== b.dataset.tirar); return atualizarHost(); }
    if (a === 'comecar') return comecar();
    if (a === 'denovo' && souHost) { H.tela = 'lobby'; H.ev = { s: H.ev.s }; return atualizarHost(); }
    if (b.dataset.bt != null) return escolher(+b.dataset.bt);
  });
  raiz.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'trC') raiz.querySelector('[data-a=entrarCod]').click(); });

  if (op.codigo && L.idade) precisaNome(() => entrarSala(op.codigo)); else inicio();
  raiz._t = { L, H, comecar, apertar, get C() { return C; }, criarSala };
  return function parar() { vivo = false; cancelAnimationFrame(raf); clearInterval(tVivo); clearTimeout(tBot); clearTimeout(tFase); musicaParar(); pararPrevia(); fecharCena(); rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; const f = op.fb && op.fb(); if (souHost && codigo && f && f.db) f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo)).catch(() => {}); };
}

window.QPTerror = {
  carregarLibs(base) { return Promise.all([script(base + 'lib/qrcode.js').catch(() => {}), script(base + 'lib/peerjs.min.js').catch(() => {}), script(base + 'lib/three.min.js').catch(() => {})]); },
  mesa: op => iniciar(op), controle: op => iniciar(op), _boneco: (b, k) => criarBoneco(b, k)
};
})();
