/* Robô das lives: a cada 10 minutos (GitHub Actions) olha os canais do YouTube cadastrados nos Channels
   (campo ytCanal) e os canais "em observação" (config/geral.observacao) e grava /lives.json com as lives
   que estão no ar agora. O site lê esse arquivo e mostra cada live em Ao vivo › Especiais.
   Quando uma live de canal dos Channels termina, ela vai para "encerradas" (o site guarda no catálogo de
   Especiais); live só de observação simplesmente sai.
   Gasto da cota do YouTube: 1 unidade por canal + 1 a cada 50 vídeos, por rodada. */
const fs = require('fs'), path = require('path');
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
(async () => {
  const mks = (await marcas()).filter(m => m.ytCanal && m.ativo !== false), doChannels = new Set(mks.map(m => m.ytCanal));
  const canais = [...new Set([...mks.filter(m => m.ytLives !== false).map(m => m.ytCanal), ...(await observacao()).map(o => o && o.ytCanal).filter(Boolean)])];
  const ids = [];
  for (const c of canais) {
    try { const j = await yt('playlistItems', { part: 'contentDetails', playlistId: 'UU' + c.slice(2), maxResults: '10' }); for (const it of j.items || []) ids.push([c, it.contentDetails.videoId]); }
    catch (e) { console.warn(c, e.message); }
  }
  const lives = [];
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50), j = await yt('videos', { part: 'snippet,liveStreamingDetails,status', id: part.map(x => x[1]).join(',') });
    for (const v of j.items || []) {
      const s = v.snippet || {}, d = v.liveStreamingDetails || {};
      if (s.liveBroadcastContent !== 'live' || d.actualEndTime || v.status?.embeddable === false) continue;
      const th = s.thumbnails || {};
      lives.push({ id: v.id, canal: s.channelId, canalNome: s.channelTitle, titulo: s.title, descricao: (s.description || '').split(/\n\s*\n/)[0].slice(0, 300), thumb: (th.maxres || th.standard || th.high || th.medium || {}).url || '', inicio: d.actualStartTime || '' });
    }
  }
  lives.sort((a, b) => String(b.inicio).localeCompare(String(a.inicio)));
  let antes = null; try { antes = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  /* lives que estavam no ar e sumiram: se terminaram de verdade e o canal está nos Channels, vão para "encerradas" */
  let encerradas = (antes && antes.encerradas) || [];
  const sumiram = ((antes && antes.lives) || []).filter(l => !lives.some(x => x.id === l.id) && doChannels.has(l.canal));
  for (let i = 0; i < sumiram.length; i += 50) {
    const part = sumiram.slice(i, i + 50), j = await yt('videos', { part: 'snippet,liveStreamingDetails,status', id: part.map(x => x.id).join(',') });
    for (const v of j.items || []) {
      const d = v.liveStreamingDetails || {}, l = part.find(x => x.id === v.id);
      if (!d.actualEndTime || v.status?.privacyStatus === 'private' || v.status?.embeddable === false) continue;
      encerradas = [{ ...l, titulo: v.snippet?.title || l.titulo, fim: d.actualEndTime }, ...encerradas.filter(x => x.id !== v.id)];
    }
  }
  encerradas = encerradas.slice(0, 60);
  const chave = l => l.map(x => x.id + '|' + x.titulo).join('\n');
  if (antes && chave(antes.lives || []) === chave(lives) && chave(antes.encerradas || []) === chave(encerradas)) { console.log('sem mudança:', lives.length, 'no ar'); return; }
  fs.writeFileSync(OUT, JSON.stringify({ atualizado: new Date().toISOString(), lives, encerradas }, null, 1) + '\n');
  console.log('lives no ar:', lives.map(l => l.canalNome + ': ' + l.titulo).join(' | ') || 'nenhuma');
})().catch(e => { console.error(e); process.exit(1); });
