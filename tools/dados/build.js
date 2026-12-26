/* Cópia pronta do banco para o site: o visitante lê /dados/site.json (arquivo parado no GitHub Pages) em vez de ler
   o Firestore inteiro a cada visita. Assim as visitas não gastam a cota do Firebase nem a do YouTube.
   Quem roda: o robô das lives (tools/lives/check.js), a cada rodada. À mão: node tools/dados/build.js

   Para gastar pouco, a leitura completa só acontece quando o robô liga. Depois, em cada rodada:
   - pega só os documentos salvos há pouco (o painel grava o campo _m com a hora de cada gravação);
   - confere a quantidade de documentos; se não bater (algo foi apagado), lê aquela coleção de novo.
   Arquivos: dados/site.json (catálogo), dados/contagem.json (acessos, avaliações e audiência do Ao vivo, para os Top 10; muda só na leitura
   completa), dados/playlists.json (vídeos das playlists do YouTube) e dados/img/ (imagens que no banco são base64;
   não são apagadas, porque páginas abertas e as prévias dos links ainda podem usar a antiga). */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../..'), PASTA = 'dados';
const KEY = 'AIzaSyBz06Yg_QkZIdRSiJomJ9nAX2KYSM4Bk3A', BASE = 'https://firestore.googleapis.com/v1/projects/sertaoplus/databases/(default)/documents';
const COLS = ['conteudos', 'canais', 'marcas', 'anuncios', 'colecoes', 'artistas', 'playlists', 'novidades', 'feed', 'stories'];
const JANELA = 30 * 60e3, YT_MS = 2 * 36e5;
const val = v => {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return +v.integerValue; if ('doubleValue' in v) return +v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('mapValue' in v) return campos(v.mapValue.fields);
  return null;
};
/* chaves sempre na mesma ordem (o Firestore devolve em ordem qualquer), para o arquivo só mudar quando o dado muda */
const campos = f => Object.fromEntries(Object.keys(f || {}).sort().map(k => [k, val(f[k])]));
const doc = d => ({ id: d.name.split('/').pop(), ...campos(d.fields) });
async function pedir(u, corpo) {
  const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'key=' + KEY, corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : undefined);
  if (r.status === 404 && !corpo) return null;
  if (!r.ok) throw new Error('Firestore ' + u.slice(BASE.length) + ': HTTP ' + r.status);
  return r.json();
}
async function lerCol(nome) {
  const m = new Map(); let tk = '';
  do { const j = await pedir(`${BASE}/${nome}?pageSize=300${tk ? '&pageToken=' + encodeURIComponent(tk) : ''}`); for (const d of j.documents || []) { const x = doc(d); m.set(x.id, x); } tk = j.nextPageToken || ''; } while (tk);
  return m;
}
const mexidos = async (nome, desde) => (await pedir(BASE + ':runQuery', { structuredQuery: { from: [{ collectionId: nome }], where: { fieldFilter: { field: { fieldPath: '_m' }, op: 'GREATER_THAN', value: { integerValue: String(desde) } } } } })).filter(x => x.document).map(x => doc(x.document));
const contar = async nome => +(await pedir(BASE + ':runAggregationQuery', { structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: nome }] }, aggregations: [{ alias: 'n', count: {} }] } }))[0].result.aggregateFields.n.integerValue;

/* a regra de juntar playlist com conteúdo é a mesma do painel: vem do index.html para não existirem duas versões */
function regrasYt(all) {
  const h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const pega = (ini, fim) => { const a = h.indexOf(ini), b = h.indexOf(fim, a); if (a < 0 || b < 0) throw new Error('não achei no index.html: ' + ini); return h.slice(a, b); };
  const cod = pega('function ytId(u) {', '/* link de rádio') + pega('const ytListas = c =>', "const YTC = 'qp-ytpl:'") + pega('const ytFora = c =>', '/* canal do YouTube: aceita');
  const tNum = (h.match(/^const tNum = .*$/m) || [])[0]; if (!tNum) throw new Error('não achei tNum');
  const ytEps = "const ytEps = (vids, temporada, pl) => vids.map(v => ({ id: 'y' + v.id, tipo: 'video', link: 'https://www.youtube.com/watch?v=' + v.id, titulo: v.titulo, descricao: v.descricao, texto: '', temporada, pl }));";
  return new Function('DB', `${tNum}\n${ytEps}\n${cod}\nreturn { ytListas, ytAutoOn, ytFora, ytMerge };`)({ all });
}

/* audiência para o Top 10 do Ao vivo: {canalId: [última semana fechada, total das semanas fechadas]}. Semana de domingo a
   sábado no horário de Fortaleza (UTC-3); a semana em andamento não entra, a mesma regra dos Gráficos do site */
function somaAud(m, agora = Date.now()) {
  const d = new Date(agora - 3 * 36e5); d.setUTCDate(d.getUTCDate() - d.getUTCDay() - 7); const ult = d.toISOString().slice(0, 10), o = {};
  for (const x of m.values()) { if (!x.c || !x.s || x.s > ult) continue; const v = o[x.c] ||= [0, 0]; v[1] += x.n || 0; if (x.s === ult) v[0] += x.n || 0; }
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
}

module.exports = function criar({ yt } = {}) {
  let D = null, cont = null, listas = null, ytEm = 0;
  const lerJson = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, PASTA, f), 'utf8')); } catch { return null; } };
  async function atualizar() {
    if (!D) {
      const n = {}; for (const c of COLS) n[c] = await lerCol(c);
      const [ac, av, au] = [await lerCol('acessos'), await lerCol('avaliacoes'), await lerCol('audiencia')];
      cont = { audiencia: somaAud(au), acessos: Object.fromEntries([...ac].sort().map(([k, x]) => [k, x.n || 0])), avaliacoes: Object.fromEntries([...av].sort().map(([k, { id, ...x }]) => [k, x])) };
      D = n;
    } else {
      const desde = Date.now() - JANELA;
      for (const c of COLS) { for (const x of await mexidos(c, desde)) D[c].set(x.id, x); if (await contar(c) !== D[c].size) D[c] = await lerCol(c); }
    }
    for (const k of ['geral', 'suporte']) { const d = await pedir(`${BASE}/config/${k}`); D[k] = d ? campos(d.fields) : null; }
    if (!D.conteudos.size || !D.geral) throw new Error('banco veio vazio; mantendo a cópia anterior');
  }
  async function playlists(R) {
    listas ||= lerJson('playlists.json') || {};
    if (!yt || Date.now() - ytEm < YT_MS) return;
    ytEm = Date.now(); const usadas = new Set([...D.conteudos.values()].filter(c => c.tipo !== 'musica' && R.ytAutoOn(c)).flatMap(R.ytListas));
    for (const l of Object.keys(listas)) if (!usadas.has(l)) delete listas[l];
    for (const id of [...usadas].sort()) {
      try {
        const v = []; let tk = '';
        do {
          const j = await yt('playlistItems', { part: 'snippet,status', playlistId: id, maxResults: '50', ...(tk ? { pageToken: tk } : {}) });
          for (const it of j.items || []) { const s = it.snippet || {}, vid = s.resourceId?.videoId; if (!vid || ['private', 'privacyStatusUnspecified'].includes(it.status?.privacyStatus) || /^(Private|Deleted) video$/.test(s.title)) continue; v.push({ id: vid, titulo: s.title, descricao: (s.description || '').split(/\n\s*\n/)[0].slice(0, 400) }); }
          tk = j.nextPageToken || '';
        } while (tk && v.length < 1000);
        listas[id] = v;
      } catch (e) { console.warn('playlist', id, e.message); } // fica a lista anterior
    }
  }
  /* devolve Map arquivo -> conteúdo só do que mudou em relação ao que está no disco */
  return async function rodada() {
    await atualizar();
    const all = [...D.conteudos.values()].map(x => structuredClone(x));
    try {
      const R = regrasYt(all); await playlists(R);
      for (const c of all) if (c.tipo !== 'musica' && R.ytAutoOn(c)) R.ytMerge(c, Object.fromEntries(R.ytListas(c).filter(l => listas[l]).map(l => [l, listas[l]])), R.ytFora(c));
    } catch (e) { console.warn('playlists do YouTube:', e.message); }
    const arq = new Map(), agora = Date.now();
    const limpa = v => {
      if (typeof v === 'string') {
        const m = v.match(/^data:image\/(png|jpe?g|webp|gif);base64,/i); if (!m) return v;
        const b = Buffer.from(v.slice(m[0].length), 'base64'), f = `${PASTA}/img/${crypto.createHash('sha1').update(b).digest('hex').slice(0, 16)}.${m[1].toLowerCase().replace('jpeg', 'jpg')}`;
        if (!fs.existsSync(path.join(ROOT, f))) arq.set(f, b); return '/' + f;
      }
      if (Array.isArray(v)) return v.map(limpa);
      if (v && typeof v === 'object') { const o = {}; for (const k in v) if (k !== '_m' && k !== 'contato') o[k] = limpa(v[k]); return o; } // contato = e-mail de quem enviou o canal: não é público
      return v;
    };
    const lista = L => L.sort((a, b) => a.id < b.id ? -1 : 1).map(limpa);
    const S = { conteudos: lista(all.filter(c => !c.lancamento || c.lancamento <= agora)) }; // agendado só entra na hora do lançamento
    for (const c of COLS.slice(1)) S[c] = lista([...D[c].values()]);
    S.config = limpa(D.geral); S.suporte = limpa(D.suporte);
    const linhas = o => '{\n' + Object.entries(o).map(([k, v]) => JSON.stringify(k) + ':' + (Array.isArray(v) ? '[' + v.map(x => '\n' + JSON.stringify(x)).join(',') + ']' : JSON.stringify(v))).join(',\n') + '\n}\n';
    const por = (f, t) => { f = PASTA + '/' + f; let a = ''; try { a = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch {} if (a !== t) arq.set(f, t); };
    por('site.json', linhas(S)); por('contagem.json', linhas(cont)); por('playlists.json', linhas(listas || {}));
    return arq;
  };
};
module.exports.gravar = arq => { for (const [f, t] of arq) { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); } };
if (require.main === module) module.exports({ yt: require('../lives/check.js').yt })().then(a => { module.exports.gravar(a); console.log([...a.keys()].filter(f => !f.includes('/img/')).join(', ') || 'sem mudança', '·', [...a.keys()].filter(f => f.includes('/img/')).length, 'imagens'); }).catch(e => { console.error(e); process.exit(1); });
