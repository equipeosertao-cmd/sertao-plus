/* QuiPlus Games: jogos de mesa (Damas, Ludo, Dominó e Arretado!, um jogo de cartas de cor e número)
   Mesmas regras em todo aparelho: contra o computador, com pessoas no mesmo aparelho (passando a vez)
   ou na TV com os celulares de controle (QR Code; o celular mostra só a sua mão e as suas jogadas).
   Teclado: setas escolhem a jogada, Enter confirma. Códigos de sala começam com B. */
(function () {
'use strict';

const PEER_PRE = 'quiplus-mesa-';
const LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ehCelular = () => window.matchMedia && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
function css(id, txt) { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = txt; document.head.appendChild(s); }
const carregados = {};
function script(src) { if (carregados[src]) return carregados[src]; return carregados[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error(src)); }; document.head.appendChild(s); }); }
function qrHTML(url) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e) { return ''; } }
const vibrar = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------- regras dos 4 jogos (puras: estado entra, estado sai) ---------- */
const sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const proxVivo = (n, p, dir) => ((p + (dir || 1)) % n + n) % n;

/* ===== DAMAS (regras brasileiras: captura obrigatória pela maioria, dama voadora) ===== */
const DAMAS = {
  nome: 'Damas', min: 2, max: 2, oculto: false,
  novo() { const b = Array(64).fill(0); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) { if (r < 3) b[r * 8 + c] = 2; if (r > 4) b[r * 8 + c] = 1; } return { b, vez: 0, semCaptura: 0, fim: -1, ult: null }; }, // 1/2 = pedras dos jogadores 0/1; 3/4 = damas
  dono: v => v === 1 || v === 3 ? 0 : v === 2 || v === 4 ? 1 : -1,
  jogadas(st, p) {
    if (st.vez !== p || st.fim !== -1) return [];
    const b = st.b, caps = [], simples = [];
    const em = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const dirs = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let i = 0; i < 64; i++) {
      const v = b[i]; if (DAMAS.dono(v) !== p) continue; const dama = v > 2, r0 = (i / 8) | 0, c0 = i % 8, frente = p === 0 ? -1 : 1;
      // capturas (busca em profundidade)
      const busca = (r, c, comidas, caminho) => {
        let achou = false;
        for (const [dr, dc] of dirs) {
          if (dama) { let rr = r + dr, cc = c + dc; while (em(rr, cc) && b[rr * 8 + cc] === 0 || (em(rr, cc) && rr * 8 + cc === i)) { rr += dr; cc += dc; }
            if (!em(rr, cc)) continue; const k = rr * 8 + cc; if (DAMAS.dono(b[k]) !== 1 - p || comidas.includes(k)) continue;
            let r2 = rr + dr, c2 = cc + dc; while (em(r2, c2) && (b[r2 * 8 + c2] === 0 || r2 * 8 + c2 === i)) { achou = true; busca(r2, c2, comidas.concat(k), caminho.concat(r2 * 8 + c2)); r2 += dr; c2 += dc; } }
          else { const rr = r + dr, cc = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc; if (!em(r2, c2)) continue; const k = rr * 8 + cc, d = r2 * 8 + c2; if (DAMAS.dono(b[k]) !== 1 - p || comidas.includes(k) || (b[d] !== 0 && d !== i)) continue; achou = true; busca(r2, c2, comidas.concat(k), caminho.concat(d)); }
        }
        if (!achou && comidas.length) caps.push({ k: 'mov', de: i, para: caminho[caminho.length - 1], cam: caminho, come: comidas });
      };
      busca(r0, c0, [], []);
      for (const [dr, dc] of dirs) { if (!dama && dr !== frente) continue; let rr = r0 + dr, cc = c0 + dc; while (em(rr, cc) && b[rr * 8 + cc] === 0) { simples.push({ k: 'mov', de: i, para: rr * 8 + cc, cam: [rr * 8 + cc], come: [] }); if (!dama) break; rr += dr; cc += dc; } }
    }
    let l = simples;
    if (caps.length) { const mx = Math.max(...caps.map(m => m.come.length)); l = caps.filter(m => m.come.length === mx); }
    const nome = i => 'ABCDEFGH'[i % 8] + (8 - ((i / 8) | 0));
    l.forEach(m => { m.rot = nome(m.de) + ' → ' + nome(m.para) + (m.come.length ? ` (come ${m.come.length})` : ''); });
    return l;
  },
  aplicar(st, m, p) {
    const b = st.b, v = b[m.de]; b[m.de] = 0; m.come.forEach(k => { b[k] = 0; });
    const r = (m.para / 8) | 0; let nv = v; if (v === 1 && r === 0) nv = 3; if (v === 2 && r === 7) nv = 4; b[m.para] = nv;
    st.semCaptura = m.come.length || v < 3 ? 0 : st.semCaptura + 1; st.ult = { de: m.de, para: m.para, cam: m.cam, come: m.come };
    st.vez = 1 - p;
    if (!b.some(x => DAMAS.dono(x) === st.vez) || !DAMAS.jogadas(st, st.vez).length) st.fim = p;
    else if (st.semCaptura >= 20) st.fim = 99; // empate
    return m.come.length ? (m.come.length > 1 ? 'come' + m.come.length : 'come') : nv !== v ? 'dama' : 'mov';
  },
  bot(st, p) {
    const l = DAMAS.jogadas(st, p);
    const nota = m => { const c = JSON.parse(JSON.stringify(st)); DAMAS.aplicar(c, m, p); if (c.fim === p) return 1000; let n = m.come.length * 10 + (c.b[m.para] > 2 && st.b[m.de] <= 2 ? 6 : 0); const resp = DAMAS.jogadas(c, 1 - p); const mx = resp.reduce((a, r) => Math.max(a, r.come.length), 0); n -= mx * 9; const col = m.para % 8; if (col === 0 || col === 7) n += 1; return n + Math.random(); };
    return l.map(m => [nota(m), m]).sort((a, b) => b[0] - a[0])[0][1];
  },
  placar: (st) => [0, 1].map(p => st.b.filter(x => DAMAS.dono(x) === p).length)
};

/* ===== LUDO ===== */
const LUDO_TRILHA = (() => { const t = []; const seg = (xs, ys) => { for (let i = 0; i < Math.max(xs.length, ys.length); i++) t.push([xs[Math.min(i, xs.length - 1)], ys[Math.min(i, ys.length - 1)]]); }; const r = (a, b) => { const o = []; if (a <= b) for (let i = a; i <= b; i++) o.push(i); else for (let i = a; i >= b; i--) o.push(i); return o; };
  seg(r(1, 5), [6]); seg([6], r(5, 0)); seg([7], [0]); seg([8], r(0, 5)); seg(r(9, 14), [6]); seg([14], [7]); seg(r(14, 9), [8]); seg([8], r(9, 14)); seg([7], [14]); seg([6], r(14, 9)); seg(r(5, 0), [8]); seg([0], [7]); seg([0], [6]); return t; })();
const LUDO_CASA = [[1, 7, 1, 0], [7, 1, 0, 1], [13, 7, -1, 0], [7, 13, 0, -1]]; // início da reta final e direção
const LUDO_BASE = [[1.5, 1.5], [10.5, 1.5], [10.5, 10.5], [1.5, 10.5]];
const LUDO_SEGURAS = [0, 8, 13, 21, 26, 34, 39, 47];
const LUDO = {
  nome: 'Ludo', min: 2, max: 4, oculto: false,
  novo(n) { const lados = n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3]; return { n, lados, pos: lados.map(() => [-1, -1, -1, -1]), vez: 0, dado: 0, seis: 0, fim: -1, ult: null }; },
  abs: (st, p, pos) => (pos + st.lados[p] * 13) % 52,
  jogadas(st, p) {
    if (st.vez !== p || st.fim !== -1) return [];
    if (!st.dado) return [{ k: 'dado', rot: '🎲 Jogar o dado' }];
    const l = []; st.pos[p].forEach((q, i) => { const d = st.dado; if (q === -1) { if (d === 6) l.push({ k: 'peca', i, rot: `Peça ${i + 1}: sair da base` }); } else if (q < 56 && q + d <= 56) l.push({ k: 'peca', i, rot: `Peça ${i + 1}: andar ${d}` + (q + d === 56 ? ' (chega!)' : '') }); });
    if (!l.length) l.push({ k: 'passa', rot: `Tirou ${st.dado}: nenhuma peça pode andar` });
    return l;
  },
  aplicar(st, m, p) {
    if (m.k === 'dado') { st.dado = 1 + Math.floor(Math.random() * 6); st.ult = { dado: st.dado, p }; if (st.dado === 6) { st.seis++; if (st.seis >= 3) { st.dado = 0; st.seis = 0; st.vez = (p + 1) % st.n; return 'tres6'; } } return 'dado'; }
    let ev = 'mov';
    if (m.k === 'peca') { const pos = st.pos[p], q = pos[m.i]; pos[m.i] = q === -1 ? 0 : q + st.dado;
      const np = pos[m.i]; if (np === 56) ev = 'chegou';
      if (np <= 50) { const a = LUDO.abs(st, p, np); if (!LUDO_SEGURAS.includes(a)) st.pos.forEach((o, op) => { if (op === p) return; o.forEach((oq, oi) => { if (oq >= 0 && oq <= 50 && LUDO.abs(st, op, oq) === a) { o[oi] = -1; ev = 'come'; } }); }); }
      st.ult = { p, i: m.i };
      if (pos.every(x => x === 56)) { st.fim = p; return 'vitoria'; } }
    const denovo = st.dado === 6 || ev === 'come' || ev === 'chegou';
    if (!denovo || m.k === 'passa' && st.dado !== 6) { st.vez = (p + 1) % st.n; st.seis = 0; }
    st.dado = 0; return ev;
  },
  bot(st, p) {
    const l = LUDO.jogadas(st, p); if (l.length === 1) return l[0];
    const nota = m => { const q = st.pos[p][m.i], np = q === -1 ? 0 : q + st.dado; let n = Math.random(); if (np === 56) n += 50; if (q === -1) n += 30; if (np <= 50) { const a = LUDO.abs(st, p, np); st.pos.forEach((o, op) => { if (op !== p) o.forEach(oq => { if (oq >= 0 && oq <= 50 && LUDO.abs(st, op, oq) === a && !LUDO_SEGURAS.includes(a)) n += 60; }); }); if (LUDO_SEGURAS.includes(a)) n += 10; } if (np > 50) n += 15; n += np / 10; return n; };
    return l.map(m => [nota(m), m]).sort((a, b) => b[0] - a[0])[0][1];
  },
  placar: st => st.pos.map(ps => ps.filter(x => x === 56).length)
};

/* ===== DOMINÓ (duplo seis) ===== */
const DOMINO = {
  nome: 'Dominó', min: 2, max: 4, oculto: true,
  novo(n) { const t = []; for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push([a, b]); sh(t); const maos = []; for (let p = 0; p < n; p++) maos.push(t.splice(0, 7)); let vez = 0, melhor = -1; maos.forEach((m, p) => m.forEach(([a, b]) => { const v = a === b ? 100 + a : a + b; if (v > melhor) { melhor = v; vez = p; } })); return { n, maos, monte: t, mesa: [], vez, passes: 0, fim: -1, ult: null }; },
  pontas: st => st.mesa.length ? [st.mesa[0][0], st.mesa[st.mesa.length - 1][1]] : null,
  jogadas(st, p) {
    if (st.vez !== p || st.fim !== -1) return [];
    const l = [], pt = DOMINO.pontas(st);
    st.maos[p].forEach(([a, b], i) => { const rot = `[${a}|${b}]`; if (!pt) l.push({ k: 'pedra', i, lado: 'd', rot }); else { if (a === pt[0] || b === pt[0]) l.push({ k: 'pedra', i, lado: 'e', rot: rot + ' na ponta esquerda' }); if ((a === pt[1] || b === pt[1]) && !(pt[0] === pt[1] && (a === pt[0] || b === pt[0]))) l.push({ k: 'pedra', i, lado: 'd', rot: rot + ' na ponta direita' }); } });
    if (!l.length) l.push(st.monte.length && st.n < 4 ? { k: 'compra', rot: 'Comprar do monte' } : { k: 'passa', rot: 'Passar a vez' });
    return l;
  },
  aplicar(st, m, p) {
    if (m.k === 'compra') { st.maos[p].push(st.monte.pop()); st.ult = { p, compra: 1 }; return 'compra'; }
    if (m.k === 'passa') { st.passes++; st.ult = { p, passou: 1 }; st.vez = (p + 1) % st.n; if (st.passes >= st.n) { const soma = st.maos.map(h => h.reduce((s, [a, b]) => s + a + b, 0)); const mn = Math.min(...soma); st.fim = soma.indexOf(mn); st.trancou = 1; return 'trancou'; } return 'passa'; }
    st.passes = 0; const [a, b] = st.maos[p].splice(m.i, 1)[0], pt = DOMINO.pontas(st);
    if (!pt) st.mesa.push([a, b]); else if (m.lado === 'e') st.mesa.unshift(b === pt[0] ? [a, b] : [b, a]); else st.mesa.push(a === pt[1] ? [a, b] : [b, a]);
    st.ult = { p, pedra: [a, b], lado: m.lado };
    if (!st.maos[p].length) { st.fim = p; return 'bateu'; }
    st.vez = (p + 1) % st.n; return 'pedra';
  },
  bot(st, p) { const l = DOMINO.jogadas(st, p); return l.map(m => [m.k === 'pedra' ? st.maos[p][m.i][0] + st.maos[p][m.i][1] + (st.maos[p][m.i][0] === st.maos[p][m.i][1] ? 5 : 0) + Math.random() : 0, m]).sort((x, y) => y[0] - x[0])[0][1]; },
  placar: st => st.maos.map(h => h.length)
};

/* ===== ARRETADO! (cartas: cor ou número igual) ===== */
const ARR_CORES = ['r', 'y', 'g', 'b'], ARR_NOME_COR = { r: 'Urucum', y: 'Sol', g: 'Mandacaru', b: 'Açude' };
const ARRETADO = {
  nome: 'Arretado!', min: 2, max: 4, oculto: true,
  baralho() { const d = []; ARR_CORES.forEach(c => { d.push({ c, v: '0' }); for (let k = 0; k < 2; k++) { for (let v = 1; v <= 9; v++) d.push({ c, v: String(v) }); d.push({ c, v: 'pula' }, { c, v: 'volta' }, { c, v: '+2' }); } }); for (let k = 0; k < 4; k++) d.push({ c: 'w', v: 'cor' }, { c: 'w', v: '+4' }); return sh(d); },
  novo(n) { const d = ARRETADO.baralho(), maos = []; for (let p = 0; p < n; p++) maos.push(d.splice(0, 7)); let i = d.findIndex(x => /^\d$/.test(x.v)); const topo = d.splice(i, 1)[0]; return { n, maos, monte: d, descarte: [topo], cor: topo.c, vez: 0, dir: 1, comprou: false, grito: {}, fim: -1, ult: null }; },
  topo: st => st.descarte[st.descarte.length - 1],
  pode: (st, c) => c.c === 'w' || c.c === st.cor || c.v === ARRETADO.topo(st).v,
  rot: c => c.c === 'w' ? (c.v === '+4' ? 'Coringa +4' : 'Coringa') : (c.v === 'pula' ? 'Pula' : c.v === 'volta' ? 'Volta' : c.v) + ' ' + ARR_NOME_COR[c.c],
  jogadas(st, p) {
    if (st.vez !== p || st.fim !== -1) return [];
    const l = [], mao = st.maos[p];
    mao.forEach((c, i) => { if (st.comprou && i !== mao.length - 1) return; if (!ARRETADO.pode(st, c)) return; if (c.c === 'w') ARR_CORES.forEach(cor => l.push({ k: 'carta', i, cor, rot: ARRETADO.rot(c) + ' → ' + ARR_NOME_COR[cor] })); else l.push({ k: 'carta', i, rot: ARRETADO.rot(c) }); });
    l.push(st.comprou ? { k: 'passa', rot: 'Passar a vez' } : { k: 'compra', rot: 'Comprar uma carta' });
    return l;
  },
  comprar(st, p, n) { for (let k = 0; k < n; k++) { if (!st.monte.length) { const t = st.descarte.pop(); st.monte = sh(st.descarte.map(c => c.c === 'w' ? { c: 'w', v: c.v } : c)); st.descarte = [t]; } if (st.monte.length) st.maos[p].push(st.monte.pop()); } },
  aplicar(st, m, p) {
    const n = st.n, prox = (q, k) => ((q + st.dir * (k || 1)) % n + n) % n;
    if (m.k === 'compra') { ARRETADO.comprar(st, p, 1); st.comprou = true; st.ult = { p, compra: 1 }; if (!ARRETADO.pode(st, st.maos[p][st.maos[p].length - 1])) { st.comprou = false; st.vez = prox(p); return 'compra-passa'; } return 'compra'; }
    if (m.k === 'passa') { st.comprou = false; st.vez = prox(p); st.ult = { p, passou: 1 }; return 'passa'; }
    if (m.k === 'grito') { st.grito[p] = 1; return 'grito'; }
    const c = st.maos[p].splice(m.i, 1)[0]; st.descarte.push(c); st.cor = c.c === 'w' ? m.cor : c.c; st.comprou = false; let ev = 'carta';
    st.ult = { p, carta: c, cor: st.cor };
    if (!st.maos[p].length) { st.fim = p; return 'bateu'; }
    if (st.maos[p].length === 1 && !st.grito[p]) { ARRETADO.comprar(st, p, 2); ev = 'esqueceu'; }
    st.grito[p] = 0;
    if (c.v === 'volta') { st.dir = -st.dir; st.vez = n === 2 ? p : prox(p); }
    else if (c.v === 'pula') st.vez = prox(p, 2);
    else if (c.v === '+2') { ARRETADO.comprar(st, prox(p), 2); st.vez = prox(p, 2); }
    else if (c.v === '+4') { ARRETADO.comprar(st, prox(p), 4); st.vez = prox(p, 2); }
    else st.vez = prox(p);
    return ev === 'esqueceu' ? ev : c.v === '+4' || c.v === '+2' ? 'mais' : ev;
  },
  bot(st, p) {
    const l = ARRETADO.jogadas(st, p), mao = st.maos[p];
    if (mao.length === 2) st.grito[p] = 1;
    const cont = {}; mao.forEach(c => { if (c.c !== 'w') cont[c.c] = (cont[c.c] || 0) + 1; }); const melhorCor = Object.keys(cont).sort((a, b) => cont[b] - cont[a])[0] || 'r';
    const nota = m => { if (m.k !== 'carta') return 0; const c = mao[m.i]; let n = 10 + Math.random(); if (c.c === 'w') n = m.cor === melhorCor ? 5 : -5; if (/\+|pula|volta/.test(c.v)) n += st.maos[(p + st.dir + st.n) % st.n].length <= 2 ? 8 : 2; return n; };
    return l.map(m => [nota(m), m]).sort((a, b) => b[0] - a[0])[0][1];
  },
  placar: st => st.maos.map(h => h.length)
};
const REGRAS = { damas: DAMAS, ludo: LUDO, domino: DOMINO, arretado: ARRETADO };


/* ---------- som (só efeitos) ---------- */
let AC = null;
function somIniciar() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function bip(f, d, tipo, vol, f2, at) { if (!AC) return; try { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + (at || 0); o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || .1, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02); } catch (e) {} }
const SOM = {
  mov: () => bip(520, .07, 'triangle', .08, 700), come: () => { bip(300, .12, 'square', .07, 150); bip(700, .1, 'triangle', .06, 0, .08); },
  dado: () => { for (let i = 0; i < 5; i++) bip(900 + Math.random() * 600, .03, 'square', .03, 0, i * .05); }, carta: () => bip(1400, .05, 'sine', .05, 900),
  vez: () => bip(660, .12, 'sine', .07), vitoria: () => [523, 659, 784, 1047].forEach((f, i) => bip(f, .25, 'triangle', .1, 0, i * .13)), erro: () => bip(160, .2, 'square', .05)
};

/* ---------- rede ---------- */
function redeTela(codigo, fb, aoReceber) {
  const ultimo = {}, p2p = new Map(), viaFs = new Set(); let bc = null, peer = null, unsub = null, parado = false, fsT = 0, fsPend = null, fsTimer = null;
  const receber = (m, envio) => { if (!m || !m.pid || typeof m.s !== 'number') return; if (envio) p2p.set(m.pid, envio); if (m.s <= (ultimo[m.pid] || 0)) return; ultimo[m.pid] = m.s; aoReceber(m); };
  try { bc = new BroadcastChannel('qp-mesa-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'tela') receber(m, d => bc.postMessage(d)); }; } catch (e) {}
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
    fs.setDoc(fs.doc(f.db, 'jogos', codigo), { jogo: 'mesa', criado: Date.now(), st: '' }).catch(e => console.warn('jogos', e.code || e));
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
  try { bc = new BroadcastChannel('qp-mesa-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'ctl' && m.st) chegou(m.st); }; } catch (e) {}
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


/* ---------- desenhos ---------- */
const COR_LUDO = ['#e0393f', '#2fae5a', '#f2c230', '#2f7de1'], NOME_LUDO = ['vermelho', 'verde', 'amarelo', 'azul'];
const COR_JOG = ['#e0393f', '#2f7de1', '#2fae5a', '#f2c230'];
const ARR_HEX = { r: '#d8402c', y: '#f2b630', g: '#3a9a4a', b: '#2a74c9', w: '#1d1b22' };
function svgDamas(st, ui) {
  const b = st.b, sel = ui.sel, alvos = ui.alvos || [], ult = st.ult; let s = '';
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const i = r * 8 + c, esc_ = (r + c) % 2; s += `<rect x="${c}" y="${r}" width="1" height="1" fill="${esc_ ? (ult && (ult.de === i || ult.para === i) ? '#8a5a2c' : '#6b4226') : '#e9d6b0'}"/>`; }
  alvos.forEach(([i, j]) => { s += `<circle cx="${i % 8 + .5}" cy="${((i / 8) | 0) + .5}" r=".2" fill="#ffd43b" opacity=".85" data-j="${j}" style="cursor:pointer"/><rect x="${i % 8}" y="${(i / 8) | 0}" width="1" height="1" fill="transparent" data-j="${j}" style="cursor:pointer"/>`; });
  for (let i = 0; i < 64; i++) { const v = b[i]; if (!v) continue; const x = i % 8 + .5, y = ((i / 8) | 0) + .5, d = DAMAS.dono(v), cor = d ? '#2b1a12' : '#f3e6c8', borda = d ? '#000' : '#a58a5a';
    s += `<g data-sel="${i}" style="cursor:pointer"><circle cx="${x}" cy="${y + .05}" r=".4" fill="#0006"/><circle cx="${x}" cy="${y}" r=".4" fill="${cor}" stroke="${sel === i ? '#ffd43b' : borda}" stroke-width="${sel === i ? .08 : .04}"/><circle cx="${x}" cy="${y}" r=".27" fill="none" stroke="${d ? '#5a3a2a' : '#cdb588'}" stroke-width=".03"/>${v > 2 ? `<text x="${x}" y="${y + .14}" font-size=".42" text-anchor="middle" fill="${d ? '#ffd43b' : '#b8860b'}">♛</text>` : ''}</g>`; }
  let lab = ''; for (let k = 0; k < 8; k++) lab += `<text x="${k + .5}" y="8.38" font-size=".28" text-anchor="middle" fill="#cbb">${'ABCDEFGH'[k]}</text><text x="-.25" y="${k + .6}" font-size=".28" text-anchor="middle" fill="#cbb">${8 - k}</text>`;
  return `<svg viewBox="-.5 -.1 8.7 8.6" class="mz-tab">${s}${lab}</svg>`;
}
function svgLudo(st, ui) {
  let s = `<rect width="15" height="15" fill="#f6f0e3" rx=".3"/>`;
  [[0, 0], [9, 0], [9, 9], [0, 9]].forEach(([x, y], l) => { s += `<rect x="${x}" y="${y}" width="6" height="6" fill="${COR_LUDO[l]}"/><rect x="${x + .8}" y="${y + .8}" width="4.4" height="4.4" fill="#fff" rx=".4"/>`; });
  LUDO_TRILHA.forEach(([x, y], i) => { const lado = [0, 13, 26, 39].indexOf(i); s += `<rect x="${x + .03}" y="${y + .03}" width=".94" height=".94" fill="${lado >= 0 ? COR_LUDO[lado] : '#fff'}" stroke="#bbb" stroke-width=".03"/>`; if (LUDO_SEGURAS.includes(i) && lado < 0) s += `<text x="${x + .5}" y="${y + .72}" font-size=".6" text-anchor="middle" fill="#999">★</text>`; });
  LUDO_CASA.forEach(([x, y, dx, dy], l) => { for (let k = 0; k < 5; k++) s += `<rect x="${x + dx * k + .03}" y="${y + dy * k + .03}" width=".94" height=".94" fill="${COR_LUDO[l]}" opacity=".85" stroke="#bbb" stroke-width=".03"/>`; });
  s += `<polygon points="6,6 9,6 7.5,7.5" fill="${COR_LUDO[1]}"/><polygon points="9,6 9,9 7.5,7.5" fill="${COR_LUDO[2]}"/><polygon points="9,9 6,9 7.5,7.5" fill="${COR_LUDO[3]}"/><polygon points="6,9 6,6 7.5,7.5" fill="${COR_LUDO[0]}"/>`;
  const ocup = {}, pecas = [];
  st.pos.forEach((ps, p) => { const l = st.lados[p]; ps.forEach((q, i) => { let x, y; if (q === -1) { const [bx, by] = LUDO_BASE[l]; x = bx + (i % 2) * 2 + .5; y = by + ((i / 2) | 0) * 2 + .5; } else if (q <= 50) { const [tx, ty] = LUDO_TRILHA[(q + l * 13) % 52]; x = tx + .5; y = ty + .5; } else if (q < 56) { const [hx, hy, dx, dy] = LUDO_CASA[l]; x = hx + dx * (q - 51) + .5; y = hy + dy * (q - 51) + .5; } else { x = 7.5 + [-.6, .6, 0, 0][l] * 1 + (i - 1.5) * .12; y = 7.5 + [0, 0, .6, -.6][l] * 1 + [0, -.6, 0, .6][l] * 0 + (l === 1 ? -.6 : l === 3 ? .6 : 0); }
    const k = Math.round(x * 2) + ',' + Math.round(y * 2); const n = ocup[k] = (ocup[k] || 0) + 1; if (q >= 0 && q < 56 && n > 1) { x += (n - 1) * .16; y -= (n - 1) * .16; }
    const mv = (ui.pecas || {})[p + ':' + i]; pecas.push(`<g ${mv != null ? `data-j="${mv}" style="cursor:pointer"` : ''}><circle cx="${x}" cy="${y + .06}" r=".36" fill="#0005"/><circle cx="${x}" cy="${y}" r=".36" fill="${COR_LUDO[l]}" stroke="${mv != null ? '#111' : '#fff'}" stroke-width="${mv != null ? .09 : .06}"/><text x="${x}" y="${y + .14}" font-size=".38" text-anchor="middle" fill="#fff" font-weight="700">${i + 1}</text>${mv != null ? `<circle cx="${x}" cy="${y}" r=".48" fill="none" stroke="#111" stroke-width=".05" stroke-dasharray=".12 .1"><animateTransform attributeName="transform" type="rotate" from="0 ${x} ${y}" to="360 ${x} ${y}" dur="3s" repeatCount="indefinite"/></circle>` : ''}</g>`); }); });
  return `<svg viewBox="-.1 -.1 15.2 15.2" class="mz-tab">${s}${pecas.join('')}</svg>`;
}
function pedra(a, b, vert, extra) { const pts = n => ({ 0: [], 1: [[.5, .5]], 2: [[.25, .25], [.75, .75]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.25, .25], [.75, .25], [.25, .75], [.75, .75]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.25, .22], [.75, .22], [.25, .5], [.75, .5], [.25, .78], [.75, .78]] })[n];
  const metade = (n, ox, oy) => pts(n).map(([x, y]) => `<circle cx="${ox + x}" cy="${oy + y}" r=".09" fill="#1b1b1b"/>`).join('');
  const w = vert ? 1 : 2, h = vert ? 2 : 1;
  return `<svg viewBox="-.05 -.05 ${w + .1} ${h + .1}" class="mz-pd ${vert ? 'v' : 'h'}" ${extra || ''}><rect x="0" y="0" width="${w}" height="${h}" rx=".14" fill="#fbf7ee" stroke="#8a7f6a" stroke-width=".04"/><line x1="${vert ? .12 : 1}" y1="${vert ? 1 : .12}" x2="${vert ? .88 : 1}" y2="${vert ? 1 : .88}" stroke="#8a7f6a" stroke-width=".04"/>${metade(a, 0, 0)}${metade(b, vert ? 0 : 1, vert ? 1 : 0)}</svg>`; }
function carta(c, extra, pequena) { const v = c.v === 'pula' ? '⊘' : c.v === 'volta' ? '⇄' : c.v === 'cor' ? '★' : c.v;
  const fundo = c.c === 'w' ? 'conic-gradient(#d8402c 0 25%,#f2b630 0 50%,#3a9a4a 0 75%,#2a74c9 0)' : ARR_HEX[c.c];
  return `<div class="mz-cd ${pequena ? 'p' : ''}" style="--c:${ARR_HEX[c.c]}" ${extra || ''}><i style="background:${fundo}"></i><b>${esc(v)}</b><small>${esc(v)}</small></div>`; }

/* ---------- estilo ---------- */
const CSS = `
.mz{position:fixed;inset:0;z-index:9000;background:radial-gradient(ellipse at 50% 20%,#1f3a2a,#0c1712 70%);color:#fff;font-family:Poppins,Arial,sans-serif;overflow:auto;user-select:none;-webkit-user-select:none}
.mz *{box-sizing:border-box}
.mz-x{position:fixed;top:10px;right:10px;z-index:30;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:999px;padding:7px 14px;font:600 13px Poppins,Arial;cursor:pointer}
.mz-pg{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:56px 18px 28px;text-align:center}
.mz h1{margin:0;font-size:clamp(36px,7vw,72px);line-height:1;font-weight:800}.mz h2{margin:0;font-size:clamp(20px,3vw,30px)}.mz p{margin:0;color:#cfe0d4;max-width:640px}
.mz-btn{font:800 16px Poppins,Arial;color:#10200f;background:#ffd43b;border:none;border-radius:14px;padding:13px 20px;cursor:pointer;box-shadow:0 4px 0 #b8901a;min-width:min(100%,280px)}
.mz-btn.sec{background:#26473a;color:#fff;box-shadow:0 4px 0 #142a21}.mz-btn:active{transform:translateY(3px);box-shadow:none}.mz-btn:focus-visible{outline:3px solid #fff;outline-offset:2px}
.mz-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.mz-n button{width:52px;height:52px;border-radius:50%;border:2px solid #4b7a63;background:#163126;color:#fff;font:800 18px Poppins,Arial;cursor:pointer}.mz-n button.on{background:#ffd43b;color:#10200f;border-color:#ffd43b}
.mz-jogo{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,380px);gap:16px;min-height:100%;padding:56px 16px 16px;align-items:start}
.mz-mesa{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:0}
.mz-tab{width:min(100%,calc(100vh - 140px));max-width:720px;height:auto;display:block;border-radius:10px;box-shadow:0 18px 40px #0008}
.mz-lado{background:#0d1f17cc;border:1px solid #2b4a3c;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;position:sticky;top:56px}
.mz-jogs{display:flex;flex-wrap:wrap;gap:6px}.mz-jg{display:flex;align-items:center;gap:6px;background:#163126;border:1px solid #2b4a3c;border-radius:999px;padding:5px 11px;font-size:13px;font-weight:600}.mz-jg.vez{border-color:#ffd43b;box-shadow:0 0 0 2px #ffd43b55}.mz-jg i{width:12px;height:12px;border-radius:50%}
.mz-st{font-weight:700;font-size:17px}.mz-msg{color:#ffd43b;font-weight:700;min-height:22px}
.mz-mvs{display:flex;flex-direction:column;gap:6px;max-height:42vh;overflow:auto}.mz-mv{text-align:left;background:#1e3d30;border:1px solid #3b6b55;color:#fff;border-radius:10px;padding:9px 12px;font:600 14px Poppins,Arial;cursor:pointer}.mz-mv:hover,.mz-mv:focus-visible{background:#2b5a46;outline:2px solid #ffd43b}
.mz-dado{width:64px;height:64px;border-radius:14px;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;font:800 34px Poppins,Arial;box-shadow:0 4px 0 #bbb}
.mz-pd{display:block}.mz-pd.h{width:58px;height:30px}.mz-pd.v{width:30px;height:58px}
.mz-cadeia{display:flex;flex-wrap:wrap;gap:3px;align-items:center;justify-content:center;max-width:760px;padding:12px;background:#174a2e;border:6px solid #5a3a22;border-radius:18px;min-height:120px;box-shadow:inset 0 0 30px #0007}
.mz-mao{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.mz-mao .op{cursor:pointer;border-radius:8px;outline:3px solid transparent}.mz-mao .op:hover,.mz-mao .op:focus-visible{outline-color:#ffd43b}.mz-mao .no{opacity:.45}
.mz-pdb{display:flex;flex-direction:column;align-items:center;gap:3px}.mz-pdb button{font:700 11px Poppins,Arial;border:none;border-radius:6px;background:#ffd43b;color:#10200f;padding:3px 6px;cursor:pointer}
.mz-cd{position:relative;width:62px;height:92px;border-radius:9px;background:#fff;border:3px solid #fff;box-shadow:0 3px 8px #0006;flex:none}.mz-cd i{position:absolute;inset:4px;border-radius:6px}.mz-cd b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:900 28px Poppins,Arial;color:#fff;text-shadow:0 2px 0 #0007}.mz-cd small{position:absolute;left:6px;top:4px;font:800 11px Poppins,Arial;color:#fff}
.mz-cd.p{width:46px;height:68px}.mz-cd.p b{font-size:20px}.mz-cd.costas i{background:repeating-linear-gradient(45deg,#7a1d2b 0 6px,#5a1320 6px 12px)}.mz-cd.costas b{font-size:14px}
.mz-cd.op{cursor:pointer;transition:transform .12s}.mz-cd.op:hover,.mz-cd.op:focus-visible{transform:translateY(-8px);outline:3px solid #ffd43b}
.mz-centro{display:flex;gap:22px;align-items:center;justify-content:center;padding:24px;background:#174a2e;border:6px solid #5a3a22;border-radius:22px;box-shadow:inset 0 0 30px #0007;flex-wrap:wrap}
.mz-cor{width:38px;height:38px;border-radius:50%;border:3px solid #fff}
.mz-cores{display:flex;gap:8px;justify-content:center}.mz-cores button{width:52px;height:52px;border-radius:50%;border:3px solid #fff;cursor:pointer}
.mz-lobby{display:grid;grid-template-columns:auto 1fr;gap:clamp(16px,3vw,36px);align-items:center;text-align:left;background:#0d1f17e6;border:1px solid #2b4a3c;border-radius:22px;padding:clamp(16px,3vw,32px);max-width:900px}
.mz-qr{background:#fff;border-radius:14px;padding:12px;width:clamp(150px,18vw,230px);aspect-ratio:1}.mz-qr svg{width:100%;height:100%}.mz-code{font-size:clamp(28px,4vw,50px);font-weight:800;letter-spacing:.18em;color:#ffd43b}
.mz-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}.mz-slot{border:2px dashed #3b6b55;border-radius:12px;padding:10px 4px;text-align:center;font-size:13px;color:#9fbfae}.mz-slot.on{border-style:solid;color:#fff}
.mz-capa{position:fixed;inset:0;z-index:40;background:#0c1712f5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:20px}
@media (max-width:820px){.mz-jogo{grid-template-columns:1fr;padding-top:52px}.mz-lado{position:static}.mz-tab{width:100%}.mz-lobby{grid-template-columns:1fr;justify-items:center;text-align:center}.mz-slots{grid-template-columns:repeat(2,1fr)}.mz-cd{width:52px;height:78px}.mz-cd b{font-size:24px}}
.mz.tv .mz-cd{width:120px;height:178px;border-width:5px}.mz.tv .mz-cd b{font-size:56px}.mz.tv .mz-cd small{font-size:18px}.mz.tv .mz-centro{padding:44px;gap:44px}.mz.tv .mz-cor{width:64px;height:64px}.mz.tv .mz-pd.h{width:92px;height:48px}.mz.tv .mz-pd.v{width:48px;height:92px}.mz.tv .mz-cadeia{max-width:1100px}.mz.tv .mz-jg{font-size:17px;padding:8px 14px}.mz.tv .mz-mesa p,.mz.tv .mz-centro small{font-size:18px}
/* controle */
.mzc{position:fixed;inset:0;z-index:9500;background:#0c1712;color:#fff;font-family:Poppins,Arial,sans-serif;display:flex;flex-direction:column;user-select:none;-webkit-user-select:none;overflow:auto}
.mzc *{box-sizing:border-box}.mzc-top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:4px solid var(--c,#555)}.mzc-top small{display:block;color:#9fbfae;font-size:12px}.mzc-top button{margin-left:auto;background:none;border:1px solid #3b6b55;color:#ddd;border-radius:999px;padding:5px 11px;font:500 12px Poppins,Arial}
.mzc-c{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:14px;text-align:center}
.mzc input{font:600 22px Poppins,Arial;padding:14px;border-radius:14px;border:2px solid #3b6b55;background:#163126;color:#fff;width:min(100%,340px);text-align:center}
.mzc .mz-mvs{max-height:none;width:100%}
`;

/* ---------- partes comuns da tela ---------- */
function mesaHTML(g, st, ui, jog) {
  if (g === 'damas') return svgDamas(st, ui);
  if (g === 'ludo') return svgLudo(st, ui) + (st.ult && st.ult.dado ? `<p>Último dado: <b>${st.ult.dado}</b></p>` : '');
  if (g === 'domino') { const cad = st.mesa.map(([a, b], k) => pedra(a, b, a === b, k === 0 || k === st.mesa.length - 1 ? 'style="filter:drop-shadow(0 0 4px #ffd43b)"' : '')).join(''); return `<div class="mz-cadeia">${cad || '<p>A mesa está vazia. Quem tem a maior pedra começa.</p>'}</div><p>Monte: ${st.monte.length} pedras${DOMINO.pontas(st) ? ` · Pontas: <b>${DOMINO.pontas(st)[0]}</b> e <b>${DOMINO.pontas(st)[1]}</b>` : ''}</p>`; }
  const t = ARRETADO.topo(st);
  return `<div class="mz-centro"><div style="text-align:center"><div class="mz-cd costas"><i></i><b>QUI+</b></div><small>${st.monte.length} no monte</small></div><div>${carta(t)}</div><div style="text-align:center"><div class="mz-cor" style="background:${ARR_HEX[st.cor]};margin:auto"></div><small>Cor: ${ARR_NOME_COR[st.cor]}</small><div style="font-size:26px">${st.dir > 0 ? '↻' : '↺'}</div></div></div>
    <div class="mz-row">${jog.map((j, p) => `<div class="mz-jg ${st.vez === p ? 'vez' : ''}">${esc(j.n)}: ${st.maos[p].length} carta${st.maos[p].length === 1 ? '' : 's'}${st.maos[p].length === 1 ? ' 🔥' : ''}</div>`).join('')}</div>`;
}
/* mão/jogadas de um jogador (no aparelho, no painel ao lado; no celular de controle, a tela toda) */
function maoHTML(g, st, p, jogadas, ui) {
  const mv = jogadas.map((m, k) => `<button class="mz-mv" data-j="${k}">${esc(m.rot)}</button>`).join('');
  if (g === 'damas') return jogadas.length ? `<p>${ui.tv ? 'Escolha a jogada (as letras e números estão no tabuleiro da TV):' : 'Toque numa pedra e depois no destino, ou escolha aqui:'}</p><div class="mz-mvs">${mv}</div>` : '';
  if (g === 'ludo') return jogadas.length ? `${st.dado ? `<div class="mz-dado">${st.dado}</div>` : ''}<div class="mz-mvs">${mv}</div>` : '';
  if (g === 'domino') {
    const porPedra = {}; jogadas.forEach((m, k) => { if (m.k === 'pedra') (porPedra[m.i] = porPedra[m.i] || []).push([m, k]); });
    const mao = st.maos[p].map(([a, b], i) => { const ops = porPedra[i]; if (!ops) return `<div class="mz-pdb no">${pedra(a, b, true)}</div>`; if (ops.length === 1) return `<div class="mz-pdb op" data-j="${ops[0][1]}" tabindex="0">${pedra(a, b, true)}<button data-j="${ops[0][1]}">${ops[0][0].lado === 'e' ? '◀ esq.' : st.mesa.length ? 'dir. ▶' : 'jogar'}</button></div>`; return `<div class="mz-pdb">${pedra(a, b, true)}${ops.map(([m, k]) => `<button data-j="${k}">${m.lado === 'e' ? '◀ esq.' : 'dir. ▶'}</button>`).join('')}</div>`; }).join('');
    const extra = jogadas.filter(m => m.k !== 'pedra').map(m => `<button class="mz-mv" data-j="${jogadas.indexOf(m)}">${esc(m.rot)}</button>`).join('');
    return `<p>Suas pedras${jogadas.length ? '' : ' (espere a sua vez)'}:</p><div class="mz-mao">${mao}</div>${extra ? `<div class="mz-mvs">${extra}</div>` : ''}`;
  }
  // arretado
  const porCarta = {}; jogadas.forEach((m, k) => { if (m.k === 'carta') (porCarta[m.i] = porCarta[m.i] || []).push([m, k]); });
  const mao = st.maos[p].map((c, i) => { const ops = porCarta[i]; if (!ops) return carta(c, 'class="no"').replace('class="mz-cd', 'class="mz-cd no'); return ops.length === 1 ? carta(c, `data-j="${ops[0][1]}" tabindex="0"`).replace('class="mz-cd', 'class="mz-cd op') : carta(c, `data-coringa="${i}" tabindex="0"`).replace('class="mz-cd', 'class="mz-cd op'); }).join('');
  const extra = jogadas.filter(m => m.k !== 'carta').map(m => `<button class="mz-mv" data-j="${jogadas.indexOf(m)}">${esc(m.rot)}</button>`).join('');
  const escolha = ui.coringa != null && porCarta[ui.coringa] ? `<p>Escolha a nova cor:</p><div class="mz-cores">${porCarta[ui.coringa].map(([m, k]) => `<button data-j="${k}" style="background:${ARR_HEX[m.cor]}" aria-label="${ARR_NOME_COR[m.cor]}"></button>`).join('')}</div>` : '';
  const grito = st.maos[p].length === 2 && jogadas.length ? `<button class="mz-btn ${st.grito[p] ? 'sec' : ''}" data-grito="1" style="min-width:0">${st.grito[p] ? '✔ Você gritou Arretado!' : '📣 Gritar "Arretado!"'}</button><small style="color:#cfe0d4">Vai ficar com 1 carta? Grite antes de jogar, senão compra 2.</small>` : '';
  return `<p>Sua mão${jogadas.length ? '' : ' (espere a sua vez)'}:</p><div class="mz-mao">${mao}</div>${escolha}${grito}${extra ? `<div class="mz-mvs">${extra}</div>` : ''}`;
}
const TEXTO_EV = { come: 'comeu uma pedra!', come2: 'comeu 2 pedras!', come3: 'comeu 3 pedras!', come4: 'comeu 4 pedras!', dama: 'virou dama!', tres6: 'tirou três 6 seguidos e perdeu a vez', chegou: 'levou uma peça até o fim!', compra: 'comprou', 'compra-passa': 'comprou e passou', passa: 'passou a vez', trancou: 'O jogo trancou!', bateu: 'bateu!', esqueceu: 'esqueceu de gritar "Arretado!" e comprou 2', mais: 'mandou o próximo comprar' };
const INFO = {
  damas: { ic: '⛀', regra: 'Regras brasileiras: a pedra anda uma casa na diagonal para a frente e come para a frente e para trás. Comer é obrigatório, e vale a jogada que come mais. A dama anda longe, quantas casas quiser.' },
  ludo: { ic: '🎲', regra: 'Tire 6 para sair da base. Dê a volta no tabuleiro e chegue ao centro com as 4 peças. Caiu em cima de um adversário, ele volta para a base (menos nas casas com estrela). Tirou 6, joga de novo.' },
  domino: { ic: '🁫', regra: 'Encaixe as pedras pelo número das pontas. Quem não tem pedra compra do monte (com 4 jogadores, passa). Ganha quem bater primeiro. Se trancar, ganha quem tiver menos pontos na mão.' },
  arretado: { ic: '🃏', regra: 'Jogue uma carta da mesma cor ou do mesmo número. Pula, Volta e +2 mexem com a roda; o Coringa muda a cor e o +4 faz o próximo comprar 4. Ficou com uma carta? Grite "Arretado!". Quem zerar a mão primeiro ganha.' }
};

/* =====================================================================
   A MESA (sozinho, no mesmo aparelho ou na TV)
   ===================================================================== */
function iniciarMesa(op) {
  css('mz-css', CSS);
  const g = REGRAS[op.jogo] ? op.jogo : 'damas', R = REGRAS[g];
  const raiz = document.createElement('div'); raiz.className = 'mz'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let vivo = true, rede = null, codigo = '', tBot = 0;
  const S = { tela: 'inicio', modo: 'solo', n: R.min, jog: [], st: null, ui: {}, msg: '', mostrado: -1, completar: true };
  const x = '<button class="mz-x" data-a="sair">✕ Sair</button>';
  function pagina(h) { raiz.innerHTML = x + '<div class="mz-pg">' + h + '</div>'; }
  function inicio() {
    clearTimeout(tBot); S.tela = 'inicio'; rede && rede.parar(); rede = null;
    const ns = []; for (let k = R.min; k <= R.max; k++) ns.push(k);
    pagina(`<div style="font-size:54px">${INFO[g].ic}</div><h1>${esc(R.nome)}</h1><p>${INFO[g].regra}</p>
      ${ns.length > 1 ? `<p><b>Quantos jogadores?</b></p><div class="mz-row mz-n">${ns.map(k => `<button data-n="${k}" class="${S.n === k ? 'on' : ''}">${k}</button>`).join('')}</div>` : ''}
      <div class="mz-row"><button class="mz-btn" data-a="solo">Contra o computador</button><button class="mz-btn sec" data-a="local">Pessoas neste aparelho</button></div>
      <div class="mz-row">${ehCelular() ? '<button class="mz-btn sec" data-a="entrar">Entrar no jogo da TV</button>' : '<button class="mz-btn sec" data-a="tv">Jogar na TV com celulares</button>'}</div>`);
  }
  function nomesLocais() { pagina(`<h2>Quem vai jogar?</h2><div style="display:flex;flex-direction:column;gap:8px;width:min(100%,320px)">${Array.from({ length: S.n }, (_, k) => `<input class="mzi" data-k="${k}" maxlength="12" value="Jogador ${k + 1}" style="font:600 18px Poppins,Arial;padding:12px;border-radius:12px;border:2px solid #3b6b55;background:#163126;color:#fff;text-align:center">`).join('')}</div><button class="mz-btn" data-a="localOk">Começar</button><button class="mz-btn sec" data-a="inicio">Voltar</button>`); }
  function comecar(jog) { S.jog = jog; S.st = R.novo(jog.length); S.ui = {}; S.msg = ''; S.mostrado = -1; S.tela = 'jogo'; desenhar(); proximo(); }
  function humanoDaVez() { const j = S.jog[S.st.vez]; return j && !j.bot && !j.pid ? S.st.vez : -1; }
  function proximo() {
    clearTimeout(tBot); if (S.tela !== 'jogo') return;
    if (S.st.fim !== -1) return setTimeout(terminar, 900);
    const p = S.st.vez, j = S.jog[p];
    if (j.bot) tBot = setTimeout(() => { if (S.tela !== 'jogo' || S.st.vez !== p) return; const m = R.bot(S.st, p); jogar(p, m); }, g === 'ludo' ? 650 : 1000);
    else if (g === 'ludo' && S.st.dado && R.jogadas(S.st, p).length === 1 && R.jogadas(S.st, p)[0].k === 'passa') tBot = setTimeout(() => jogar(p, R.jogadas(S.st, p)[0]), 1300);
  }
  function jogar(p, m) {
    const quem = S.jog[p].n, ev = R.aplicar(S.st, m, p);
    if (ev === 'dado') SOM.dado(); else if (/come|mais|esqueceu/.test(ev)) SOM.come(); else if (ev === 'carta' || ev === 'pedra') SOM.carta(); else SOM.mov();
    S.msg = TEXTO_EV[ev] ? (ev === 'trancou' ? TEXTO_EV[ev] : quem + ' ' + TEXTO_EV[ev]) : ev === 'dado' ? quem + ' tirou ' + S.st.dado : '';
    S.ui = {}; desenhar(); emitir(true); proximo();
  }
  function terminar() {
    S.tela = 'fim'; SOM.vitoria(); emitir(true); const f = S.st.fim;
    const placar = (R.placar ? R.placar(S.st) : []);
    pagina(`<div style="font-size:54px">🏆</div><h1>${f === 99 ? 'Empate!' : esc(S.jog[f].n) + ' venceu!'}</h1>${S.st.trancou ? '<p>O jogo trancou: ganhou quem tinha menos pontos na mão.</p>' : ''}
      <div class="mz-row">${S.jog.map((j, p) => `<span class="mz-jg"><i style="background:${COR_JOG[p]}"></i>${esc(j.n)}${g === 'ludo' ? ': ' + placar[p] + '/4 em casa' : g === 'damas' ? ': ' + placar[p] + ' pedras' : ': ' + placar[p] + ' na mão'}</span>`).join('')}</div>
      <div class="mz-row"><button class="mz-btn" data-a="denovo">Jogar de novo</button><button class="mz-btn sec" data-a="inicio">Início</button></div>`);
  }
  function desenhar() {
    if (S.tela !== 'jogo') return; raiz.classList.toggle('tv', S.modo === 'tv'); const st = S.st, p = st.vez, j = S.jog[p];
    const eu = S.modo === 'solo' ? 0 : humanoDaVez(); // de quem é a mão mostrada aqui
    const ocultoTroca = R.oculto && S.modo === 'local' && eu >= 0 && S.mostrado !== eu;
    const minhas = eu >= 0 && eu === p ? R.jogadas(st, p) : [];
    const ui = Object.assign({}, S.ui);
    if (g === 'damas' && minhas.length) { ui.alvos = minhas.map((m, k) => [m.para, k]).filter(([, k]) => ui.sel == null || minhas[k].de === ui.sel); if (ui.sel == null) ui.alvos = []; }
    if (g === 'ludo' && minhas.length) { ui.pecas = {}; minhas.forEach((m, k) => { if (m.k === 'peca') ui.pecas[p + ':' + m.i] = k; }); }
    const status = st.fim !== -1 ? 'Fim de jogo!' : j.bot ? `Vez de ${esc(j.n)} (computador)…` : j.pid ? `Vez de ${esc(j.n)} (no celular)` : S.modo === 'solo' ? 'Sua vez!' : `Vez de ${esc(j.n)}`;
    const mostraMao = S.modo !== 'tv' && (eu >= 0 || (S.modo === 'solo' && R.oculto));
    const quemMao = S.modo === 'solo' ? 0 : eu;
    raiz.innerHTML = x + `<div class="mz-jogo"><div class="mz-mesa">${mesaHTML(g, st, ui, S.jog)}</div><div class="mz-lado">
      <div class="mz-jogs">${S.jog.map((q, k) => `<span class="mz-jg ${st.vez === k ? 'vez' : ''}"><i style="background:${g === 'ludo' ? COR_LUDO[st.lados[k]] : g === 'damas' ? (k ? '#2b1a12' : '#f3e6c8') : COR_JOG[k]}"></i>${esc(q.n)}</span>`).join('')}</div>
      <div class="mz-st">${status}</div><div class="mz-msg">${esc(S.msg)}</div>
      ${mostraMao && !ocultoTroca && quemMao >= 0 ? maoHTML(g, st, quemMao, quemMao === p ? minhas : [], ui) : ''}
      ${S.modo === 'tv' ? '<p style="font-size:14px">Cada um joga pelo seu celular. As jogadas aparecem aqui.</p>' : ''}</div></div>
      ${ocultoTroca ? `<div class="mz-capa"><h2>Passe o aparelho para ${esc(j.n)}</h2><p>As pedras e cartas de cada um ficam escondidas dos outros.</p><button class="mz-btn" data-a="mostrar">Sou ${esc(j.n)}: mostrar minha mão</button></div>` : ''}`;
    const prim = raiz.querySelector('.mz-lado [data-j]'); if (prim && minhas.length && !ocultoTroca && document.activeElement === document.body) prim.focus({ preventScroll: true });
  }
  function acaoHumana(k) { const p = S.st.vez, eu = S.modo === 'solo' ? 0 : humanoDaVez(); if (eu !== p) return; const l = R.jogadas(S.st, p), m = l[k]; if (!m) return; vibrar(15); jogar(p, m); }

  /* ---------- TV ---------- */
  function tv() { S.modo = 'tv'; S.jog = []; codigo = 'B'; for (let i = 0; i < 3; i++) codigo += LETRAS[Math.floor(Math.random() * LETRAS.length)]; rede && rede.parar(); rede = redeTela(codigo, op.fb, aoMsg); S.tela = 'lobby'; lobby(); }
  function lobby() {
    const url = location.origin + '/jogar/' + codigo;
    pagina(`<div class="mz-lobby"><div class="mz-qr">${qrHTML(url)}</div><div><h2>${esc(R.nome)} na TV</h2><p style="margin-top:6px">Leia o QR Code com o celular ou abra <b>${esc(location.host)}/jogar</b> e digite:</p><div class="mz-code">${codigo}</div><p>O celular mostra só a sua mão e as suas jogadas. O tabuleiro fica aqui na TV.</p>
      <div class="mz-slots">${Array.from({ length: R.max }, (_, s) => { const j = S.jog[s]; return `<div class="mz-slot ${j ? 'on' : ''}" style="${j ? 'border-color:' + COR_JOG[s] : ''}">${j ? esc(j.n) : 'Lugar ' + (s + 1)}</div>`; }).join('')}</div>
      <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="mzComp" ${S.completar ? 'checked' : ''}> Completar com o computador até ${S.n} jogadores</label>
      ${R.max > 2 ? `<div class="mz-row mz-n" style="justify-content:flex-start;margin-top:8px">${Array.from({ length: R.max - R.min + 1 }, (_, k) => k + R.min).map(k => `<button data-n="${k}" class="${S.n === k ? 'on' : ''}">${k}</button>`).join('')}</div>` : ''}
      <div class="mz-row" style="justify-content:flex-start;margin-top:12px"><button class="mz-btn" data-a="tvComecar" ${S.jog.length ? '' : 'disabled'}>Começar</button><button class="mz-btn sec" data-a="inicio">Voltar</button></div></div></div>`);
    emitir(true);
  }
  function tvComecar() {
    if (!S.jog.length) return; const jog = S.jog.slice(0, R.max).map(j => ({ n: j.n, pid: j.pid }));
    let alvo = Math.max(R.min, S.completar ? S.n : jog.length); let k = 1; while (jog.length < alvo) jog.push({ n: 'Computador ' + (k++), bot: true });
    comecar(jog);
  }
  function aoMsg(m) {
    const ji = S.jog.findIndex(q => q.pid === m.pid);
    if (m.k === 'nome') { if (ji < 0 && S.tela === 'lobby' && S.jog.length < R.max && m.nome) { S.jog.push({ n: String(m.nome).slice(0, 12), pid: m.pid }); SOM.vez(); lobby(); } else if (ji >= 0 && m.nome) S.jog[ji].n = String(m.nome).slice(0, 12); emitir(true); return; }
    if (m.k === 'comecar' && S.tela === 'lobby' && S.jog[0] && S.jog[0].pid === m.pid) return tvComecar();
    if (m.k === 'denovo' && S.tela === 'fim') return comecar(S.jog);
    if (S.tela !== 'jogo') return;
    const p = S.jog.findIndex(q => q.pid === m.pid); if (p < 0) return;
    if (m.k === 'grito' && g === 'arretado') { S.st.grito[p] = 1; emitir(true); return; }
    if (m.k === 'jog' && S.st.vez === p) { const l = R.jogadas(S.st, p), mv = l[m.d | 0]; if (mv && mv.rot === m.rot) jogar(p, mv); }
  }
  let ultimo = '', ultimoT = 0;
  function emitir(forcar) {
    if (!rede || S.modo !== 'tv') return;
    const s = JSON.stringify({ jogo: 'mesa', g, tela: S.tela, jog: S.jog.map(j => ({ n: j.n, pid: j.pid || '', bot: j.bot ? 1 : 0 })), st: S.st, msg: S.msg });
    if (!forcar && s === ultimo && Date.now() - ultimoT < 2500) return; ultimo = s; ultimoT = Date.now(); rede.enviar(s);
  }
  const tVivo = setInterval(() => emitir(true), 2500);

  /* ---------- toques e teclado ---------- */
  raiz.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-n],[data-j],[data-sel],[data-coringa],[data-grito]'); if (!b) return; somIniciar(); const a = b.dataset.a;
    if (a === 'sair') return op.sair && op.sair();
    if (a === 'entrar') return op.entrar && op.entrar();
    if (b.dataset.n) { S.n = +b.dataset.n; return S.tela === 'lobby' ? lobby() : inicio(); }
    if (a === 'inicio') return inicio();
    if (a === 'solo') { S.modo = 'solo'; return comecar([{ n: 'Você' }].concat(Array.from({ length: S.n - 1 }, (_, k) => ({ n: S.n > 2 ? 'Computador ' + (k + 1) : 'Computador', bot: true })))); }
    if (a === 'local') { S.modo = 'local'; if (S.n < 2) S.n = 2; return nomesLocais(); }
    if (a === 'localOk') { const ns = [...raiz.querySelectorAll('.mzi')].map((i, k) => (i.value || '').trim().slice(0, 12) || 'Jogador ' + (k + 1)); return comecar(ns.map(n => ({ n }))); }
    if (a === 'tv') return tv();
    if (a === 'tvComecar') { const c = raiz.querySelector('#mzComp'); S.completar = !c || c.checked; return tvComecar(); }
    if (a === 'denovo') return comecar(S.jog);
    if (a === 'mostrar') { S.mostrado = humanoDaVez(); return desenhar(); }
    if (b.dataset.grito) { const p = S.modo === 'solo' ? 0 : humanoDaVez(); if (p >= 0) { S.st.grito[p] = 1; SOM.vez(); desenhar(); } return; }
    if (b.dataset.coringa != null) { S.ui.coringa = +b.dataset.coringa; return desenhar(); }
    if (b.dataset.j != null) return acaoHumana(+b.dataset.j);
    if (b.dataset.sel != null && g === 'damas') { const i = +b.dataset.sel, p = S.st.vez, eu = S.modo === 'solo' ? 0 : humanoDaVez(); if (eu !== p) return; const l = R.jogadas(S.st, p).filter(m => m.de === i); if (!l.length) { SOM.erro(); S.msg = l.length ? '' : (R.jogadas(S.st, p).some(m => m.come.length) ? 'Comer é obrigatório: escolha a pedra que come mais.' : 'Essa pedra não pode andar.'); } else { S.msg = ''; S.ui.sel = i; } return desenhar(); }
  });
  const kd = e => {
    if (S.tela !== 'jogo') return;
    const bts = [...raiz.querySelectorAll('.mz-lado [data-j], .mz-lado [data-coringa], .mz-capa [data-a]')]; if (!bts.length) return;
    const i = bts.indexOf(document.activeElement);
    if (['ArrowDown', 'ArrowRight'].includes(e.key)) { e.preventDefault(); bts[(i + 1) % bts.length].focus(); }
    if (['ArrowUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); bts[(i - 1 + bts.length) % bts.length].focus(); }
    if ((e.key === 'Enter' || e.key === ' ') && i < 0) { e.preventDefault(); bts[0].click(); }
    if ((e.key === 'Enter' || e.key === ' ') && i >= 0 && !/BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); document.activeElement.click(); }
  };
  addEventListener('keydown', kd);
  inicio();
  raiz._t = { S, R, jogar, comecar };
  return function parar() { vivo = false; clearTimeout(tBot); clearInterval(tVivo); removeEventListener('keydown', kd); rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; const f = op.fb && op.fb(); if (codigo && f && f.db) f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo)).catch(() => {}); void vivo; };
}

/* =====================================================================
   CONTROLE NO CELULAR: a sua mão e as suas jogadas
   ===================================================================== */
function iniciarControle(op) {
  css('mz-css', CSS);
  const raiz = document.createElement('div'); raiz.className = 'mzc'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let pid = ''; try { pid = sessionStorage.getItem('qp-mesa-pid') || ''; } catch (e) {}
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('qp-mesa-pid', pid); } catch (e) {} }
  let nome = ''; try { nome = localStorage.getItem('qp-golf-nome') || ''; } catch (e) {}
  const codigo = String(op.codigo || '').toUpperCase(); let rede = null, est = null, status = '', vivo = true, ui = {}, ultimoHTML = '';
  function entrar() { raiz.innerHTML = `<div class="mzc-c"><h2 style="margin:0">Jogo de mesa</h2><p style="color:#9fbfae;margin:0">Seu nome:</p><input id="mzN" maxlength="12" value="${esc(nome)}" placeholder="Seu nome"><button class="mz-btn" id="mzOk">Entrar</button></div>`; raiz.querySelector('#mzOk').onclick = () => { nome = (raiz.querySelector('#mzN').value || '').trim().slice(0, 12) || 'Jogador'; try { localStorage.setItem('qp-golf-nome', nome); } catch (e) {} ligar(); }; }
  function ligar() { rede = redeControle(codigo, pid, op.fb, s => { try { est = JSON.parse(s); } catch (e) { return; } desenhar(); }, s => { status = s; desenhar(); }); const oi = () => rede && rede.enviar({ k: 'nome', nome }); setTimeout(oi, 300); setTimeout(oi, 2500); desenhar(); }
  let ultVez = -1;
  function desenhar() {
    if (!vivo || !rede) return; const p = est && est.jog ? est.jog.findIndex(j => j.pid === pid) : -1; const R = est && REGRAS[est.g]; let c = '';
    if (!est || (p < 0 && est.tela !== 'lobby')) c = `<h2>${status === 'sem-tela' ? 'Não achei a TV ' + esc(codigo) : est ? 'A partida já começou' : 'Conectando…'}</h2><p>Deixe o jogo aberto na TV.</p>`;
    else if (est.tela === 'lobby') c = p < 0 ? '<h2>Entrando…</h2>' : `<h2>Você está no lugar ${p + 1}!</h2><p>${esc(R.nome)}</p>${p === 0 ? '<button class="mz-btn" data-k="comecar">Começar</button>' : '<p>Espere o jogador 1 começar.</p>'}`;
    else if (est.tela === 'jogo') { const st = est.st, minha = st.vez === p && st.fim === -1, jog = minha ? R.jogadas(st, p) : []; if (minha && ultVez !== st.vez) { vibrar(80); SOM.vez(); } ultVez = minha ? p : -1;
      c = `<h2>${minha ? 'Sua vez!' : 'Vez de ' + esc(est.jog[st.vez].n)}</h2>${est.msg ? `<p style="color:#ffd43b">${esc(est.msg)}</p>` : ''}${maoHTML(est.g, st, p, jog, Object.assign({ tv: true }, ui))}${!minha && !R.oculto ? '<p>Olhe o tabuleiro na TV.</p>' : ''}`; }
    else if (est.tela === 'fim') { const f = est.st.fim; c = `<h2>${f === p ? 'Você venceu! 🏆' : f === 99 ? 'Empate!' : esc(est.jog[f].n) + ' venceu!'}</h2>${p === 0 ? '<button class="mz-btn" data-k="denovo">Jogar de novo</button>' : ''}`; }
    const cor = p >= 0 ? COR_JOG[p] : '#555';
    const html = `<div class="mzc-top" style="--c:${cor}"><span style="width:24px;height:24px;border-radius:50%;background:${cor}"></span><div><b>${esc(nome)}</b><small>${est && R ? esc(R.nome) : 'Código ' + esc(codigo)}</small></div><button data-k="sair">Sair</button></div><div class="mzc-c">${c}</div>`;
    if (html !== ultimoHTML) { ultimoHTML = html; raiz.innerHTML = html; }
  }
  raiz.addEventListener('click', e => {
    const b = e.target.closest('[data-k],[data-j],[data-coringa],[data-grito]'); if (!b) return; somIniciar();
    if (b.dataset.k === 'sair') return op.sair && op.sair();
    if (b.dataset.k) return rede && rede.enviar({ k: b.dataset.k });
    if (b.dataset.grito) { rede && rede.enviar({ k: 'grito' }); return; }
    if (b.dataset.coringa != null) { ui.coringa = +b.dataset.coringa; ultimoHTML = ''; return desenhar(); }
    if (b.dataset.j != null && est && est.st) { const p = est.jog.findIndex(j => j.pid === pid), l = REGRAS[est.g].jogadas(est.st, p), m = l[+b.dataset.j]; if (m) { vibrar(20); SOM.mov(); ui = {}; rede.enviar({ k: 'jog', d: +b.dataset.j, rot: m.rot }); } }
  });
  if (nome) ligar(); else entrar();
  return function parar() { vivo = false; rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; };
}

window.QPMesa = {
  carregarLibs(base) { return Promise.all([script(base + 'lib/qrcode.js').catch(() => {}), script(base + 'lib/peerjs.min.js').catch(() => {})]); },
  mesa: iniciarMesa, controle: iniciarControle
};
})();
