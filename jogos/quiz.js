/* QuiPlus Games: Roda do Saber (perguntas e respostas)
   Joga no próprio aparelho (celular, tablet, computador) ou na TV com até 4 celulares de controle (QR Code).
   Roleta com os temas escolhidos, perguntas de 4 alternativas e ajudas: Cartas, Pesquisa (que pode errar) e Pular.
   A dificuldade sobe com o nível do jogador (guardado no aparelho) e ao longo da partida.
   Perguntas: banco fixo neste arquivo + perguntas novas criadas pela IA do site (Gemini), guardadas no aparelho,
   sem repetir as que a pessoa já viu. */
(function () {
'use strict';

const PEER_PRE = 'quiplus-quiz-';
const LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
const CORES = ['#ff4d5e', '#3f8cff', '#ffd43b', '#2fd67a'];
const NOMES_COR = ['Vermelho', 'Azul', 'Amarelo', 'Verde'];
const TEMPO = 30, VIDAS = 3;
const coracoes = v => '❤️'.repeat(Math.max(0, v)) + '🖤'.repeat(Math.max(0, VIDAS - v));
const ordemFinal = (a, b) => ((b.vidas != null ? b.vidas : b.v) > 0) - ((a.vidas != null ? a.vidas : a.v) > 0) || b.pts - a.pts; // quem sobrou vence; depois, pontos
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const embaralhar = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
const novoCodigo = () => { let s = 'Q'; for (let i = 0; i < 3; i++) s += LETRAS[Math.floor(Math.random() * LETRAS.length)]; return s; }; // começa com Q: o /jogar sabe que é este jogo
const hash = s => { let h = 0; s = String(s).toLowerCase(); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const ehCelular = () => window.matchMedia && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
function css(id, txt) { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = txt; document.head.appendChild(s); }
const carregados = {};
function script(src) { if (carregados[src]) return carregados[src]; return carregados[src] = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete carregados[src]; erro(new Error(src)); }; document.head.appendChild(s); }); }

/* ---------- som ---------- */
let AC = null;
function somIniciar() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function bip(f, d, tipo, vol, f2) { if (!AC) return; try { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || .14, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02); } catch (e) {} }
const SOM = {
  tic: () => bip(1200, .03, 'square', .05), ok: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => bip(f, .16, 'triangle', .16), i * 90)); },
  erro: () => { bip(220, .35, 'sawtooth', .1, 110); }, clique: () => bip(700, .05, 'sine', .1), ajuda: () => bip(440, .2, 'sine', .12, 880),
  fim: () => { [784, 659, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => bip(f, .2, 'triangle', .15), i * 130)); }
};

/* =====================================================================
   TEMAS E BANCO DE PERGUNTAS
   Formato: "nível|pergunta|resposta certa|errada|errada|errada" (nível 1 fácil, 2 médio, 3 difícil)
   ===================================================================== */
const TEMAS = [
  { id: 'gerais', nome: 'Conhecimentos gerais', em: '🧠', cor: '#8b5cf6' },
  { id: 'historia', nome: 'História do Brasil', em: '📜', cor: '#d97706' },
  { id: 'geografia', nome: 'Geografia', em: '🌎', cor: '#0ea5e9' },
  { id: 'ciencias', nome: 'Ciências', em: '🔬', cor: '#10b981' },
  { id: 'esportes', nome: 'Esportes', em: '⚽', cor: '#22c55e' },
  { id: 'musica', nome: 'Música brasileira', em: '🎵', cor: '#ec4899' },
  { id: 'cinema', nome: 'Cinema e TV', em: '🎬', cor: '#ef4444' },
  { id: 'ceara', nome: 'Ceará', em: '🌵', cor: '#f59e0b' },
  { id: 'nordeste', nome: 'Cultura nordestina', em: '🪗', cor: '#b45309' },
  { id: 'portugues', nome: 'Língua portuguesa', em: '📚', cor: '#6366f1' },
  { id: 'matematica', nome: 'Matemática', em: '➗', cor: '#14b8a6' },
  { id: 'tecnologia', nome: 'Tecnologia', em: '💻', cor: '#64748b' }
];
const BANCO_TXT = {
  gerais: `1|Quantos dias tem um ano bissexto?|366|365|364|367
1|Qual cor resulta da mistura de azul com amarelo?|Verde|Roxo|Laranja|Marrom
1|Quantas patas tem uma aranha?|8|6|10|4
2|Qual é o maior oceano do planeta?|Pacífico|Atlântico|Índico|Ártico
2|Quantos minutos há em 3 horas?|180|160|120|200
2|Qual é o maior órgão do corpo humano?|Pele|Fígado|Pulmão|Intestino
2|Qual instrumento mede a pressão atmosférica?|Barômetro|Termômetro|Higrômetro|Anemômetro
3|Quantos ossos tem o corpo humano adulto?|206|196|216|186
3|Qual é a moeda oficial do Japão?|Iene|Won|Yuan|Rupia
3|Em que ano o ser humano pisou na Lua pela primeira vez?|1969|1965|1972|1959`,
  historia: `1|Em que ano os portugueses chegaram ao Brasil?|1500|1492|1530|1822
1|Quem proclamou a Independência do Brasil?|Dom Pedro I|Dom Pedro II|Tiradentes|Deodoro da Fonseca
1|Em que data se comemora a Independência do Brasil?|7 de setembro|15 de novembro|21 de abril|1º de maio
2|Qual lei aboliu a escravidão no Brasil em 1888?|Lei Áurea|Lei do Ventre Livre|Lei dos Sexagenários|Lei Eusébio de Queirós
2|Quem foi o primeiro presidente do Brasil?|Deodoro da Fonseca|Floriano Peixoto|Getúlio Vargas|Prudente de Morais
2|Qual cidade foi a primeira capital do Brasil?|Salvador|Rio de Janeiro|São Paulo|Recife
2|Qual inconfidente mineiro foi enforcado em 1792?|Tiradentes|Cláudio Manuel da Costa|Tomás Antônio Gonzaga|Joaquim Silvério dos Reis
3|Em que ano Brasília foi inaugurada?|1960|1955|1964|1950
3|Qual província libertou seus escravizados em 1884, antes da Lei Áurea?|Ceará|Bahia|Pernambuco|São Paulo
3|Quem governou o Brasil no período chamado Estado Novo?|Getúlio Vargas|Juscelino Kubitschek|Eurico Dutra|Jânio Quadros`,
  geografia: `1|Qual é a capital do Brasil?|Brasília|Rio de Janeiro|São Paulo|Salvador
1|Quantos estados tem o Brasil, sem contar o Distrito Federal?|26|27|25|24
1|Qual é o maior país do mundo em área?|Rússia|Canadá|China|Brasil
2|Qual é a capital da Argentina?|Buenos Aires|Montevidéu|Santiago|Assunção
2|Em qual continente fica o Egito?|África|Ásia|Europa|Oceania
2|Qual é a maior floresta tropical do mundo?|Amazônia|Mata Atlântica|Floresta do Congo|Taiga
2|Qual estado brasileiro tem a maior área?|Amazonas|Pará|Mato Grosso|Minas Gerais
3|Qual é o ponto mais alto do Brasil?|Pico da Neblina|Pico da Bandeira|Monte Roraima|Pico Paraná
3|Qual destes países faz fronteira com o Brasil?|Peru|Chile|Equador|México
3|Qual é a capital da Austrália?|Camberra|Sydney|Melbourne|Perth`,
  ciencias: `1|Qual planeta é conhecido como Planeta Vermelho?|Marte|Júpiter|Vênus|Saturno
1|Qual gás as plantas absorvem do ar para fazer fotossíntese?|Gás carbônico|Oxigênio|Nitrogênio|Hélio
1|Qual órgão bombeia o sangue pelo corpo?|Coração|Pulmão|Fígado|Rim
2|Qual é o símbolo químico do ouro?|Au|Ag|Or|Go
2|Qual é o planeta mais próximo do Sol?|Mercúrio|Vênus|Terra|Marte
2|Quantos cromossomos tem uma célula humana comum?|46|23|48|44
3|Qual é a velocidade aproximada da luz no vácuo?|300 mil km por segundo|30 mil km por segundo|3 milhões de km por segundo|150 mil km por segundo
3|Qual cientista formulou a teoria da relatividade?|Albert Einstein|Isaac Newton|Galileu Galilei|Nikola Tesla
3|Qual é o elemento químico mais abundante no universo?|Hidrogênio|Hélio|Oxigênio|Carbono
1|Em que estado fica a água quando congela?|Sólido|Líquido|Gasoso|Plasma`,
  esportes: `1|Quantos jogadores de cada time ficam em campo numa partida de futebol?|11|10|9|12
1|Quantas Copas do Mundo de futebol masculino o Brasil já ganhou?|5|4|6|3
1|Em que esporte a bola precisa passar por uma cesta?|Basquete|Vôlei|Handebol|Tênis
2|Qual time cearense tem o apelido de Vovô?|Ceará|Fortaleza|Ferroviário|Icasa
2|Em que ano o Brasil sediou a Copa do Mundo pela segunda vez?|2014|2010|2002|1998
2|Qual piloto brasileiro foi três vezes campeão da Fórmula 1 e morreu em 1994?|Ayrton Senna|Nelson Piquet|Emerson Fittipaldi|Rubens Barrichello
2|Em qual cidade foram os Jogos Olímpicos de 2016?|Rio de Janeiro|Londres|Tóquio|Pequim
3|Qual país venceu a primeira Copa do Mundo, em 1930?|Uruguai|Argentina|Brasil|Itália
3|Quantos sets um time precisa vencer para ganhar uma partida de vôlei de quadra?|3|2|4|5
3|Qual é o apelido do Fortaleza Esporte Clube?|Leão do Pici|Vovô|Tubarão da Barra|Galo`,
  musica: `1|Quem é conhecido como o Rei do Baião?|Luiz Gonzaga|Dominguinhos|Jackson do Pandeiro|Gilberto Gil
1|Qual instrumento forma o trio do forró pé de serra com a zabumba e o triângulo?|Sanfona|Guitarra|Violino|Saxofone
1|Qual cantor é chamado de Rei e gravou "Detalhes"?|Roberto Carlos|Erasmo Carlos|Tim Maia|Caetano Veloso
2|Qual ritmo pernambucano é dançado com sombrinha colorida?|Frevo|Samba|Axé|Carimbó
2|Quem compôs "Asa Branca" junto com Luiz Gonzaga?|Humberto Teixeira|Zé Dantas|Dominguinhos|Patativa do Assaré
2|Qual dupla sertaneja gravou "É o Amor"?|Zezé Di Camargo & Luciano|Chitãozinho & Xororó|Leandro & Leonardo|Bruno & Marrone
2|Qual compositor cearense escreveu "Como Nossos Pais"?|Belchior|Fagner|Ednardo|Raul Seixas
3|Qual cantor cearense gravou "Borbulhas de Amor"?|Fagner|Belchior|Ednardo|Amelinha
3|Qual movimento musical dos anos 1960 teve Caetano Veloso e Gilberto Gil?|Tropicália|Bossa Nova|Jovem Guarda|Mangue Beat
3|Qual música de Tom Jobim e Vinicius de Moraes está entre as mais gravadas do mundo?|Garota de Ipanema|Aquarela do Brasil|Carinhoso|Trem das Onze`,
  cinema: `1|Como se chama o peixe-palhaço que se perde do pai no filme da Pixar?|Nemo|Dory|Linguado|Sebastião
1|Em "O Rei Leão", qual é o nome do leãozinho protagonista?|Simba|Mufasa|Scar|Nala
1|Qual boneco de madeira tem o nariz que cresce quando mente?|Pinóquio|Gepeto|Peter Pan|Aladim
1|Qual super-herói usa um escudo redondo com uma estrela?|Capitão América|Homem de Ferro|Thor|Hulk
2|Qual filme brasileiro tem os personagens João Grilo e Chicó?|O Auto da Compadecida|Central do Brasil|Cidade de Deus|Tropa de Elite
2|Qual é o nome do bruxo protagonista dos livros de J. K. Rowling?|Harry Potter|Rony Weasley|Draco Malfoy|Frodo
2|Em que cidade fictícia se passa a série "Stranger Things"?|Hawkins|Springfield|Riverdale|Gotham
3|Qual filme brasileiro ganhou o Oscar de Melhor Filme Internacional em 2025?|Ainda Estou Aqui|Central do Brasil|Cidade de Deus|Bacurau
3|Quem dirigiu o filme "Central do Brasil"?|Walter Salles|Fernando Meirelles|José Padilha|Kleber Mendonça Filho
3|Qual atriz foi indicada ao Oscar por "Central do Brasil"?|Fernanda Montenegro|Fernanda Torres|Glória Pires|Sônia Braga`,
  ceara: `1|Qual é a capital do Ceará?|Fortaleza|Sobral|Juazeiro do Norte|Crato
1|Qual religioso é o grande símbolo de Juazeiro do Norte?|Padre Cícero|Frei Damião|Padre Ibiapina|Dom Hélder Câmara
1|Em qual praia de Fortaleza fica a Ponte dos Ingleses?|Praia de Iracema|Praia do Futuro|Cumbuco|Jericoacoara
2|Em qual cidade cearense nasceu Antônio Conselheiro?|Quixeramobim|Quixadá|Crato|Canindé
2|Qual cidade cearense ficou famosa pelo eclipse de 1919, que ajudou a comprovar a teoria de Einstein?|Sobral|Crato|Iguatu|Aracati
2|Qual romance de José de Alencar tem como heroína uma indígena cearense?|Iracema|O Guarani|Senhora|Lucíola
2|Qual poeta popular nasceu em Assaré, no Ceará?|Patativa do Assaré|Cego Aderaldo|Zé da Luz|Leandro Gomes de Barros
3|Em que ano o Ceará aboliu a escravidão?|1884|1888|1871|1850
3|Qual escritora cearense escreveu "O Quinze"?|Rachel de Queiroz|Clarice Lispector|Cecília Meireles|Cora Coralina
3|Qual chapada fica no sul do Ceará, na divisa com Pernambuco e Piauí?|Chapada do Araripe|Chapada Diamantina|Chapada dos Veadeiros|Chapada do Apodi`,
  nordeste: `1|Qual festa nordestina de junho tem quadrilha e fogueira?|São João|Carnaval|Réveillon|Círio de Nazaré
1|Qual destes pratos feitos de milho é típico do São João?|Canjica|Feijoada|Churrasco|Acarajé
1|Como se chama a literatura popular vendida em folhetos pendurados em cordões?|Literatura de cordel|Romance policial|Mangá|Poesia concreta
2|Qual cangaceiro ficou conhecido como Rei do Cangaço?|Lampião|Corisco|Antônio Silvino|Jesuíno Brilhante
2|Qual era o nome da companheira de Lampião?|Maria Bonita|Dadá|Anita|Iracema
2|Qual bolinho de feijão-fradinho frito no dendê é típico da Bahia?|Acarajé|Abará|Tapioca|Cuscuz
2|O que é rapadura?|Doce feito do caldo da cana|Queijo de cabra|Farinha de mandioca|Carne de sol
3|Qual cidade paraibana disputa com Caruaru o título de Maior São João do Mundo?|Campina Grande|João Pessoa|Patos|Sousa
3|Qual escritor paraibano escreveu "O Auto da Compadecida"?|Ariano Suassuna|José Lins do Rego|Augusto dos Anjos|Graciliano Ramos
3|Qual festa popular conta a história de um boi que morre e ressuscita?|Bumba meu boi|Maracatu|Xaxado|Coco de roda`,
  portugues: `1|Qual é o plural de "cidadão"?|Cidadãos|Cidadões|Cidadães|Cidadãoes
1|Qual palavra é sinônimo de "feliz"?|Contente|Triste|Cansado|Bravo
1|Quantas vogais tem o alfabeto da língua portuguesa?|5|6|4|7
2|Qual é o antônimo de "generoso"?|Egoísta|Bondoso|Gentil|Simpático
2|Qual frase está correta?|Faz dois anos que não o vejo.|Fazem dois anos que não o vejo.|Fazem dois ano que não o vejo.|Faz dois ano que não o vejo.
2|Qual é o coletivo de lobos?|Alcateia|Matilha|Cardume|Manada
2|Qual é o coletivo de peixes?|Cardume|Enxame|Rebanho|Bando
3|Que figura de linguagem aparece em "Seus olhos são duas estrelas"?|Metáfora|Hipérbole|Ironia|Onomatopeia
3|Quem escreveu "Dom Casmurro"?|Machado de Assis|José de Alencar|Aluísio Azevedo|Eça de Queirós
3|Qual é a classe gramatical da palavra "rapidamente"?|Advérbio|Adjetivo|Substantivo|Verbo`,
  matematica: `1|Quanto é 7 × 8?|56|54|63|48
1|Quanto é a metade de 150?|75|70|80|65
1|Quantos lados tem um hexágono?|6|5|8|7
2|Quanto é 15% de 200?|30|15|20|35
2|Qual é a raiz quadrada de 144?|12|14|11|16
2|Quanto é 2 elevado a 5?|32|10|25|64
2|Quanto é 1/4 em porcentagem?|25%|40%|20%|75%
3|Quanto vale a soma dos ângulos internos de um triângulo?|180°|360°|90°|270°
3|Qual é o próximo número primo depois de 13?|17|15|19|16
3|Se x + 7 = 19, quanto vale x?|12|26|11|13`,
  tecnologia: `1|Qual empresa criou o iPhone?|Apple|Samsung|Google|Microsoft
1|Qual tecla apaga o caractere à esquerda do cursor?|Backspace|Enter|Shift|Tab
1|Qual rede social tem como ícone uma câmera colorida?|Instagram|Facebook|X|LinkedIn
2|Quem fundou a Microsoft junto com Paul Allen?|Bill Gates|Steve Jobs|Mark Zuckerberg|Elon Musk
2|Qual é o sistema operacional do Google para celulares?|Android|iOS|Windows|macOS
2|Em que unidade se mede a capacidade de armazenamento de um celular?|Gigabyte|Gigahertz|Megapixel|Watt
2|O que é uma URL?|O endereço de uma página na internet|Um tipo de vírus|Um modelo de celular|Um programa de edição de fotos
3|Quantos bits tem um byte?|8|4|16|10
3|Qual linguagem é usada para estruturar páginas da web?|HTML|Python|C++|SQL
3|Qual matemático criou a ideia da "máquina universal", base da computação moderna?|Alan Turing|Charles Babbage|John von Neumann|Blaise Pascal`
};
const BANCO = {};
Object.keys(BANCO_TXT).forEach(t => { BANCO[t] = BANCO_TXT[t].split('\n').map(l => { const p = l.split('|'); return { n: +p[0], p: p[1], a: [p[2], p[3], p[4], p[5]], c: 0, tema: t, fonte: 'banco' }; }); });

/* ---------- progresso do jogador e perguntas já vistas (no aparelho) ---------- */
const LS = 'qp-quiz';
function ler() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
function gravar(d) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) {} }
const D = Object.assign({ xp: 0, partidas: 0, recorde: 0, vistos: [], ia: {} }, ler());
const nivelDe = xp => clamp(1 + Math.floor(Math.sqrt(xp / 400)), 1, 10); // 1..10
const proxNivelXp = n => Math.pow(n, 2) * 400;
const difInicial = () => clamp(Math.ceil(nivelDe(D.xp) / 2), 1, 5); // dificuldade 1..5
const visto = q => D.vistos.indexOf(hash(q.p)) >= 0;
function marcarVisto(q) { const h = hash(q.p); if (D.vistos.indexOf(h) < 0) { D.vistos.push(h); if (D.vistos.length > 900) D.vistos = D.vistos.slice(-900); gravar(D); } }
const nivelBanco = dif => dif <= 2 ? 1 : dif === 3 ? 2 : 3;

/* ---------- perguntas novas feitas pela IA ---------- */
let gerarIA = null; const pedindo = {};
function pedirIA(tema, dif) {
  const k = tema + dif; if (!gerarIA || pedindo[k]) return; pedindo[k] = 1;
  const T = TEMAS.find(t => t.id === tema), ja = (D.ia[tema] || []).map(q => q.p).concat(BANCO[tema].map(q => q.p)).slice(-40);
  const prompt = `Crie 8 perguntas de múltipla escolha, em português do Brasil, sobre o tema "${T.nome}"${tema === 'ceara' ? ' (estado do Ceará, Brasil)' : tema === 'nordeste' ? ' (cultura do Nordeste brasileiro)' : ''}.
Dificuldade ${dif} numa escala de 1 a 5 (1 = muito fácil, para qualquer pessoa; 5 = difícil, para quem entende muito do assunto).
TODAS as perguntas têm que ser claramente do tema "${T.nome}": nada de outros assuntos.
Regras: só fatos certos e verificáveis, sem datas recentes que possam mudar, uma única resposta correta, alternativas curtas (até 60 letras), sem "todas as anteriores", sem pegadinha.
Não repita nem parafraseie estas perguntas: ${ja.map(p => '"' + p + '"').join('; ')}.
Responda só com JSON, sem texto fora dele, no formato: [{"p":"pergunta","certa":"resposta correta","erradas":["errada 1","errada 2","errada 3"]}]`;
  Promise.resolve().then(() => gerarIA(prompt)).then(txt => {
    let arr = []; try { const m = String(txt).match(/\[[\s\S]*\]/); arr = JSON.parse(m ? m[0] : txt); } catch (e) { return; }
    const novas = (Array.isArray(arr) ? arr : []).filter(q => q && typeof q.p === 'string' && typeof q.certa === 'string' && Array.isArray(q.erradas) && q.erradas.length >= 3 && q.p.length < 260)
      .map(q => ({ n: dif, p: q.p.trim(), a: [q.certa, q.erradas[0], q.erradas[1], q.erradas[2]].map(s => String(s).trim().slice(0, 90)), c: 0, tema, fonte: 'ia', d: dif }))
      .filter(q => new Set(q.a.map(s => s.toLowerCase())).size === 4 && !visto(q));
    const lista = (D.ia[tema] || []).concat(novas); D.ia[tema] = lista.slice(-60); gravar(D);
  }).catch(e => console.warn('quiz ia', e && e.message)).then(() => { setTimeout(() => { delete pedindo[k]; }, 20000); });
}
function pegarPergunta(tema, dif, evitar) {
  const ruim = q => (D.ruins || []).indexOf(hash(q.p)) >= 0;
  const iaL = (D.ia[tema] || []).filter(q => !visto(q) && !ruim(q) && Math.abs((q.d || 3) - dif) <= 1 && q.p !== evitar);
  if ((D.ia[tema] || []).filter(q => !visto(q)).length < 4) pedirIA(tema, dif);
  const nb = nivelBanco(dif), b = BANCO[tema].filter(q => q.p !== evitar && !ruim(q));
  let q = iaL.length ? iaL[Math.floor(Math.random() * iaL.length)] : null;
  if (!q) { const nv = b.filter(x => !visto(x)); const mesmo = nv.filter(x => x.n === nb), perto = nv.filter(x => Math.abs(x.n - nb) <= 1); const l = mesmo.length ? mesmo : perto.length ? perto : nv.length ? nv : b; q = l[Math.floor(Math.random() * l.length)]; }
  marcarVisto(q);
  const ordem = embaralhar([0, 1, 2, 3]);
  return { tema, p: q.p, alts: ordem.map(i => q.a[i]), c: ordem.indexOf(0), dif, fonte: q.fonte };
}

const RAZOES = [['tema', 'A pergunta não é do tema'], ['resposta', 'A resposta certa está errada'], ['repetida', 'Pergunta repetida'], ['outro', 'Outro problema']];
/* ---------- pesquisa (pode errar) e cartas ---------- */
function fazerPesquisa(q, rem) {
  const acerto = [.9, .8, .68, .56, .45][q.dif - 1] || .6;
  const vivos = [0, 1, 2, 3].filter(i => rem.indexOf(i) < 0), erradas = vivos.filter(i => i !== q.c);
  const lider = Math.random() < acerto || !erradas.length ? q.c : erradas[Math.floor(Math.random() * erradas.length)];
  const v = [0, 0, 0, 0]; let resto = 100; const topo = 38 + Math.floor(Math.random() * 30); v[lider] = topo; resto -= topo;
  const outros = vivos.filter(i => i !== lider); outros.forEach((i, k) => { const x = k === outros.length - 1 ? resto : Math.floor(Math.random() * Math.min(resto, topo - 4)); v[i] = x; resto -= x; });
  if (!outros.length) v[lider] = 100; return v;
}

/* ---------- rede (igual ao Mini Golf, com prefixo próprio) ---------- */
function redeTela(codigo, fb, aoReceber) {
  const ultimo = {}, p2p = new Map(), viaFs = new Set(); let bc = null, peer = null, unsub = null, parado = false, fsT = 0, fsPend = null, fsTimer = null;
  const receber = (m, envio) => { if (!m || !m.pid || typeof m.s !== 'number') return; if (envio) p2p.set(m.pid, envio); if (m.s <= (ultimo[m.pid] || 0)) return; ultimo[m.pid] = m.s; aoReceber(m); };
  try { bc = new BroadcastChannel('qp-quiz-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'tela') receber(m, d => bc.postMessage(d)); }; } catch (e) {}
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
    fs.setDoc(fs.doc(f.db, 'jogos', codigo), { jogo: 'quiz', criado: Date.now(), st: '' }).catch(e => console.warn('jogos', e.code || e));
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
  try { bc = new BroadcastChannel('qp-quiz-' + codigo); bc.onmessage = e => { const m = e.data; if (m && m.para === 'ctl' && m.st) chegou(m.st); }; } catch (e) {}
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
.qz{position:fixed;inset:0;z-index:9000;background:radial-gradient(circle at 50% 0%,#3a1a7a,#120a2a 60%,#0b0714);color:#fff;font-family:Poppins,Arial,sans-serif;overflow:auto;user-select:none;-webkit-user-select:none}
.qz *{box-sizing:border-box}
.qz-x{position:fixed;top:12px;right:12px;z-index:5;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:999px;padding:7px 14px;font:600 13px Poppins,Arial;cursor:pointer}
.qz-w{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:clamp(16px,3vw,40px);gap:clamp(12px,2vw,24px);text-align:center}
.qz h1{font-size:clamp(36px,6vw,84px);margin:0;line-height:1;font-weight:800;letter-spacing:-.02em}
.qz h1 span{background:linear-gradient(90deg,#ffd43b,#ff6b9a,#7aa8ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.qz h2{font-size:clamp(20px,3vw,40px);margin:0}
.qz p{margin:0;color:#d6cff0;font-size:clamp(14px,1.6vw,22px)}
.qz-btn{font:800 clamp(16px,2vw,26px) Poppins,Arial;color:#1a1300;background:#ffd43b;border:none;border-radius:16px;padding:clamp(14px,1.6vw,22px) clamp(22px,3vw,44px);cursor:pointer;box-shadow:0 6px 0 #b8901a}
.qz-btn.sec{background:#2b2150;color:#fff;box-shadow:0 6px 0 #160f30}
.qz-btn:active{transform:translateY(4px);box-shadow:none}
.qz-btn[disabled]{opacity:.4}
.qz-row{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
.qz-nivel{display:inline-flex;align-items:center;gap:10px;background:rgba(255,255,255,.08);border-radius:999px;padding:8px 16px;font-size:clamp(13px,1.4vw,18px)}
.qz-bar{width:120px;height:8px;border-radius:9px;background:rgba(255,255,255,.15);overflow:hidden}.qz-bar i{display:block;height:100%;background:#ffd43b}
.qz-temas{display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(140px,16vw,220px),1fr));gap:12px;width:min(1100px,100%)}
.qz-tema{border:3px solid transparent;background:rgba(255,255,255,.07);border-radius:18px;padding:16px 10px;cursor:pointer;color:#fff;font:700 clamp(14px,1.5vw,20px) Poppins,Arial;display:flex;flex-direction:column;align-items:center;gap:6px}
.qz-tema b{font-size:clamp(30px,3.4vw,48px);line-height:1}
.qz-tema.on{border-color:#ffd43b;background:rgba(255,212,59,.14)}
.qz-roda{position:relative;width:min(78vmin,620px);aspect-ratio:1}
.qz-roda canvas{width:100%;height:100%}
.qz-seta{position:absolute;left:50%;top:-6px;transform:translateX(-50%);width:0;height:0;border-left:22px solid transparent;border-right:22px solid transparent;border-top:44px solid #fff;filter:drop-shadow(0 4px 6px rgba(0,0,0,.5));z-index:2}
.qz-meio{position:absolute;inset:38%;border-radius:50%;background:#1a1236;border:6px solid #fff;display:flex;align-items:center;justify-content:center;font:800 clamp(14px,2.2vmin,22px) Poppins,Arial;cursor:pointer;color:#ffd43b}
.qz-topo{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;font-size:clamp(13px,1.4vw,19px)}
.qz-chip{background:rgba(255,255,255,.1);border-radius:999px;padding:6px 14px;display:inline-flex;gap:8px;align-items:center}
.qz-chip.vez{outline:3px solid #ffd43b}
.qz-dot{width:12px;height:12px;border-radius:50%;display:inline-block}
.qz-q{width:min(1100px,100%);display:flex;flex-direction:column;gap:clamp(10px,1.6vw,20px)}
.qz-tag{align-self:center;border-radius:999px;padding:6px 16px;font-weight:700;font-size:clamp(13px,1.4vw,18px)}
.qz-perg{font-size:clamp(20px,3.2vw,46px);font-weight:800;line-height:1.2;margin:4px 0 6px}
.qz-alts{display:grid;grid-template-columns:1fr 1fr;gap:clamp(8px,1.2vw,16px)}
.qz-alt{display:flex;align-items:center;gap:14px;text-align:left;background:#251b49;border:3px solid rgba(255,255,255,.12);border-radius:18px;padding:clamp(12px,1.6vw,22px);color:#fff;font:600 clamp(15px,2vw,28px) Poppins,Arial;cursor:pointer;min-height:clamp(56px,7vw,100px)}
.qz-alt i{font-style:normal;flex:none;width:clamp(34px,3.4vw,52px);height:clamp(34px,3.4vw,52px);border-radius:12px;background:#ffd43b;color:#1a1300;display:flex;align-items:center;justify-content:center;font-weight:800}
.qz-alt.sai{opacity:.18;pointer-events:none}
.qz-alt.sel{border-color:#ffd43b}
.qz-alt.certa{background:#1f8f4e;border-color:#6dffad}
.qz-alt.errada{background:#a8263a;border-color:#ff8f9f}
.qz-alt small{margin-left:auto;font-weight:800;color:#ffd43b;font-size:.8em}
.qz-pb{height:6px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:6px}.qz-pb i{display:block;height:100%;background:#7ad7ff}
.qz-ajudas{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.qz-aj{background:#2b2150;border:2px solid rgba(255,255,255,.15);color:#fff;border-radius:14px;padding:10px 16px;font:700 clamp(13px,1.4vw,18px) Poppins,Arial;cursor:pointer;display:flex;gap:8px;align-items:center}
.qz-rel{background:none;border:none;color:#b9a9e6;font:600 13px Poppins,Arial;cursor:pointer;text-decoration:underline;margin-top:6px;padding:6px}
.qz-rel-ok{color:#6dffad;font-size:14px}
.qz-relbox{display:flex;flex-direction:column;gap:8px;background:rgba(20,10,45,.92);border:1px solid rgba(255,255,255,.2);border-radius:16px;padding:14px;margin:8px auto 0;max-width:420px;width:100%}
.qz-relbox b{font-size:15px}
.qzc-abcd{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%;max-width:420px}.qzc-abcd button{aspect-ratio:1.3;border:none;border-radius:20px;background:#ffd43b;color:#1a1300;font:800 54px Poppins,Arial;box-shadow:0 6px 0 #b8901a}.qzc-abcd button[disabled]{opacity:.45}.qzc-abcd button.sai{opacity:.12}.qzc-abcd button:active{transform:translateY(4px);box-shadow:none}.qz-relbox button{background:#2b2150;border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:12px;padding:10px;font:600 14px Poppins,Arial;cursor:pointer}.qz-relbox button.sec{background:none}
.qz-aj[disabled]{opacity:.3;cursor:default}
.qz-tempo{height:10px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}.qz-tempo i{display:block;height:100%;background:linear-gradient(90deg,#2fd67a,#ffd43b,#ff4d5e);transition:width .25s linear}
.qz-cartas{display:flex;gap:clamp(10px,2vw,26px);justify-content:center}
.qz-carta{width:clamp(80px,12vw,160px);aspect-ratio:2/3;border-radius:16px;background:repeating-linear-gradient(45deg,#3a2a7a 0 10px,#2b1f5c 10px 20px);border:4px solid #ffd43b;cursor:pointer;display:flex;align-items:center;justify-content:center;font:800 clamp(30px,5vw,64px) Poppins,Arial;color:#ffd43b}
.qz-carta.aberta{background:#fff;color:#1a1236}
.qz-msg{font-size:clamp(26px,4vw,60px);font-weight:800}
.qz-lobby{display:grid;grid-template-columns:auto 1fr;gap:clamp(18px,3vw,44px);align-items:center;text-align:left;background:rgba(14,10,30,.7);border:1px solid rgba(255,255,255,.14);border-radius:26px;padding:clamp(18px,3vw,40px)}
.qz-qr{background:#fff;border-radius:18px;padding:14px;width:clamp(170px,22vw,290px);aspect-ratio:1}
.qz-qr svg{width:100%;height:100%}
.qz-code{font-size:clamp(30px,4vw,60px);font-weight:800;letter-spacing:.18em;color:#ffd43b}
.qz-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:14px}
.qz-slot{border:2px dashed rgba(255,255,255,.25);border-radius:14px;padding:12px 6px;text-align:center;color:#a9a2c4;font-size:14px}
.qz-slot.on{border-style:solid;color:#fff;background:rgba(255,255,255,.06)}
.qz-tab{border-collapse:collapse;font-size:clamp(15px,1.8vw,26px);min-width:min(620px,90vw)}
.qz-tab td{padding:10px 14px;border-bottom:1px solid rgba(255,255,255,.1);text-align:left}.qz-tab td.n{text-align:right}
@media (max-width:700px){.qz-alts{grid-template-columns:1fr}.qz-lobby{grid-template-columns:1fr;justify-items:center;text-align:center}.qz-slots{grid-template-columns:repeat(2,1fr)}}
/* controle no celular */
.qzc{position:fixed;inset:0;z-index:9500;background:#120c24;color:#fff;font-family:Poppins,Arial,sans-serif;display:flex;flex-direction:column;overflow:auto;user-select:none;-webkit-user-select:none}
.qzc *{box-sizing:border-box}
.qzc-top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:4px solid var(--c,#555)}
.qzc-top b{display:block;font-size:16px}.qzc-top small{color:#bdb5da;font-size:12px}
.qzc-top button{margin-left:auto;background:none;border:1px solid rgba(255,255,255,.25);color:#ddd;border-radius:999px;padding:5px 11px;font:500 12px Poppins,Arial}
.qzc-c{flex:1;display:flex;flex-direction:column;gap:12px;padding:16px;justify-content:center}
.qzc-c h2{margin:0;font-size:22px;text-align:center}.qzc-c p{margin:0;text-align:center;color:#cfc8e8}
.qzc-alt{display:flex;gap:12px;align-items:center;background:#251b49;border:3px solid rgba(255,255,255,.12);border-radius:16px;padding:14px;color:#fff;font:700 17px Poppins,Arial;text-align:left;min-height:62px}
.qzc-alt i{font-style:normal;width:38px;height:38px;flex:none;border-radius:10px;background:#ffd43b;color:#1a1300;display:flex;align-items:center;justify-content:center}
.qzc-alt.sai{opacity:.2}
.qzc-entrar{flex:1;display:flex;flex-direction:column;justify-content:center;padding:26px;gap:14px}
.qzc-entrar input{font:600 22px Poppins,Arial;padding:14px 16px;border-radius:14px;border:2px solid #3a3158;background:#1d1636;color:#fff;width:100%}
`;

/* =====================================================================
   O JOGO (mesa): roda no próprio aparelho (sozinho) ou na tela grande (grupo, com celulares)
   ===================================================================== */
function iniciarMesa(op) {
  css('qz-css', CSS); gerarIA = op.ia || null;
  const raiz = document.createElement('div'); raiz.className = 'qz'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let vivo = true, rede = null, codigo = '', timer = null, giroRAF = 0;
  const G = { tela: 'inicio', modo: 'solo', jog: [], vez: 0, temas: TEMAS.map(t => t.id), dif: difInicial(), q: null, rem: [], pesq: null, cartas: null, escolha: -1, t0: 0, ang: 0, temaSorteado: null, seq: 0, rodada: 0, acertosSeg: 0 };
  const atual = () => G.jog[G.vez];
  const p1 = () => G.jog.slice().sort((a, b) => a.slot - b.slot)[0];

  function novoJog(pid, nome, slot) { return { pid, slot, nome: (nome || 'Jogador ' + (slot + 1)).slice(0, 14), pts: 0, vidas: VIDAS, acertos: 0, feitas: 0, aj: { cartas: 1, pesquisa: 1, pular: 1 }, visto: Date.now() }; }
  function solo() { G.modo = 'solo'; G.jog = [novoJog('local', 'Você', 0)]; G.vez = 0; G.tela = 'temas'; desenhar(); }
  function grupo() {
    G.modo = 'grupo'; G.jog = []; G.tela = 'lobby'; codigo = novoCodigo();
    rede && rede.parar(); rede = redeTela(codigo, op.fb, aoMsg); desenhar();
  }

  /* ----- ações (vêm do toque na tela ou do celular) ----- */
  function acao(pid, k, d) {
    somIniciar();
    const j = G.jog.find(x => x.pid === pid), local = pid === 'local' || pid === 'tela';
    const ehVez = local || (atual() && atual().pid === pid), ehP1 = local || (p1() && p1().pid === pid);
    if (k === 'tema' && G.tela === 'temas' && ehP1) { const i = G.temas.indexOf(d); if (i >= 0) { if (G.temas.length > 2) G.temas.splice(i, 1); } else G.temas.push(d); SOM.clique(); return desenhar(); }
    if (k === 'todos' && G.tela === 'temas' && ehP1) { G.temas = G.temas.length === TEMAS.length ? TEMAS.slice(0, 3).map(t => t.id) : TEMAS.map(t => t.id); return desenhar(); }
    if (k === 'confirmar' && G.tela === 'temas' && ehP1) { G.tela = 'roleta'; G.jog.forEach(x => { x.pts = 0; x.vidas = VIDAS; x.acertos = 0; x.feitas = 0; x.aj = { cartas: 1, pesquisa: 1, pular: 1 }; }); G.vez = 0; G.rodada = 0; G.dif = difInicial(); G.acertosSeg = 0; SOM.ok(); return desenhar(); }
    if (k === 'comecar' && G.tela === 'lobby' && ehP1 && G.jog.length) { G.tela = 'temas'; return desenhar(); }
    if (k === 'girar' && G.tela === 'roleta' && ehVez) return girar();
    if (k === 'resp' && G.tela === 'pergunta' && ehVez && G.escolha < 0 && G.rem.indexOf(d) < 0) return responder(d);
    if (k === 'ajuda' && G.tela === 'pergunta' && ehVez && G.escolha < 0) return ajuda(atual(), d);
    if (k === 'carta' && G.tela === 'cartas' && ehVez) return abrirCarta(d);
    if (k === 'denovo' && G.tela === 'fim' && ehP1) { G.tela = 'temas'; return desenhar(); }
    if (k === 'relatar' && G.q && (G.tela === 'pergunta' || G.tela === 'resposta')) return relatar(d, j ? j.nome : '');
    if (k === 'relato' && (G.tela === 'pergunta' || G.tela === 'resposta')) { G.relato = !G.relato; return desenhar(); }
    if (k === 'sair') return op.sair && op.sair();
  }
  /* relatar erro: avisa a equipe (mensagens do painel), tira a pergunta do jogo e, se ainda não respondeu, troca por outra do mesmo tema */
  function relatar(motivo, quem) {
    const r = RAZOES.find(x => x[0] === motivo) || RAZOES[3], q = G.q, T = temaDe(q.tema);
    try { op.relatar && op.relatar({ jogo: 'Roda do Saber', motivo: r[1], tema: T.nome, pergunta: q.p, alternativas: q.alts.join(' | '), certa: q.alts[q.c], fonte: q.fonte || 'banco', quem: quem || '' }); } catch (e) {}
    const h = hash(q.p); D.ruins = D.ruins || []; if (D.ruins.indexOf(h) < 0) D.ruins.push(h);
    if (D.ia[q.tema]) D.ia[q.tema] = D.ia[q.tema].filter(x => x.p !== q.p); gravar(D);
    G.relato = false; G.obrigado = Date.now();
    if (G.tela === 'pergunta' && G.escolha < 0) { G.t0 = Date.now(); return novaPergunta(q.p); }
    desenhar();
  }
  function aoMsg(m) {
    let j = G.jog.find(x => x.pid === m.pid);
    if (m.k === 'oi' || m.k === 'nome') {
      if (!j && G.tela === 'lobby') { const livres = [0, 1, 2, 3].filter(s => !G.jog.some(x => x.slot === s)); if (livres.length) { j = novoJog(m.pid, m.nome, livres[0]); G.jog.push(j); SOM.ok(); } }
      else if (j && m.nome) j.nome = String(m.nome).slice(0, 14);
      desenhar(); return;
    }
    if (!j) return; j.visto = Date.now(); if (m.k === 'ping') return;
    acao(m.pid, m.k, m.d);
  }

  /* ----- roleta ----- */
  function girar() {
    if (G.girando) return; G.girando = true; G.tela = 'girando'; SOM.clique();
    const n = G.temas.length, alvo = Math.floor(Math.random() * n), seg = Math.PI * 2 / n;
    // a seta fica no topo (-90°): gira até o meio do setor sorteado ficar lá
    const fim = G.ang + Math.PI * 2 * (5 + Math.floor(Math.random() * 3)) + ((-Math.PI / 2 - (alvo + .5) * seg - G.ang) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2);
    const ini = G.ang, t0 = performance.now(), dur = 4200; let ultimoSetor = -1;
    desenhar();
    const passo = agora => {
      if (!vivo) return; const k = clamp((agora - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 4);
      G.ang = ini + (fim - ini) * e; desenharRoda();
      const s = Math.floor((((-Math.PI / 2 - G.ang) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2)) / seg); if (s !== ultimoSetor) { ultimoSetor = s; SOM.tic(); }
      if (k < 1) giroRAF = requestAnimationFrame(passo); else { G.girando = false; G.ang = fim; const sf = Math.floor((((-Math.PI / 2 - G.ang) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2)) / seg); G.temaSorteado = G.temas[clamp(sf, 0, n - 1)]; setTimeout(() => novaPergunta(), 900); emitir(); }
    };
    giroRAF = requestAnimationFrame(passo); emitir();
  }
  function novaPergunta(evitar) {
    G.q = pegarPergunta(G.temaSorteado, G.dif, evitar); G.rem = []; G.pesq = null; G.cartas = null; G.escolha = -1; G.t0 = Date.now(); G.tela = 'pergunta'; desenhar(); relogio();
  }
  function relogio() {
    clearInterval(timer); timer = setInterval(() => {
      if (!vivo || G.tela !== 'pergunta' || G.escolha >= 0) return;
      const r = TEMPO - (Date.now() - G.t0) / 1000; const el = raiz.querySelector('.qz-tempo i'), tx = raiz.querySelector('[data-seg]');
      if (el) el.style.width = clamp(r / TEMPO * 100, 0, 100) + '%'; if (tx) tx.textContent = Math.max(0, Math.ceil(r)) + 's';
      if (r <= 5 && r > 0 && Math.ceil(r) !== G.ultTic) { G.ultTic = Math.ceil(r); SOM.tic(); }
      if (r <= 0) responder(-1);
    }, 250);
  }
  function ajuda(j, t) {
    if (!j || !j.aj[t]) return; j.aj[t] = 0; SOM.ajuda();
    if (t === 'pular') { G.t0 = Date.now(); return novaPergunta(G.q.p); }
    if (t === 'pesquisa') { G.pesq = fazerPesquisa(G.q, G.rem); return desenhar(); }
    if (t === 'cartas') { G.cartas = { valores: embaralhar([0, 1, 2, 3]), aberta: -1 }; G.pausaT = Date.now(); G.tela = 'cartas'; return desenhar(); }
  }
  function abrirCarta(i) {
    if (!G.cartas || G.cartas.aberta >= 0) return; G.cartas.aberta = i; const n = G.cartas.valores[i]; SOM.clique();
    const erradas = embaralhar([0, 1, 2, 3].filter(x => x !== G.q.c && G.rem.indexOf(x) < 0)).slice(0, n); G.rem = G.rem.concat(erradas);
    desenhar();
    setTimeout(() => { if (!vivo) return; G.t0 += Date.now() - G.pausaT; G.tela = 'pergunta'; desenhar(); }, 1800);
  }
  function responder(i) {
    if (G.escolha >= 0 || G.tela !== 'pergunta') return; clearInterval(timer);
    const j = atual(), ok = i === G.q.c, resto = Math.max(0, TEMPO - (Date.now() - G.t0) / 1000);
    G.escolha = i < 0 ? 99 : i; G.acertou = ok; j.feitas++;
    if (ok) { const pts = 100 * G.dif + Math.round(resto * 5); j.pts += pts; j.acertos++; G.ganho = pts; G.acertosSeg++; SOM.ok(); if (G.modo === 'solo' && G.acertosSeg % 4 === 0 && G.dif < 5) { G.dif++; G.subiu = true; } }
    else { G.ganho = 0; SOM.erro(); j.vidas--; G.acertosSeg = 0; G.caiu = j.vidas <= 0; }
    G.tela = 'resposta'; desenhar();
    setTimeout(proximo, 2800);
  }
  function proximo() {
    if (!vivo || G.tela !== 'resposta') return; G.subiu = false;
    if (G.modo === 'solo') { if (atual().vidas <= 0) return terminar(); G.tela = 'roleta'; return desenhar(); }
    // grupo: cada um tem 3 vidas; quem perde as 3 sai e vence quem sobrar. A cada 2 voltas sobe a dificuldade
    const vivos = G.jog.filter(x => x.vidas > 0);
    if (G.jog.length > 1 ? vivos.length <= 1 : !vivos.length) return terminar();
    for (let k = 0; k < G.jog.length; k++) { G.vez = (G.vez + 1) % G.jog.length; if (G.vez === 0) { G.rodada++; if (G.rodada % 2 === 0 && G.dif < 5) G.dif++; } if (G.jog[G.vez].vidas > 0) break; }
    G.tela = 'roleta'; desenhar();
  }
  function terminar() {
    G.tela = 'fim'; SOM.fim();
    if (G.modo === 'solo') { const j = atual(); const antes = nivelDe(D.xp); D.xp += j.pts; D.partidas++; G.novoRecorde = j.pts > D.recorde; if (G.novoRecorde) D.recorde = j.pts; G.subiuNivel = nivelDe(D.xp) > antes; gravar(D); }
    desenhar();
  }

  /* ----- desenho ----- */
  let roda = null;
  function desenharRoda() {
    const c = raiz.querySelector('.qz-roda canvas'); if (!c) return; const r = c.getBoundingClientRect(), dp = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(r.width * dp)) { c.width = Math.round(r.width * dp); c.height = Math.round(r.height * dp); }
    const g = c.getContext('2d'), W = c.width, R = W / 2 - 6 * dp, n = G.temas.length, seg = Math.PI * 2 / n;
    g.clearRect(0, 0, W, W); g.save(); g.translate(W / 2, W / 2);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, R + 6 * dp, 0, 7); g.fill();
    G.temas.forEach((id, i) => {
      const t = TEMAS.find(x => x.id === id), a0 = G.ang + i * seg;
      g.fillStyle = t.cor; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a0, a0 + seg); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2 * dp; g.stroke();
      g.save(); g.rotate(a0 + seg / 2); g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.font = `${Math.round(R * .13)}px serif`; g.fillText(t.em, R * .93, 0);
      g.font = `700 ${Math.round(clamp(R * .065 * (12 / Math.max(n, 6)), R * .045, R * .085))}px Poppins, Arial`; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 4;
      const nome = t.nome.length > 16 ? t.nome.split(' ')[0] : t.nome; g.fillText(nome, R * .76, 0); g.restore();
    });
    for (let i = 0; i < n * 2; i++) { const a = G.ang + i * seg / 2; g.fillStyle = i % 2 ? '#ffd43b' : '#fff'; g.beginPath(); g.arc(Math.cos(a) * (R + 1 * dp), Math.sin(a) * (R + 1 * dp), 4 * dp, 0, 7); g.fill(); }
    g.restore();
  }
  const temaDe = id => TEMAS.find(t => t.id === id);
  function chips() {
    if (G.modo === 'solo') { const j = atual(); return `<div class="qz-topo"><span class="qz-chip">${'❤️'.repeat(Math.max(0, j.vidas))}${'🖤'.repeat(Math.max(0, VIDAS - j.vidas))}</span><span class="qz-chip">⭐ ${j.pts} pontos</span><span class="qz-chip">Dificuldade ${G.dif}/5</span><span class="qz-chip">Nível ${nivelDe(D.xp)}</span></div>`; }
    return `<div class="qz-topo">${G.jog.map((j, i) => `<span class="qz-chip ${i === G.vez ? 'vez' : ''}"><span class="qz-dot" style="background:${CORES[j.slot]}"></span>${esc(j.nome)} · ${j.vidas > 0 ? coracoes(j.vidas) : '💀 fora'} · ${j.pts}</span>`).join('')}<span class="qz-chip">Rodada ${G.rodada + 1} · Dif. ${G.dif}/5</span></div>`;
  }
  function altsHTML(rev) {
    return `<div class="qz-alts">${G.q.alts.map((a, i) => { let cl = G.rem.indexOf(i) >= 0 ? 'sai' : ''; if (rev) { if (i === G.q.c) cl = 'certa'; else if (i === G.escolha) cl = 'errada'; }
      return `<button type="button" class="qz-alt ${cl}" data-resp="${i}"><i>${'ABCD'[i]}</i><span>${esc(a)}${G.pesq && G.rem.indexOf(i) < 0 ? `<div class="qz-pb"><i style="width:${G.pesq[i]}%"></i></div>` : ''}</span>${G.pesq && G.rem.indexOf(i) < 0 ? `<small>${G.pesq[i]}%</small>` : ''}</button>`; }).join('')}</div>`;
  }
  function relatoHTML() {
    if (G.obrigado && Date.now() - G.obrigado < 4000) return '<p class="qz-rel-ok">Obrigado! A equipe vai revisar essa pergunta.</p>';
    if (!G.relato) return '<button type="button" class="qz-rel" data-a="relato">⚠️ Relatar erro</button>';
    return `<div class="qz-relbox"><b>O que está errado?</b>${RAZOES.map(r => `<button type="button" data-rel="${r[0]}">${r[1]}</button>`).join('')}<button type="button" data-a="relato" class="sec">Cancelar</button></div>`;
  }
  function qrHTML(url) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e) { return ''; } }
  function desenhar() {
    if (!vivo) return; const t = G.tema; void t; let h = '';
    const nv = nivelDe(D.xp), base = proxNivelXp(nv - 1), prox = proxNivelXp(nv);
    const vezNome = G.modo === 'grupo' && atual() ? `<span style="color:${CORES[atual().slot]}">${esc(atual().nome)}</span>` : '';
    if (G.tela === 'inicio') {
      h = `<h1>Roda do <span>Saber</span></h1><p>Gire a roleta, caia num tema e responda. Use as ajudas com sabedoria: a pesquisa pode errar!</p>
        <div class="qz-nivel">Nível ${nv} <span class="qz-bar"><i style="width:${clamp((D.xp - base) / (prox - base) * 100, 0, 100)}%"></i></span> ${D.recorde ? 'Recorde ' + D.recorde : ''}</div>
        <div class="qz-row"><button class="qz-btn" data-a="solo">Jogar neste aparelho</button>${ehCelular() ? '<button class="qz-btn sec" data-a="entrar">Entrar no jogo da TV</button>' : '<button class="qz-btn sec" data-a="grupo">Jogar na TV com amigos</button>'}</div>
        <p style="font-size:14px">${ehCelular() ? 'Na TV ou no computador, o jogo em grupo usa os celulares como controle.' : 'Em grupo, até 4 pessoas jogam usando o celular como controle.'}</p>`;
    } else if (G.tela === 'lobby') {
      const url = location.origin + '/jogar/' + codigo;
      h = `<div class="qz-lobby"><div class="qz-qr">${qrHTML(url)}</div><div><h2>Roda do Saber em grupo</h2><p style="margin-top:8px">Leia o QR Code com o celular ou abra <b>${esc(location.host)}/jogar</b> e digite:</p><div class="qz-code">${codigo}</div><p>Quando todos entrarem, o Jogador 1 aperta <b>Começar</b> no celular.</p>
        <div class="qz-slots">${[0, 1, 2, 3].map(s => { const j = G.jog.find(x => x.slot === s); return `<div class="qz-slot ${j ? 'on' : ''}"><span class="qz-dot" style="background:${CORES[s]};${j ? '' : 'opacity:.3'}"></span><br>${j ? esc(j.nome) : 'Jogador ' + (s + 1)}</div>`; }).join('')}</div>
        <div class="qz-row" style="margin-top:16px;justify-content:flex-start">${G.jog.length ? '<button class="qz-btn" data-a="comecar">Começar</button>' : ''}<button class="qz-btn sec" data-a="voltar">Voltar</button></div></div></div>`;
    } else if (G.tela === 'temas') {
      h = `<h2>Escolha os temas da roleta</h2><p>${G.modo === 'grupo' ? 'O Jogador 1 escolhe no celular ou aqui. ' : ''}Toque para tirar ou colocar. Mínimo de 2 temas.</p>
        <div class="qz-temas">${TEMAS.map(t => `<button type="button" class="qz-tema ${G.temas.indexOf(t.id) >= 0 ? 'on' : ''}" data-tema="${t.id}"><b>${t.em}</b>${esc(t.nome)}</button>`).join('')}</div>
        <div class="qz-row"><button class="qz-btn sec" data-a="todos">${G.temas.length === TEMAS.length ? 'Escolher poucos' : 'Marcar todos'}</button><button class="qz-btn" data-a="confirmar">Confirmar (${G.temas.length} temas)</button></div>`;
    } else if (G.tela === 'roleta' || G.tela === 'girando') {
      const ts = G.tela === 'girando';
      h = `${chips()}<h2>${G.modo === 'grupo' ? 'Vez de ' + vezNome : ts ? 'Girando…' : 'Gire a roleta!'}</h2>
        <div class="qz-roda"><div class="qz-seta"></div><canvas></canvas><div class="qz-meio" data-a="girar">${ts ? '' : 'GIRAR'}</div></div>
        <p>${G.modo === 'grupo' ? (ts ? '' : 'Aperte GIRAR no celular') : (ts ? '' : 'Toque no meio da roleta')}</p>`;
    } else if (G.tela === 'pergunta' || G.tela === 'resposta') {
      const T = temaDe(G.q.tema), rev = G.tela === 'resposta', j = atual();
      h = `${chips()}<div class="qz-q"><span class="qz-tag" style="background:${T.cor}">${T.em} ${esc(T.nome)} · dificuldade ${G.q.dif}/5</span>${G.modo === 'grupo' ? `<p>Vez de ${vezNome}</p>` : ''}
        <div class="qz-perg">${esc(G.q.p)}</div>${altsHTML(rev)}
        ${rev ? `<div class="qz-msg" style="color:${G.acertou ? '#6dffad' : '#ff8f9f'}">${G.acertou ? 'Acertou! +' + G.ganho : G.escolha === 99 ? 'Tempo esgotado!' : 'Errou!'}</div>${G.subiu ? '<p>As perguntas vão ficar mais difíceis!</p>' : ''}${G.pesq && !rev ? '' : ''}`
        : `<div class="qz-tempo"><i style="width:${clamp((TEMPO - (Date.now() - G.t0) / 1000) / TEMPO * 100, 0, 100)}%"></i></div>
        <div class="qz-ajudas"><button type="button" class="qz-aj" data-aj="cartas" ${j.aj.cartas ? '' : 'disabled'}>🃏 Cartas</button><button type="button" class="qz-aj" data-aj="pesquisa" ${j.aj.pesquisa ? '' : 'disabled'}>📊 Pesquisa</button><button type="button" class="qz-aj" data-aj="pular" ${j.aj.pular ? '' : 'disabled'}>⏭️ Pular</button><span class="qz-chip" data-seg>${Math.ceil(TEMPO - (Date.now() - G.t0) / 1000)}s</span></div>
        ${G.pesq ? '<p style="font-size:14px">📊 A pesquisa mostra o que o público acha. Ela pode estar errada: confie se quiser!</p>' : ''}`}
        ${relatoHTML()}</div>`;
    } else if (G.tela === 'cartas') {
      const c = G.cartas;
      h = `<h2>Escolha uma carta</h2><p>O número da carta é quantas alternativas erradas vão sair.</p>
        <div class="qz-cartas">${[0, 1, 2, 3].map(i => `<button type="button" class="qz-carta ${c.aberta === i ? 'aberta' : ''}" data-carta="${i}">${c.aberta === i ? c.valores[i] : c.aberta >= 0 ? '' : '?'}</button>`).join('')}</div>
        ${c.aberta >= 0 ? `<p class="qz-msg">${c.valores[c.aberta] === 0 ? 'Que azar! Nenhuma saiu.' : c.valores[c.aberta] + ' errada' + (c.valores[c.aberta] > 1 ? 's saem' : ' sai') + '!'}</p>` : ''}`;
    } else if (G.tela === 'fim') {
      if (G.modo === 'solo') { const j = atual();
        h = `<h1>Fim de <span>jogo</span></h1><div class="qz-msg">${j.pts} pontos</div><p>${j.acertos} acerto${j.acertos === 1 ? '' : 's'} em ${j.feitas} pergunta${j.feitas === 1 ? '' : 's'}${G.novoRecorde ? ' · Novo recorde! 🏆' : ''}</p>
          <div class="qz-nivel">Nível ${nv}${G.subiuNivel ? ' · Você subiu de nível! As perguntas vão ficar mais difíceis.' : ''} <span class="qz-bar"><i style="width:${clamp((D.xp - base) / (prox - base) * 100, 0, 100)}%"></i></span></div>
          <div class="qz-row"><button class="qz-btn" data-a="denovo">Jogar de novo</button><button class="qz-btn sec" data-a="sair">Sair</button></div>`;
      } else { const ord = G.jog.slice().sort(ordemFinal);
        h = `<h1><span style="color:${CORES[ord[0].slot]}">${esc(ord[0].nome)}</span> venceu!</h1><p>${G.jog.length > 1 ? 'Foi quem ficou de pé até o fim.' : ''}</p><table class="qz-tab">${ord.map((j, i) => `<tr><td>${i + 1}º</td><td><span class="qz-dot" style="background:${CORES[j.slot]}"></span> ${esc(j.nome)}</td><td>${j.vidas > 0 ? coracoes(j.vidas) : '💀'}</td><td class="n">${j.acertos}/${j.feitas} acertos</td><td class="n"><b>${j.pts}</b></td></tr>`).join('')}</table>
          <div class="qz-row"><button class="qz-btn" data-a="denovo">Jogar de novo</button><button class="qz-btn sec" data-a="sair">Sair</button></div>`; }
    }
    raiz.innerHTML = '<button class="qz-x" type="button" data-a="sair">✕ Sair</button><div class="qz-w">' + h + '</div>';
    if (G.tela === 'roleta' || G.tela === 'girando') desenharRoda();
    emitir();
  }
  raiz.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-tema],[data-resp],[data-aj],[data-carta],[data-rel]'); if (!b) return;
    const a = b.dataset.a;
    if (b.dataset.rel) return acao('tela', 'relatar', b.dataset.rel);
    if (a === 'solo') return solo(); if (a === 'grupo') return grupo(); if (a === 'entrar') return op.entrar && op.entrar();
    if (a === 'voltar') { rede && rede.parar(); rede = null; G.tela = 'inicio'; return desenhar(); }
    if (a) return acao('tela', a);
    if (b.dataset.tema) return acao('tela', 'tema', b.dataset.tema);
    if (b.dataset.resp) return acao('tela', 'resp', +b.dataset.resp);
    if (b.dataset.aj) return acao('tela', 'ajuda', b.dataset.aj);
    if (b.dataset.carta) return acao('tela', 'carta', +b.dataset.carta);
  });
  const kd = e => { if (G.tela === 'pergunta') { const i = 'abcd'.indexOf(String(e.key).toLowerCase()); if (i >= 0) acao('tela', 'resp', i); } if ((e.key === ' ' || e.key === 'Enter') && G.tela === 'roleta') { e.preventDefault(); acao('tela', 'girar'); } };
  addEventListener('keydown', kd); addEventListener('resize', () => desenharRoda());

  /* ----- estado para os celulares ----- */
  let ultimo = '', ultimoT = 0;
  function emitir() {
    if (!rede || G.modo !== 'grupo') return;
    const a = atual();
    const st = { jogo: 'quiz', tela: G.tela, p1: p1() ? p1().pid : '', vez: a ? a.pid : '', jog: G.jog.map(j => ({ pid: j.pid, s: j.slot, n: j.nome, pts: j.pts, v: j.vidas })),
      temas: G.tela === 'temas' ? TEMAS.map(t => ({ id: t.id, n: t.nome, e: t.em, on: G.temas.indexOf(t.id) >= 0 ? 1 : 0 })) : null,
      q: G.q && (G.tela === 'pergunta' || G.tela === 'resposta' || G.tela === 'cartas') ? { p: G.q.p, a: G.q.alts, rem: G.rem, pq: G.pesq, c: G.tela === 'resposta' ? G.q.c : -1, e: G.escolha, ok: G.acertou ? 1 : 0, tema: temaDe(G.q.tema).nome } : null,
      aj: a ? a.aj : null, ca: G.tela === 'cartas' ? G.cartas.aberta : -1, cv: G.tela === 'cartas' && G.cartas.aberta >= 0 ? G.cartas.valores[G.cartas.aberta] : -1 };
    const s = JSON.stringify(st); if (s === ultimo && Date.now() - ultimoT < 2500) return; ultimo = s; ultimoT = Date.now(); rede.enviar(s);
  }
  const tVivo = setInterval(() => emitir(), 2000);
  desenhar();
  raiz._t = { G, acao, solo };
  return function parar() { vivo = false; clearInterval(timer); clearInterval(tVivo); cancelAnimationFrame(giroRAF); removeEventListener('keydown', kd); rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; const f = op.fb && op.fb(); if (codigo && f && f.db) f.fs.deleteDoc(f.fs.doc(f.db, 'jogos', codigo)).catch(() => {}); };
}

/* =====================================================================
   CONTROLE NO CELULAR (jogo em grupo na TV)
   ===================================================================== */
function iniciarControle(op) {
  css('qz-css', CSS);
  const raiz = document.createElement('div'); raiz.className = 'qzc'; document.body.appendChild(raiz); document.documentElement.style.overflow = 'hidden';
  let pid = ''; try { pid = sessionStorage.getItem('qp-quiz-pid') || ''; } catch (e) {}
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('qp-quiz-pid', pid); } catch (e) {} }
  let nome = ''; try { nome = localStorage.getItem('qp-golf-nome') || ''; } catch (e) {}
  const codigo = String(op.codigo || '').toUpperCase(); let rede = null, est = null, status = 'ligando', vivo = true;
  const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const enviar = (k, d) => { rede && rede.enviar({ k, d }); vib(15); };
  function entrar() {
    raiz.innerHTML = `<div class="qzc-entrar"><h2 style="margin:0;font-size:28px">Roda do Saber</h2><p style="color:#bdb5da;margin:0">Seu nome no jogo:</p><input id="qzN" maxlength="14" placeholder="Seu nome" value="${esc(nome)}"><button class="qz-btn" id="qzOk">Entrar no jogo</button></div>`;
    const ok = () => { nome = (raiz.querySelector('#qzN').value || '').trim().slice(0, 14); try { localStorage.setItem('qp-golf-nome', nome); } catch (e) {} ligar(); };
    raiz.querySelector('#qzOk').onclick = ok; raiz.querySelector('#qzN').addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
  }
  function ligar() {
    rede = redeControle(codigo, pid, op.fb, s => { try { est = JSON.parse(s); } catch (e) { return; } status = 'ok'; desenhar(); }, s => { status = s; desenhar(); });
    setTimeout(() => rede && rede.enviar({ k: 'nome', nome }), 300); desenhar();
  }
  let ultimoHTML = '', relCel = false;
  function desenhar() {
    if (!vivo || !rede) return;
    const eu = est && est.jog ? est.jog.find(j => j.pid === pid) : null; let c = '';
    if (!est || !eu) c = `<h2>${status === 'sem-tela' ? 'Não achei a tela ' + esc(codigo) : est ? 'Jogo cheio ou já começou' : 'Conectando…'}</h2><p>${status === 'sem-tela' ? 'Confira o código na TV.' : 'Deixe a tela do jogo aberta.'}</p>`;
    else {
      const p1 = est.p1 === pid, vez = est.vez === pid, q = est.q;
      if (est.tela === 'lobby') c = `<h2>Você entrou!</h2><p>${p1 ? 'Quando todos entrarem, comece.' : 'Espere o Jogador 1 começar.'}</p>${p1 ? '<button class="qz-btn" data-k="comecar">Começar</button>' : ''}`;
      else if (est.tela === 'temas') c = p1 ? `<h2>Escolha os temas</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${est.temas.map(t => `<button class="qz-tema ${t.on ? 'on' : ''}" data-k="tema" data-d="${t.id}" style="padding:10px 6px;font-size:13px"><b style="font-size:26px">${t.e}</b>${esc(t.n)}</button>`).join('')}</div><button class="qz-btn" data-k="confirmar">Confirmar</button>` : '<h2>Escolhendo os temas…</h2><p>O Jogador 1 está escolhendo.</p>';
      else if (est.tela === 'roleta') c = vez ? '<h2>Sua vez!</h2><button class="qz-btn" data-k="girar" style="font-size:30px;padding:30px">GIRAR</button>' : '<h2>Olhe a TV</h2><p>Outra pessoa vai girar a roleta.</p>';
      else if (est.tela === 'girando') c = '<h2>Girando…</h2>';
      else if ((est.tela === 'pergunta' || est.tela === 'resposta') && q) {
        const rev = est.tela === 'resposta';
        c = `<p>📺 Leia a pergunta na TV</p><div class="qzc-abcd">${q.a.map((a, i) => `<button class="${q.rem.indexOf(i) >= 0 ? 'sai' : ''}" ${vez && !rev && q.rem.indexOf(i) < 0 ? `data-k="resp" data-d="${i}"` : 'disabled'} style="${rev && i === q.c ? 'background:#1f8f4e' : rev && i === q.e ? 'background:#a8263a' : ''}">${'ABCD'[i]}</button>`).join('')}</div>
          ${vez && !rev && est.aj ? `<div class="qz-ajudas"><button class="qz-aj" data-k="ajuda" data-d="cartas" ${est.aj.cartas ? '' : 'disabled'}>🃏 Cartas</button><button class="qz-aj" data-k="ajuda" data-d="pesquisa" ${est.aj.pesquisa ? '' : 'disabled'}>📊 Pesquisa</button><button class="qz-aj" data-k="ajuda" data-d="pular" ${est.aj.pular ? '' : 'disabled'}>⏭️ Pular</button></div>` : ''}
          ${relCel ? `<div class="qz-relbox"><b>O que está errado?</b>${RAZOES.map(r => `<button data-k="relatar" data-d="${r[0]}">${r[1]}</button>`).join('')}<button data-k="relcel" class="sec">Cancelar</button></div>` : '<button class="qz-rel" data-k="relcel">⚠️ Relatar erro</button>'}
          ${rev ? `<h2 style="color:${q.ok ? '#6dffad' : '#ff8f9f'}">${vez ? (q.ok ? 'Você acertou!' : 'Não foi dessa vez') : (q.ok ? 'Acertou!' : 'Errou!')}</h2>` : vez ? '' : '<p>Vez de outra pessoa responder.</p>'}`;
      } else if (est.tela === 'cartas') c = vez ? `<h2>Escolha uma carta</h2><div class="qz-cartas">${[0, 1, 2, 3].map(i => `<button class="qz-carta ${est.ca === i ? 'aberta' : ''}" data-k="carta" data-d="${i}" style="width:20vw">${est.ca === i ? est.cv : '?'}</button>`).join('')}</div>` : '<h2>Escolhendo uma carta…</h2>';
      else if (est.tela === 'fim') { const ord = est.jog.slice().sort(ordemFinal); c = `<h2>${ord[0].pid === pid ? 'Você venceu! 🏆' : esc(ord[0].n) + ' venceu!'}</h2><p>Você fez ${eu.pts} pontos.</p>${p1 ? '<button class="qz-btn" data-k="denovo">Jogar de novo</button>' : ''}`; }
    }
    const cor = eu ? CORES[eu.s] : '#555';
    const html = `<div class="qzc-top" style="--c:${cor}"><span class="qz-dot" style="background:${cor};width:26px;height:26px"></span><div><b>${eu ? esc(eu.n) + ' · Jogador ' + (eu.s + 1) : 'Roda do Saber'}</b><small>${eu ? (eu.v > 0 ? coracoes(eu.v) : '💀 fora') + ' · ' + eu.pts + ' pontos' : 'Código ' + esc(codigo)}</small></div><button data-k="sair">Sair</button></div><div class="qzc-c">${c}</div>`;
    if (html !== ultimoHTML) { ultimoHTML = html; raiz.innerHTML = html; }
  }
  raiz.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || b.disabled) return; const k = b.dataset.k; if (k === 'sair') return op.sair && op.sair(); if (k === 'relcel') { relCel = !relCel; return desenhar(); } if (k === 'relatar') { relCel = false; setTimeout(desenhar, 0); } const d = b.dataset.d; enviar(k, k === 'resp' || k === 'carta' ? +d : d); });
  if (nome) ligar(); else entrar();
  return function parar() { vivo = false; rede && rede.parar(); raiz.remove(); document.documentElement.style.overflow = ''; };
}

window.QPQuiz = {
  carregarLibs(base) { return Promise.all([script(base + 'lib/qrcode.js').catch(() => {}), script(base + 'lib/peerjs.min.js').catch(() => {})]); },
  mesa: iniciarMesa, controle: iniciarControle,
  _teste: { BANCO, TEMAS, pegarPergunta, fazerPesquisa }
};
})();
