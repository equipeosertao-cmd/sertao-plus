/* QuiPlus Games: Mini Golf
   O jogo roda na tela grande (computador, tablet, navegador da TV) e o celular, na vertical, vira o controle
   (lendo o QR Code). Até 4 jogadores. 4 cidades do Ceará, cada uma com Fácil, Médio e Difícil de 5 fases.
   Conexão celular -> tela: WebRTC (PeerJS, direto entre os aparelhos), com o Firestore (coleção "jogos") de reserva,
   e BroadcastChannel quando os dois estão no mesmo navegador (testes).
   Este arquivo é carregado sob demanda pelo index.html (window.QPGames). Versão para TVs antigas: minigolf.legacy.js */
(function () {
'use strict';

const W = 1600, H = 900, BR = 11, CUP = 19, VMAX = 1750;
const CORES = [
  { n: 'Vermelho', c: '#ff4d5e' }, { n: 'Azul', c: '#3f8cff' },
  { n: 'Amarelo', c: '#ffd43b' }, { n: 'Verde', c: '#2fd67a' }
];
const NIVEIS = ['Fácil', 'Médio', 'Difícil'];
const PEER_PRE = 'quiplus-golf-';
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/* ---------- utilidades ---------- */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const novoCodigo = () => { let s = ''; for (let i = 0; i < 4; i++) { let c; do { c = LETRAS[Math.floor(Math.random() * LETRAS.length)]; } while (i === 0 && 'QSPMLNTB'.indexOf(c) >= 0); s += c; } return s; }; // Q, S, P, M e L são dos outros jogos (Roda do Saber, Sudoku, Palavra, Memória, Laser Tag, Trenó do Noel)
const carregados = {};
function script(src) {
  if (carregados[src]) return carregados[src];
  return carregados[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error('falha ao carregar ' + src)); }; document.head.appendChild(s); });
}
function css(id, txt) { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = txt; document.head.appendChild(s); }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noPoligono(x, y, p) { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; }
function pontoSeg(px, py, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy; let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0; t = clamp(t, 0, 1); return [x1 + dx * t, y1 + dy * t, t]; }

/* ---------- som (sons simples gerados na hora) ---------- */
let AC = null;
function somIniciar() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function bip(f, d, tipo, vol, f2) {
  if (!AC) return; try {
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
const SOM = {
  tacada: () => { bip(900, 0.06, 'triangle', 0.25, 300); },
  parede: v => bip(220, 0.05, 'square', clamp(v / 4000, 0.02, 0.1)),
  bola: () => bip(1300, 0.05, 'triangle', 0.15),
  buraco: () => { [660, 880, 1320].forEach((f, i) => setTimeout(() => bip(f, 0.18, 'sine', 0.18), i * 90)); },
  agua: () => bip(300, 0.35, 'sawtooth', 0.06, 60),
  turbo: () => bip(200, 0.3, 'sawtooth', 0.08, 900),
  menu: () => bip(700, 0.05, 'sine', 0.1),
  ok: () => { bip(520, 0.08, 'sine', 0.12); setTimeout(() => bip(780, 0.12, 'sine', 0.12), 70); },
  vitoria: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => bip(f, 0.22, 'triangle', 0.16), i * 140)); }
};

/* =====================================================================
   CIDADES E CARTÕES-POSTAIS (desenhados no canvas, em 1600x900)
   ===================================================================== */
const CIDADES = [
  { nome: 'Fortaleza', cor: '#f2c14e', borda: '#e9d3a3', borda2: '#b8935a', bump: '🌴', slide: '⛵', grama: ['#2fae5a', '#29a052'],
    fases: ['Ponte dos Ingleses', 'Dragão do Mar', 'Catedral Metropolitana', 'Jangadas do Mucuripe', 'Theatro José de Alencar'] },
  { nome: 'Sobral', cor: '#62b6ff', borda: '#f1efe8', borda2: '#b9b4a6', bump: '🏛️', slide: '🐎', grama: ['#3aa65b', '#339853'],
    fases: ['Arco de Nossa Senhora de Fátima', 'Museu do Eclipse', 'Theatro São João', 'Rio Acaraú', 'Catedral da Sé'] },
  { nome: 'Quixeramobim', cor: '#e8833a', borda: '#d29a61', borda2: '#8f5a2c', bump: '🌵', slide: '🐐', grama: ['#6ba84a', '#609a42'],
    fases: ['Igreja Matriz de Santo Antônio', 'Casa de Antônio Conselheiro', 'Açude Fogareiro', 'Pedras do Sertão', 'Estação Ferroviária'] },
  { nome: 'Juazeiro do Norte', cor: '#e0533d', borda: '#c9573f', borda2: '#7e2d1f', bump: '👒', slide: '🫏', grama: ['#3d9e57', '#36904f'],
    fases: ['Padre Cícero no Horto', 'Basílica de Nossa Senhora das Dores', 'Romaria', 'Chapada do Araripe', 'Capela do Socorro'] }
];

function grad(x, y0, y1, cores) { const g = x.createLinearGradient(0, y0, 0, y1); cores.forEach((c, i) => g.addColorStop(i / (cores.length - 1), c)); return g; }
function ceu(x, cores, ate) { x.fillStyle = grad(x, 0, ate || 900, cores); x.fillRect(0, 0, 1600, ate || 900); }
function sol(x, cx, cy, r, c, brilho) { if (brilho) { const g = x.createRadialGradient(cx, cy, r * .3, cx, cy, r * 3); g.addColorStop(0, brilho); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - r * 3, cy - r * 3, r * 6, r * 6); } x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
function nuvem(x, cx, cy, s, c) { x.fillStyle = c || 'rgba(255,255,255,.85)'; [[0, 0, 40], [38, -14, 46], [82, 0, 38], [40, 12, 40]].forEach(([a, b, r]) => { x.beginPath(); x.arc(cx + a * s, cy + b * s, r * s, 0, 7); x.fill(); }); }
function mar(x, y, c1, c2) { x.fillStyle = grad(x, y, 900, [c1, c2]); x.fillRect(0, y, 1600, 900 - y); x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; for (let i = 0; i < 14; i++) { const yy = y + 20 + i * i * 2.4, xx = (i * 397) % 1500; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + 60 + i * 6, yy); x.stroke(); } }
function chao(x, y, c1, c2) { x.fillStyle = grad(x, y, 900, [c1, c2]); x.fillRect(0, y, 1600, 900 - y); }
function morros(x, y, amp, c, seed) { const r = rng(seed); x.fillStyle = c; x.beginPath(); x.moveTo(0, 900); x.lineTo(0, y); for (let i = 0; i <= 16; i++) x.lineTo(i * 100, y - r() * amp); x.lineTo(1600, 900); x.fill(); }
function coqueiro(x, px, py, s) {
  x.strokeStyle = '#6b4a2b'; x.lineWidth = 12 * s; x.lineCap = 'round'; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 30 * s, py - 120 * s, px + 10 * s, py - 230 * s); x.stroke();
  const tx = px + 10 * s, ty = py - 230 * s; x.strokeStyle = '#1f7a3a'; x.lineWidth = 9 * s;
  for (let i = 0; i < 7; i++) { const a = -Math.PI + i * Math.PI / 6; x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo(tx + Math.cos(a) * 70 * s, ty + Math.sin(a) * 50 * s - 30 * s, tx + Math.cos(a) * 120 * s, ty + Math.sin(a) * 40 * s + 40 * s); x.stroke(); }
}
function mandacaru(x, px, py, s, c) {
  x.fillStyle = c || '#2f6b3a'; const r = (a, b, w, h) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, w / 2) : x.rect(a, b, w, h); x.fill(); };
  r(px - 14 * s, py - 200 * s, 28 * s, 200 * s); r(px - 58 * s, py - 140 * s, 22 * s, 80 * s); r(px - 58 * s, py - 80 * s, 50 * s, 20 * s); r(px + 36 * s, py - 170 * s, 22 * s, 90 * s); r(px + 8 * s, py - 100 * s, 50 * s, 20 * s);
}
function janelas(x, x0, y0, n, dx, w, h, c) { x.fillStyle = c; for (let i = 0; i < n; i++) { x.beginPath(); x.moveTo(x0 + i * dx, y0 + h); x.lineTo(x0 + i * dx, y0 + w / 2); x.arc(x0 + i * dx + w / 2, y0 + w / 2, w / 2, Math.PI, 0); x.lineTo(x0 + i * dx + w, y0 + h); x.fill(); } }
function igreja(x, cx, base, larg, alt, cor, det, torres, torreAlt) {
  x.fillStyle = cor; x.fillRect(cx - larg / 2, base - alt, larg, alt);
  x.beginPath(); x.moveTo(cx - larg / 2 - 10, base - alt); x.lineTo(cx, base - alt - larg * 0.32); x.lineTo(cx + larg / 2 + 10, base - alt); x.fill();
  const tw = larg * 0.26;
  (torres === 1 ? [cx] : [cx - larg / 2 - tw / 2 + tw, cx + larg / 2 - tw]).forEach(tx => {
    const bx = torres === 1 ? tx - tw / 2 : tx - tw / 2; x.fillStyle = cor; x.fillRect(bx, base - alt - torreAlt, tw, torreAlt + alt);
    x.beginPath(); x.moveTo(bx - 6, base - alt - torreAlt); x.lineTo(bx + tw / 2, base - alt - torreAlt - tw * 1.1); x.lineTo(bx + tw + 6, base - alt - torreAlt); x.fill();
    x.fillStyle = det; janelas(x, bx + tw * 0.3, base - alt - torreAlt + 20, 1, 0, tw * 0.4, tw * 0.7, det);
    x.fillRect(bx - 4, base - alt - torreAlt, tw + 8, 8);
    x.strokeStyle = det; x.lineWidth = 4; x.beginPath(); const cy = base - alt - torreAlt - tw * 1.1; x.moveTo(bx + tw / 2, cy); x.lineTo(bx + tw / 2, cy - 30); x.moveTo(bx + tw / 2 - 11, cy - 20); x.lineTo(bx + tw / 2 + 11, cy - 20); x.stroke();
  });
  x.fillStyle = det; janelas(x, cx - 28, base - 110, 1, 0, 56, 110, det); janelas(x, cx - larg / 2 + 30, base - alt + 40, 2, larg - 90, 30, 60, det);
  x.beginPath(); x.arc(cx, base - alt - 10, 22, 0, 7); x.fill(); x.fillRect(cx - larg / 2 - 10, base - alt - 4, larg + 20, 8);
}
function gente(x, px, py, s, cor, chapeu) {
  x.fillStyle = cor; x.beginPath(); x.moveTo(px - 14 * s, py); x.lineTo(px - 10 * s, py - 50 * s); x.lineTo(px + 10 * s, py - 50 * s); x.lineTo(px + 14 * s, py); x.fill();
  x.fillStyle = '#8a5a3c'; x.beginPath(); x.arc(px, py - 60 * s, 10 * s, 0, 7); x.fill();
  if (chapeu) { x.fillStyle = chapeu; x.beginPath(); x.ellipse(px, py - 66 * s, 22 * s, 6 * s, 0, 0, 7); x.fill(); x.beginPath(); x.arc(px, py - 68 * s, 10 * s, Math.PI, 0); x.fill(); }
}
function jangada(x, px, py, s, vela) {
  x.fillStyle = '#7a4b25'; x.beginPath(); x.moveTo(px - 60 * s, py); x.lineTo(px + 60 * s, py); x.lineTo(px + 45 * s, py + 14 * s); x.lineTo(px - 50 * s, py + 14 * s); x.fill();
  x.strokeStyle = '#5a3a1e'; x.lineWidth = 4 * s; x.beginPath(); x.moveTo(px - 5 * s, py); x.lineTo(px - 5 * s, py - 150 * s); x.stroke();
  x.fillStyle = vela; x.beginPath(); x.moveTo(px - 2 * s, py - 150 * s); x.quadraticCurveTo(px + 70 * s, py - 90 * s, px + 60 * s, py - 10 * s); x.lineTo(px - 2 * s, py - 10 * s); x.fill();
}
function trem(x, px, py, s) {
  x.fillStyle = '#2b2b2b'; x.fillRect(px, py - 70 * s, 160 * s, 60 * s); x.fillStyle = '#b3261e'; x.fillRect(px + 110 * s, py - 120 * s, 60 * s, 110 * s); x.fillStyle = '#2b2b2b'; x.fillRect(px + 20 * s, py - 110 * s, 26 * s, 40 * s);
  x.fillStyle = '#111'; [30, 80, 140].forEach(a => { x.beginPath(); x.arc(px + a * s, py - 6 * s, 18 * s, 0, 7); x.fill(); });
  x.fillStyle = 'rgba(230,230,230,.7)'; [0, 1, 2].forEach(i => { x.beginPath(); x.arc(px + 33 * s - i * 30 * s, py - 130 * s - i * 26 * s, (16 + i * 8) * s, 0, 7); x.fill(); });
  x.fillStyle = '#6d4c3a'; x.fillRect(px + 180 * s, py - 64 * s, 170 * s, 54 * s); x.fillStyle = '#111'; [210, 320].forEach(a => { x.beginPath(); x.arc(px + a * s, py - 6 * s, 16 * s, 0, 7); x.fill(); });
}

const CENAS = [
  [ // Fortaleza
    x => { // Ponte dos Ingleses ao pôr do sol
      ceu(x, ['#2a1a5e', '#c2457a', '#ff9e4f', '#ffd27a'], 560); sol(x, 1150, 520, 70, '#ffe08a', 'rgba(255,200,120,.6)'); nuvem(x, 220, 160, 1.1, 'rgba(255,190,170,.5)'); nuvem(x, 1250, 120, .8, 'rgba(255,190,170,.4)');
      mar(x, 560, '#e98b6a', '#2a3f7a'); x.fillStyle = 'rgba(255,224,140,.35)'; x.fillRect(1080, 560, 140, 340);
      chao(x, 760, '#e9c98f', '#d9b071'); x.fillStyle = '#3b2a2a';
      x.fillRect(0, 600, 1100, 18); for (let i = 0; i < 22; i++) x.fillRect(20 + i * 50, 618, 10, 160 - i * 2);
      x.fillRect(980, 540, 220, 14); x.beginPath(); x.moveTo(970, 540); x.lineTo(1090, 480); x.lineTo(1210, 540); x.fill(); for (let i = 0; i < 5; i++) x.fillRect(990 + i * 50, 554, 8, 60);
      x.strokeStyle = '#3b2a2a'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 590); x.lineTo(1100, 590); x.stroke(); coqueiro(x, 120, 840, .9); coqueiro(x, 1500, 860, 1);
    },
    x => { // Dragão do Mar
      ceu(x, ['#0d1240', '#2c2a7a', '#6a4aa8'], 700); for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect((i * 263) % 1600, (i * 97) % 420, 3, 3); }
      chao(x, 700, '#3a3550', '#1f1b30');
      x.fillStyle = '#e8e4f0'; x.fillRect(200, 470, 760, 230); x.fillStyle = '#c94f4f'; x.fillRect(200, 440, 760, 30);
      janelas(x, 240, 520, 9, 80, 46, 120, '#ffcf5c');
      x.fillStyle = '#d0d0de'; x.beginPath(); x.arc(1180, 700, 170, Math.PI, 0); x.fill(); x.strokeStyle = '#9a98b5'; x.lineWidth = 5; for (let i = 1; i < 5; i++) { x.beginPath(); x.arc(1180, 700, 170 - i * 34, Math.PI, 0); x.stroke(); }
      x.strokeStyle = '#e05a3a'; x.lineWidth = 16; x.beginPath(); x.moveTo(600, 700); x.quadraticCurveTo(900, 300, 1240, 520); x.stroke();
      x.strokeStyle = '#ffcf5c'; x.lineWidth = 3; x.beginPath(); x.moveTo(600, 690); x.quadraticCurveTo(900, 290, 1240, 510); x.stroke();
      ['#ff5ea8', '#5ee1ff', '#ffe45e'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(260 + i * 420, 140 + i * 30, 6, 0, 7); x.fill(); });
    },
    x => { // Catedral Metropolitana
      ceu(x, ['#3d8fd8', '#a9d6ff'], 760); nuvem(x, 150, 180, 1.2); nuvem(x, 1250, 140, 1);
      chao(x, 760, '#9a8f80', '#6f665a'); const c = '#8d8d96', d = '#4b4b56';
      x.fillStyle = c; x.fillRect(560, 400, 480, 360); x.beginPath(); x.moveTo(540, 400); x.lineTo(800, 250); x.lineTo(1060, 400); x.fill();
      [600, 1000].forEach(tx => { x.fillStyle = c; x.fillRect(tx - 55, 240, 110, 520); x.beginPath(); x.moveTo(tx - 60, 240); x.lineTo(tx, 40); x.lineTo(tx + 60, 240); x.fill(); x.fillStyle = d; janelas(x, tx - 20, 290, 1, 0, 40, 110, d); janelas(x, tx - 20, 470, 1, 0, 40, 90, d); });
      x.fillStyle = d; x.beginPath(); x.arc(800, 420, 52, 0, 7); x.fill(); x.fillStyle = '#c74a7a'; for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(800 + Math.cos(i * .785) * 30, 420 + Math.sin(i * .785) * 30, 10, 0, 7); x.fill(); }
      janelas(x, 755, 600, 1, 0, 90, 160, d); coqueiro(x, 250, 800, 1); coqueiro(x, 1350, 800, 1.1);
    },
    x => { // Jangadas do Mucuripe
      ceu(x, ['#58b7ff', '#cdeeff'], 520); sol(x, 260, 160, 60, '#fff3b0', 'rgba(255,240,170,.5)'); nuvem(x, 900, 120, 1);
      mar(x, 520, '#3fb3d6', '#106f9a'); x.fillStyle = '#f0d9a0'; x.beginPath(); x.moveTo(0, 760); x.quadraticCurveTo(800, 690, 1600, 760); x.lineTo(1600, 900); x.lineTo(0, 900); x.fill();
      jangada(x, 380, 600, 1, '#ff6b4a'); jangada(x, 760, 560, .7, '#ffe45e'); jangada(x, 1050, 640, .9, '#ffffff');
      x.fillStyle = '#f5f5f5'; x.beginPath(); x.moveTo(1380, 520); x.lineTo(1420, 260); x.lineTo(1470, 260); x.lineTo(1510, 520); x.fill(); x.fillStyle = '#d6323a'; x.fillRect(1395, 340, 100, 34); x.fillRect(1385, 440, 120, 34); x.fillStyle = '#333'; x.fillRect(1410, 220, 70, 40); x.fillStyle = '#ffe45e'; x.fillRect(1420, 228, 50, 26);
      coqueiro(x, 120, 860, .8);
    },
    x => { // Theatro José de Alencar
      ceu(x, ['#ff9b6a', '#ffd9a0'], 760); nuvem(x, 1200, 150, 1, 'rgba(255,255,255,.6)');
      chao(x, 760, '#5c8a4a', '#3d6a32'); x.fillStyle = '#f2e6b8'; x.fillRect(360, 360, 880, 400);
      x.strokeStyle = '#2f7a4f'; x.lineWidth = 10; for (let i = 0; i < 4; i++) { const cx = 470 + i * 220; x.beginPath(); x.arc(cx, 520, 95, Math.PI, 0); x.stroke(); x.beginPath(); x.moveTo(cx - 95, 520); x.lineTo(cx - 95, 760); x.moveTo(cx + 95, 520); x.lineTo(cx + 95, 760); x.stroke(); for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(cx, 520); x.lineTo(cx + Math.cos(Math.PI + k * .785) * 95, 520 + Math.sin(Math.PI + k * .785) * 95); x.stroke(); } }
      x.fillStyle = '#e8b04a'; x.fillRect(340, 330, 920, 40); x.beginPath(); x.moveTo(620, 330); x.lineTo(800, 250); x.lineTo(980, 330); x.fill(); x.fillStyle = '#2f7a4f'; x.font = 'bold 26px Georgia'; x.textAlign = 'center'; x.fillText('THEATRO', 800, 362);
      coqueiro(x, 200, 820, 1.1); coqueiro(x, 1420, 820, 1);
    }
  ],
  [ // Sobral
    x => { // Arco de Nossa Senhora de Fátima
      ceu(x, ['#2e86de', '#9fd2ff'], 740); nuvem(x, 260, 160, 1); nuvem(x, 1240, 210, .8); chao(x, 740, '#555b66', '#363a42');
      x.fillStyle = '#f7f7f2'; x.fillRect(520, 300, 560, 440); x.fillStyle = '#9fd2ff'; x.beginPath(); x.moveTo(660, 740); x.lineTo(660, 520); x.arc(800, 520, 140, Math.PI, 0); x.lineTo(940, 740); x.fill();
      x.fillStyle = '#e4e1d6'; x.fillRect(500, 280, 600, 40); x.fillRect(560, 240, 480, 40); x.fillStyle = '#f7f7f2'; x.fillRect(770, 140, 60, 100); x.beginPath(); x.arc(800, 130, 22, 0, 7); x.fill();
      x.strokeStyle = '#ffd84a'; x.lineWidth = 6; x.beginPath(); x.moveTo(500, 740); x.lineTo(160, 900); x.moveTo(1100, 740); x.lineTo(1440, 900); x.stroke(); coqueiro(x, 260, 760, .9); coqueiro(x, 1340, 760, .9);
    },
    x => { // Museu do Eclipse (1919)
      ceu(x, ['#050817', '#141d44', '#3a3f7a'], 720); for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect((i * 331) % 1600, (i * 113) % 600, 2.5, 2.5); }
      const g = x.createRadialGradient(1180, 220, 60, 1180, 220, 200); g.addColorStop(0, 'rgba(255,250,220,.95)'); g.addColorStop(.4, 'rgba(255,220,150,.35)'); g.addColorStop(1, 'rgba(255,220,150,0)'); x.fillStyle = g; x.fillRect(980, 20, 400, 400); x.fillStyle = '#050817'; x.beginPath(); x.arc(1180, 220, 70, 0, 7); x.fill();
      chao(x, 720, '#3b3554', '#221d33'); x.fillStyle = '#d8d4e6'; x.beginPath(); x.ellipse(600, 720, 300, 70, 0, Math.PI, 0); x.fill(); x.fillRect(320, 560, 560, 160); x.fillStyle = '#b9b3d4'; x.beginPath(); x.arc(600, 560, 160, Math.PI, 0); x.fill();
      x.fillStyle = '#ffcf5c'; for (let i = 0; i < 7; i++) x.fillRect(350 + i * 76, 610, 40, 60);
      x.save(); x.translate(1000, 700); x.rotate(-.6); x.fillStyle = '#9a9ab0'; x.fillRect(0, -18, 220, 36); x.fillStyle = '#6a6a80'; x.fillRect(200, -24, 40, 48); x.restore(); x.fillStyle = '#6a6a80'; x.fillRect(990, 690, 20, 40);
    },
    x => { // Theatro São João
      ceu(x, ['#ffb36a', '#ffe0b0'], 760); nuvem(x, 200, 150, .9, 'rgba(255,255,255,.6)'); chao(x, 760, '#8f8a80', '#6a655c');
      x.fillStyle = '#f2a7a0'; x.fillRect(420, 380, 760, 380); x.fillStyle = '#fbeee6'; for (let i = 0; i < 6; i++) x.fillRect(470 + i * 130, 420, 34, 340);
      x.beginPath(); x.moveTo(400, 380); x.lineTo(800, 220); x.lineTo(1200, 380); x.fill(); x.fillStyle = '#f2a7a0'; x.beginPath(); x.moveTo(470, 368); x.lineTo(800, 240); x.lineTo(1130, 368); x.fill();
      x.fillStyle = '#7a3e3a'; janelas(x, 524, 600, 5, 130, 50, 160, '#7a3e3a'); x.fillStyle = '#fbeee6'; x.fillRect(400, 370, 800, 16); x.fillRect(400, 740, 800, 20);
    },
    x => { // Rio Acaraú
      ceu(x, ['#1d2b6b', '#d46a6a', '#ffc27a'], 560); sol(x, 420, 520, 80, '#ffd27a', 'rgba(255,190,110,.5)');
      x.fillStyle = '#3a2f4a'; [[700, 140], [780, 220], [880, 170], [960, 260], [1060, 190], [1160, 120], [1260, 230], [1360, 160]].forEach(([a, h]) => x.fillRect(a, 560 - h, 80, h)); x.fillRect(1180, 330, 20, 120);
      mar(x, 560, '#d4806a', '#2d3f6a'); x.fillStyle = '#4a3b55'; x.fillRect(0, 600, 1600, 22); for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * 220, 622); x.quadraticCurveTo(i * 220 + 110, 720, i * 220 + 220, 622); x.lineTo(i * 220 + 220, 640); x.quadraticCurveTo(i * 220 + 110, 740, i * 220, 640); x.fill(); }
      chao(x, 800, '#4f7a3a', '#2e4f24'); coqueiro(x, 140, 880, .9);
    },
    x => { // Catedral da Sé
      ceu(x, ['#3d9be9', '#b7e0ff'], 760); nuvem(x, 1150, 130, 1.1); chao(x, 760, '#c9bfa8', '#a39883'); igreja(x, 800, 760, 420, 300, '#f6f1e0', '#d9a441', 2, 160);
      coqueiro(x, 300, 800, 1); coqueiro(x, 1320, 800, 1);
    }
  ],
  [ // Quixeramobim
    x => { // Igreja Matriz de Santo Antônio
      ceu(x, ['#4aa3ff', '#cde9ff'], 760); sol(x, 1350, 150, 55, '#fff1a8', 'rgba(255,240,170,.5)'); chao(x, 760, '#d9b47a', '#b98d55'); igreja(x, 800, 760, 360, 300, '#f2d48a', '#6a4a2a', 1, 220);
      [260, 1340].forEach(a => { x.fillStyle = '#2f6b3a'; x.beginPath(); x.arc(a, 640, 90, 0, 7); x.fill(); x.fillStyle = '#5a3c22'; x.fillRect(a - 10, 660, 20, 100); });
    },
    x => { // Casa de Antônio Conselheiro
      ceu(x, ['#ffb15a', '#ffe7b8'], 720); sol(x, 300, 180, 70, '#fff0a0', 'rgba(255,230,150,.5)'); chao(x, 720, '#a57d58', '#7d5a3c');
      for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#8e6b4a' : '#9b7755'; x.fillRect((i % 10) * 160, 740 + Math.floor(i / 10) * 40, 150, 34); }
      x.fillStyle = '#ffffff'; x.fillRect(360, 400, 880, 320); x.fillStyle = '#2f6fbf'; x.fillRect(360, 690, 880, 30); x.fillStyle = '#c0582f'; x.beginPath(); x.moveTo(330, 400); x.lineTo(1270, 400); x.lineTo(1200, 330); x.lineTo(400, 330); x.fill();
      x.fillStyle = '#2f6fbf'; [420, 600, 780, 960, 1140].forEach((a, i) => x.fillRect(a, i === 2 ? 520 : 470, 70, i === 2 ? 200 : 120)); x.fillStyle = '#1f3f6f'; x.font = 'bold 26px Georgia'; x.textAlign = 'center'; x.fillText('1830', 800, 450);
      mandacaru(x, 160, 740, .9);
    },
    x => { // Açude Fogareiro
      ceu(x, ['#2f8be0', '#a6d8ff'], 560); nuvem(x, 300, 140, 1); nuvem(x, 1100, 190, .7); morros(x, 520, 120, '#8a7a5a', 3); morros(x, 560, 60, '#6f8a4a', 7);
      mar(x, 560, '#3a8ec9', '#1e5c8a'); x.fillStyle = '#c9c2b0'; x.beginPath(); x.moveTo(1000, 560); x.lineTo(1600, 520); x.lineTo(1600, 640); x.lineTo(1000, 610); x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(1000, 600, 600, 6);
      chao(x, 790, '#c8a66b', '#a3824d'); mandacaru(x, 200, 820, .8); mandacaru(x, 1420, 840, .7);
    },
    x => { // Pedras do Sertão (monólitos)
      ceu(x, ['#ff9f43', '#ffd8a0', '#fff2d6'], 700); sol(x, 1250, 250, 80, '#fff3c4', 'rgba(255,230,160,.5)');
      x.fillStyle = '#9a8b7a'; [[300, 700, 230, 330], [720, 700, 170, 420], [1100, 700, 260, 260]].forEach(([cx, b, r, h]) => { x.beginPath(); x.moveTo(cx - r, b); x.quadraticCurveTo(cx - r, b - h * 1.25, cx, b - h); x.quadraticCurveTo(cx + r, b - h * 1.25, cx + r, b); x.fill(); });
      x.fillStyle = 'rgba(0,0,0,.12)'; x.beginPath(); x.moveTo(720, 700); x.quadraticCurveTo(890, 230, 890, 700); x.fill();
      chao(x, 700, '#b98a55', '#8a6238'); mandacaru(x, 520, 760, 1); mandacaru(x, 1380, 780, .8);
      x.fillStyle = '#f1f1f1'; x.beginPath(); x.ellipse(960, 780, 46, 26, 0, 0, 7); x.fill(); x.fillRect(925, 795, 8, 34); x.fillRect(985, 795, 8, 34); x.beginPath(); x.arc(1010, 760, 16, 0, 7); x.fill(); x.fillStyle = '#5a4a3a'; x.fillRect(1004, 736, 4, 14); x.fillRect(1016, 736, 4, 14);
    },
    x => { // Estação Ferroviária
      ceu(x, ['#5aa9f0', '#d5ecff'], 700); nuvem(x, 1250, 160, 1); chao(x, 700, '#b99b72', '#937650');
      x.fillStyle = '#f0c95a'; x.fillRect(300, 420, 700, 260); x.fillStyle = '#9a3d2a'; x.beginPath(); x.moveTo(260, 420); x.lineTo(1040, 420); x.lineTo(980, 350); x.lineTo(320, 350); x.fill();
      x.fillStyle = '#6a3b26'; janelas(x, 350, 500, 6, 110, 56, 140, '#6a3b26'); x.fillStyle = '#fff'; x.fillRect(560, 380, 180, 34); x.fillStyle = '#333'; x.font = 'bold 22px Georgia'; x.textAlign = 'center'; x.fillText('ESTAÇÃO', 650, 405);
      x.fillStyle = '#555'; x.fillRect(0, 760, 1600, 10); x.fillRect(0, 800, 1600, 10); for (let i = 0; i < 40; i++) x.fillRect(i * 42, 752, 12, 66); trem(x, 1050, 790, 1);
    }
  ],
  [ // Juazeiro do Norte
    x => { // Padre Cícero no Horto
      ceu(x, ['#3f8fe0', '#bfe3ff'], 700); nuvem(x, 260, 200, 1.1); nuvem(x, 1250, 130, .9);
      x.fillStyle = '#5f8a3f'; x.beginPath(); x.moveTo(0, 900); x.quadraticCurveTo(800, 420, 1600, 900); x.fill(); x.fillStyle = '#4c7533'; x.beginPath(); x.moveTo(300, 900); x.quadraticCurveTo(800, 560, 1300, 900); x.fill();
      x.fillStyle = '#f7f7f7'; x.fillRect(760, 540, 80, 40); x.beginPath(); x.moveTo(740, 540); x.lineTo(770, 260); x.lineTo(830, 260); x.lineTo(860, 540); x.fill();
      x.beginPath(); x.arc(800, 235, 26, 0, 7); x.fill(); x.fillStyle = '#ededed'; x.beginPath(); x.ellipse(800, 215, 56, 12, 0, 0, 7); x.fill(); x.beginPath(); x.arc(800, 210, 26, Math.PI, 0); x.fill();
      x.strokeStyle = '#efefef'; x.lineWidth = 9; x.beginPath(); x.moveTo(860, 300); x.lineTo(880, 560); x.stroke(); x.fillStyle = '#f7f7f7'; x.beginPath(); x.moveTo(830, 290); x.lineTo(870, 330); x.lineTo(860, 345); x.lineTo(825, 320); x.fill();
    },
    x => { // Basílica de Nossa Senhora das Dores
      ceu(x, ['#2f86de', '#b4dcff'], 760); nuvem(x, 1180, 150, 1); chao(x, 760, '#d6c7a6', '#b3a17c'); igreja(x, 800, 760, 440, 300, '#fafafa', '#2f5fb3', 2, 180);
      for (let i = 0; i < 10; i++) gente(x, 120 + i * 150 + (i > 4 ? 120 : 0), 860, .9, ['#2f5fb3', '#e0533d', '#ffffff', '#3a9a5a'][i % 4], '#e7c46a');
    },
    x => { // Romaria
      ceu(x, ['#ffb04a', '#ffe3a8'], 720); chao(x, 720, '#c9a06a', '#a37b48');
      for (let i = 0; i < 16; i++) { x.strokeStyle = '#555'; x.lineWidth = 2; x.beginPath(); x.moveTo(i * 110, 120 + (i % 2) * 20); x.lineTo(i * 110 + 110, 120 + ((i + 1) % 2) * 20); x.stroke(); x.fillStyle = ['#e0533d', '#2f86de', '#ffd84a', '#3aa35a'][i % 4]; x.beginPath(); x.moveTo(i * 110 + 30, 125 + (i % 2) * 12); x.lineTo(i * 110 + 80, 125 + (i % 2) * 12); x.lineTo(i * 110 + 55, 175); x.fill(); }
      igreja(x, 1250, 720, 260, 200, '#fafafa', '#2f5fb3', 2, 120);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) gente(x, 60 + i * 110 + r * 40, 780 + r * 50, 1 + r * .15, ['#ffffff', '#2f5fb3', '#e0533d', '#6a4a8a', '#3aa35a'][(i + r) % 5], '#e7c46a');
    },
    x => { // Chapada do Araripe
      ceu(x, ['#ff8a5c', '#ffc48a', '#fff0c8'], 620); sol(x, 1200, 470, 70, '#fff0b0', 'rgba(255,220,150,.6)');
      x.fillStyle = '#5e7f4c'; x.beginPath(); x.moveTo(0, 620); x.lineTo(0, 420); x.lineTo(300, 400); x.lineTo(1300, 400); x.lineTo(1600, 430); x.lineTo(1600, 620); x.fill(); x.fillStyle = '#4b6a3b'; x.fillRect(0, 400, 1600, 20);
      chao(x, 620, '#7aa05a', '#4f7a38'); for (let i = 0; i < 14; i++) { x.fillStyle = '#2f5a2a'; x.beginPath(); x.arc(60 + i * 115, 650 + (i % 3) * 20, 36, 0, 7); x.fill(); }
      x.fillStyle = '#fff'; x.fillRect(200, 760, 160, 80); x.fillStyle = '#c0582f'; x.beginPath(); x.moveTo(190, 760); x.lineTo(280, 710); x.lineTo(370, 760); x.fill();
    },
    x => { // Capela do Socorro
      ceu(x, ['#4ba0f0', '#d0ecff'], 760); nuvem(x, 300, 170, 1); chao(x, 760, '#d9c9a5', '#b9a67e'); igreja(x, 800, 760, 300, 260, '#ffffff', '#3a7ad0', 1, 170);
      coqueiro(x, 330, 820, 1.1); coqueiro(x, 1300, 820, 1);
      for (let i = 0; i < 6; i++) gente(x, 480 + i * 110 + (i > 2 ? 160 : 0), 850, .8, ['#ffffff', '#3a7ad0', '#111'][i % 3], '#e7c46a');
    }
  ]
];

const cacheCartao = {};
function cartao(ci, fi) {
  const k = ci + '-' + fi; if (cacheCartao[k]) return cacheCartao[k];
  const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const x = c.getContext('2d');
  try { CENAS[ci][fi](x); } catch (e) { console.warn('cartão', e); ceu(x, ['#333', '#666']); }
  return cacheCartao[k] = c;
}
/* moldura de cartão-postal (borda branca, selo, carimbo e "Lembranças de ...") */
function desenharPostal(x, ci, fi, px, py, w, h, comTexto) {
  const s = w / 1600, cid = CIDADES[ci];
  x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 30 * s; x.shadowOffsetY = 12 * s; x.fillStyle = '#fbf7ee'; x.fillRect(px, py, w, h); x.restore();
  const m = 26 * s; x.drawImage(cartao(ci, fi), px + m, py + m, w - 2 * m, h - 2 * m);
  if (!comTexto) return;
  const sx = px + w - m - 150 * s, sy = py + m + 24 * s;
  x.fillStyle = '#fff'; x.fillRect(sx, sy, 118 * s, 140 * s); x.fillStyle = cid.cor; x.fillRect(sx + 9 * s, sy + 9 * s, 100 * s, 122 * s);
  x.fillStyle = '#fff'; x.font = `800 ${58 * s}px Poppins, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(cid.nome[0], sx + 59 * s, sy + 60 * s);
  x.font = `700 ${15 * s}px Poppins, Arial`; x.fillText('CEARÁ', sx + 59 * s, sy + 112 * s);
  x.strokeStyle = 'rgba(40,40,60,.55)'; x.lineWidth = 3 * s; x.beginPath(); x.arc(sx - 10 * s, sy + 100 * s, 54 * s, 0, 7); x.stroke();
  for (let i = 0; i < 4; i++) { x.beginPath(); for (let k = 0; k <= 20; k++) { const xx = sx - 70 * s + k * 9 * s, yy = sy + 60 * s + i * 22 * s + Math.sin(k * .9) * 5 * s; k ? x.lineTo(xx, yy) : x.moveTo(xx, yy); } x.stroke(); }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 12 * s;
  x.fillStyle = '#fff'; x.font = `italic 700 ${44 * s}px Georgia, serif`; x.fillText('Lembranças de', px + m + 40 * s, py + h - m - 120 * s);
  x.fillStyle = cid.cor; x.font = `800 ${96 * s}px Poppins, Arial`; x.fillText(cid.nome.toUpperCase(), px + m + 36 * s, py + h - m - 34 * s);
  x.restore();
}

/* =====================================================================
   MAPAS: 5 fases por nível. O desenho do campo muda por nível; cada cidade espelha o mapa
   e ganha os obstáculos dela (coqueiro, cacto, bode, jangada...).
   ===================================================================== */
const R = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
const MAPAS = [
  [ // Fácil
    { par: 2, poly: R(150, 330, 1450, 570), tee: [260, 450], cup: [1330, 450] },
    { par: 3, poly: [[150, 520], [850, 520], [850, 150], [1050, 150], [1050, 740], [150, 740]], tee: [260, 630], cup: [950, 250] },
    { par: 2, poly: R(200, 250, 1400, 650), bump: [[700, 370, 42], [920, 530, 42]], tee: [300, 450], cup: [1300, 450] },
    { par: 3, poly: R(150, 200, 1450, 700), blocks: [R(770, 200, 830, 540)], sand: [R(1040, 570, 1300, 700)], tee: [300, 330], cup: [1300, 330] },
    { par: 3, poly: R(150, 150, 1450, 750), blocks: [R(150, 420, 1150, 480)], bump: [[1300, 450, 40]], tee: [260, 290], cup: [270, 615] }
  ],
  [ // Médio
    { par: 3, poly: R(150, 220, 1450, 680), bars: [[800, 450, 300, 1.3]], sand: [R(1150, 580, 1450, 680)], tee: [260, 450], cup: [1340, 450] },
    { par: 4, poly: R(150, 150, 1450, 750), blocks: [R(500, 150, 560, 560), R(1000, 340, 1060, 750)], bump: [[780, 300, 36], [780, 600, 36]], tee: [280, 650], cup: [1320, 250] },
    { par: 3, poly: R(150, 230, 1450, 670), water: [R(560, 330, 1040, 570)], slides: [{ a: [620, 280], b: [980, 280], w: 60, h: 48, t: 2.6 }, { a: [980, 620], b: [620, 620], w: 60, h: 48, t: 2.2 }], tee: [260, 450], cup: [1340, 450] },
    { par: 3, poly: [[150, 150], [370, 150], [370, 560], [1450, 560], [1450, 770], [150, 770]], slides: [{ a: [820, 595], b: [820, 735], w: 60, h: 60, t: 2.0 }], bump: [[260, 665, 34]], sand: [R(1100, 560, 1250, 640)], tee: [260, 250], cup: [1350, 665] },
    { par: 3, poly: [[150, 450], [480, 150], [1300, 150], [1450, 450], [1300, 750], [480, 750]], bump: [[800, 450, 110]], boost: [[800, 225, 150, 60, 0], [800, 675, 150, 60, 0]], tee: [260, 450], cup: [1350, 450] }
  ],
  [ // Difícil
    { par: 4, poly: R(150, 120, 1450, 800), blocks: [R(420, 120, 470, 620), R(780, 300, 830, 800), R(1140, 120, 1190, 620)], bars: [[625, 300, 150, 1.6]], sand: [R(830, 120, 1140, 230)], tee: [280, 700], cup: [1320, 700] },
    { par: 3, poly: R(150, 200, 1450, 700), water: [R(430, 200, 1170, 395), R(430, 505, 1170, 700)], bars: [[620, 450, 100, 2.0], [980, 450, 100, -2.0]], tee: [260, 450], cup: [1340, 450] },
    { par: 4, poly: R(150, 120, 1450, 800), blocks: [R(330, 260, 1290, 300), R(1250, 260, 1290, 660), R(480, 620, 1290, 660), R(480, 420, 520, 660), R(480, 420, 1100, 460)], boost: [[1370, 450, 60, 140, Math.PI / 2]], tee: [240, 700], cup: [700, 540] },
    { par: 3, poly: R(150, 250, 1450, 650), slides: [{ a: [500, 310], b: [500, 590], w: 50, h: 110, t: 2.4 }, { a: [800, 590], b: [800, 310], w: 50, h: 110, t: 2.0 }, { a: [1100, 310], b: [1100, 590], w: 50, h: 110, t: 1.7 }], sand: [R(1250, 250, 1450, 330), R(1250, 570, 1450, 650)], tee: [260, 450], cup: [1350, 450] },
    { par: 4, poly: R(150, 150, 1450, 750), bump: [[450, 300, 34], [450, 600, 34], [650, 450, 34], [850, 300, 34], [850, 600, 34], [1050, 450, 34]], water: [R(1150, 150, 1450, 330)], bars: [[1250, 610, 160, 1.8]], tee: [260, 450], cup: [1360, 430] }
  ]
];

function montarMapa(ci, ni, fi) {
  const t = MAPAS[ni][fi], mx = ci === 1 || ci === 3, my = ci === 2 || ci === 3, inv = mx !== my;
  const P = p => [mx ? W - p[0] : p[0], my ? 940 - p[1] : p[1]];
  const PL = pl => pl.map(P);
  const segs = [];
  const addPoly = pl => { for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; segs.push([a[0], a[1], b[0], b[1]]); } };
  const poly = PL(t.poly); addPoly(poly);
  const blocks = (t.blocks || []).map(PL); blocks.forEach(addPoly);
  return {
    par: t.par, poly, blocks, segs, tee: P(t.tee), cup: P(t.cup),
    bump: (t.bump || []).map(b => { const p = P(b); return [p[0], p[1], b[2]]; }),
    sand: (t.sand || []).map(PL), water: (t.water || []).map(PL),
    boost: (t.boost || []).map(b => { const p = P(b); let a = b[4]; if (mx) a = Math.PI - a; if (my) a = -a; return { x: p[0], y: p[1], w: b[2], h: b[3], a }; }),
    bars: (t.bars || []).map(b => { const p = P(b); return { cx: p[0], cy: p[1], len: b[2], w: inv ? -b[3] : b[3], th: 0 }; }),
    slides: (t.slides || []).map(s => ({ a: P(s.a), b: P(s.b), w: s.w, h: s.h, t: s.t, x: 0, y: 0, vx: 0, vy: 0 }))
  };
}

/* =====================================================================
   CONEXÃO
   ===================================================================== */
function redeTela(codigo, fb, aoReceber) {
  const ultimo = {}, p2p = new Map(), viaFs = new Set(); let bc = null, peer = null, unsub = null, parado = false, fsT = 0, fsPend = null, fsTimer = null;
  const receber = (m, envio) => { if (!m || !m.pid || typeof m.s !== 'number') return; if (envio) p2p.set(m.pid, envio); if (m.s <= (ultimo[m.pid] || 0)) return; ultimo[m.pid] = m.s; aoReceber(m); };
  try { bc = new BroadcastChannel('qp-golf-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'tela') receber(m, d => bc.postMessage(d)); }; } catch (e) {}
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
    fs.setDoc(fs.doc(f.db, 'jogos', codigo), { jogo: 'minigolf', criado: Date.now(), st: '' }).catch(e => console.warn('jogos', e.code || e));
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
  try { bc = new BroadcastChannel('qp-golf-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'ctl' && m.st) chegou(m.st); }; } catch (e) {}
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
   VISUAL 3D (three.js): o campo vira uma "ilha" de brinquedo flutuando na frente do cartão-postal,
   com paredes em volume, bolas que rolam, sombras e obstáculos da cidade. A física continua em 2D (x, y);
   no 3D, x = x, y vira z e a altura é o eixo y.
   ===================================================================== */
function criar3D(canvas) {
  const T = window.THREE; if (!T) return null;
  let rd; try { rd = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { console.warn('sem WebGL', e); return null; }
  rd.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1)); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFSoftShadowMap;
  const cena = new T.Scene(), cam = new T.PerspectiveCamera(34, 16 / 9, 10, 9000);
  cena.add(new T.HemisphereLight(0xffffff, 0x8a7a6a, 1.7));
  const sol = new T.DirectionalLight(0xfff4e0, 2.6); sol.position.set(500, 1100, 300); sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -1000, right: 1000, top: 700, bottom: -700, near: 100, far: 3000 }); sol.shadow.bias = -0.0008; sol.shadow.normalBias = 1.5;
  cena.add(sol); cena.add(sol.target);
  const MAT = {}, mat = (cor, extra) => { const k = cor + JSON.stringify(extra || {}); return MAT[k] || (MAT[k] = new T.MeshLambertMaterial(Object.assign({ color: cor }, extra || {}))); };
  const texCanvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  const sombra = (m, rec) => { m.castShadow = true; m.receiveShadow = rec !== false; return m; };
  const forma = pl => { const s = new T.Shape(); pl.forEach((p, i) => i ? s.lineTo(p[0], -p[1]) : s.moveTo(p[0], -p[1])); s.closePath(); return s; };
  const extrudar = (pl, alt, m, base) => { const g = new T.ExtrudeGeometry(forma(pl), { depth: alt, bevelEnabled: false }); g.rotateX(-Math.PI / 2); const me = new T.Mesh(g, m); me.position.y = base || 0; return me; };
  const sprite = (txt, tam) => { const t = texCanvas(128, 128, (g) => { g.font = '96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 72); }); const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthWrite: false })); s.scale.set(tam, tam, 1); return s; };

  /* enfeites de cada cidade, em volume */
  function enfeite(ci, r) {
    const g = new T.Group();
    if (ci === 0) { // coqueiro
      const tr = sombra(new T.Mesh(new T.CylinderGeometry(r * .13, r * .2, r * 2.2, 7), mat('#8a5a32'))); tr.position.y = r * 1.1; tr.rotation.z = .12; g.add(tr);
      for (let i = 0; i < 7; i++) { const f = sombra(new T.Mesh(new T.ConeGeometry(r * .32, r * 1.5, 4), mat(i % 2 ? '#2fa04a' : '#3cbc58'))); const a = i / 7 * Math.PI * 2; f.position.set(Math.cos(a) * r * .55 + r * .25, r * 2.15, Math.sin(a) * r * .55); f.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); f.scale.z = .35; g.add(f); }
      [[.18, 1.95, .1], [.32, 1.95, -.12]].forEach(p => { const c = new T.Mesh(new T.SphereGeometry(r * .14, 8, 6), mat('#6b4a2b')); c.position.set(p[0] * r, p[1] * r, p[2] * r); g.add(c); });
    } else if (ci === 1) { // coluna branca
      const c = sombra(new T.Mesh(new T.CylinderGeometry(r * .5, r * .55, r * 2, 16), mat('#f4f1e8'))); c.position.y = r; g.add(c);
      const t = sombra(new T.Mesh(new T.BoxGeometry(r * 1.35, r * .3, r * 1.35), mat('#e6e0cf'))); t.position.y = r * 2.1; g.add(t);
      const s = sombra(new T.Mesh(new T.SphereGeometry(r * .35, 14, 10), mat('#62b6ff'))); s.position.y = r * 2.5; g.add(s);
    } else if (ci === 2) { // mandacaru
      const v = '#3f8a45', c = sombra(new T.Mesh(new T.CylinderGeometry(r * .28, r * .32, r * 2.4, 10), mat(v))); c.position.y = r * 1.2; g.add(c);
      const topo = new T.Mesh(new T.SphereGeometry(r * .28, 10, 8), mat(v)); topo.position.y = r * 2.4; g.add(topo);
      [[-1, 1.1, .9], [1, 1.5, .7]].forEach(([l, y, h]) => { const b1 = sombra(new T.Mesh(new T.CylinderGeometry(r * .18, r * .18, r * .7, 8), mat(v))); b1.rotation.z = Math.PI / 2; b1.position.set(l * r * .45, y * r, 0); g.add(b1); const b2 = sombra(new T.Mesh(new T.CylinderGeometry(r * .18, r * .18, r * h, 8), mat(v))); b2.position.set(l * r * .78, y * r + h * r / 2, 0); g.add(b2); const t2 = new T.Mesh(new T.SphereGeometry(r * .18, 8, 6), mat(v)); t2.position.set(l * r * .78, y * r + h * r, 0); g.add(t2); });
      const fl = new T.Mesh(new T.SphereGeometry(r * .14, 8, 6), mat('#ff5d8f')); fl.position.y = r * 2.62; g.add(fl);
    } else { // chapéu de palha de romeiro
      const ab = sombra(new T.Mesh(new T.CylinderGeometry(r * 1.05, r * 1.05, r * .12, 24), mat('#e7c46a'))); ab.position.y = r * .55; g.add(ab);
      const co = sombra(new T.Mesh(new T.CylinderGeometry(r * .5, r * .62, r * .75, 20), mat('#dcb455'))); co.position.y = r * .98; g.add(co);
      const fx = new T.Mesh(new T.CylinderGeometry(r * .63, r * .63, r * .16, 20), mat('#e0533d')); fx.position.y = r * .72; g.add(fx);
      const base = sombra(new T.Mesh(new T.CylinderGeometry(r * .3, r * .4, r * .5, 12), mat('#c9573f'))); base.position.y = r * .25; g.add(base);
    }
    return g;
  }

  let grupo = null, chave = '', bolas = {}, miras = {}, barras = [], slides = [], bandeira = null, agua = [], cic = null, alvoCam = null, base = { cx: 800, cz: 470, d: 1600 };
  function montar(G) {
    const k = G.ci + '-' + G.ni + '-' + G.fi + '-' + G.jog.map(j => j.slot).join(''); if (k === chave && grupo) return; chave = k;
    if (grupo) { cena.remove(grupo); grupo.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    grupo = new T.Group(); cena.add(grupo); bolas = {}; miras = {}; barras = []; slides = []; agua = [];
    const M = G.mapa, cid = CIDADES[G.ci];
    // fundo: o cartão-postal da fase
    const bg = new T.CanvasTexture(cartao(G.ci, G.fi)); bg.colorSpace = T.SRGBColorSpace; cena.background = bg;
    // ilha: gramado listrado em cima, terra dos lados
    const grama = texCanvas(256, 256, (g, w, h) => { g.fillStyle = cid.grama[0]; g.fillRect(0, 0, w, h); g.fillStyle = cid.grama[1]; g.fillRect(0, 0, w / 2, h); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 2); });
    grama.wrapS = grama.wrapT = T.RepeatWrapping; grama.repeat.set(1 / 180, 1 / 180);
    const terra = texCanvas(64, 256, (g, w, h) => { g.fillStyle = cid.borda2; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, h * .55, w, h); g.fillStyle = cid.grama[1]; g.fillRect(0, 0, w, h * .12); });
    const ilha = extrudar(M.poly.map(p => p), 140, [new T.MeshLambertMaterial({ map: grama }), new T.MeshLambertMaterial({ map: terra })], -140);
    ilha.receiveShadow = true; grupo.add(ilha);
    // laterais: a textura de terra precisa de UV em altura
    // trilhos (paredes da borda), por fora do gramado
    const dentro = (x, y) => noPoligono(x, y, M.poly);
    const trilho = (a, b, alt, esp, cor, cor2, fora) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); let nx = dy / L, ny = -dx / L;
      if (fora) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (dentro(mx + nx * 4, my + ny * 4)) { nx = -nx; ny = -ny; } } else { nx = ny = 0; }
      const m = sombra(new T.Mesh(new T.BoxGeometry(L + esp, alt, esp), mat(cor))); m.position.set((a[0] + b[0]) / 2 + nx * esp / 2, alt / 2, (a[1] + b[1]) / 2 + ny * esp / 2); m.rotation.y = -Math.atan2(dy, dx); grupo.add(m);
      const t = new T.Mesh(new T.BoxGeometry(L + esp + 2, 5, esp + 2), mat(cor2)); t.position.copy(m.position); t.position.y = alt + 2; t.rotation.y = m.rotation.y; grupo.add(t);
    };
    M.poly.forEach((a, i) => trilho(a, M.poly[(i + 1) % M.poly.length], 30, 24, cid.borda, '#ffffff', true));
    M.poly.forEach(p => { const c = sombra(new T.Mesh(new T.CylinderGeometry(17, 17, 40, 14), mat(cid.cor))); c.position.set(p[0], 20, p[1]); grupo.add(c); const b = new T.Mesh(new T.SphereGeometry(12, 12, 8), mat('#ffffff')); b.position.set(p[0], 44, p[1]); grupo.add(b); });
    // blocos internos
    M.blocks.forEach(pl => { const m = sombra(extrudar(pl, 34, [mat(cid.borda), mat(cid.borda2)])); grupo.add(m); const t = extrudar(pl, 4, [mat('#ffffff'), mat('#ffffff')], 34); grupo.add(t); });
    // areia e água
    M.sand.forEach(pl => { const m = extrudar(pl, 1, [mat('#efd79c'), mat('#efd79c')], .2); m.receiveShadow = true; grupo.add(m); });
    M.water.forEach(pl => { const t = texCanvas(128, 128, (g, w, h) => { g.fillStyle = '#2b8fd6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 14, 3.6, 5.8); g.stroke(); } }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / 120, 1 / 120); agua.push(t); const m = extrudar(pl, 1, [new T.MeshLambertMaterial({ map: t, transparent: true, opacity: .92 }), mat('#1d6aa8')], .6); m.receiveShadow = true; grupo.add(m);
      for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); const e = new T.Mesh(new T.BoxGeometry(L, 3, 6), mat('#bfe8ff')); e.position.set((a[0] + b[0]) / 2, 2, (a[1] + b[1]) / 2); e.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); grupo.add(e); } });
    // aceleradores
    M.boost.forEach(bo => { const t = texCanvas(256, 128, (g, w, h) => { g.fillStyle = 'rgba(255,212,59,.45)'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd43b'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(40 + i * 70, 24); g.lineTo(90 + i * 70, 64); g.lineTo(40 + i * 70, 104); g.lineTo(60 + i * 70, 64); g.fill(); } }); const m = new T.Mesh(new T.PlaneGeometry(bo.w, bo.h), new T.MeshBasicMaterial({ map: t, transparent: true })); m.rotation.x = -Math.PI / 2; m.rotation.z = -bo.a; m.position.set(bo.x, 1.2, bo.y); grupo.add(m); });
    // saída (tee) e buraco
    const tee = new T.Mesh(new T.CircleGeometry(28, 24), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35 })); tee.rotation.x = -Math.PI / 2; tee.position.set(M.tee[0], 1, M.tee[1]); grupo.add(tee);
    const buraco = new T.Mesh(new T.CircleGeometry(CUP, 28), new T.MeshBasicMaterial({ color: 0x050505 })); buraco.rotation.x = -Math.PI / 2; buraco.position.set(M.cup[0], 1.1, M.cup[1]); grupo.add(buraco);
    const aro = new T.Mesh(new T.TorusGeometry(CUP + 1, 2.4, 6, 30), mat('#ffffff')); aro.rotation.x = -Math.PI / 2; aro.position.set(M.cup[0], 1.4, M.cup[1]); grupo.add(aro);
    bandeira = new T.Group(); bandeira.position.set(M.cup[0], 0, M.cup[1]);
    const mastro = sombra(new T.Mesh(new T.CylinderGeometry(2.2, 2.2, 120, 8), mat('#f2f2f2'))); mastro.position.y = 60; bandeira.add(mastro);
    const pano = new T.Mesh(new T.PlaneGeometry(56, 34, 8, 1), new T.MeshLambertMaterial({ side: T.DoubleSide, map: texCanvas(128, 80, (g, w, h) => { g.fillStyle = cid.cor; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '800 54px Poppins, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(G.fi + 1, w / 2, h / 2 + 4); }) }));
    pano.position.set(28, 102, 0); pano.castShadow = true; bandeira.add(pano); bandeira.userData.pano = pano; grupo.add(bandeira);
    // obstáculos
    M.bump.forEach(bp => { const pe = sombra(new T.Mesh(new T.CylinderGeometry(bp[2], bp[2] * 1.05, 22, 24), mat(cid.borda))); pe.position.set(bp[0], 11, bp[1]); grupo.add(pe); const an = new T.Mesh(new T.TorusGeometry(bp[2], 3, 6, 24), mat('#ffffff')); an.rotation.x = -Math.PI / 2; an.position.set(bp[0], 22, bp[1]); grupo.add(an); const e = enfeite(G.ci, bp[2] * .8); e.position.set(bp[0], 22, bp[1]); grupo.add(e); });
    M.bars.forEach(br => { const g = new T.Group(); g.position.set(br.cx, 0, br.cy); const eixo = sombra(new T.Mesh(new T.CylinderGeometry(13, 15, 42, 14), mat(cid.cor))); eixo.position.y = 21; g.add(eixo); const pa = sombra(new T.Mesh(new T.BoxGeometry(br.len, 16, 14), mat('#a8703a'))); pa.position.y = 14; g.add(pa); const lis = new T.Mesh(new T.BoxGeometry(br.len + 1, 3, 15), mat('#ffffff')); lis.position.y = 20; g.add(lis); grupo.add(g); barras.push({ g, br }); });
    M.slides.forEach(s => { const g = new T.Group(); const cx = sombra(new T.Mesh(new T.BoxGeometry(s.w, 30, s.h), mat(cid.cor))); cx.position.y = 15; g.add(cx); const tp = new T.Mesh(new T.BoxGeometry(s.w + 2, 4, s.h + 2), mat('#ffffff')); tp.position.y = 31; g.add(tp); const sp = sprite(cid.slide, Math.min(s.w, s.h) * 1.1 + 20); sp.position.y = 56; g.add(sp); grupo.add(g); slides.push({ g, s }); });
    // bolas e miras
    G.jog.forEach(j => {
      const c = CORES[j.slot].c, t = texCanvas(128, 64, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, h * .42, w, h * .16); });
      const m = new T.Mesh(new T.SphereGeometry(BR, 20, 14), new T.MeshLambertMaterial({ map: t })); m.castShadow = true; grupo.add(m); bolas[j.pid] = m;
      const mg = new T.Group(); for (let i = 0; i < 10; i++) { const d = new T.Mesh(new T.CylinderGeometry(4.5, 4.5, 2, 10), new T.MeshBasicMaterial({ color: c, transparent: true })); mg.add(d); }
      const ponta = new T.Mesh(new T.ConeGeometry(13, 30, 12), new T.MeshBasicMaterial({ color: c })); ponta.rotation.z = -Math.PI / 2; mg.add(ponta); mg.visible = false; grupo.add(mg); miras[j.pid] = mg;
    });
    cic = new T.Group(); for (let i = 0; i < 3; i++) { const t = new T.Mesh(new T.TorusGeometry(16 + i * 10, 2.5, 6, 24, 4.2), new T.MeshBasicMaterial({ color: 0xbff0ff, transparent: true, opacity: .8 })); t.rotation.x = -Math.PI / 2; t.position.y = 8 + i * 12; cic.add(t); } cic.visible = false; grupo.add(cic);
    // câmera: enquadra o campo todo, inclinada
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; M.poly.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    base = { cx: (x0 + x1) / 2, cz: (y0 + y1) / 2 + 10, w: x1 - x0 + 120, h: y1 - y0 + 120 }; alvoCam = null;
    sol.position.set(base.cx + 450, 1100, base.cz + 350); sol.target.position.set(base.cx, 0, base.cz);
  }
  const INCL = 0.92; // ângulo da câmera (rad, a partir do chão)
  function enquadrar(cx, cz, zoom) {
    const vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
    const dH = (base.w / 2) / Math.tan(hf / 2), dV = (base.h * Math.sin(INCL) / 2 + 60) / Math.tan(vf / 2);
    const d = Math.max(dH, dV) * 1.2 * zoom;
    return { x: cx, y: Math.sin(INCL) * d, z: cz + Math.cos(INCL) * d, tx: cx, tz: cz };
  }
  let camAtual = null, t3 = 0;
  function quadro(G, dt) {
    montar(G); t3 += dt; const M = G.mapa;
    agua.forEach(t => { t.offset.x = t3 * .02; t.offset.y = t3 * .012; });
    barras.forEach(({ g, br }) => { g.rotation.y = -br.th; });
    slides.forEach(({ g, s }) => { g.position.set(s.x, 0, s.y); });
    if (bandeira) { const p = bandeira.userData.pano, pos = p.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, Math.sin(x * .12 - t3 * 5) * (x + 28) * .12); } pos.needsUpdate = true; }
    G.jog.forEach(j => {
      const m = bolas[j.pid], b = j.b; if (!m || !b) return;
      m.visible = !b.dentro; m.position.set(b.x, BR, b.y);
      const v = Math.hypot(b.vx, b.vy); if (v > 1) { const eixo = new T.Vector3(b.vy / v, 0, -b.vx / v); m.rotateOnWorldAxis(eixo, -v * dt / BR); }
      const mg = miras[j.pid]; if (!mg) return; const pode = G.tela === 'jogo' && !G.pausa && !b.mov && !b.dentro && !b.fim; mg.visible = pode; if (!pode) return;
      const a = j.mira.a, l = 50 + j.mira.p * 260, al = j.arr || j.pid === 'kb' ? 1 : .45;
      mg.children.forEach((d, i) => { if (i < 10) { const f = ((i / 10) + (t3 * .6) % .1) * l; d.position.set(b.x + Math.cos(a) * (f + 16), 3, b.y + Math.sin(a) * (f + 16)); d.material.opacity = al * (1 - i * .05); } else { d.position.set(b.x + Math.cos(a) * (l + 26), 6, b.y + Math.sin(a) * (l + 26)); d.rotation.set(0, -a, -Math.PI / 2); } });
    });
    const c0 = G.ciclones[0]; cic.visible = !!c0; if (c0) { cic.position.set(c0.alvo.b.x, 0, c0.alvo.b.y); cic.rotation.y = t3 * 9; }
    // câmera acompanha de leve quem está rolando
    const andando = G.jog.filter(j => j.b && j.b.mov && !j.b.dentro);
    let cx = base.cx, cz = base.cz, z = 1;
    if (G.tela === 'jogo' && andando.length) { const mx = andando.reduce((s, j) => s + j.b.x, 0) / andando.length, mz = andando.reduce((s, j) => s + j.b.y, 0) / andando.length; cx += (mx - cx) * .3; cz += (mz - cz) * .3; z = .86; }
    const alvo = enquadrar(cx, cz, z);
    if (!camAtual || camAtual.k !== chave) camAtual = Object.assign({ k: chave }, enquadrar(base.cx, base.cz, 1.25));
    const f = 1 - Math.exp(-dt * 2.2); ['x', 'y', 'z', 'tx', 'tz'].forEach(k => { camAtual[k] += (alvo[k] - camAtual[k]) * f; });
    cam.position.set(camAtual.x, camAtual.y, camAtual.z); cam.lookAt(camAtual.tx, 0, camAtual.tz);
    rd.render(cena, cam);
  }
  const v3 = new T.Vector3();
  return {
    quadro,
    ajustar(w, h) { rd.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    proj(x, y, h) { v3.set(x, h || 0, y).project(cam); return [(v3.x + 1) / 2, (1 - v3.y) / 2, v3.z < 1]; },
    parar() { try { rd.dispose(); } catch (e) {} }
  };
}

/* =====================================================================
   TELA GRANDE: o jogo
   ===================================================================== */
const CSS_TELA = `
.mg{position:fixed;inset:0;z-index:9000;background:#0b0714;color:#fff;font-family:Poppins,Arial,sans-serif;overflow:hidden;user-select:none}
.mg canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.mg .mg-3d{visibility:hidden}
.mg-ui{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}
.mg-ui>*{pointer-events:auto}
.mg-x{position:absolute;top:14px;right:16px;z-index:3;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:999px;padding:8px 16px;font:600 14px Poppins,Arial;cursor:pointer}
.mg-panel{background:rgba(14,10,30,.86);border:1px solid rgba(255,255,255,.14);border-radius:26px;padding:clamp(18px,3vw,40px);max-width:min(1200px,94vw);max-height:92vh;overflow:auto;box-shadow:0 30px 80px rgba(0,0,0,.5);backdrop-filter:blur(6px)}
.mg h1{font-size:clamp(34px,5vw,72px);margin:0;line-height:1;font-weight:800;letter-spacing:-.02em}
.mg h2{font-size:clamp(22px,2.6vw,38px);margin:0 0 14px}
.mg .sub{color:#cfc8e8;font-size:clamp(14px,1.4vw,20px);margin:8px 0 0}
.mg-lobby{display:grid;grid-template-columns:auto 1fr;gap:clamp(18px,3vw,44px);align-items:center}
.mg-qr{background:#fff;border-radius:18px;padding:14px;width:clamp(180px,22vw,300px);aspect-ratio:1;display:flex;align-items:center;justify-content:center}
.mg-qr img,.mg-qr canvas,.mg-qr svg{width:100%;height:100%;image-rendering:pixelated;position:static}
.mg-code{font-size:clamp(30px,4vw,60px);font-weight:800;letter-spacing:.18em;color:#ffd43b}
.mg-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:22px}
.mg-slot{border:2px dashed rgba(255,255,255,.25);border-radius:16px;padding:14px 10px;text-align:center;min-height:96px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:clamp(12px,1.2vw,17px);color:#a9a2c4}
.mg-slot.on{border-style:solid;color:#fff;background:rgba(255,255,255,.06)}
.mg-ball{width:34px;height:34px;border-radius:50%;box-shadow:inset -6px -6px 0 rgba(0,0,0,.2),0 0 0 3px rgba(255,255,255,.7)}
.mg-dica{margin-top:18px;color:#cfc8e8;font-size:clamp(13px,1.3vw,18px)}
.mg-dica b{color:#fff}
.mg-kb{margin-top:10px;background:none;border:1px solid rgba(255,255,255,.3);color:#cfc8e8;border-radius:999px;padding:6px 14px;font:500 13px Poppins,Arial;cursor:pointer}
.mg-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(10px,1.6vw,24px)}
.mg-card{border-radius:16px;overflow:hidden;cursor:pointer;border:4px solid transparent;transition:transform .15s,border-color .15s;background:#1b1530}
.mg-card.sel{border-color:#ffd43b;transform:scale(1.05)}
.mg-card canvas{position:static;width:100%;height:auto;aspect-ratio:16/10}
.mg-card b{display:block;padding:10px 12px;font-size:clamp(14px,1.4vw,22px)}
.mg-niv{display:flex;gap:clamp(10px,2vw,28px);justify-content:center;margin-top:10px}
.mg-niv button{font:800 clamp(18px,2.2vw,34px) Poppins,Arial;color:#fff;background:#231a40;border:4px solid transparent;border-radius:20px;padding:clamp(14px,2vw,30px) clamp(20px,3vw,50px);cursor:pointer;min-width:clamp(150px,16vw,260px)}
.mg-niv button small{display:block;font-size:.45em;font-weight:500;color:#cfc8e8;margin-top:6px}
.mg-niv button.sel{border-color:#ffd43b;background:#33265e}
.mg-tab{width:100%;border-collapse:collapse;font-size:clamp(14px,1.5vw,24px)}
.mg-tab td,.mg-tab th{padding:10px 14px;text-align:left;border-bottom:1px solid rgba(255,255,255,.1)}
.mg-tab th{color:#a9a2c4;font-weight:600;font-size:.7em;text-transform:uppercase;letter-spacing:.08em}
.mg-tab td.n{text-align:right;font-variant-numeric:tabular-nums}
.mg-dot{display:inline-block;width:16px;height:16px;border-radius:50%;margin-right:10px;vertical-align:-2px}
.mg-pod{display:flex;align-items:flex-end;justify-content:center;gap:18px;margin:14px 0}
.mg-pod div{text-align:center;font-weight:800}
.mg-pod i{display:block;border-radius:14px 14px 0 0;margin-top:10px;font-style:normal;font-size:clamp(26px,3vw,48px);padding-top:10px;color:rgba(0,0,0,.55)}
.mg-menu{display:flex;flex-direction:column;gap:10px;min-width:min(420px,80vw)}
.mg-menu button{font:700 clamp(16px,1.8vw,26px) Poppins,Arial;color:#fff;background:#231a40;border:3px solid transparent;border-radius:14px;padding:14px 20px;cursor:pointer;text-align:left}
.mg-menu button.sel{border-color:#ffd43b;background:#33265e}
.mg[data-tela=jogo] .mg-x,.mg[data-tela=intro] .mg-x,.mg[data-tela=placar] .mg-x,.mg[data-tela=fim] .mg-x,.mg[data-tela=pausa] .mg-x{top:auto;bottom:12px;right:12px;padding:6px 12px;font-size:12px;opacity:.7}
.mg-aviso{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);background:rgba(0,0,0,.6);padding:8px 16px;border-radius:999px;font-size:14px;color:#ddd}
@media (max-width:760px){.mg-lobby{grid-template-columns:1fr;justify-items:center;text-align:center}.mg-grid{grid-template-columns:repeat(2,1fr)}.mg-slots{grid-template-columns:repeat(2,1fr)}}
`;

function iniciarTela(op) {
  css('mg-css', CSS_TELA);
  const raiz = document.createElement('div'); raiz.className = 'mg'; raiz.tabIndex = -1;
  raiz.innerHTML = '<canvas class="mg-3d"></canvas><canvas class="mg-2d"></canvas><div class="mg-ui"></div><button class="mg-x" type="button">✕ Sair do jogo</button>';
  document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  const cv = raiz.querySelector('.mg-2d'), x = cv.getContext('2d'), ui = raiz.querySelector('.mg-ui'), cv3 = raiz.querySelector('.mg-3d');
  const R3 = criar3D(cv3); // null se o aparelho não tiver WebGL: aí o jogo usa o visual 2D
  let codigo = novoCodigo(), rede = null, vivo = true;
  const G = { tela: 'lobby', jog: [], ci: 0, ni: 0, fi: 0, sel: 0, mapa: null, t: 0, msgs: [], fx: [], placarVis: false, pausa: null, fimFase: 0, timer: 0, intro: 0, ciclones: [] };

  /* ----- jogadores ----- */
  const p1 = () => G.jog.slice().sort((a, b) => a.slot - b.slot)[0];
  function entrar(pid, nome) {
    let j = G.jog.find(q => q.pid === pid);
    if (j) { if (nome) j.nome = nome; j.visto = Date.now(); desenharUI(); return j; }
    if (G.tela !== 'lobby' && G.tela !== 'cidade' && G.tela !== 'nivel' && G.tela !== 'fim') return null;
    const livres = [0, 1, 2, 3].filter(s => !G.jog.some(q => q.slot === s)); if (!livres.length) return null;
    j = { pid, slot: livres[0], nome: (nome || 'Jogador ' + (livres[0] + 1)).slice(0, 14), visto: Date.now(), total: 0, tacTot: 0, mira: { a: 0, p: 0.5 }, seg: {}, buzz: 0, b: null };
    G.jog.push(j); SOM.ok(); desenharUI(); return j;
  }

  /* ----- mensagens do controle ----- */
  function aoMsg(m) {
    let j = G.jog.find(q => q.pid === m.pid);
    if (m.k === 'oi' || m.k === 'nome') { j = entrar(m.pid, m.nome); emitir(true); return; }
    if (!j) { if (m.k !== 'ping') { j = entrar(m.pid); emitir(true); } if (!j) return; }
    j.visto = Date.now();
    if (m.k === 'ping') return;
    if (m.k === 'btn') return botao(j, m.b, !!m.on);
    if (m.k === 'mira') { const b = j.b; if (b && podeTacar(j)) { j.mira.a = +m.a || 0; j.mira.p = clamp(+m.p || 0, 0, 1); j.arr = true; } return; }
    if (m.k === 'tacar') { if (podeTacar(j)) { j.mira.a = +m.a || 0; j.mira.p = clamp(+m.p || 0, 0, 1); tacar(j); } return; }
  }
  function botao(j, b, on) {
    j.seg[b] = on; if (!on) return;
    somIniciar();
    const ehP1 = p1() === j;
    if (G.pausa) { if (!ehP1 && j.pid !== G.pausa.pid) return; return menuPausa(b); }
    if (G.tela === 'lobby') { if (ehP1 && (b === 'start' || b === 'A')) irCidade(); return; }
    if (G.tela === 'cidade') { if (!ehP1) return; if (b === 'left') mover(-1); else if (b === 'right') mover(1); else if (b === 'up') mover(-2); else if (b === 'down') mover(2); else if (b === 'A' || b === 'start') irNivel(); else if (b === 'B') voltarLobby(); return; }
    if (G.tela === 'nivel') { if (!ehP1) return; if (b === 'left' || b === 'up') { G.sel = (G.sel + 2) % 3; SOM.menu(); desenharUI(); } else if (b === 'right' || b === 'down') { G.sel = (G.sel + 1) % 3; SOM.menu(); desenharUI(); } else if (b === 'A' || b === 'start') { G.ni = G.sel; comecarNivel(); } else if (b === 'B') irCidade(); return; }
    if (G.tela === 'placar') { if (ehP1 && (b === 'A' || b === 'start')) proximaFase(); return; }
    if (G.tela === 'fim') { if (!ehP1) return; if (b === 'left' || b === 'up') { G.sel = (G.sel + 2) % 3; SOM.menu(); desenharUI(); } else if (b === 'right' || b === 'down') { G.sel = (G.sel + 1) % 3; SOM.menu(); desenharUI(); } else if (b === 'A' || b === 'start') opcaoFim(G.sel); return; }
    if (G.tela === 'intro') { if (b === 'A' || b === 'start') G.intro = Math.min(G.intro, 0.4); return; }
    if (G.tela === 'jogo') {
      if (b === 'start') { G.pausa = { pid: j.pid, sel: 0 }; SOM.menu(); desenharUI(); return; }
      if (b === 'select') { G.placarVis = !G.placarVis; return; }
      if (b === 'A') { if (podeTacar(j)) tacar(j); return; }
      if (b === 'B') return turbo(j);
      if (b === 'C') return ciclone(j);
      if (b === 'up' || b === 'down') { j.mira.p = clamp(j.mira.p + (b === 'up' ? 0.05 : -0.05), 0.05, 1); j.arr = true; }
    }
  }
  function mover(d) { G.sel = (G.sel + d + 4) % 4; SOM.menu(); desenharUI(); }

  /* ----- fluxo de telas ----- */
  function voltarLobby() { G.tela = 'lobby'; desenharUI(); emitir(true); }
  function irCidade() { if (!G.jog.length) return; G.tela = 'cidade'; G.sel = G.ci; SOM.ok(); desenharUI(); emitir(true); }
  function irNivel() { G.ci = G.sel; G.tela = 'nivel'; G.sel = G.ni; SOM.ok(); desenharUI(); emitir(true); }
  function comecarNivel() { G.fi = 0; G.jog.forEach(j => { j.total = 0; j.tacTot = 0; j.fases = []; }); comecarFase(); }
  function comecarFase() {
    G.mapa = montarMapa(G.ci, G.ni, G.fi); G.tela = 'intro'; G.intro = 3.2; G.placarVis = false; G.timer = 0; G.fx = []; G.ciclones = []; G.msgs = [];
    const tee = G.mapa.tee, offs = [[0, 0], [0, -30], [0, 30], [-30, 0]];
    G.jog.forEach(j => {
      const o = offs[j.slot];
      j.b = { x: tee[0] + o[0], y: tee[1] + o[1], vx: 0, vy: 0, mov: false, dentro: false, fim: false, tac: 0, lx: tee[0] + o[0], ly: tee[1] + o[1], z: 1, sab: false, pts: 0 };
      j.turbo = 1; j.cic = 1; j.arr = false; j.mira = { a: Math.atan2(G.mapa.cup[1] - j.b.y, G.mapa.cup[0] - j.b.x), p: 0.5 };
    });
    desenharUI(); emitir(true);
  }
  function encerrarFase() {
    if (G.tela !== 'jogo') return;
    G.jog.forEach(j => { j.total += j.b.pts; j.tacTot += j.b.tac; j.fases = j.fases || []; j.fases[G.fi] = { tac: j.b.tac, pts: j.b.pts, ok: j.b.dentro }; });
    G.tela = 'placar'; G.fimPlacar = 7; desenharUI(); emitir(true);
  }
  function proximaFase() {
    if (G.tela !== 'placar') return;
    if (G.fi < 4) { G.fi++; comecarFase(); }
    else { G.tela = 'fim'; G.sel = G.ni < 2 ? 0 : 1; SOM.vitoria(); confete(); desenharUI(); emitir(true); }
  }
  function opcaoFim(i) {
    if (i === 0 && G.ni < 2) { G.ni++; comecarNivel(); }
    else if (i === 0 || i === 1) { comecarNivel(); }
    else irCidade();
  }
  function menuPausa(b) {
    const ops = ['Continuar', 'Recomeçar a fase', 'Escolher o nível', 'Escolher a cidade'];
    if (b === 'up' || b === 'left') { G.pausa.sel = (G.pausa.sel + ops.length - 1) % ops.length; SOM.menu(); }
    else if (b === 'down' || b === 'right') { G.pausa.sel = (G.pausa.sel + 1) % ops.length; SOM.menu(); }
    else if (b === 'B' || b === 'start') G.pausa = null;
    else if (b === 'A') { const s = G.pausa.sel; G.pausa = null; if (s === 1) comecarFase(); else if (s === 2) { G.tela = 'nivel'; G.sel = G.ni; } else if (s === 3) { G.tela = 'cidade'; G.sel = G.ci; } SOM.ok(); emitir(true); }
    desenharUI();
  }

  /* ----- tacadas e poderes ----- */
  function podeTacar(j) { return G.tela === 'jogo' && !G.pausa && j.b && !j.b.mov && !j.b.dentro && !j.b.fim; }
  function tacar(j) {
    const b = j.b, p = clamp(j.mira.p, 0.03, 1); b.lx = b.x; b.ly = b.y;
    b.vx = Math.cos(j.mira.a) * p * VMAX; b.vy = Math.sin(j.mira.a) * p * VMAX; b.mov = true; b.tac++; b.sab = false; j.arr = false; j.buzz++; j.ultimaTacT = G.t;
    SOM.tacada(); emitir(true);
  }
  function turbo(j) {
    const b = j.b; if (!b || !b.mov || !j.turbo || G.tela !== 'jogo') return;
    j.turbo = 0; b.vx *= 1.7; b.vy *= 1.7; const v = Math.hypot(b.vx, b.vy); if (v > 2100) { b.vx *= 2100 / v; b.vy *= 2100 / v; }
    msg(b.x, b.y - 30, 'Turbo!', '#ffd43b'); SOM.turbo(); emitir(true);
  }
  function ciclone(j) {
    if (!j.cic || G.tela !== 'jogo') return;
    const alvos = G.jog.filter(q => q !== j && q.b && !q.b.dentro && !q.b.fim).sort((a, b) => (b.total + b.b.pts) - (a.total + a.b.pts));
    if (!alvos.length) return; const alvo = alvos[0]; j.cic = 0;
    G.ciclones.push({ alvo, t: 0, de: j }); msg(alvo.b.x, alvo.b.y - 40, 'Ciclone de ' + j.nome + '!', '#9fe7ff'); bip(180, 0.6, 'sawtooth', 0.05, 90); emitir(true);
  }
  function msg(px, py, txt, cor) { G.msgs.push({ x: px, y: py, txt, cor: cor || '#fff', t: 0 }); }
  function pontosDe(tac, par) { if (tac === 1) return [500, 'Hole in one!']; const d = tac - par; if (d <= -2) return [400, 'Eagle!']; if (d === -1) return [300, 'Birdie!']; if (d === 0) return [200, 'Par']; if (d === 1) return [100, 'Bogey']; return [50, 'Na conta']; }
  function noBuraco(j) {
    const b = j.b; b.dentro = true; b.mov = false; b.vx = b.vy = 0;
    const [p, n] = pontosDe(b.tac, G.mapa.par); const primeiro = !G.jog.some(q => q !== j && q.b.dentro);
    b.pts += p + (primeiro ? 50 : 0); msg(G.mapa.cup[0], G.mapa.cup[1] - 50, n + ' +' + (p + (primeiro ? 50 : 0)), CORES[j.slot].c);
    SOM.buraco(); j.buzz++; faisca(G.mapa.cup[0], G.mapa.cup[1], CORES[j.slot].c, 40);
    if (!G.timer) G.timer = 30; emitir(true);
  }
  function faisca(px, py, cor, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 100 + Math.random() * 380; G.fx.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, vida: .6 + Math.random() * .6, cor }); } }
  function confete() { for (let i = 0; i < 160; i++) G.fx.push({ x: Math.random() * W, y: -20 - Math.random() * 300, vx: (Math.random() - .5) * 120, vy: 120 + Math.random() * 200, t: 0, vida: 6, cor: ['#ffd43b', '#ff4d5e', '#3f8cff', '#2fd67a', '#fff'][i % 5], conf: 1 }); }

  /* ----- física ----- */
  function maxTac() { return G.mapa.par + (G.ni === 0 ? 5 : 4); }
  function passo(dt) {
    const M = G.mapa; G.t += dt;
    M.bars.forEach(br => { br.th += br.w * dt; });
    M.slides.forEach(s => { const f = (1 - Math.cos(G.t * Math.PI * 2 / s.t)) / 2, df = Math.sin(G.t * Math.PI * 2 / s.t) * Math.PI / s.t; const nx = s.a[0] + (s.b[0] - s.a[0]) * f, ny = s.a[1] + (s.b[1] - s.a[1]) * f; s.vx = (s.b[0] - s.a[0]) * df; s.vy = (s.b[1] - s.a[1]) * df; s.x = nx; s.y = ny; });
    const bolas = G.jog.map(j => j.b).filter(b => b && !b.dentro);
    G.jog.forEach(j => {
      const b = j.b; if (!b || b.dentro) return;
      let atrito = 0.95, fixo = 170; if (M.sand.some(p => noPoligono(b.x, b.y, p))) { atrito = 3.6; fixo = 560; }
      M.boost.forEach(bo => { const c = Math.cos(-bo.a), s = Math.sin(-bo.a), dx = b.x - bo.x, dy = b.y - bo.y, lx = dx * c - dy * s, ly = dx * s + dy * c; if (Math.abs(lx) < bo.w / 2 && Math.abs(ly) < bo.h / 2) { b.vx += Math.cos(bo.a) * 2600 * dt; b.vy += Math.sin(bo.a) * 2600 * dt; b.mov = true; atrito = 0; fixo = 0; } });
      // ciclone empurra
      G.ciclones.forEach(c => { if (c.alvo === j && c.t > .5 && !c.feito) { c.feito = true; const a = Math.random() * 6.3; b.vx += Math.cos(a) * 480; b.vy += Math.sin(a) * 480; b.mov = true; } });
      if (!b.mov) return;
      const v = Math.hypot(b.vx, b.vy);
      if (v > 0) { const nv = Math.max(0, v - (v * atrito + fixo) * dt); b.vx *= nv / v; b.vy *= nv / v; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      // paredes
      M.segs.forEach(sg => colSeg(j, sg[0], sg[1], sg[2], sg[3], 0, 0, 0.72, BR));
      M.bars.forEach(br => { const c = Math.cos(br.th) * br.len / 2, s = Math.sin(br.th) * br.len / 2, x1 = br.cx - c, y1 = br.cy - s, x2 = br.cx + c, y2 = br.cy + s; const cp = pontoSeg(b.x, b.y, x1, y1, x2, y2); const rx = cp[0] - br.cx, ry = cp[1] - br.cy; colSeg(j, x1, y1, x2, y2, -br.w * ry, br.w * rx, 0.9, BR + 7); });
      M.slides.forEach(s => { const hw = s.w / 2, hh = s.h / 2, q = [[s.x - hw, s.y - hh], [s.x + hw, s.y - hh], [s.x + hw, s.y + hh], [s.x - hw, s.y + hh]]; for (let i = 0; i < 4; i++) colSeg(j, q[i][0], q[i][1], q[(i + 1) % 4][0], q[(i + 1) % 4][1], s.vx, s.vy, 0.8, BR); });
      M.bump.forEach(bp => { const dx = b.x - bp[0], dy = b.y - bp[1], d = Math.hypot(dx, dy), mn = bp[2] + BR; if (d < mn && d > 0) { const nx = dx / d, ny = dy / d; b.x = bp[0] + nx * mn; b.y = bp[1] + ny * mn; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 2.05 * vn * nx; b.vy -= 2.05 * vn * ny; const vv = Math.hypot(b.vx, b.vy); if (vv < 260) { b.vx += nx * 260; b.vy += ny * 260; } SOM.parede(Math.abs(vn) * 2); } } });
      // água
      if (M.water.some(p => noPoligono(b.x, b.y, p))) { msg(b.x, b.y - 30, 'Água! +1', '#7fd3ff'); faisca(b.x, b.y, '#9fe0ff', 18); SOM.agua(); b.x = b.lx; b.y = b.ly; b.vx = b.vy = 0; b.mov = false; b.tac++; checarLimite(j); emitir(true); return; }
      // buraco
      const cx = M.cup[0] - b.x, cy = M.cup[1] - b.y, dc = Math.hypot(cx, cy), vv = Math.hypot(b.vx, b.vy);
      if (dc < CUP + 8 && vv < 420 && dc > 0) { b.vx += cx / dc * 900 * dt; b.vy += cy / dc * 900 * dt; }
      if (dc < CUP - 4) { if (vv < 640) return noBuraco(j); if (!b.lip) { b.lip = true; const a = (Math.random() - .5) * .9, c = Math.cos(a), s = Math.sin(a); const nx = b.vx * c - b.vy * s, ny = b.vx * s + b.vy * c; b.vx = nx * .8; b.vy = ny * .8; } } else b.lip = false;
      if (Math.hypot(b.vx, b.vy) < 6 && !M.boost.some(bo => Math.hypot(b.x - bo.x, b.y - bo.y) < Math.max(bo.w, bo.h) / 2)) { b.vx = b.vy = 0; b.mov = false; checarLimite(j); emitir(true); }
    });
    // bola contra bola
    for (let i = 0; i < bolas.length; i++) for (let k = i + 1; k < bolas.length; k++) {
      const a = bolas[i], c = bolas[k], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy); if (d >= BR * 2 || d === 0) continue;
      const nx = dx / d, ny = dy / d, sob = (BR * 2 - d) / 2; a.x -= nx * sob; a.y -= ny * sob; c.x += nx * sob; c.y += ny * sob;
      const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny; if (rv > 0) continue;
      const imp = -(1 + 0.92) * rv / 2; a.vx -= imp * nx; a.vy -= imp * ny; c.vx += imp * nx; c.vy += imp * ny; a.mov = c.mov = true; SOM.bola();
      const ja = G.jog.find(j => j.b === a), jc = G.jog.find(j => j.b === c);
      const va = Math.hypot(a.vx, a.vy), vc = Math.hypot(c.vx, c.vy);
      const q = va >= vc ? ja : jc, r = q === ja ? jc : ja; // a bola mais rápida (a que veio da tacada) é a "autora"
      if (q && r && atirou(q) && !q.b.sab) { q.b.sab = true; q.b.pts += 100; msg(q.b.x, q.b.y - 34, 'Sabotagem! +100', CORES[q.slot].c); q.buzz++; }
    }
    G.ciclones.forEach(c => c.t += dt); G.ciclones = G.ciclones.filter(c => c.t < 2.2);
  }
  // quem deu a última tacada e ainda está andando é quem "acertou"
  function atirou(q) { return q.b.tac > 0 && q.ultimaTacT && G.t - q.ultimaTacT < 8 && Math.hypot(q.b.x - q.b.lx, q.b.y - q.b.ly) > 30; }
  function colSeg(j, x1, y1, x2, y2, svx, svy, e, raio) {
    const b = j.b, cp = pontoSeg(b.x, b.y, x1, y1, x2, y2); let dx = b.x - cp[0], dy = b.y - cp[1], d = Math.hypot(dx, dy);
    if (d >= raio) return; if (d === 0) { dx = -(y2 - y1); dy = x2 - x1; d = Math.hypot(dx, dy) || 1; }
    const nx = dx / d, ny = dy / d; b.x = cp[0] + nx * raio; b.y = cp[1] + ny * raio;
    const rvx = b.vx - svx, rvy = b.vy - svy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; b.mov = true; if (vn < -60) SOM.parede(-vn); }
  }
  function checarLimite(j) { const b = j.b; if (!b.dentro && !b.mov && b.tac >= maxTac()) { b.fim = true; msg(b.x, b.y - 30, 'Limite de tacadas', '#ffb3b3'); } }

  /* ----- estado para os celulares ----- */
  let ultimoEnvio = '', ultimoT = 0;
  function emitir(forcar) {
    if (!rede) return;
    const est = { tela: G.pausa ? 'pausa' : G.tela, p1: p1() ? p1().pid : '', cid: CIDADES[G.ci].nome, niv: NIVEIS[G.ni], fase: G.fi + 1,
      j: G.jog.map(j => ({ pid: j.pid, s: j.slot, n: j.nome, pode: podeTacar(j) ? 1 : 0, mov: j.b && j.b.mov ? 1 : 0, dentro: j.b && j.b.dentro ? 1 : 0, fim: j.b && j.b.fim ? 1 : 0, tac: j.b ? j.b.tac : 0, pts: j.total + (j.b && G.tela === 'jogo' ? j.b.pts : 0), tb: j.turbo ? 1 : 0, cc: j.cic ? 1 : 0, bz: j.buzz })) };
    const s = JSON.stringify(est);
    if (!forcar && s === ultimoEnvio && Date.now() - ultimoT < 2500) return;
    ultimoEnvio = s; ultimoT = Date.now(); rede.enviar(s);
  }

  /* ----- interface HTML (lobby, menus, placar) ----- */
  function urlControle() { return location.origin + '/jogar/' + codigo; }
  function qrHTML() {
    try { const q = window.qrcode(0, 'M'); q.addData(urlControle()); q.make(); return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); }
    catch (e) { return '<div style="color:#000;text-align:center;font-weight:700">Abra<br>' + esc(location.host) + '/jogar</div>'; }
  }
  function slotsHTML() {
    return '<div class="mg-slots">' + [0, 1, 2, 3].map(s => { const j = G.jog.find(q => q.slot === s); return j ? `<div class="mg-slot on"><span class="mg-ball" style="background:${CORES[s].c}"></span><b>${esc(j.nome)}</b><small>${s === 0 ? 'Comanda os menus' : CORES[s].n}</small></div>` : `<div class="mg-slot"><span class="mg-ball" style="background:${CORES[s].c};opacity:.25"></span>Jogador ${s + 1}<small>esperando</small></div>`; }).join('') + '</div>';
  }
  let cardsFeitos = false;
  function desenharUI() {
    if (!vivo) return;
    const t = G.pausa ? 'pausa' : G.tela;
    raiz.dataset.tela = t;
    if (t === 'lobby') {
      ui.innerHTML = `<div class="mg-panel"><div class="mg-lobby"><div><div class="mg-qr">${qrHTML()}</div></div><div>
        <h1>Mini Golf</h1><p class="sub">Cartões-postais do Ceará. Até 4 jogadores.</p>
        <p class="mg-dica">1. Aponte a câmera do celular para o QR Code<br>ou abra <b>${esc(location.host)}/jogar</b> e digite o código</p>
        <div class="mg-code">${codigo}</div>
        <p class="mg-dica">2. Segure o celular <b>em pé</b>: ele vira o controle.<br>3. Quando todos entrarem, o Jogador 1 aperta <b>START</b>.</p>
        ${G.jog.length ? '' : '<button class="mg-kb" type="button" data-kb>Testar com o teclado deste aparelho</button>'}
      </div></div>${slotsHTML()}</div>`;
      cardsFeitos = false;
    } else if (t === 'cidade') {
      ui.innerHTML = `<div class="mg-panel" style="width:min(1200px,94vw)"><h2>Escolha a cidade</h2><div class="mg-grid">${CIDADES.map((c, i) => `<div class="mg-card ${i === G.sel ? 'sel' : ''}" data-ci="${i}"><canvas width="480" height="300"></canvas><b>${esc(c.nome)}</b></div>`).join('')}</div><p class="mg-dica">Setas para escolher, <b>A</b> para confirmar. Só o Jogador 1 escolhe.</p></div>`;
      ui.querySelectorAll('.mg-card canvas').forEach((c, i) => { const g = c.getContext('2d'); desenharPostal(g, i, 0, 0, 0, 480, 300, true); });
    } else if (t === 'nivel') {
      ui.innerHTML = `<div class="mg-panel"><h2>${esc(CIDADES[G.ci].nome)}: escolha o nível</h2><div class="mg-niv">${NIVEIS.map((n, i) => `<button type="button" class="${i === G.sel ? 'sel' : ''}" data-ni="${i}">${n}<small>5 fases</small></button>`).join('')}</div><p class="mg-dica" style="text-align:center">Os mesmos cartões-postais nos três níveis. O que muda é o desenho do campo.</p></div>`;
    } else if (t === 'placar') {
      const ord = G.jog.slice().sort((a, b) => b.total - a.total || a.tacTot - b.tacTot);
      ui.innerHTML = `<div class="mg-panel" style="min-width:min(760px,92vw)"><h2>Fim da fase ${G.fi + 1} de 5 · ${esc(CIDADES[G.ci].fases[G.fi])}</h2><table class="mg-tab"><tr><th>#</th><th>Jogador</th><th class="n">Tacadas</th><th class="n">Pontos na fase</th><th class="n">Total</th></tr>${ord.map((j, i) => `<tr><td>${i + 1}º</td><td><span class="mg-dot" style="background:${CORES[j.slot].c}"></span>${esc(j.nome)}</td><td class="n">${j.b.dentro ? j.b.tac : j.b.tac + ' ✕'}</td><td class="n">+${j.b.pts}</td><td class="n"><b>${j.total}</b></td></tr>`).join('')}</table><p class="mg-dica">${G.fi < 4 ? 'Próxima fase em instantes. Jogador 1: <b>A</b> para seguir já.' : 'Agora vamos ver quem venceu o nível!'} Par ${G.mapa.par}.</p></div>`;
    } else if (t === 'fim') {
      const ord = G.jog.slice().sort((a, b) => b.total - a.total || a.tacTot - b.tacTot), v = ord[0];
      const alt = [130, 95, 70, 50], ordemPod = [1, 0, 2, 3].filter(i => ord[i]);
      const ops = [G.ni < 2 ? 'Próximo nível: ' + NIVEIS[G.ni + 1] : 'Jogar de novo', G.ni < 2 ? 'Jogar este nível de novo' : 'Jogar de novo', 'Escolher outra cidade'];
      ui.innerHTML = `<div class="mg-panel" style="text-align:center;min-width:min(760px,92vw)"><p class="sub">${esc(CIDADES[G.ci].nome)} · nível ${NIVEIS[G.ni]}</p><h1 style="margin-top:6px"><span style="color:${CORES[v.slot].c}">${esc(v.nome)}</span> venceu!</h1>
        <div class="mg-pod">${ordemPod.map(i => `<div style="width:clamp(110px,12vw,170px)"><span class="mg-ball" style="background:${CORES[ord[i].slot].c};display:inline-block"></span><br>${esc(ord[i].nome)}<br><small style="font-weight:500;color:#cfc8e8">${ord[i].total} pts · ${ord[i].tacTot} tacadas</small><i style="height:${alt[i]}px;background:${['#ffd43b', '#d9dde6', '#e0a064', '#8a83a8'][i]}">${i + 1}º</i></div>`).join('')}</div>
        <div class="mg-menu" style="margin:0 auto;max-width:520px">${ops.map((o, i) => (i === 1 && G.ni === 2) ? '' : `<button type="button" class="${i === G.sel ? 'sel' : ''}" data-fim="${i}">${o}</button>`).join('')}</div></div>`;
    } else if (t === 'pausa') {
      const ops = ['Continuar', 'Recomeçar a fase', 'Escolher o nível', 'Escolher a cidade'];
      ui.innerHTML = `<div class="mg-panel"><h2>Pausa</h2><div class="mg-menu">${ops.map((o, i) => `<button type="button" class="${i === G.pausa.sel ? 'sel' : ''}" data-pa="${i}">${o}</button>`).join('')}</div></div>`;
    } else ui.innerHTML = '';
  }
  ui.addEventListener('click', e => {
    somIniciar(); const t = e.target.closest('[data-ci],[data-ni],[data-fim],[data-pa],[data-kb]'); if (!t) return;
    if (t.dataset.kb !== undefined) { entrar('kb', 'Teclado'); emitir(true); return; }
    if (t.dataset.ci) { G.sel = +t.dataset.ci; irNivel(); }
    else if (t.dataset.ni) { G.ni = G.sel = +t.dataset.ni; comecarNivel(); }
    else if (t.dataset.fim) opcaoFim(+t.dataset.fim);
    else if (t.dataset.pa) { G.pausa.sel = +t.dataset.pa; menuPausa('A'); }
  });
  raiz.querySelector('.mg-x').onclick = () => op.sair && op.sair();

  /* ----- teclado (para testar sem celular, e controle remoto da TV) ----- */
  const TECLAS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ' ': 'A', Enter: 'start', x: 'B', X: 'B', c: 'C', C: 'C', Tab: 'select', Escape: 'start', Backspace: 'B' };
  const kd = e => {
    const b = TECLAS[e.key]; if (!b) return; e.preventDefault(); somIniciar();
    let j = G.jog.find(q => q.pid === 'kb');
    if (!j) { if (G.tela === 'lobby' && !G.jog.length && b !== 'start') return; j = G.jog.length ? (G.tela !== 'jogo' ? p1() : null) : entrar('kb', 'Teclado'); }
    if (!j) return; if (!e.repeat) botao(j, b === 'start' && G.tela === 'jogo' && e.key === 'Enter' ? 'A' : b, true);
  };
  const ku = e => { const b = TECLAS[e.key]; const j = G.jog.find(q => q.pid === 'kb'); if (b && j) j.seg[b] = false; };
  addEventListener('keydown', kd); addEventListener('keyup', ku);

  /* ----- desenho ----- */
  let esc_ = 1, ox = 0, oy = 0, dpr = 1;
  function ajustar() { dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = raiz.clientWidth * dpr; cv.height = raiz.clientHeight * dpr; if (R3) R3.ajustar(raiz.clientWidth, raiz.clientHeight); esc_ = Math.min(cv.width / W, cv.height / H); ox = (cv.width - W * esc_) / 2; oy = (cv.height - H * esc_) / 2; }
  addEventListener('resize', ajustar); ajustar();
  function caminho(pl) { x.beginPath(); pl.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); }
  let fundoK = '', fundoC = null;
  function fundo() {
    const k = G.ci + '-' + G.fi + '-' + G.ni; if (k === fundoK) return fundoC; fundoK = k;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), M = G.mapa, cid = CIDADES[G.ci];
    g.drawImage(cartao(G.ci, G.fi), 0, 0); g.fillStyle = 'rgba(8,6,20,.38)'; g.fillRect(0, 0, W, H);
    const pp = pl => { g.beginPath(); pl.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 40; g.shadowOffsetY = 18; pp(M.poly); g.lineWidth = 34; g.strokeStyle = cid.borda2; g.lineJoin = 'round'; g.stroke(); g.restore();
    pp(M.poly); g.lineWidth = 26; g.strokeStyle = cid.borda; g.lineJoin = 'round'; g.stroke();
    g.save(); pp(M.poly); g.clip(); g.fillStyle = cid.grama[0]; g.fillRect(0, 0, W, H); g.fillStyle = cid.grama[1]; for (let i = -10; i < 30; i++) { g.beginPath(); g.moveTo(i * 90, 0); g.lineTo(i * 90 + 45, 0); g.lineTo(i * 90 + 45 - 500, H); g.lineTo(i * 90 - 500, H); g.fill(); }
    M.sand.forEach(p => { pp(p); g.fillStyle = '#ead39a'; g.fill(); g.fillStyle = 'rgba(160,120,60,.25)'; for (let i = 0; i < 80; i++) { const bx = Math.min(...p.map(q => q[0])), by = Math.min(...p.map(q => q[1])), bw = Math.max(...p.map(q => q[0])) - bx, bh = Math.max(...p.map(q => q[1])) - by; g.fillRect(bx + ((i * 73) % 100) / 100 * bw, by + ((i * 37) % 100) / 100 * bh, 3, 3); } });
    M.water.forEach(p => { pp(p); g.fillStyle = '#2b8fd6'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#a9dcff'; g.stroke(); });
    g.restore();
    M.blocks.forEach(p => { g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 14; g.shadowOffsetY = 8; pp(p); g.fillStyle = cid.borda2; g.fill(); g.restore(); pp(p); g.fillStyle = cid.borda; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.18)'; g.stroke(); });
    M.boost.forEach(bo => { g.save(); g.translate(bo.x, bo.y); g.rotate(bo.a); g.fillStyle = 'rgba(255,212,59,.35)'; g.fillRect(-bo.w / 2, -bo.h / 2, bo.w, bo.h); g.fillStyle = '#ffd43b'; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 34 - 10, -16); g.lineTo(i * 34 + 10, 0); g.lineTo(i * 34 - 10, 16); g.lineTo(i * 34 - 2, 0); g.fill(); } g.restore(); });
    // buraco e tee
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(M.tee[0], M.tee[1], 26, 0, 7); g.fill();
    g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(M.cup[0], M.cup[1], CUP, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.stroke();
    fundoC = c; return c;
  }
  let dtQuadro = 0;
  const P3 = (px, py, h) => { const p = R3.proj(px, py, h); return [(p[0] * cv.width - ox) / esc_, (p[1] * cv.height - oy) / esc_]; };
  function desenhar() {
    const M = G.mapa, cid = CIDADES[G.ci];
    const em3D = !!(R3 && M && G.tela !== 'lobby' && G.tela !== 'cidade' && G.tela !== 'nivel' && G.tela !== 'intro');
    cv3.style.visibility = em3D ? 'visible' : 'hidden';
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (em3D) { x.clearRect(0, 0, cv.width, cv.height); x.setTransform(esc_, 0, 0, esc_, ox, oy); return desenhar3D(); }
    x.fillStyle = '#0b0714'; x.fillRect(0, 0, cv.width, cv.height);
    x.setTransform(esc_, 0, 0, esc_, ox, oy);
    if (G.tela === 'lobby' || G.tela === 'cidade' || G.tela === 'nivel' || !M) {
      const ci = G.tela === 'lobby' ? Math.floor(G.t / 6) % 4 : G.tela === 'cidade' ? G.sel : G.ci, fi = G.tela === 'lobby' ? Math.floor(G.t / 6 / 4) % 5 : 0;
      x.drawImage(cartao(ci, fi), 0, 0); x.fillStyle = 'rgba(8,6,20,.55)'; x.fillRect(0, 0, W, H); fx(); return;
    }
    if (G.tela === 'intro') {
      x.drawImage(cartao(G.ci, G.fi), 0, 0); x.fillStyle = 'rgba(8,6,20,.6)'; x.fillRect(0, 0, W, H);
      const k = clamp((3.2 - G.intro) / .5, 0, 1), sc = .5 + .22 * (1 - Math.pow(1 - k, 3)), w = W * sc, h = H * sc;
      x.save(); x.translate(W / 2, H / 2 - 4); x.rotate((1 - k) * -.12 + .02); desenharPostal(x, G.ci, G.fi, -w / 2, -h / 2, w, h, true); x.restore();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 44px Poppins, Arial'; x.fillText(cid.fases[G.fi], W / 2, H - 46);
      x.font = '600 26px Poppins, Arial'; x.fillStyle = '#ffd43b'; x.fillText(`Fase ${G.fi + 1} de 5 · ${NIVEIS[G.ni]} · Par ${M.par}`, W / 2, 48);
      return;
    }
    x.drawImage(fundo(), 0, 0);
    // obstáculos que mexem
    M.bump.forEach(bp => { x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 12; x.shadowOffsetY = 6; x.fillStyle = cid.borda; x.beginPath(); x.arc(bp[0], bp[1], bp[2], 0, 7); x.fill(); x.restore(); x.lineWidth = 4; x.strokeStyle = cid.borda2; x.beginPath(); x.arc(bp[0], bp[1], bp[2], 0, 7); x.stroke(); x.font = `${bp[2] * 1.15}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(cid.bump, bp[0], bp[1] + 2); });
    M.bars.forEach(br => { x.save(); x.translate(br.cx, br.cy); x.rotate(br.th); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 10; x.shadowOffsetY = 6; x.fillStyle = '#8a5a2b'; x.beginPath(); x.roundRect ? x.roundRect(-br.len / 2, -8, br.len, 16, 8) : x.rect(-br.len / 2, -8, br.len, 16); x.fill(); x.restore(); x.fillStyle = cid.cor; x.beginPath(); x.arc(br.cx, br.cy, 12, 0, 7); x.fill(); });
    M.slides.forEach(s => { x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 12; x.shadowOffsetY = 6; x.fillStyle = cid.borda; x.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h); x.restore(); x.strokeStyle = cid.borda2; x.lineWidth = 3; x.strokeRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h); x.font = `${Math.min(s.w, s.h) * .8}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(cid.slide, s.x, s.y + 2); });
    // bandeira
    x.strokeStyle = '#eee'; x.lineWidth = 4; x.beginPath(); x.moveTo(M.cup[0], M.cup[1]); x.lineTo(M.cup[0], M.cup[1] - 90); x.stroke(); x.fillStyle = cid.cor; x.beginPath(); x.moveTo(M.cup[0], M.cup[1] - 90); x.lineTo(M.cup[0] + 54, M.cup[1] - 74 + Math.sin(G.t * 4) * 4); x.lineTo(M.cup[0], M.cup[1] - 58); x.fill();
    x.fillStyle = '#fff'; x.font = '800 18px Poppins, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(G.fi + 1, M.cup[0] + 20, M.cup[1] - 74);
    // ciclones
    G.ciclones.forEach(c => { const b = c.alvo.b; x.save(); x.translate(b.x, b.y); x.rotate(G.t * 9); x.strokeStyle = 'rgba(190,240,255,.85)'; x.lineWidth = 4; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(0, 0, 18 + i * 12 + Math.sin(G.t * 6) * 3, i, i + 4); x.stroke(); } x.restore(); });
    // miras
    G.jog.forEach(j => { if (!podeTacar(j)) return; const b = j.b, c = CORES[j.slot].c, a = j.mira.a, l = 50 + j.mira.p * 260;
      x.save(); x.globalAlpha = j.arr || j.pid === 'kb' ? 1 : .45; x.setLineDash([10, 10]); x.lineDashOffset = -G.t * 40; x.strokeStyle = c; x.lineWidth = 5; x.beginPath(); x.moveTo(b.x, b.y); x.lineTo(b.x + Math.cos(a) * l, b.y + Math.sin(a) * l); x.stroke(); x.setLineDash([]);
      x.fillStyle = c; x.beginPath(); x.moveTo(b.x + Math.cos(a) * (l + 18), b.y + Math.sin(a) * (l + 18)); x.lineTo(b.x + Math.cos(a + 2.6) * 16 + Math.cos(a) * l, b.y + Math.sin(a + 2.6) * 16 + Math.sin(a) * l); x.lineTo(b.x + Math.cos(a - 2.6) * 16 + Math.cos(a) * l, b.y + Math.sin(a - 2.6) * 16 + Math.sin(a) * l); x.fill(); x.restore(); });
    // bolas
    G.jog.forEach(j => { const b = j.b; if (!b || b.dentro) return; const c = CORES[j.slot].c;
      x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(b.x + 4, b.y + 6, BR, BR * .8, 0, 0, 7); x.fill();
      x.fillStyle = c; x.beginPath(); x.arc(b.x, b.y, BR, 0, 7); x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(b.x - 3.5, b.y - 3.5, 3.5, 0, 7); x.fill();
      x.font = '700 17px Poppins, Arial'; x.textAlign = 'center'; x.textBaseline = 'bottom'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeText(j.nome, b.x, b.y - 16); x.fillStyle = b.fim ? '#bbb' : '#fff'; x.fillText(j.nome, b.x, b.y - 16); });
    fx();
    // mensagens
    G.msgs.forEach(m => { const k = m.t / 1.6; x.globalAlpha = 1 - k; x.font = '800 34px Poppins, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeText(m.txt, m.x, m.y - k * 60); x.fillStyle = m.cor; x.fillText(m.txt, m.x, m.y - k * 60); x.globalAlpha = 1; });
    hud();
  }
  function desenhar3D() {
    R3.quadro(G, dtQuadro);
    // nomes em cima das bolas
    G.jog.forEach(j => { const b = j.b; if (!b || b.dentro) return; const p = P3(b.x, b.y, BR * 2 + 6);
      x.font = '700 19px Poppins, Arial'; x.textAlign = 'center'; x.textBaseline = 'bottom'; x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.65)'; x.strokeText(j.nome, p[0], p[1]); x.fillStyle = b.fim ? '#bbb' : '#fff'; x.fillText(j.nome, p[0], p[1]);
      x.fillStyle = CORES[j.slot].c; x.beginPath(); x.moveTo(p[0] - 6, p[1] + 1); x.lineTo(p[0] + 6, p[1] + 1); x.lineTo(p[0], p[1] + 8); x.fill(); });
    fx(P3);
    G.msgs.forEach(m => { const k = m.t / 1.6, p = P3(m.x, m.y, 40); x.globalAlpha = 1 - k; x.font = '800 38px Poppins, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeText(m.txt, p[0], p[1] - k * 70); x.fillStyle = m.cor; x.fillText(m.txt, p[0], p[1] - k * 70); x.globalAlpha = 1; });
    hud();
  }
  function fx(proj) {
    if (proj) { G.fx.forEach(p => { if (p.conf) return; const q = proj(p.x, p.y, 10 + p.t * 60); x.globalAlpha = clamp(1 - p.t / p.vida, 0, 1); x.fillStyle = p.cor; x.beginPath(); x.arc(q[0], q[1], 5, 0, 7); x.fill(); }); x.globalAlpha = 1; G.fx.filter(p => p.conf).length && fx2(); return; }
    fx2();
  }
  function fx2() { G.fx.forEach(p => { x.globalAlpha = clamp(1 - p.t / p.vida, 0, 1); x.fillStyle = p.cor; if (p.conf) { x.save(); x.translate(p.x, p.y); x.rotate(p.t * 5 + p.vx); x.fillRect(-6, -3, 12, 6); x.restore(); } else { x.beginPath(); x.arc(p.x, p.y, 4, 0, 7); x.fill(); } }); x.globalAlpha = 1; }
  function hud() {
    const cid = CIDADES[G.ci], M = G.mapa;
    x.fillStyle = 'rgba(10,7,24,.78)'; x.beginPath(); x.roundRect ? x.roundRect(16, 12, W - 32, 64, 18) : x.rect(16, 12, W - 32, 64); x.fill();
    x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = cid.cor; x.font = '800 24px Poppins, Arial'; x.fillText(cid.nome, 36, 36); const lw = x.measureText(cid.nome).width;
    x.fillStyle = '#fff'; x.font = '600 18px Poppins, Arial'; x.fillText(`${NIVEIS[G.ni]} · Fase ${G.fi + 1}/5 · Par ${M.par}`, 36, 60); x.fillStyle = '#cfc8e8'; x.font = '500 16px Poppins, Arial'; x.fillText(cid.fases[G.fi], 48 + lw, 37);
    let px = W - 36; x.textAlign = 'right';
    G.jog.slice().sort((a, b) => b.slot - a.slot).forEach(j => { const b = j.b, txt = `${j.nome}  ${b.tac} tac · ${j.total + b.pts} pts`; x.font = '700 17px Poppins, Arial'; const w = x.measureText(txt).width; x.globalAlpha = Date.now() - j.visto > 15000 && j.pid !== 'kb' ? .45 : 1; x.fillStyle = b.dentro ? '#9cffc3' : b.fim ? '#ffb3b3' : '#fff'; x.fillText(txt, px, 44); x.fillStyle = CORES[j.slot].c; x.beginPath(); x.arc(px - w - 16, 44, 9, 0, 7); x.fill(); x.globalAlpha = 1; px -= w + 50; });
    if (G.timer > 0) { x.textAlign = 'center'; x.font = '800 30px Poppins, Arial'; x.fillStyle = G.timer < 10 ? '#ff6b6b' : '#fff'; x.fillText('⏱ ' + Math.ceil(G.timer), W / 2, 110); }
    if (G.placarVis) { x.fillStyle = 'rgba(10,7,24,.88)'; x.fillRect(W / 2 - 360, 150, 720, 90 + G.jog.length * 56); x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = '800 30px Poppins, Arial'; x.fillText('Placar do nível', W / 2 - 320, 195);
      G.jog.slice().sort((a, b) => (b.total + b.b.pts) - (a.total + a.b.pts)).forEach((j, i) => { x.fillStyle = CORES[j.slot].c; x.beginPath(); x.arc(W / 2 - 310, 250 + i * 56, 11, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '600 26px Poppins, Arial'; x.textAlign = 'left'; x.fillText(j.nome, W / 2 - 285, 250 + i * 56); x.textAlign = 'right'; x.fillText((j.total + j.b.pts) + ' pts', W / 2 + 320, 250 + i * 56); }); }
  }

  /* ----- laço principal ----- */
  let antes = performance.now(), acum = 0;
  function quadro(agora) {
    if (!vivo) return; requestAnimationFrame(quadro);
    let dt = clamp((agora - antes) / 1000, 0, 0.1); antes = agora; dtQuadro = dt;
    if (G.tela === 'jogo' && !G.pausa) {
      // setas seguradas giram a mira; teclado também
      G.jog.forEach(j => { if (!podeTacar(j)) return; const s = j.seg; if (s.left) { j.mira.a -= 1.6 * dt * (s.B ? .3 : 1); j.arr = true; } if (s.right) { j.mira.a += 1.6 * dt * (s.B ? .3 : 1); j.arr = true; } if (j.pid === 'kb') { if (s.up) j.mira.p = clamp(j.mira.p + .8 * dt, .05, 1); if (s.down) j.mira.p = clamp(j.mira.p - .8 * dt, .05, 1); } });
      acum += dt; const h = 1 / 240; while (acum >= h) { passo(h); acum -= h; }
      if (G.timer > 0) { G.timer -= dt; if (G.timer <= 0) { G.jog.forEach(j => { if (!j.b.dentro) j.b.fim = true; }); } }
      if (G.jog.length && G.jog.every(j => j.b.dentro || (j.b.fim && !j.b.mov))) { G.fimFase += dt; if (G.fimFase > 1.6) { G.fimFase = 0; encerrarFase(); } } else G.fimFase = 0;
    } else if (G.tela !== 'jogo') G.t += dt;
    if (G.tela === 'intro') { G.intro -= dt; if (G.intro <= 0) { G.tela = 'jogo'; desenharUI(); emitir(true); } }
    if (G.tela === 'placar') { G.fimPlacar -= dt; if (G.fimPlacar <= 0) proximaFase(); }
    G.fx.forEach(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.conf) { p.vx *= .96; p.vy *= .96; } }); G.fx = G.fx.filter(p => p.t < p.vida);
    G.msgs.forEach(m => m.t += dt); G.msgs = G.msgs.filter(m => m.t < 1.6);
    desenhar(); emitir(false);
  }

  /* ----- conexão ----- */
  function ligar() { rede && rede.parar(); rede = redeTela(codigo, op.fb, aoMsg); }
  ligar(); desenharUI(); requestAnimationFrame(quadro);
  // se o código já estiver em uso no servidor de conexão, troca
  const tChk = setInterval(() => { G.jog.forEach(j => { if (Date.now() - j.visto > 15000 && j.pid !== 'kb' && G.tela === 'lobby') { G.jog = G.jog.filter(q => q !== j); desenharUI(); } }); }, 5000);
  raiz.focus(); raiz._t = { G, comecarFase, encerrarFase }; // usado nos testes automáticos
  return function parar() {
    vivo = false; clearInterval(tChk); rede && rede.parar(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('resize', ajustar);
    raiz.remove(); document.documentElement.style.overflow = '';
    const f = op.fb && op.fb(); if (f && f.db) f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo)).catch(() => {});
    if (R3) R3.parar();
  };
}

/* =====================================================================
   CELULAR: o controle (em pé)
   ===================================================================== */
const CSS_CTL = `
.mgc{position:fixed;inset:0;z-index:9500;background:#120c24;color:#fff;font-family:Poppins,Arial,sans-serif;display:flex;flex-direction:column;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;overflow:hidden}
.mgc *{box-sizing:border-box}
.mgc-top{display:flex;align-items:center;gap:10px;padding:12px 14px 8px;border-bottom:4px solid var(--c,#555)}
.mgc-top .b{width:30px;height:30px;border-radius:50%;background:var(--c,#555);box-shadow:inset -5px -5px 0 rgba(0,0,0,.2),0 0 0 3px #fff;flex:none}
.mgc-top b{font-size:17px;display:block;line-height:1.2}
.mgc-top small{color:#bdb5da;font-size:12.5px;display:block}
.mgc-top .x{margin-left:auto;background:none;border:1px solid rgba(255,255,255,.25);color:#ddd;border-radius:999px;padding:5px 11px;font:500 12px Poppins,Arial}
.mgc-pad{flex:1;margin:10px 12px 6px;border-radius:22px;background:radial-gradient(circle at 50% 45%,#2a1f4d,#16102c);border:2px solid rgba(255,255,255,.1);position:relative;overflow:hidden;min-height:150px}
.mgc-pad canvas{position:absolute;inset:0;width:100%;height:100%}
.mgc-pad p{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;margin:0;padding:0 18px;color:#cfc8e8;font-size:15px;pointer-events:none}
.mgc-pad p b{display:block;color:#fff;font-size:21px;margin-bottom:6px}
.mgc-ctl{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:6px 12px max(16px,env(safe-area-inset-bottom));gap:6px}
.mgc-dp{position:relative;width:min(34vw,160px);aspect-ratio:1;justify-self:center}
.mgc-dp button{position:absolute;width:34%;height:34%;background:#2b2347;border:none;color:#fff;font-size:22px;border-radius:10px;box-shadow:0 4px 0 #0c0818}
.mgc-dp .u{left:33%;top:0}.mgc-dp .d{left:33%;bottom:0}.mgc-dp .l{left:0;top:33%}.mgc-dp .r{right:0;top:33%}
.mgc-dp i{position:absolute;left:33%;top:33%;width:34%;height:34%;background:#2b2347}
.mgc-mid{display:flex;flex-direction:column;gap:12px;align-items:center}
.mgc-mid button{background:#3a3158;border:none;color:#ddd;font:700 10px Poppins,Arial;letter-spacing:.06em;border-radius:999px;padding:8px 8px;box-shadow:0 3px 0 #0c0818;min-width:58px}
.mgc-abc{position:relative;width:min(34vw,160px);aspect-ratio:1;justify-self:center}
.mgc-abc button{position:absolute;width:40%;height:40%;border-radius:50%;border:none;color:#fff;font:800 22px Poppins,Arial;box-shadow:0 5px 0 rgba(0,0,0,.45)}
.mgc-abc .A{right:0;top:30%;background:#e8364a}.mgc-abc .B{left:30%;bottom:0;background:#e8a21f}.mgc-abc .C{left:0;top:8%;background:#2f8be0}
.mgc-abc small{position:absolute;font-size:10px;color:#bdb5da;white-space:nowrap}
.mgc button:active,.mgc button.on{transform:translateY(3px);box-shadow:none;filter:brightness(1.25)}
.mgc-dica{text-align:center;color:#8f88ad;font-size:11.5px;padding:0 10px 4px}
.mgc-entrar{flex:1;display:flex;flex-direction:column;justify-content:center;padding:26px;gap:14px}
.mgc-entrar h1{margin:0;font-size:32px}
.mgc-entrar input{font:600 22px Poppins,Arial;padding:14px 16px;border-radius:14px;border:2px solid #3a3158;background:#1d1636;color:#fff;width:100%;text-transform:none}
.mgc-entrar input.cod{text-transform:uppercase;letter-spacing:.3em;text-align:center;font-size:30px}
.mgc-entrar button{font:800 20px Poppins,Arial;padding:16px;border-radius:14px;border:none;background:#ffd43b;color:#1a1300}
.mgc-entrar p{color:#bdb5da;margin:0;font-size:14px}
`;

function iniciarControle(op) {
  css('mgc-css', CSS_CTL);
  const raiz = document.createElement('div'); raiz.className = 'mgc'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  // um id por aba: se recarregar a página, volta para o mesmo lugar no jogo
  let pid = ''; try { pid = sessionStorage.getItem('qp-golf-pid') || ''; } catch (e) {}
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('qp-golf-pid', pid); } catch (e) {} }
  let nome = ''; try { nome = localStorage.getItem('qp-golf-nome') || ''; } catch (e) {}
  let codigo = String(op.codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4), rede = null, est = null, status = 'ligando', vivo = true, ultimoBz = -1, wake = null;

  function telaEntrar() {
    raiz.innerHTML = `<div class="mgc-entrar"><h1>Entrar no jogo</h1>
      ${codigo.length === 4 ? '' : '<p>Digite o código que aparece na tela do jogo (computador, tablet ou TV).</p><input class="cod" id="mgcCod" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD">'}
      <p>Seu nome no jogo:</p><input id="mgcNome" maxlength="14" placeholder="Seu nome" value="${esc(nome)}">
      <button type="button" id="mgcOk">Entrar no jogo</button><p>Segure o celular em pé. Ele vira o controle.</p></div>`;
    const ok = () => {
      const c = raiz.querySelector('#mgcCod'); if (c) codigo = c.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      if (codigo.length !== 4) { c && c.focus(); return; }
      nome = (raiz.querySelector('#mgcNome').value || '').trim().slice(0, 14); try { localStorage.setItem('qp-golf-nome', nome); } catch (e) {}
      if (op.aoCodigo && op.aoCodigo(codigo)) return; // código de outro jogo: o site abre o controle certo
      try { const el = document.documentElement; el.requestFullscreen && el.requestFullscreen().catch(() => {}); } catch (e) {}
      try { navigator.wakeLock && navigator.wakeLock.request('screen').then(w => { wake = w; }).catch(() => {}); } catch (e) {}
      controle();
    };
    raiz.querySelector('#mgcOk').onclick = ok;
    raiz.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); }));
  }

  function controle() {
    raiz.innerHTML = `<div class="mgc-top"><span class="b"></span><div><b id="mgcEu">Conectando…</b><small id="mgcSt">Procurando a tela do jogo ${esc(codigo)}</small></div><button class="x" type="button" id="mgcSair">Sair</button></div>
      <div class="mgc-pad" id="mgcPad"><canvas></canvas><p id="mgcMsg"><b>Conectando…</b>Deixe a tela do jogo aberta.</p></div>
      <div class="mgc-dica" id="mgcDica">Toque no quadro, puxe para trás e solte para tacar</div>
      <div class="mgc-ctl">
        <div class="mgc-dp"><button class="u" data-b="up">▲</button><button class="l" data-b="left">◀</button><i></i><button class="r" data-b="right">▶</button><button class="d" data-b="down">▼</button></div>
        <div class="mgc-mid"><button data-b="select">SELECT</button><button data-b="start">START</button></div>
        <div class="mgc-abc"><button class="C" data-b="C">C</button><button class="A" data-b="A">A</button><button class="B" data-b="B">B</button></div>
      </div>`;
    raiz.querySelector('#mgcSair').onclick = () => op.sair && op.sair();
    // botões: aperta/solta
    raiz.querySelectorAll('[data-b]').forEach(bt => {
      const b = bt.dataset.b;
      const on = e => { e.preventDefault(); bt.classList.add('on'); rede && rede.enviar({ k: 'btn', b, on: 1 }); vib(12); };
      const off = e => { e.preventDefault(); if (!bt.classList.contains('on')) return; bt.classList.remove('on'); rede && rede.enviar({ k: 'btn', b, on: 0 }); };
      bt.addEventListener('pointerdown', on); bt.addEventListener('pointerup', off); bt.addEventListener('pointercancel', off); bt.addEventListener('pointerleave', off);
      bt.addEventListener('contextmenu', e => e.preventDefault());
    });
    // quadro de tacada: toca, puxa para trás (como um estilingue) e solta
    const pad = raiz.querySelector('#mgcPad'), pc = pad.querySelector('canvas'), g = pc.getContext('2d');
    let ini = null, cur = null, ultimoEnvio = 0;
    const tam = () => { const r = pad.getBoundingClientRect(); pc.width = r.width * 2; pc.height = r.height * 2; return r; };
    let R0 = tam(); addEventListener('resize', () => { R0 = tam(); desenharPad(); });
    const mira = () => { if (!ini || !cur) return null; const dx = ini[0] - cur[0], dy = ini[1] - cur[1], d = Math.hypot(dx, dy); return { a: Math.atan2(dy, dx), p: clamp(d / (Math.min(R0.width, R0.height) * 0.42), 0, 1), d }; };
    function desenharPad() {
      g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, R0.width, R0.height);
      const m = mira(); if (!m || m.d < 8) return; const c = est && meuJ() ? CORES[meuJ().s].c : '#fff';
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(ini[0], ini[1]); g.lineTo(cur[0], cur[1]); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(cur[0], cur[1], 22, 0, 7); g.fill();
      const l = 40 + m.p * Math.min(R0.width, R0.height) * .4; g.strokeStyle = c; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(ini[0], ini[1]); g.lineTo(ini[0] + Math.cos(m.a) * l, ini[1] + Math.sin(m.a) * l); g.stroke();
      g.fillStyle = c; g.beginPath(); g.arc(ini[0], ini[1], 12, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = '700 16px Poppins, Arial'; g.textAlign = 'center'; g.fillText('Força ' + Math.round(m.p * 100) + '%', R0.width / 2, 24);
    }
    const ponto = e => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); R0 = tam(); try { pad.setPointerCapture(e.pointerId); } catch (x) {} ini = ponto(e); cur = ini; raiz.querySelector('#mgcMsg').style.opacity = 0; desenharPad(); });
    pad.addEventListener('pointermove', e => { if (!ini) return; cur = ponto(e); desenharPad(); const m = mira(); if (m && m.d > 8 && Date.now() - ultimoEnvio > 66) { ultimoEnvio = Date.now(); rede && rede.enviar({ k: 'mira', a: +m.a.toFixed(4), p: +m.p.toFixed(3) }); } });
    const soltar = e => { if (!ini) return; const m = mira(); ini = cur = null; desenharPad(); raiz.querySelector('#mgcMsg').style.opacity = ''; if (m && m.p > 0.06) { rede && rede.enviar({ k: 'tacar', a: +m.a.toFixed(4), p: +m.p.toFixed(3) }); vib(40); } };
    pad.addEventListener('pointerup', soltar); pad.addEventListener('pointercancel', () => { ini = cur = null; desenharPad(); });
    rede = redeControle(codigo, pid, op.fb, aoEstado, s => { status = s; mostrar(); });
    setTimeout(() => rede && rede.enviar({ k: 'nome', nome }), 300);
    mostrar();
  }
  function vib(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }
  const meuJ = () => est && est.j ? est.j.find(q => q.pid === pid) : null;
  function aoEstado(s) { try { est = typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return; } status = 'ok'; const eu = meuJ(); if (eu && ultimoBz >= 0 && eu.bz !== ultimoBz) vib([30, 40, 30]); if (eu) ultimoBz = eu.bz; mostrar(); }
  function mostrar() {
    if (!vivo) return; const msgEl = raiz.querySelector('#mgcMsg'); if (!msgEl) return;
    const eu = meuJ(), top = raiz.querySelector('.mgc-top'), stEl = raiz.querySelector('#mgcSt'), euEl = raiz.querySelector('#mgcEu'), dica = raiz.querySelector('#mgcDica');
    const set = (t, sub) => { msgEl.innerHTML = '<b>' + esc(t) + '</b>' + esc(sub || ''); };
    if (!est || !eu) {
      if (status === 'sem-tela') set('Não achei a tela ' + codigo, 'Confira o código na tela do jogo. Ela precisa estar aberta.');
      else if (status === 'sem-sinal') set('Sem sinal da tela', 'Confira a internet dos dois aparelhos.');
      else if (est && !eu) set('Jogo cheio ou em andamento', 'Entre quando a tela voltar para o início (até 4 jogadores).');
      else set('Conectando…', 'Deixe a tela do jogo aberta.');
      return;
    }
    const c = CORES[eu.s]; top.style.setProperty('--c', c.c); euEl.textContent = eu.n + ' · Jogador ' + (eu.s + 1);
    stEl.textContent = est.tela === 'lobby' ? 'Bola ' + c.n.toLowerCase() : est.cid + ' · ' + est.niv + ' · Fase ' + est.fase + '/5 · ' + eu.pts + ' pts';
    const souP1 = est.p1 === pid;
    dica.textContent = est.tela === 'jogo' ? 'Puxe para trás e solte · ◀▶ mira fina · ▲▼ força · A taca · B turbo' + (eu.tb ? '' : ' (usado)') + ' · C ciclone' + (eu.cc ? '' : ' (usado)') + ' · SELECT placar · START pausa' : 'Setas escolhem · A confirma · B volta · START começa';
    if (est.tela === 'lobby') set(souP1 ? 'Você comanda!' : 'Você entrou!', souP1 ? 'Quando todos entrarem, aperte START.' : 'Espere o Jogador 1 apertar START.');
    else if (est.tela === 'cidade' || est.tela === 'nivel' || est.tela === 'fim' || est.tela === 'pausa') set(souP1 || est.tela === 'pausa' ? (est.tela === 'cidade' ? 'Escolha a cidade' : est.tela === 'nivel' ? 'Escolha o nível' : est.tela === 'pausa' ? 'Pausa' : 'Fim do nível!') : 'Olhe a tela', souP1 ? 'Use as setas e aperte A.' : 'O Jogador 1 está escolhendo.');
    else if (est.tela === 'intro') set('Fase ' + est.fase, 'Prepare a tacada!');
    else if (est.tela === 'placar') set('Placar', 'Você tem ' + eu.pts + ' pontos.');
    else if (est.tela === 'jogo') {
      if (eu.dentro) set('Na mosca! ⛳', 'Bola no buraco com ' + eu.tac + ' tacada' + (eu.tac > 1 ? 's' : '') + '. Use C para atrapalhar quem falta' + (eu.cc ? '' : ' (já usou)') + '.');
      else if (eu.fim) set('Acabaram as tacadas', 'Espere os outros terminarem.');
      else if (eu.mov) set('Lá vai!', eu.tb ? 'Aperte B para dar um turbo.' : 'Torça!');
      else set('Sua vez!', 'Toque aqui, puxe para trás e solte. Tacada ' + (eu.tac + 1) + '.');
    }
  }
  if (codigo.length === 4 && nome) controle(); else telaEntrar();
  return function parar() { vivo = false; rede && rede.parar(); try { wake && wake.release(); } catch (e) {} raiz.remove(); document.documentElement.style.overflow = ''; };
}

window.QPGames = {
  versao: 1,
  carregarLibs(base, comTela) { return Promise.all([script(base + 'lib/qrcode.js').catch(() => {}), script(base + 'lib/peerjs.min.js').catch(() => {}), comTela ? script(base + 'lib/three.min.js').catch(() => {}) : null]); },
  tela: iniciarTela,
  controle: iniciarControle,
  _teste: { montarMapa, MAPAS, CIDADES, cartao, desenharPostal }
};
})();
