/* Robô das lives: a cada 10 minutos (GitHub Actions) olha os canais do YouTube cadastrados nos Channels
   (campo ytCanal) e os canais "em observação" (config/geral.observacao) e grava /lives.json com as lives
   que estão no ar agora. O site lê esse arquivo e mostra cada live em Ao vivo › Especiais.
   Quando uma live de canal dos Channels termina, ela vai para "encerradas" (o site guarda no catálogo de
   Especiais); live só de observação simplesmente sai.
   Usa a lista automática de lives de cada canal (playlist UULV…), que traz também lives 24 horas.
   No GitHub o robô fica rodando em volta (LOOP_MIN minutos, uma rodada a cada INTERVALO_MIN) e grava/publica
   o lives.json a cada mudança, porque o agendamento do GitHub atrasa horas. Vídeos que já acabaram ficam
   guardados na memória para não gastar cota de novo.
   Na mesma rodada atualiza a cópia do banco que o site lê (tools/dados/build.js).
   Gasto da cota do YouTube: 1 unidade por canal + 1 a cada 50 vídeos novos ou ao vivo, por rodada. */
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'lives.json');
const PROJ = 'sertaoplus', FB_KEY = 'AIzaSyBz06Yg_QkZIdRSiJomJ9nAX2KYSM4Bk3A';
/* a chave do YouTube é a mesma do site (só aceita pedidos que dizem vir de quiplus.com.br) */
const YT_KEY = process.env.YT_KEY || fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/youtubeKey: "([^"]+)"/)[1];
const val = v => {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return +v.integerValue; if ('booleanValue' in v) return v.booleanValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = val(x); return o; }
  return null;
};
async function marcas() {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents/marcas?pageSize=300&key=${FB_KEY}`);
  if (!r.ok) throw new Error('marcas: HTTP ' + r.status);
  return ((await r.json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...val({ mapValue: { fields: d.fields || {} } }) }));
}
async function observacao() {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents/config/geral?key=${FB_KEY}`);
  if (!r.ok) throw new Error('config: HTTP ' + r.status);
  const o = val((await r.json()).fields?.observacao || null); return Array.isArray(o) ? o : [];
}
async function yt(p, q) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${p}?${new URLSearchParams({ key: YT_KEY, ...q })}`, { headers: { Referer: 'https://quiplus.com.br/' } });
  const j = await r.json(); if (!r.ok) throw new Error(p + ': ' + (j.error?.message || r.status)); return j;
}
const visto = new Map(); // id do vídeo -> dados de quando já não é live (acabou ou nunca foi)
async function rodada() {
  const mks = (await marcas()).filter(m => m.ytCanal && m.ativo !== false), doChannels = new Set(mks.map(m => m.ytCanal));
  const canais = [...new Set([...mks.filter(m => m.ytLives !== false).map(m => m.ytCanal), ...(await observacao()).map(o => o && o.ytCanal).filter(Boolean)])];
  let antes = null; try { antes = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  const ids = new Set(((antes && antes.lives) || []).map(l => l.id));
  for (const c of canais) {
    for (const pl of ['UULV' + c.slice(2), 'UU' + c.slice(2)]) {
      try { const j = await yt('playlistItems', { part: 'contentDetails', playlistId: pl, maxResults: pl.startsWith('UULV') ? '15' : '5' }); for (const it of j.items || []) ids.add(it.contentDetails.videoId); }
      catch (e) { if (!/not found|cannot be found/i.test(e.message)) console.warn(c, pl, e.message); }
    }
  }
  const checar = [...ids].filter(id => !visto.has(id)), info = new Map();
  for (let i = 0; i < checar.length; i += 50) {
    const j = await yt('videos', { part: 'snippet,liveStreamingDetails,status', id: checar.slice(i, i + 50).join(',') });
    for (const v of j.items || []) info.set(v.id, v);
  }
  const lives = [];
  for (const [id, v] of info) {
    const s = v.snippet || {}, d = v.liveStreamingDetails || {};
    const noAr = s.liveBroadcastContent === 'live' && !d.actualEndTime && v.status?.embeddable !== false && v.status?.privacyStatus !== 'private';
    if (!noAr) { if (s.liveBroadcastContent === 'none') visto.set(id, v); continue; }
    if (!canais.includes(s.channelId)) continue;
    const th = s.thumbnails || {};
    lives.push({ id: v.id, canal: s.channelId, canalNome: s.channelTitle, titulo: s.title, descricao: (s.description || '').split(/\n\s*\n/)[0].slice(0, 300), thumb: (th.maxres || th.standard || th.high || th.medium || {}).url || '', inicio: d.actualStartTime || '' });
  }
  lives.sort((a, b) => String(b.inicio).localeCompare(String(a.inicio)));
  /* lives que estavam no ar e acabaram: se o canal está nos Channels, vão para "encerradas" (o site guarda no catálogo) */
  let encerradas = (antes && antes.encerradas) || [];
  for (const l of ((antes && antes.lives) || []).filter(l => !lives.some(x => x.id === l.id) && doChannels.has(l.canal))) {
    const v = info.get(l.id) || visto.get(l.id), d = v?.liveStreamingDetails || {};
    if (!v || !d.actualEndTime || v.status?.privacyStatus === 'private' || v.status?.embeddable === false) continue;
    encerradas = [{ ...l, titulo: v.snippet?.title || l.titulo, fim: d.actualEndTime }, ...encerradas.filter(x => x.id !== l.id)];
  }
  encerradas = encerradas.slice(0, 60);
  const chave = l => l.map(x => x.id + '|' + x.titulo).join('\n');
  if (antes && chave(antes.lives || []) === chave(lives) && chave(antes.encerradas || []) === chave(encerradas)) { console.log(new Date().toISOString(), 'sem mudança:', lives.length, 'no ar'); return false; }
  fs.writeFileSync(OUT, JSON.stringify({ atualizado: new Date().toISOString(), lives, encerradas }, null, 1) + '\n');
  console.log(new Date().toISOString(), 'lives no ar:', lives.map(l => l.canalNome + ': ' + l.titulo).join(' | ') || 'nenhuma');
  return true;
}
/* publica os arquivos (Map caminho -> conteúdo) sempre por cima do main mais novo, assim nunca fica preso num conflito */
function publicar(arq, msg) {
  const sh = c => execSync(c, { cwd: ROOT, stdio: 'inherit' });
  for (let i = 0; i < 4; i++) {
    try {
      try { execSync('git rebase --abort', { cwd: ROOT, stdio: 'ignore' }); } catch {}
      sh('git fetch -q origin main && git reset -q --hard origin/main');
      dados.gravar(arq); sh('git add -A lives.json dados');
      try { execSync('git diff --cached --quiet', { cwd: ROOT }); return; } catch {}
      sh(`git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "${msg}"`);
      sh('git push -q origin HEAD:main'); return;
    } catch { execSync('sleep 5'); }
  }
  console.warn('não consegui publicar agora; tento na próxima rodada');
}
async function principal() {
  const loop = +process.env.LOOP_MIN || 0, passo = (+process.env.INTERVALO_MIN || 5) * 60e3, fim = Date.now() + loop * 60e3, copia = dados({ yt });
  do {
    const arq = new Map(), msg = [];
    try { if (await rodada()) { arq.set('lives.json', fs.readFileSync(OUT, 'utf8')); msg.push('lives do YouTube'); } } catch (e) { console.error(e); if (!loop) process.exitCode = 1; }
    try { const a = await copia(); if (a.size) { a.forEach((v, k) => arq.set(k, v)); msg.push('catálogo do site'); console.log(new Date().toISOString(), 'catálogo:', a.size, 'arquivo(s)'); } } catch (e) { console.error(e); if (!loop) process.exitCode = 1; }
    if (arq.size) loop ? publicar(arq, 'Atualiza ' + msg.join(' e ')) : dados.gravar(arq);
    if (!loop || Date.now() + passo > fim) break;
    await new Promise(r => setTimeout(r, passo));
  } while (true);
}
module.exports = { yt };
const dados = require('../dados/build.js');
if (require.main === module) principal();
