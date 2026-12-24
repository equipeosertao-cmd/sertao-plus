/* Gera páginas pequenas com prévia (Open Graph) para cada conteúdo, canal, channel, artista e playlist.
   Quem abre o link é levado para o site normal; o WhatsApp, Facebook etc. leem a imagem, o nome e a descrição.
   Os endereços seguem a mesma regra de nomes do index.html (função mapaUrls). Roda no GitHub Actions. */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), SITE = 'https://quiplus.com.br';
const PROJ = 'sertaoplus', KEY = 'AIzaSyBz06Yg_QkZIdRSiJomJ9nAX2KYSM4Bk3A';
const val = v => {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return +v.integerValue; if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('timestampValue' in v) return v.timestampValue; if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = val(x); return o; }
  return null;
};
/* usa a cópia do banco feita pelo robô (dados/site.json), para não gastar leituras do Firestore; sem ela, lê o banco */
const COPIA = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'dados/site.json'), 'utf8')); } catch { return null; } })();
async function col(name) {
  if (COPIA && COPIA[name]) return COPIA[name];
  const out = []; let tok = '';
  do {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents/${name}?pageSize=300&key=${KEY}${tok ? '&pageToken=' + tok : ''}`);
    if (!r.ok) throw new Error(name + ': HTTP ' + r.status);
    const j = await r.json();
    for (const d of j.documents || []) out.push({ id: d.name.split('/').pop(), ...val({ mapValue: { fields: d.fields || {} } }) });
    tok = j.nextPageToken || '';
  } while (tok);
  return out;
}
const nomeUrl = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const curto = (s, n = 200) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const TIPO_URL = { programa: 'programa', podcast: 'podcast', serie: 'serie', filme: 'filme', especial: 'especial', leitura: 'leitura', musica: 'album' };
const TIPO_NOME = { programa: 'Programa', podcast: 'Podcast', serie: 'Série', filme: 'Filme', especial: 'Especial', leitura: 'Leitura', musica: 'Álbum' };
const CANAL_URL = { tv: 'tv', radio: 'radio', estacao: 'estacao', especial: 'ao-vivo' };

(async () => {
  const [conts, canais, marcas, artistas, playlists, colecoes] = await Promise.all(['conteudos', 'canais', 'marcas', 'artistas', 'playlists', 'colecoes'].map(n => col(n).catch(e => { if (n === 'conteudos' || n === 'canais') throw e; console.warn(e.message); return []; })));
  let nomeSite = 'QuiPlus';
  if (COPIA?.config) nomeSite = COPIA.config.nome || nomeSite; else try { const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents/config/geral?key=${KEY}`); if (r.ok) nomeSite = val({ mapValue: { fields: (await r.json()).fields || {} } }).nome || nomeSite; } catch {}
  const agora = Date.now();
  const antigos = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'og/gerados.json'), 'utf8')); } catch { return []; } })();
  const feitos = new Set();
  const imgDir = path.join(ROOT, 'og/img'); fs.mkdirSync(imgDir, { recursive: true });
  const imagem = (u, chave) => {
    u = String(u || '').trim(); if (!u) return '';
    if (u.startsWith('data:')) {
      const m = u.match(/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/i); if (!m) return '';
      const ext = m[1].toLowerCase().replace('jpeg', 'jpg'), rel = `og/img/${nomeUrl(chave)}.${ext}`;
      fs.writeFileSync(path.join(ROOT, rel), Buffer.from(m[2], 'base64')); feitos.add(rel); return SITE + '/' + rel;
    }
    if (/^https:\/\//i.test(u)) return u;
    if (/^http:\/\//i.test(u)) return '';
    return SITE + '/' + u.replace(/^\/+/, '');
  };
  const pagina = (rel, { titulo, desc, img, tipo }) => {
    const url = SITE + '/' + rel, im = img || SITE + '/og-default.jpg';
    const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>${esc(titulo)} | ${esc(nomeSite)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="${tipo || 'website'}">
<meta property="og:site_name" content="${esc(nomeSite)}">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(im)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(im)}">
<meta name="theme-color" content="#0b0714">
<link rel="icon" href="/favicon.png">
<script>location.replace('/?r=' + encodeURIComponent(location.pathname.replace(/^\\/+/, '').replace(/\\.html$/, '') + location.search) + location.hash);</script>
</head><body style="background:#0b0714;color:#fff;font-family:sans-serif"><noscript><a href="/" style="color:#fff">${esc(titulo)} no ${esc(nomeSite)}</a></noscript></body></html>
`;
    const f = rel + '.html', abs = path.join(ROOT, f);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    if (!fs.existsSync(abs) || fs.readFileSync(abs, 'utf8') !== html) fs.writeFileSync(abs, html);
    feitos.add(f);
  };
  // mesmos nomes do site (mapaUrls no index.html)
  const nomes = (lista, nome) => { const usados = new Set(), m = new Map(); [...lista].sort((a, b) => (a.criado || a.ordem || 0) - (b.criado || b.ordem || 0) || String(a.id).localeCompare(String(b.id))).forEach(x => { let b = nomeUrl(nome(x)) || String(x.id).toLowerCase(), s = b, n = 2; while (usados.has(s)) s = b + '-' + n++; usados.add(s); m.set(x.id, s); }); return m; };
  const liberado = c => !c.lancamento || c.lancamento <= agora;
  for (const [t, pre] of Object.entries(TIPO_URL)) {
    const L = conts.filter(c => c.tipo === t), m = nomes(L, c => c.titulo);
    for (const c of L) {
      if (!liberado(c)) continue;
      const img = imagem(c.banner, 'c-' + c.id + '-b') || imagem(c.capa, 'c-' + c.id);
      const info = { titulo: c.titulo + (c.artista ? ' – ' + c.artista : ''), desc: curto(c.sinopse) || `${TIPO_NOME[t]} no ${nomeSite}. Assista e ouça de graça.`, img, tipo: t === 'filme' ? 'video.movie' : t === 'musica' ? 'music.album' : 'video.tv_show' };
      pagina(pre + '/' + m.get(c.id), info);
    }
  }
  for (const [t, pre] of Object.entries(CANAL_URL)) {
    const L = canais.filter(c => c.tipo === t), m = nomes(L, c => c.nome);
    for (const c of L) {
      if (c.ate > 0 && c.ate <= agora) continue;
      const img = imagem(c.banner, 'canal-' + c.id + '-b') || imagem(c.capa, 'canal-' + c.id) || imagem(c.logo, 'canal-' + c.id + '-l');
      const onde = [c.cidade, c.uf].filter(Boolean).join(' - ');
      const info = { titulo: c.nome, desc: curto(c.descricao) || `${t === 'radio' ? 'Ouça' : 'Assista'} ${c.nome} ao vivo no ${nomeSite}${onde ? ` (${onde})` : ''}${c.genero ? '. ' + c.genero : ''}.`, img };
      pagina(pre + '/' + m.get(c.id), info); pagina('canal-' + c.id, info);
    }
  }
  { const m = nomes(marcas, x => x.nome); for (const x of marcas) { if (x.ativo === false) continue; pagina('channel/' + m.get(x.id), { titulo: x.nome, desc: curto(x.descricao) || `${x.nome} no ${nomeSite}.`, img: imagem(x.banner, 'marca-' + x.id + '-b') || imagem(x.capa, 'marca-' + x.id) || imagem(x.logo, 'marca-' + x.id + '-l') }); } }
  { const m = nomes(colecoes, x => x.nome); for (const x of colecoes) { if (x.ativo === false || (x.ate > 0 && x.ate <= agora)) continue; pagina('evento/' + m.get(x.id), { titulo: x.nome, desc: curto(x.legenda || x.descricao) || `${x.nome} no ${nomeSite}.`, img: imagem(x.fundo, 'evento-' + x.id) || imagem(x.logo, 'evento-' + x.id + '-l') }); } }
  { const m = nomes(playlists, x => x.nome); for (const x of playlists) { if (x.ativo === false) continue; pagina('playlist/' + m.get(x.id), { titulo: x.nome, desc: curto(x.descricao) || `Playlist ${x.nome} no ${nomeSite}.`, img: imagem(x.capa, 'playlist-' + x.id) }); } }
  {
    const vistos = new Map();
    for (const c of conts.filter(c => c.tipo === 'musica' && liberado(c))) for (const a of String(c.artista || '').split(',').map(s => s.trim()).filter(Boolean)) { const k = norm(a); if (!vistos.has(k)) vistos.set(k, { nome: a, capa: c.capa }); }
    for (const [k, a] of vistos) {
      const s = nomeUrl(a.nome); if (!s) continue;
      const p = artistas.find(x => norm(x.nome) === k) || {};
      pagina('artista/' + s, { titulo: a.nome, desc: curto(p.bio) || `Ouça ${a.nome} no ${nomeSite}: álbuns e músicas de graça.`, img: imagem(p.banner, 'artista-' + s + '-b') || imagem(p.foto, 'artista-' + s) || imagem(a.capa, 'artista-' + s + '-c'), tipo: 'music.musician' });
    }
  }
  for (const f of antigos) if (!feitos.has(f)) { try { fs.unlinkSync(path.join(ROOT, f)); } catch {} }
  const lista = [...feitos].sort();
  fs.writeFileSync(path.join(ROOT, 'og/gerados.json'), JSON.stringify(lista, null, 0).replace(/","/g, '",\n"') + '\n');
  console.log(lista.filter(f => f.endsWith('.html')).length + ' páginas de prévia geradas');
})().catch(e => { console.error(e); process.exit(1); });
