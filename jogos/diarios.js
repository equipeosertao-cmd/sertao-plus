/* QuiPlus Games: jogos do dia
   - Sudoku do Dia: 3 sudokus novos a cada 24 horas (fácil, médio, difícil), iguais para todo mundo.
   - Palavra do Dia: 5 palavras com dica para montar com as letras embaralhadas, novas a cada 24 horas.
   - Memória do Sertão: jogo da memória com figuras do Nordeste, até 4 jogadores.
   Os três jogam no próprio aparelho (toque ou teclado) ou na TV com até 4 celulares de controle (QR Code).
   Códigos: S = Sudoku, P = Palavra, M = Memória (o /jogar abre o controle certo pela primeira letra). */
(function () {
'use strict';

const PEER_PRE = 'quiplus-dia-';
const LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
const CORES = ['#ff4d5e', '#3f8cff', '#ffd43b', '#2fd67a'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const ehCelular = () => window.matchMedia && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
function css(id, txt) { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = txt; document.head.appendChild(s); }
const carregados = {};
function script(src) { if (carregados[src]) return carregados[src]; return carregados[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error(src)); }; document.head.appendChild(s); }); }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hashN = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const embaralhar = (a, r) => { a = a.slice(); r = r || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
/* o "dia" vira à meia-noite de Fortaleza (UTC-3) */
const hojeMs = () => Date.now() - 3 * 3600e3;
const diaHoje = () => new Date(hojeMs()).toISOString().slice(0, 10);
const numDia = () => Math.floor(hojeMs() / 864e5);
const faltaTxt = () => { const r = 864e5 - (hojeMs() % 864e5), h = Math.floor(r / 36e5), m = Math.floor(r % 36e5 / 6e4); return h + 'h' + String(m).padStart(2, '0'); };
const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const LS = 'qp-dia'; function ler() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
function gravar(d) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) {} }
const DADOS = ler();

/* ---------- som ---------- */
let AC = null;
function somIniciar() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function bip(f, d, tipo, vol, f2) { if (!AC) return; try { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || .12, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02); } catch (e) {} }
const SOM = { clique: () => bip(800, .04, 'sine', .08), ok: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => bip(f, .15, 'triangle', .14), i * 80)); }, erro: () => bip(200, .25, 'sawtooth', .07, 120), fim: () => { [784, 659, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => bip(f, .2, 'triangle', .14), i * 120)); } };

/* =====================================================================
   SUDOKU: gerador com semente do dia (todo mundo recebe o mesmo) e solução única
   ===================================================================== */
const SUDOKU_NIVEIS = [{ n: 'Fácil', pistas: 40 }, { n: 'Médio', pistas: 32 }, { n: 'Difícil', pistas: 26 }];
function contarSolucoes(g, limite) {
  const lin = new Array(9).fill(0), col = new Array(9).fill(0), box = new Array(9).fill(0), v = g.slice();
  for (let i = 0; i < 81; i++) if (v[i]) { const b = 1 << v[i], r = (i / 9) | 0, c = i % 9, q = ((r / 3) | 0) * 3 + ((c / 3) | 0); lin[r] |= b; col[c] |= b; box[q] |= b; }
  let n = 0;
  (function rec() {
    if (n >= limite) return; let mel = -1, melC = 0, melN = 10;
    for (let i = 0; i < 81; i++) if (!v[i]) { const r = (i / 9) | 0, c = i % 9, q = ((r / 3) | 0) * 3 + ((c / 3) | 0), cand = ~(lin[r] | col[c] | box[q]) & 0x3FE; let k = 0; for (let x = cand; x; x &= x - 1) k++; if (k < melN) { melN = k; mel = i; melC = cand; if (!k) return; } }
    if (mel < 0) { n++; return; }
    const r = (mel / 9) | 0, c = mel % 9, q = ((r / 3) | 0) * 3 + ((c / 3) | 0);
    for (let d = 1; d <= 9; d++) if (melC & (1 << d)) { const b = 1 << d; v[mel] = d; lin[r] |= b; col[c] |= b; box[q] |= b; rec(); lin[r] &= ~b; col[c] &= ~b; box[q] &= ~b; v[mel] = 0; if (n >= limite) return; }
  })();
  return n;
}
function gerarSudoku(seed, pistas) {
  const r = rng(seed), g = new Array(81).fill(0);
  const pode = (i, d) => { const rr = (i / 9) | 0, c = i % 9; for (let k = 0; k < 9; k++) { if (g[rr * 9 + k] === d || g[k * 9 + c] === d) return false; } const br = rr - rr % 3, bc = c - c % 3; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (g[(br + a) * 9 + bc + b] === d) return false; return true; };
  (function encher(i) { if (i === 81) return true; for (const d of embaralhar([1, 2, 3, 4, 5, 6, 7, 8, 9], r)) if (pode(i, d)) { g[i] = d; if (encher(i + 1)) return true; g[i] = 0; } return false; })(0);
  const sol = g.slice(), p = g.slice(); let dadas = 81;
  for (const i of embaralhar([...Array(81).keys()], r)) { if (dadas <= pistas) break; const s = p[i]; p[i] = 0; if (contarSolucoes(p, 2) !== 1) p[i] = s; else dadas--; }
  return { p, sol };
}
const cacheSud = {};
function sudokuDoDia(nivel) { const k = diaHoje() + nivel; return cacheSud[k] || (cacheSud[k] = gerarSudoku(hashN('sudoku-' + k), SUDOKU_NIVEIS[nivel].pistas)); }

/* =====================================================================
   PALAVRA DO DIA: banco de palavras com dica; 5 por dia, embaralhadas por ciclo (não repete por meses)
   ===================================================================== */
const PALAVRAS = `SANFONA|Instrumento de fole que comanda o forró
ZABUMBA|Tambor grave do trio de forró
MANDACARU|Cacto que é símbolo do sertão
CAATINGA|Vegetação típica do sertão nordestino
JANGADA|Embarcação de pesca dos praieiros cearenses
RAPADURA|Doce duro feito do caldo da cana
CUSCUZ|Flocos de milho cozidos no vapor
TAPIOCA|Feita da goma da mandioca na frigideira
BAIÃO|Ritmo que Luiz Gonzaga levou para o Brasil inteiro
CORDEL|Literatura popular vendida em folhetos
VAQUEIRO|Homem que cuida do gado no sertão
GIBÃO|Casaco de couro do vaqueiro
AÇUDE|Reservatório de água no sertão
CARNAÚBA|Palmeira chamada de árvore da vida no Ceará
JUAZEIRO|Árvore que continua verde mesmo na seca
SERTÃO|Interior seco do Nordeste
FORRÓ|Dança a dois ao som de sanfona
QUADRILHA|Dança das festas juninas
FOGUEIRA|Acesa nas noites de São João
PAMONHA|Feita de milho verde e cozida na palha
CANJICA|Doce de milho com leite e canela
LAMPIÃO|Conhecido como o Rei do Cangaço
ROMEIRO|Peregrino que vai a Juazeiro do Norte
CHAPÉU|Protege a cabeça do sol
FORTALEZA|Capital do Ceará
SOBRAL|Cidade cearense do eclipse de 1919
CRATO|Cidade do Cariri vizinha de Juazeiro
IRACEMA|Romance de José de Alencar
PATATIVA|Poeta popular de Assaré
CAJU|Fruta cuja castanha o Ceará exporta
CASTANHA|Fica pendurada no caju
ACEROLA|Fruta pequena e vermelha, cheia de vitamina C
SERIGUELA|Fruta pequena, amarela e doce do Nordeste
UMBU|Fruta de uma árvore típica da caatinga
CAJUÍNA|Bebida feita do suco do caju clarificado
BODE|Animal resistente criado no sertão
CABRITO|Filhote da cabra
JUMENTO|Animal de carga também chamado de jegue
CARCARÁ|Ave de rapina do sertão
AVOANTE|Pomba que voa em bando pelo sertão
SABIÁ|Pássaro famoso pelo canto
REDE|Onde o nordestino gosta de dormir balançando
CHUVA|O sertanejo reza para ela cair
INVERNO|Como o sertanejo chama a época das chuvas
FAROL|Torre que guia os navios à noite
DUNAS|Montes de areia levados pelo vento
COQUEIRO|Árvore que dá coco
LAGOSTA|Crustáceo pescado no litoral cearense
PESCADOR|Vive do que tira do mar
RENDEIRA|Mulher que faz renda de bilro
BILRO|Peça de madeira usada para fazer renda
REPENTE|Desafio de versos improvisados com viola
VIOLA|Instrumento do repentista
ARRAIÁ|Outro nome para a festa junina
MILHO|Grão das comidas de São João
FEIJÃO|Grão do baião de dois
QUEIJO|O de coalho é assado na brasa
MANTEIGA|A da garrafa é típica do sertão
FAROFA|Farinha temperada
MANDIOCA|Raiz que vira farinha e tapioca
PAÇOCA|Carne de sol pilada com farinha
ESTRELA|Brilha no céu à noite
ESCOLA|Lugar de aprender
LIVRO|Tem páginas para ler
CANETA|Serve para escrever
CADERNO|Folhas pautadas para anotar
JANELA|Abertura na parede para ver lá fora
CADEIRA|Móvel para sentar
PANELA|Vai ao fogo para cozinhar
FOGÃO|Onde se cozinha
GELADEIRA|Mantém os alimentos frios
CELULAR|Telefone que cabe no bolso
TELEVISÃO|Aparelho para assistir programas
RÁDIO|Aparelho para ouvir música e notícias
NOTÍCIA|O que o jornal informa
JORNAL|Traz as notícias do dia
FUTEBOL|Esporte mais popular do Brasil
GOLEIRO|Defende o gol
ESTÁDIO|Onde acontece a partida
BICICLETA|Tem duas rodas e pedais
CAMINHÃO|Veículo grande de carga
AVIÃO|Voa levando passageiros
NAVIO|Grande embarcação
ESTRADA|Caminho por onde passam os carros
PONTE|Liga as duas margens do rio
LAGOA|Água parada, menor que um lago
MONTANHA|Grande elevação de terra
FLORESTA|Muitas árvores juntas
DESERTO|Lugar onde quase nunca chove
VULCÃO|Montanha que solta lava
PLANETA|A Terra é um deles
FOGUETE|Leva astronautas ao espaço
ECLIPSE|Quando a Lua esconde o Sol
COMETA|Astro com uma cauda brilhante
RELÓGIO|Mostra as horas
DOMINGO|Dia de descanso da semana
JANEIRO|Primeiro mês do ano
PRIMAVERA|Estação das flores
AMIZADE|Laço entre amigos
SAUDADE|Falta que sentimos de quem está longe
ALEGRIA|Sentimento de quem está feliz
CORAGEM|Força para enfrentar o medo
ESPERANÇA|Acreditar que vai dar certo
MÚSICA|Arte dos sons
DANÇA|Mover o corpo no ritmo
PINTURA|Arte feita com tintas
CINEMA|Lugar para ver filmes na tela grande
TEATRO|Onde atores se apresentam ao vivo
CIRCO|Tem palhaço, malabarista e lona
PALHAÇO|Faz a plateia rir no circo
MÁGICO|Tira coelho da cartola
ELEFANTE|Animal com tromba
GIRAFA|Animal de pescoço muito longo
MACACO|Gosta de banana e de pular nos galhos
TATU|Animal com casco que cava buracos
PREÁ|Pequeno roedor do sertão
CORUJA|Ave que enxerga no escuro
ABELHA|Produz o mel
FORMIGA|Inseto que trabalha em grupo
BORBOLETA|Inseto de asas coloridas
TARTARUGA|Animal de casco, muito lento
BALEIA|O maior animal do mar
GOLFINHO|Mamífero marinho brincalhão
CAVALO|Animal que se monta
OVELHA|Animal que dá lã
JACARÉ|Réptil de dentes afiados que vive nos rios
SORVETE|Doce gelado
CHOCOLATE|Doce feito de cacau
PIPOCA|Milho que estoura na panela
BANANA|Fruta amarela em cacho
MANGA|Fruta doce de caroço grande
GOIABA|Fruta de miolo vermelho que vira doce
MELANCIA|Verde por fora e vermelha por dentro
LARANJA|Fruta cítrica do suco
ABACAXI|Fruta que tem coroa
MÉDICO|Cuida da saúde das pessoas
PROFESSOR|Ensina na escola
BOMBEIRO|Apaga incêndios
PADEIRO|Faz o pão de cada dia
CARTEIRO|Entrega as cartas
INTERNET|Rede que liga computadores do mundo todo
TECLADO|Tem as teclas para digitar
PAPAGAIO|Ave que imita a fala das pessoas
PIPA|Brinquedo que voa preso a uma linha
PIÃO|Brinquedo que gira no chão
BONECA|Brinquedo em forma de gente
PETECA|Brinquedo de penas batido com a mão
TRIÂNGULO|Instrumento de metal do trio de forró
XILOGRAVURA|Gravura em madeira que ilustra o cordel
CANGACEIRO|Integrante do bando de Lampião
BANDEIRINHA|Enfeite colorido das festas juninas
CALENDÁRIO|Mostra os dias, semanas e meses
COMPUTADOR|Máquina de processar dados
AGRICULTOR|Quem planta e colhe na roça`.split('\n').map(l => { const [p, d] = l.split('|'); return { p, d, n: semAcento(p).replace(/[^A-Z]/g, '') }; });
function palavrasDoDia() {
  const N = PALAVRAS.length, k = numDia() * 5, ciclo = Math.floor(k / N), ord = embaralhar([...Array(N).keys()], rng(hashN('palavras-ciclo-' + ciclo)));
  const lista = []; for (let i = 0; i < 5; i++) { let idx = (k + i) % N; if (Math.floor((k + i) / N) !== ciclo) { const o2 = embaralhar([...Array(N).keys()], rng(hashN('palavras-ciclo-' + (ciclo + 1)))); lista.push(PALAVRAS[o2[idx]]); } else lista.push(PALAVRAS[ord[idx]]); }
  // as letras de cada palavra vêm embaralhadas do mesmo jeito para todo mundo (e nunca na ordem certa)
  return lista.map((w, i) => { const r = rng(hashN(diaHoje() + w.n + i)); let l; let t = 0; do { l = embaralhar(w.n.split(''), r); t++; } while (l.join('') === w.n && t < 10); return { p: w.p, d: w.d, n: w.n, letras: l }; });
}

/* =====================================================================
   MEMÓRIA DO SERTÃO
   ===================================================================== */
const FIGURAS = ['🌵', '🐐', '🪗', '⛵', '🌴', '☀️', '🥥', '🎣', '🌽', '🐓', '🦜', '🥁', '👒', '🔥', '🏖️', '🐴'];

/* ---------- rede ---------- */
function redeTela(codigo, fb, aoReceber) {
  const ultimo = {}, p2p = new Map(), viaFs = new Set(); let bc = null, peer = null, unsub = null, parado = false, fsT = 0, fsPend = null, fsTimer = null;
  const receber = (m, envio) => { if (!m || !m.pid || typeof m.s !== 'number') return; if (envio) p2p.set(m.pid, envio); if (m.s <= (ultimo[m.pid] || 0)) return; ultimo[m.pid] = m.s; aoReceber(m); };
  try { bc = new BroadcastChannel('qp-dia-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'tela') receber(m, d => bc.postMessage(d)); }; } catch (e) {}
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
    fs.setDoc(fs.doc(f.db, 'jogos', codigo), { jogo: 'diarios', criado: Date.now(), st: '' }).catch(e => console.warn('jogos', e.code || e));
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
  try { bc = new BroadcastChannel('qp-dia-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'ctl' && m.st) chegou(m.st); }; } catch (e) {}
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
.dj{position:fixed;inset:0;z-index:9000;background:radial-gradient(circle at 50% 0%,#16406e,#0c1a33 60%,#0b0714);color:#fff;font-family:Poppins,Arial,sans-serif;overflow:auto;user-select:none;-webkit-user-select:none}
.dj *{box-sizing:border-box}
.dj-x{position:fixed;top:12px;right:12px;z-index:5;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:999px;padding:7px 14px;font:600 13px Poppins,Arial;cursor:pointer}
.dj-w{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:clamp(14px,2.4vw,36px);gap:clamp(10px,1.6vw,20px);text-align:center}
.dj h1{font-size:clamp(34px,6vw,80px);margin:0;line-height:1;font-weight:800;letter-spacing:-.02em}
.dj h1 span{color:#ffd43b}
.dj h2{font-size:clamp(20px,2.8vw,38px);margin:0}
.dj p{margin:0;color:#cfe0f5;font-size:clamp(14px,1.5vw,20px)}
.dj-btn{font:800 clamp(15px,1.8vw,24px) Poppins,Arial;color:#1a1300;background:#ffd43b;border:none;border-radius:16px;padding:clamp(12px,1.4vw,20px) clamp(20px,2.6vw,40px);cursor:pointer;box-shadow:0 6px 0 #b8901a}
.dj-btn.sec{background:#1f3558;color:#fff;box-shadow:0 6px 0 #0d1b31}
.dj-btn.ok{background:#2fd67a;box-shadow:0 6px 0 #1a8a4c}
.dj-btn:active{transform:translateY(4px);box-shadow:none}
.dj-btn[disabled]{opacity:.35}
.dj-row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.dj-chip{background:rgba(255,255,255,.1);border-radius:999px;padding:6px 14px;display:inline-flex;gap:8px;align-items:center;font-size:clamp(13px,1.4vw,18px)}
.dj-dot{width:12px;height:12px;border-radius:50%;display:inline-block}
.dj-lobby{display:grid;grid-template-columns:auto 1fr;gap:clamp(18px,3vw,44px);align-items:center;text-align:left;background:rgba(10,20,40,.7);border:1px solid rgba(255,255,255,.14);border-radius:26px;padding:clamp(18px,3vw,40px)}
.dj-qr{background:#fff;border-radius:18px;padding:14px;width:clamp(170px,22vw,290px);aspect-ratio:1}.dj-qr svg{width:100%;height:100%}
.dj-code{font-size:clamp(30px,4vw,60px);font-weight:800;letter-spacing:.18em;color:#ffd43b}
.dj-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:14px}
.dj-slot{border:2px dashed rgba(255,255,255,.25);border-radius:14px;padding:12px 6px;text-align:center;color:#9fb3cf;font-size:14px}.dj-slot.on{border-style:solid;color:#fff}
/* sudoku */
.sd{display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(9,1fr);width:min(92vw,62vh,600px);aspect-ratio:1;background:#0b1a30;border:4px solid #e8f1ff;border-radius:10px;overflow:hidden}
.sd b{display:flex;min-height:0;min-width:0;line-height:1;overflow:hidden;align-items:center;justify-content:center;font-size:clamp(18px,min(4.6vw,4.4vh),40px);font-weight:600;color:#9fd0ff;border-right:1px solid #35507a;border-bottom:1px solid #35507a;background:#102542;cursor:pointer;position:relative}
.sd b.fixo{color:#fff;font-weight:800;background:#16304f}
.sd b.c3{border-right:3px solid #e8f1ff}.sd b.r3{border-bottom:3px solid #e8f1ff}
.sd b.mesmo{background:#1d4270}.sd b.cur{background:#2c5d99}
.sd b.err{color:#ff7d8c}
.sd b i{position:absolute;inset:2px;border:3px solid;border-radius:4px;pointer-events:none}
.sd-num{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;width:min(94vw,720px)}@media (max-width:700px){.sd-num{grid-template-columns:repeat(5,1fr)}}
.sd-num button{font:800 clamp(18px,2.2vw,28px) Poppins,Arial;padding:clamp(8px,1vw,12px) 0;border-radius:12px;border:none;background:#1f3558;color:#fff;cursor:pointer}
.sd-num button.feito{opacity:.3}
/* palavras */
.pl-dica{font-size:clamp(20px,3vw,42px);font-weight:800;max-width:1000px;line-height:1.2}
.pl-slots{display:flex;gap:clamp(4px,.8vw,10px);justify-content:center;flex-wrap:wrap}
.pl-slots b{width:clamp(34px,5.6vw,74px);aspect-ratio:1;border-radius:12px;border:3px solid #4a6a99;display:flex;align-items:center;justify-content:center;font-size:clamp(20px,3.6vw,46px);font-weight:800;background:#0f2340}
.pl-slots b.dica{color:#ffd43b;border-color:#ffd43b}
.pl-slots.ok b{background:#1f8f4e;border-color:#6dffad}
.pl-slots.erro{animation:pltreme .4s}
@keyframes pltreme{0%,100%{transform:translateX(0)}25%{transform:translateX(-10px)}75%{transform:translateX(10px)}}
.pl-letras{display:flex;gap:clamp(6px,1vw,12px);justify-content:center;flex-wrap:wrap;max-width:900px}
.pl-letras button{width:clamp(44px,6.4vw,84px);aspect-ratio:1;border-radius:14px;border:none;background:#ffd43b;color:#1a1300;font:800 clamp(22px,3.6vw,46px) Poppins,Arial;cursor:pointer;box-shadow:0 5px 0 #b8901a}
.pl-letras button.usada{opacity:.18;box-shadow:none}
.pl-prog{display:flex;gap:8px;justify-content:center}.pl-prog i{width:clamp(26px,3vw,40px);height:8px;border-radius:9px;background:rgba(255,255,255,.18)}.pl-prog i.ok{background:#2fd67a}.pl-prog i.at{background:#ffd43b}
.pl-pns{display:grid;gap:clamp(10px,1.4vw,18px);width:min(96vw,1400px)}.pl-pns.n2,.pl-pns.n3,.pl-pns.n4{grid-template-columns:1fr 1fr}.pl-pn{background:rgba(10,20,40,.7);border:3px solid var(--c);border-radius:20px;padding:clamp(10px,1.4vw,20px);display:flex;flex-direction:column;gap:10px;align-items:center}.pl-pn>b{font-size:clamp(14px,1.5vw,20px)}.pl-pns.n2 .pl-dica,.pl-pns.n3 .pl-dica,.pl-pns.n4 .pl-dica{font-size:clamp(16px,2vw,28px)}.pl-pns.n3 .pl-slots b,.pl-pns.n4 .pl-slots b,.pl-pns.n2 .pl-slots b{width:clamp(26px,3.4vw,52px);font-size:clamp(16px,2.4vw,32px)}
.pl-placar{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
/* memória */
.mm{display:grid;gap:clamp(6px,1vw,14px);width:min(94vw,var(--mw,640px))}
.mm button{aspect-ratio:1;border-radius:clamp(10px,1.4vw,18px);border:none;cursor:pointer;font-size:clamp(28px,min(7vw,7vh),70px);display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#ffd43b,#f59e0b);box-shadow:0 5px 0 #a86b0a;transition:transform .2s}
.mm button span{opacity:0}
.mm button.aberta,.mm button.par{background:#fff;box-shadow:0 5px 0 #b6c3d6}
.mm button.aberta span,.mm button.par span{opacity:1}
.mm button.par{opacity:.55}
.mm button.cur{outline:5px solid #3f8cff;outline-offset:2px}
@media (max-width:700px){.dj-lobby{grid-template-columns:1fr;justify-items:center;text-align:center}.dj-slots{grid-template-columns:repeat(2,1fr)}}
/* controle no celular */
.djc{position:fixed;inset:0;z-index:9500;background:#0c1626;color:#fff;font-family:Poppins,Arial,sans-serif;display:flex;flex-direction:column;overflow:auto;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.djc *{box-sizing:border-box}
.djc-top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:4px solid var(--c,#555)}
.djc-top b{display:block;font-size:16px}.djc-top small{color:#9fb3cf;font-size:12px}
.djc-top button{margin-left:auto;background:none;border:1px solid rgba(255,255,255,.25);color:#ddd;border-radius:999px;padding:5px 11px;font:500 12px Poppins,Arial}
.djc-c{flex:1;display:flex;flex-direction:column;gap:12px;padding:14px;justify-content:center;align-items:center;text-align:center}
.djc-c h2{margin:0;font-size:21px}.djc-c p{margin:0;color:#cfe0f5;font-size:14px}
.djc-dp{position:relative;width:180px;height:180px}
.djc-dp button{position:absolute;width:60px;height:60px;border:none;border-radius:12px;background:#1f3558;color:#fff;font-size:24px;box-shadow:0 4px 0 #0a1424}
.djc-dp .u{left:60px;top:0}.djc-dp .d{left:60px;bottom:0}.djc-dp .l{left:0;top:60px}.djc-dp .r{right:0;top:60px}
.djc button:active{transform:translateY(3px);box-shadow:none}
.djc-entrar{flex:1;display:flex;flex-direction:column;justify-content:center;padding:26px;gap:14px}
.djc-entrar input{font:600 22px Poppins,Arial;padding:14px 16px;border-radius:14px;border:2px solid #2a4570;background:#13233d;color:#fff;width:100%}
`;

/* =====================================================================
   A MESA: casca comum aos três jogos (início, sala com QR, jogadores, rede) + o jogo escolhido
   ===================================================================== */
const JOGOS = { sudoku: { nome: 'Sudoku do Dia', pre: 'S' }, palavras: { nome: 'Palavra do Dia', pre: 'P' }, memoria: { nome: 'Memória do Sertão', pre: 'M' } };
function novoCodigo(pre) { let s = pre; for (let i = 0; i < 3; i++) s += LETRAS[Math.floor(Math.random() * LETRAS.length)]; return s; }
function qrHTML(url) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e) { return ''; } }

function iniciarMesa(op) {
  css('dj-css', CSS);
  const qual = op.jogo, J = JOGOS[qual];
  const raiz = document.createElement('div'); raiz.className = 'dj'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let vivo = true, rede = null, codigo = '', relogio = null;
  const S = { tela: 'inicio', modo: 'solo', jog: [], nivel: 0, t0: 0, fimT: 0 };
  const novoJog = (pid, nome, slot) => ({ pid, slot, nome: (nome || 'Jogador ' + (slot + 1)).slice(0, 14), pts: 0, visto: Date.now() });
  const p1 = () => S.jog.slice().sort((a, b) => a.slot - b.slot)[0];
  const jogDe = pid => (pid === 'local' || pid === 'tela') ? (S.modo === 'solo' ? S.jog[0] : (S.jog.find(j => j.pid === 'tela') || p1())) : S.jog.find(j => j.pid === pid);

  /* ------------------------------------------------------------------
     SUDOKU
     ------------------------------------------------------------------ */
  const SD = {
    comecar() { const z = sudokuDoDia(S.nivel); this.p = z.p; this.sol = z.sol; this.v = z.p.slice(); this.err = 0; this.dono = new Array(81).fill(-1); S.jog.forEach((j, i) => { j.cur = 40 + (i % 2 ? 1 : -1) * (i ? 1 : 0); j.pts = 0; }); },
    acao(j, k, d) {
      if (k === 'mover') { const r = (j.cur / 9) | 0, c = j.cur % 9; const m = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[d]; if (!m) return; j.cur = ((r + m[0] + 9) % 9) * 9 + (c + m[1] + 9) % 9; return desenhar(); }
      if (k === 'cel') { j.cur = clamp(+d, 0, 80); return desenhar(); }
      if (k === 'num') {
        const i = j.cur, n = +d; if (this.p[i] || this.v[i] === this.sol[i]) return; this.v[i] = n;
        if (n === this.sol[i]) { this.dono[i] = j.slot; j.pts += 10; SOM.ok(); if (this.v.every((x, q) => x === this.sol[q])) return terminar(); }
        else { this.err++; j.pts = Math.max(0, j.pts - 5); SOM.erro(); }
        return desenhar();
      }
      if (k === 'apagar') { const i = j.cur; if (!this.p[i] && this.v[i] !== this.sol[i]) { this.v[i] = 0; desenhar(); } }
    },
    tecla(e, j) { const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key]; if (m) { e.preventDefault(); return this.acao(j, 'mover', m); } if (/^[1-9]$/.test(e.key)) return this.acao(j, 'num', +e.key); if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') return this.acao(j, 'apagar'); },
    html() {
      const meu = jogDe('tela'), sel = meu ? meu.cur : -1, val = sel >= 0 ? this.v[sel] : 0, cont = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; this.v.forEach((x, i) => { if (x && x === this.sol[i]) cont[x]++; });
      let g = ''; for (let i = 0; i < 81; i++) { const r = (i / 9) | 0, c = i % 9, x = this.v[i], fixo = !!this.p[i], err = x && x !== this.sol[i];
        const curs = S.jog.filter(q => q.cur === i).map(q => `<i style="border-color:${S.modo === 'solo' ? '#ffd43b' : CORES[q.slot]}"></i>`).join('');
        g += `<b class="${fixo ? 'fixo' : ''} ${c % 3 === 2 && c < 8 ? 'c3' : ''} ${r % 3 === 2 && r < 8 ? 'r3' : ''} ${i === sel ? 'cur' : val && x === val ? 'mesmo' : ''} ${err ? 'err' : ''}" data-cel="${i}" style="${!fixo && x && !err && S.modo === 'grupo' && this.dono[i] >= 0 ? 'color:' + CORES[this.dono[i]] : ''}">${x || ''}${curs}</b>`; }
      return `${barra()}<div class="sd">${g}</div><div class="sd-num">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-num="${n}" class="${cont[n] >= 9 ? 'feito' : ''}">${n}</button>`).join('')}<button type="button" data-apagar>⌫</button></div>
        <p style="font-size:13px">${ehCelular() ? 'Toque numa casa e depois no número.' : 'Setas ou clique para escolher a casa; números 1 a 9 para preencher; Backspace apaga.'}</p>`;
    },
    estado(j) { return { tipo: 'sudoku', cur: j ? j.cur : 0, v: this.v.map((x, i) => x && x === this.sol[i] ? x : x ? -x : 0).join(','), p: this.p.map(x => x ? 1 : 0).join('') }; },
    info() { return `Sudoku ${SUDOKU_NIVEIS[S.nivel].n} · ${this.err} erro${this.err === 1 ? '' : 's'}`; },
    resultado() { return { t: S.fimT, err: this.err }; }
  };

  /* ------------------------------------------------------------------
     PALAVRA DO DIA (cada jogador avança no seu ritmo; na TV vira corrida)
     ------------------------------------------------------------------ */
  const PL = {
    comecar() { this.ws = palavrasDoDia(); S.jog.forEach(j => { j.pts = 0; j.w = 0; j.sel = []; j.fix = []; j.dicas = 0; j.erroT = 0; j.okT = 0; j.fim = false; }); },
    acao(j, k, d) {
      if (j.fim) return; const w = this.ws[j.w];
      if (k === 'letra') { const i = +d; if (j.sel.indexOf(i) >= 0 || j.fix.indexOf(i) >= 0 || j.sel.length + j.fix.length >= w.n.length) return; j.sel.push(i); SOM.clique(); this.checar(j); return desenhar(); }
      if (k === 'apagar') { j.sel.pop(); return desenhar(); }
      if (k === 'limpar') { j.sel = []; return desenhar(); }
      if (k === 'dica') { // revela a próxima letra certa
        const pos = this.montada(j); let p = 0; while (p < w.n.length && pos[p] === w.n[p]) p++; if (p >= w.n.length) return;
        j.sel = []; const prefixo = w.n.slice(0, p + 1); j.fix = []; const usados = [];
        for (const ch of prefixo) { const idx = w.letras.findIndex((l, q) => l === ch && usados.indexOf(q) < 0); usados.push(idx); j.fix.push(idx); }
        j.dicas++; SOM.clique(); this.checar(j); return desenhar();
      }
    },
    montada(j) { const w = this.ws[j.w]; return j.fix.concat(j.sel).map(i => w.letras[i]).join(''); },
    checar(j) {
      const w = this.ws[j.w], m = this.montada(j); if (m.length < w.n.length) return;
      if (m === w.n) { const pts = Math.max(20, 100 - j.dicas * 25); j.pts += pts; j.okT = Date.now(); SOM.ok(); const jj = j; setTimeout(() => { if (!vivo) return; jj.w++; jj.sel = []; jj.fix = []; jj.dicas = 0; if (jj.w >= 5) { jj.fim = true; if (S.jog.every(q => q.fim)) return terminar(); } desenhar(); }, 900); }
      else { j.erroT = Date.now(); SOM.erro(); setTimeout(() => { if (!vivo) return; j.sel = []; desenhar(); }, 600); }
    },
    tecla(e, j) { if (j.fim) return; const w = this.ws[j.w]; if (e.key === 'Backspace') return this.acao(j, 'apagar'); if (e.key === '?' || e.key === '/') return this.acao(j, 'dica'); const ch = semAcento(e.key); if (/^[A-Z]$/.test(ch)) { const i = w.letras.findIndex((l, q) => l === ch && j.sel.indexOf(q) < 0 && j.fix.indexOf(q) < 0); if (i >= 0) this.acao(j, 'letra', i); } },
    blocoJog(j, grande) {
      if (j.fim) return `<h2>Você montou as 5 palavras de hoje! 🎉</h2>`;
      const w = this.ws[j.w], m = this.montada(j), okA = j.okT && Date.now() - j.okT < 900, erA = j.erroT && Date.now() - j.erroT < 600;
      return `<div class="pl-prog">${this.ws.map((x, i) => `<i class="${i < j.w ? 'ok' : i === j.w ? 'at' : ''}"></i>`).join('')}</div>
        <p>Palavra ${j.w + 1} de 5 · ${w.n.length} letras</p><div class="pl-dica">${esc(w.d)}</div>
        <div class="pl-slots ${okA ? 'ok' : ''} ${erA ? 'erro' : ''}">${w.n.split('').map((_, i) => `<b class="${i < j.fix.length ? 'dica' : ''}">${m[i] || ''}</b>`).join('')}</div>
        ${grande ? `<div class="pl-letras">${w.letras.map((l, i) => `<button type="button" data-letra="${i}" class="${j.sel.indexOf(i) >= 0 || j.fix.indexOf(i) >= 0 ? 'usada' : ''}">${l}</button>`).join('')}</div>
        <div class="dj-row"><button class="dj-btn sec" type="button" data-pl="apagar">⌫ Apagar</button><button class="dj-btn sec" type="button" data-pl="dica">💡 Dica (−25)</button></div>` : ''}`;
    },
    html() {
      if (S.modo === 'solo') return `${barra()}${this.blocoJog(S.jog[0], true)}<p style="font-size:13px">${ehCelular() ? '' : 'Digite as letras no teclado. Backspace apaga, ? pede dica.'}</p>`;
      // na TV: cada jogador tem um painel com a dica e a palavra que ele está montando no celular
      const pn = j => { if (j.fim) return `<div class="pl-pn" style="--c:${CORES[j.slot]}"><b><span class="dj-dot" style="background:${CORES[j.slot]}"></span> ${esc(j.nome)} · ${j.pts} pts</b><h2>Terminou! 🎉</h2></div>`;
        const w = this.ws[j.w], m = this.montada(j), okA = j.okT && Date.now() - j.okT < 900, erA = j.erroT && Date.now() - j.erroT < 600;
        return `<div class="pl-pn" style="--c:${CORES[j.slot]}"><b><span class="dj-dot" style="background:${CORES[j.slot]}"></span> ${esc(j.nome)} · ${j.pts} pts · palavra ${j.w + 1}/5</b><div class="pl-dica">${esc(w.d)}</div>
          <div class="pl-slots ${okA ? 'ok' : ''} ${erA ? 'erro' : ''}">${w.n.split('').map((_, i) => `<b class="${i < j.fix.length ? 'dica' : ''}">${m[i] || ''}</b>`).join('')}</div></div>`; };
      return `${barra()}<div class="pl-pns n${S.jog.length}">${S.jog.slice().sort((a, b) => a.slot - b.slot).map(pn).join('')}</div><p>Monte a palavra com as letras do seu celular. Quem fizer as 5 com mais pontos vence.</p>`;
    },
    estado(j) { if (!j) return { tipo: 'palavras' }; const w = this.ws[Math.min(j.w, 4)]; return { tipo: 'palavras', fim: j.fim ? 1 : 0, w: j.w, d: w.d, len: w.n.length, l: w.letras, sel: j.sel, fix: j.fix, m: this.montada(j), ok: j.okT && Date.now() - j.okT < 900 ? 1 : 0, er: j.erroT && Date.now() - j.erroT < 600 ? 1 : 0 }; },
    info() { const j = S.jog[0]; return S.modo === 'solo' ? `Palavra do Dia · ${j.pts} pontos` : 'Palavra do Dia'; },
    resultado() { return { t: S.fimT, pts: S.jog[0].pts }; }
  };

  /* ------------------------------------------------------------------
     MEMÓRIA (na vez de cada um; acertou o par, joga de novo)
     ------------------------------------------------------------------ */
  const MM = {
    comecar() { const pares = S.modo === 'solo' && ehCelular() ? 8 : 10; this.cartas = embaralhar(FIGURAS.slice(0, 16).sort(() => Math.random() - .5).slice(0, pares).reduce((a, f) => a.concat([f, f]), [])); this.par = this.cartas.map(() => -1); this.abertas = []; this.vez = 0; this.cur = 0; this.trava = false; this.jogadas = 0; S.jog.forEach(j => { j.pts = 0; }); this.cols = this.cartas.length === 16 ? 4 : 5; },
    acao(j, k, d) {
      if (S.modo === 'grupo' && S.jog[this.vez] !== j) return;
      if (k === 'mover') { const m = { up: -this.cols, down: this.cols, left: -1, right: 1 }[d]; if (m) { this.cur = (this.cur + m + this.cartas.length) % this.cartas.length; desenhar(); } return; }
      if (k === 'ok') return this.virar(j, this.cur);
      if (k === 'carta') { this.cur = +d; return this.virar(j, +d); }
    },
    virar(j, i) {
      if (this.trava || this.par[i] >= 0 || this.abertas.indexOf(i) >= 0) return; this.abertas.push(i); SOM.clique();
      if (this.abertas.length === 2) {
        this.jogadas++; const [a, b] = this.abertas;
        if (this.cartas[a] === this.cartas[b]) { this.par[a] = this.par[b] = j.slot; j.pts++; this.abertas = []; SOM.ok(); if (this.par.every(x => x >= 0)) { desenhar(); return setTimeout(terminar, 700); } }
        else { this.trava = true; setTimeout(() => { if (!vivo) return; this.abertas = []; this.trava = false; if (S.modo === 'grupo') this.vez = (this.vez + 1) % S.jog.length; desenhar(); }, 1100); }
      }
      desenhar();
    },
    tecla(e, j) { const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key]; if (m) { e.preventDefault(); return this.acao(j, 'mover', m); } if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.acao(j, 'ok'); } },
    html() {
      const a = S.jog[this.vez];
      return `${barra()}${S.modo === 'grupo' ? `<h2>Vez de <span style="color:${CORES[a.slot]}">${esc(a.nome)}</span></h2>` : ''}
        <div class="mm" style="grid-template-columns:repeat(${this.cols},1fr);--mw:${this.cols === 4 ? 'min(560px,70vh)' : 'min(860px,90vh)'}">${this.cartas.map((f, i) => `<button type="button" data-carta="${i}" class="${this.par[i] >= 0 ? 'par' : this.abertas.indexOf(i) >= 0 ? 'aberta' : ''} ${i === this.cur && !ehCelular() ? 'cur' : ''}" style="${this.par[i] >= 0 && S.modo === 'grupo' ? 'box-shadow:0 0 0 4px ' + CORES[this.par[i]] : ''}"><span>${f}</span></button>`).join('')}</div>`;
    },
    estado(j) { return { tipo: 'memoria', vez: S.jog[this.vez] ? S.jog[this.vez].pid : '', cols: this.cols, c: this.cartas.map((f, i) => this.par[i] >= 0 || this.abertas.indexOf(i) >= 0 ? f : '').join('|'), par: this.par.map(x => x >= 0 ? 1 : 0).join('') }; },
    info() { return S.modo === 'solo' ? `Memória · ${this.jogadas} jogadas · ${S.jog[0].pts} pares` : 'Memória do Sertão'; },
    resultado() { return { t: S.fimT, jogadas: this.jogadas }; }
  };
  const JG = { sudoku: SD, palavras: PL, memoria: MM }[qual];

  /* ----- fluxo ----- */
  function comecar() { S.tela = 'jogo'; S.t0 = Date.now(); JG.comecar(); desenhar(); clearInterval(relogio); relogio = setInterval(() => { const e = raiz.querySelector('[data-relogio]'); if (e && S.tela === 'jogo') e.textContent = '⏱ ' + fmtT((Date.now() - S.t0) / 1000); }, 500); }
  function terminar() {
    if (S.tela !== 'jogo') return; S.tela = 'fim'; S.fimT = Math.round((Date.now() - S.t0) / 1000); clearInterval(relogio); SOM.fim();
    if (S.modo === 'solo' && qual !== 'memoria') { const k = qual + '-' + diaHoje() + (qual === 'sudoku' ? '-' + S.nivel : ''); DADOS[k] = JG.resultado(); const s = DADOS.seq || {}; DADOS.seq = s; gravar(DADOS); }
    desenhar();
  }
  function barra() {
    const chips = S.modo === 'grupo' ? S.jog.map(j => `<span class="dj-chip"><span class="dj-dot" style="background:${CORES[j.slot]}"></span>${esc(j.nome)} · ${j.pts}</span>`).join('') : '';
    return `<div class="dj-row"><span class="dj-chip">${esc(JG.info())}</span><span class="dj-chip" data-relogio>⏱ ${fmtT((Date.now() - S.t0) / 1000)}</span>${chips}</div>`;
  }
  function feitoHoje(n) { const k = qual + '-' + diaHoje() + (qual === 'sudoku' ? '-' + n : ''); return DADOS[k]; }

  function desenhar() {
    if (!vivo) return; let h = '';
    if (S.tela === 'inicio') {
      const titulo = { sudoku: 'Sudoku do <span>Dia</span>', palavras: 'Palavra do <span>Dia</span>', memoria: 'Memória do <span>Sertão</span>' }[qual];
      const sub = { sudoku: 'Três sudokus novos todo dia, iguais para todo mundo. Complete a grade com números de 1 a 9 sem repetir na linha, na coluna e no quadrado.', palavras: 'Cinco palavras novas todo dia. Leia a dica e monte a palavra com as letras embaralhadas.', memoria: 'Encontre os pares de figuras do Nordeste. Em grupo, quem acha o par joga de novo.' }[qual];
      const niveis = qual === 'sudoku' ? `<div class="dj-row">${SUDOKU_NIVEIS.map((n, i) => { const f = feitoHoje(i); return `<button type="button" class="dj-btn ${S.nivel === i ? '' : 'sec'}" data-nivel="${i}">${n.n}${f ? ' ✓ ' + fmtT(f.t) : ''}</button>`; }).join('')}</div>` : '';
      const feito = qual === 'palavras' && feitoHoje() ? `<p>✓ Você já fez as palavras de hoje: ${feitoHoje().pts} pontos em ${fmtT(feitoHoje().t)}.</p>` : '';
      h = `<h1>${titulo}</h1><p style="max-width:780px">${sub}</p>${niveis}${feito}
        <div class="dj-row"><button class="dj-btn" data-a="solo">Jogar neste aparelho</button>${ehCelular() ? '<button class="dj-btn sec" data-a="entrar">Entrar no jogo da TV</button>' : '<button class="dj-btn sec" data-a="grupo">Jogar na TV com celulares</button>'}</div>
        ${qual !== 'memoria' ? `<p style="font-size:14px">${qual === 'sudoku' ? 'Novos sudokus' : 'Novas palavras'} em ${faltaTxt()}.</p>` : ''}`;
    } else if (S.tela === 'lobby') {
      const url = location.origin + '/jogar/' + codigo;
      h = `<div class="dj-lobby"><div class="dj-qr">${qrHTML(url)}</div><div><h2>${esc(J.nome)} em grupo</h2><p style="margin-top:8px">Leia o QR Code com o celular ou abra <b>${esc(location.host)}/jogar</b> e digite:</p><div class="dj-code">${codigo}</div>
        <p>${qual === 'sudoku' ? 'Cada um tem o seu cursor e ganha pontos pelas casas que acertar.' : qual === 'palavras' ? 'Corrida: a dica e a palavra de cada um aparecem na TV; no celular ficam só as letras.' : 'Cada um na sua vez; quem acha o par joga de novo.'}</p>
        <div class="dj-slots">${[0, 1, 2, 3].map(s => { const j = S.jog.find(x => x.slot === s); return `<div class="dj-slot ${j ? 'on' : ''}"><span class="dj-dot" style="background:${CORES[s]};${j ? '' : 'opacity:.3'}"></span><br>${j ? esc(j.nome) : 'Jogador ' + (s + 1)}</div>`; }).join('')}</div>
        <div class="dj-row" style="margin-top:16px;justify-content:flex-start">${S.jog.length ? '<button class="dj-btn" data-a="comecar">Começar</button>' : ''}<button class="dj-btn sec" data-a="voltar">Voltar</button></div></div></div>`;
    } else if (S.tela === 'jogo') h = JG.html();
    else if (S.tela === 'fim') {
      const ord = S.jog.slice().sort((a, b) => b.pts - a.pts);
      const msg = S.modo === 'grupo' ? `<h1><span style="color:${CORES[ord[0].slot]}">${esc(ord[0].nome)}</span> venceu!</h1><div class="dj-row">${ord.map((j, i) => `<span class="dj-chip">${i + 1}º <span class="dj-dot" style="background:${CORES[j.slot]}"></span>${esc(j.nome)} · ${j.pts} ${qual === 'memoria' ? 'pares' : 'pts'}</span>`).join('')}</div>`
        : qual === 'sudoku' ? `<h1>Sudoku <span>completo!</span></h1><p>${SUDOKU_NIVEIS[S.nivel].n} em ${fmtT(S.fimT)} com ${SD.err} erro${SD.err === 1 ? '' : 's'}.</p>`
        : qual === 'palavras' ? `<h1>Palavras <span>montadas!</span></h1><p>${S.jog[0].pts} pontos em ${fmtT(S.fimT)}.</p>`
        : `<h1>Você <span>conseguiu!</span></h1><p>Todos os pares em ${MM.jogadas} jogadas e ${fmtT(S.fimT)}.</p>`;
      h = `${msg}${qual !== 'memoria' ? `<p>Volte amanhã: ${qual === 'sudoku' ? 'novos sudokus' : 'novas palavras'} em ${faltaTxt()}.</p>` : ''}<div class="dj-row"><button class="dj-btn" data-a="denovo">${qual === 'memoria' ? 'Jogar de novo' : 'Voltar ao início'}</button><button class="dj-btn sec" data-a="sair">Sair</button></div>`;
    }
    raiz.innerHTML = '<button class="dj-x" type="button" data-a="sair">✕ Sair</button><div class="dj-w">' + h + '</div>';
    emitir();
  }

  /* ----- ações ----- */
  function acao(pid, k, d) {
    somIniciar(); const j = jogDe(pid), ehP1 = pid === 'local' || pid === 'tela' || (p1() && p1().pid === pid);
    if (k === 'sair') return op.sair && op.sair();
    if (k === 'comecar' && S.tela === 'lobby' && ehP1 && S.jog.length) return comecar();
    if (k === 'denovo' && S.tela === 'fim' && ehP1) { if (qual === 'memoria') return comecar(); S.tela = S.modo === 'grupo' ? 'lobby' : 'inicio'; return desenhar(); }
    if (S.tela === 'jogo' && j) JG.acao(j, k, d);
  }
  function aoMsg(m) {
    let j = S.jog.find(x => x.pid === m.pid);
    if (m.k === 'oi' || m.k === 'nome') { if (!j && S.tela === 'lobby') { const livres = [0, 1, 2, 3].filter(s => !S.jog.some(x => x.slot === s)); if (livres.length) { S.jog.push(novoJog(m.pid, m.nome, livres[0])); SOM.ok(); } } else if (j && m.nome) j.nome = String(m.nome).slice(0, 14); desenhar(); return; }
    if (!j) return; j.visto = Date.now(); if (m.k === 'ping') return; acao(m.pid, m.k, m.d);
  }
  raiz.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-nivel],[data-cel],[data-num],[data-apagar],[data-letra],[data-pl],[data-carta]'); if (!b) return; somIniciar();
    const a = b.dataset.a;
    if (a === 'solo') { S.modo = 'solo'; S.jog = [novoJog('tela', 'Você', 0)]; return comecar(); }
    if (a === 'grupo') { S.modo = 'grupo'; S.jog = []; S.tela = 'lobby'; codigo = novoCodigo(J.pre); rede && rede.parar(); rede = redeTela(codigo, op.fb, aoMsg); return desenhar(); }
    if (a === 'entrar') return op.entrar && op.entrar();
    if (a === 'voltar') { rede && rede.parar(); rede = null; S.tela = 'inicio'; return desenhar(); }
    if (a) return acao('tela', a);
    if (b.dataset.nivel) { S.nivel = +b.dataset.nivel; return desenhar(); }
    if (b.dataset.cel) return acao('tela', 'cel', b.dataset.cel);
    if (b.dataset.num) return acao('tela', 'num', b.dataset.num);
    if (b.dataset.apagar !== undefined) return acao('tela', 'apagar');
    if (b.dataset.letra) return acao('tela', 'letra', b.dataset.letra);
    if (b.dataset.pl) return acao('tela', b.dataset.pl);
    if (b.dataset.carta) return acao('tela', 'carta', b.dataset.carta);
  });
  const kd = e => { if (S.tela !== 'jogo') return; const j = jogDe('tela'); if (j && !e.ctrlKey && !e.metaKey && !e.altKey) JG.tecla(e, j); };
  addEventListener('keydown', kd);

  /* ----- estado para os celulares ----- */
  let ultimo = '', ultimoT = 0;
  function emitir() {
    if (!rede || S.modo !== 'grupo') return;
    const st = { jogo: qual, tela: S.tela, p1: p1() ? p1().pid : '', jog: S.jog.map(j => ({ pid: j.pid, s: j.slot, n: j.nome, pts: j.pts })), g: S.tela === 'jogo' ? S.jog.reduce((o, j) => { o[j.pid] = JG.estado(j); return o; }, {}) : null };
    const s = JSON.stringify(st); if (s === ultimo && Date.now() - ultimoT < 2500) return; ultimo = s; ultimoT = Date.now(); rede.enviar(s);
  }
  const tVivo = setInterval(emitir, 2000);
  desenhar(); raiz._t = { S, JG, acao };
  return function parar() { vivo = false; clearInterval(relogio); clearInterval(tVivo); removeEventListener('keydown', kd); rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; const f = op.fb && op.fb(); if (codigo && f && f.db) f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo)).catch(() => {}); };
}

/* =====================================================================
   CONTROLE NO CELULAR (os três jogos)
   ===================================================================== */
function iniciarControle(op) {
  css('dj-css', CSS);
  const raiz = document.createElement('div'); raiz.className = 'djc'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let pid = ''; try { pid = sessionStorage.getItem('qp-dia-pid') || ''; } catch (e) {}
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('qp-dia-pid', pid); } catch (e) {} }
  let nome = ''; try { nome = localStorage.getItem('qp-golf-nome') || ''; } catch (e) {}
  const codigo = String(op.codigo || '').toUpperCase(); let rede = null, est = null, status = 'ligando', vivo = true, ultimoHTML = '';
  const enviar = (k, d) => { rede && rede.enviar({ k, d }); try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} };
  function entrar() {
    raiz.innerHTML = `<div class="djc-entrar"><h2 style="margin:0;font-size:26px">${esc((JOGOS[{ S: 'sudoku', P: 'palavras', M: 'memoria' }[codigo[0]]] || {}).nome || 'Jogo')}</h2><p style="color:#9fb3cf;margin:0">Seu nome no jogo:</p><input id="djN" maxlength="14" placeholder="Seu nome" value="${esc(nome)}"><button class="dj-btn" id="djOk">Entrar no jogo</button></div>`;
    const ok = () => { nome = (raiz.querySelector('#djN').value || '').trim().slice(0, 14); try { localStorage.setItem('qp-golf-nome', nome); } catch (e) {} ligar(); };
    raiz.querySelector('#djOk').onclick = ok; raiz.querySelector('#djN').addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
  }
  function ligar() { rede = redeControle(codigo, pid, op.fb, s => { try { est = JSON.parse(s); } catch (e) { return; } status = 'ok'; desenhar(); }, s => { status = s; desenhar(); }); setTimeout(() => rede && rede.enviar({ k: 'nome', nome }), 300); desenhar(); }
  const dpad = () => `<div class="djc-dp"><button class="u" data-k="mover" data-d="up">▲</button><button class="l" data-k="mover" data-d="left">◀</button><button class="r" data-k="mover" data-d="right">▶</button><button class="d" data-k="mover" data-d="down">▼</button></div>`;
  function desenhar() {
    if (!vivo || !rede) return;
    const eu = est && est.jog ? est.jog.find(j => j.pid === pid) : null; let c = '';
    if (!est || !eu) c = `<h2>${status === 'sem-tela' ? 'Não achei a tela ' + esc(codigo) : est ? 'Jogo cheio ou já começou' : 'Conectando…'}</h2><p>${status === 'sem-tela' ? 'Confira o código na TV.' : 'Deixe a tela do jogo aberta.'}</p>`;
    else if (est.tela === 'lobby') c = `<h2>Você entrou!</h2><p>${est.p1 === pid ? 'Quando todos entrarem, comece.' : 'Espere o Jogador 1 começar.'}</p>${est.p1 === pid ? '<button class="dj-btn" data-k="comecar">Começar</button>' : ''}`;
    else if (est.tela === 'fim') { const ord = est.jog.slice().sort((a, b) => b.pts - a.pts); c = `<h2>${ord[0].pid === pid ? 'Você venceu! 🏆' : esc(ord[0].n) + ' venceu!'}</h2><p>Você fez ${eu.pts} ${est.jogo === 'memoria' ? 'pares' : 'pontos'}.</p>${est.p1 === pid ? '<button class="dj-btn" data-k="denovo">Jogar de novo</button>' : ''}`; }
    else if (est.tela === 'jogo' && est.g && est.g[pid]) {
      const g = est.g[pid];
      if (g.tipo === 'sudoku') {
        const v = g.v.split(',').map(Number), p = g.p; let grade = '<div class="sd" style="width:min(92vw,46vh)">';
        for (let i = 0; i < 81; i++) { const r = (i / 9) | 0, cc = i % 9; grade += `<b data-k="cel" data-d="${i}" class="${p[i] === '1' ? 'fixo' : ''} ${cc % 3 === 2 && cc < 8 ? 'c3' : ''} ${r % 3 === 2 && r < 8 ? 'r3' : ''} ${i === g.cur ? 'cur' : ''} ${v[i] < 0 ? 'err' : ''}" style="font-size:min(4.4vw,2.6vh)">${v[i] ? Math.abs(v[i]) : ''}</b>`; }
        c = grade + `</div><div class="sd-num" style="width:min(94vw,420px);grid-template-columns:repeat(5,1fr)">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="num" data-d="${n}">${n}</button>`).join('')}<button data-k="apagar">⌫</button></div><p>Toque numa casa e no número (ou use as setas da TV).</p>`;
      } else if (g.tipo === 'palavras') {
        if (g.fim) c = '<h2>Você montou as 5 palavras! 🎉</h2><p>Espere os outros terminarem.</p>';
        else c = `<p>📺 Veja a dica e a palavra na TV · palavra ${g.w + 1} de 5</p><h2 style="color:${g.ok ? '#6dffad' : g.er ? '#ff8f9f' : '#fff'}">${g.ok ? 'Acertou!' : g.er ? 'Não é essa' : g.sel.length + g.fix.length + ' de ' + g.len + ' letras'}</h2>
          <div class="pl-letras">${g.l.map((l, i) => `<button data-k="letra" data-d="${i}" class="${g.sel.indexOf(i) >= 0 || g.fix.indexOf(i) >= 0 ? 'usada' : ''}" style="width:min(15vw,64px)">${l}</button>`).join('')}</div>
          <div class="dj-row"><button class="dj-btn sec" data-k="apagar">⌫ Apagar</button><button class="dj-btn sec" data-k="dica">💡 Dica</button></div>`;
      } else if (g.tipo === 'memoria') {
        const vez = g.vez === pid, cs = g.c.split('|');
        c = `<h2>${vez ? 'Sua vez! Escolha 2 cartas' : 'Espere a sua vez'}</h2><div class="mm" style="grid-template-columns:repeat(${g.cols},1fr);width:min(94vw,56vh)">${cs.map((f, i) => `<button ${vez ? `data-k="carta" data-d="${i}"` : ''} class="${g.par[i] === '1' ? 'par' : f ? 'aberta' : ''}" style="font-size:min(8vw,5vh)"><span>${f}</span></button>`).join('')}</div>`;
      }
    } else c = '<h2>Olhe a TV</h2>';
    const cor = eu ? CORES[eu.s] : '#555';
    const html = `<div class="djc-top" style="--c:${cor}"><span class="dj-dot" style="background:${cor};width:26px;height:26px"></span><div><b>${eu ? esc(eu.n) + ' · Jogador ' + (eu.s + 1) : 'Controle'}</b><small>${eu ? eu.pts + (est.jogo === 'memoria' ? ' pares' : ' pontos') : 'Código ' + esc(codigo)}</small></div><button data-k="sair">Sair</button></div><div class="djc-c">${c}</div>`;
    if (html !== ultimoHTML) { ultimoHTML = html; raiz.innerHTML = html; }
  }
  raiz.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; if (k === 'sair') return op.sair && op.sair(); enviar(k, b.dataset.d); });
  if (nome) ligar(); else entrar();
  return function parar() { vivo = false; rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; };
}

window.QPDiarios = {
  carregarLibs(base) { return Promise.all([script(base + 'lib/qrcode.js').catch(() => {}), script(base + 'lib/peerjs.min.js').catch(() => {})]); },
  mesa: iniciarMesa, controle: iniciarControle,
  _teste: { gerarSudoku, contarSolucoes, sudokuDoDia, palavrasDoDia, PALAVRAS }
};
})();
