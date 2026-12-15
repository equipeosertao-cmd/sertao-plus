import React from 'react';
import {AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import {continueRender, delayRender} from 'remotion';
const fontFamily = 'PoppinsLocal';
if (typeof document !== 'undefined') {
  const h = delayRender('fonts');
  Promise.all(['400','600','700','800','900'].map((w) => new FontFace(fontFamily, `url(${staticFile(`fonts/poppins-latin-${w}-normal.woff2`)})`, {weight: w}).load().then((f) => (document as any).fonts.add(f)))).then(() => continueRender(h));
}
const FPS = 30;
const GRAD = 'linear-gradient(135deg,#2b14ff 0%,#7a1fff 55%,#9a00ff 100%)';
const BG = 'radial-gradient(ellipse at 50% 0%, #2a0f5c 0%, #0b0714 55%, #050308 100%)';

type Cap = {at: number; text: string}; // at = fração da cena (0-1)
type Scene = {id: string; dur: number; kind: 'rec' | 'title' | 'img' | 'approve' | 'facts' | 'cta' | 'intro';
  rec?: string; recDur?: number; recDurM?: number; url?: string; step?: string; title?: string; caps?: Cap[];
  zoom?: number; ox?: number; oy?: number; badge?: string; facts?: string[]; rt?: boolean};

export const SCENES: Scene[] = [
  {id: 'intro', dur: 7, kind: 'intro', caps: [{at: 0, text: 'Você tem uma web TV, web rádio, TV ou rádio?'}, {at: 0.5, text: 'Coloque o seu canal no Qui+, de graça.'}]},
  {id: 'porque', dur: 6.5, kind: 'img', rec: 'home', url: 'quiplus.com.br', title: 'Seu canal ao vivo no Qui+',
    caps: [{at: 0, text: 'No Qui+, seu canal fica ao vivo ao lado de filmes, séries e programas.'}, {at: 0.5, text: 'Todo mundo assiste de graça, no celular, no computador e na Smart TV.'}]},
  {id: 'acesso', dur: 9.4, kind: 'rec', rec: 'acesso', recDur: 9.13, recDurM: 8.53, url: 'quiplus.com.br', step: 'Passo 1', title: 'Acesse o Qui+',
    caps: [{at: 0, text: 'Entre em quiplus.com.br.'}, {at: 0.22, text: 'Toque em "Mais" e depois em "Enviar canal".'}, {at: 0.72, text: 'Abre o formulário "Envie seu canal".'}], zoom: 1.0},
  {id: 'tipos', dur: 12.4, kind: 'rec', rec: 'tipos', recDur: 11.57, recDurM: 12.33, url: 'quiplus.com.br/#enviar', step: 'Passo 2', title: 'Escolha o que vai enviar',
    caps: [{at: 0, text: 'Canal de TV: use o link .m3u8 da sua transmissão.'}, {at: 0.27, text: 'Rádio: use o link do stream de áudio da sua rádio.'}, {at: 0.5, text: 'Live especial: use o link da live no YouTube.'}, {at: 0.75, text: 'Serve para web TV, web rádio, TV e rádio tradicionais.'}], zoom: 1.45, ox: 960, oy: 90},
  {id: 'preencher', dur: 21.2, kind: 'rec', rec: 'preencher', recDur: 20.23, recDurM: 21.07, url: 'quiplus.com.br/#enviar', step: 'Passo 3', title: 'Preencha os dados',
    caps: [{at: 0, text: 'Escreva o nome do canal e o gênero (Notícias, Música, Esporte…).'}, {at: 0.3, text: 'Cole o link da transmissão ao vivo.'}, {at: 0.55, text: 'Informe cidade, estado e região: eles viram filtros nos Gráficos.'}, {at: 0.82, text: 'Conte um pouco sobre o seu canal.'}], zoom: 1.45, ox: 960, oy: 110},
  {id: 'enviar', dur: 14.8, kind: 'rec', rec: 'enviar', recDur: 13.37, recDurM: 14.67, url: 'quiplus.com.br/#enviar', step: 'Passo 4', title: 'Imagens, programação e envio',
    caps: [{at: 0, text: 'Envie a capa e os banners do canal (16:9 e 9:16).'}, {at: 0.24, text: 'Se quiser, cadastre a programação: aparece o "agora" e o "a seguir".'}, {at: 0.5, text: 'Deixe um e-mail de contato. Só a nossa equipe vê.'}, {at: 0.74, text: 'Confirme que o link é público e toque em "Enviar canal".'}], zoom: 1.45, ox: 960, oy: 110},
  {id: 'aprova', dur: 5.5, kind: 'approve', caps: [{at: 0, text: 'A equipe do Qui+ avalia o seu envio e, se aprovado, o canal entra na plataforma de graça.'}]},
  {id: 'graficos', dur: 22, kind: 'rec', rec: 'graficos', recDur: 21.77, recDurM: 21.77, url: 'quiplus.com.br/graficos', step: 'Audiência', title: 'Gráficos de audiência', badge: 'Dados de exemplo',
    caps: [{at: 0, text: 'Depois de aprovado, acompanhe a audiência em "Mais" e "Gráficos".'}, {at: 0.18, text: 'Ranking público das TVs e das rádios, com os líderes de cada gênero e cidade.'}, {at: 0.42, text: 'Veja acessos, pontos, % e quantas posições o canal subiu ▲ ou desceu ▼.'}, {at: 0.68, text: 'Filtre por período, local e gênero. Tem ranking de TV e de rádio.'}], zoom: 1.4, ox: 960, oy: 60},
  {id: 'foco', dur: 11.2, kind: 'rec', rec: 'foco', recDur: 11.0, recDurM: 10.97, url: 'quiplus.com.br/graficos', step: 'Audiência', title: 'A página do seu canal', badge: 'Dados de exemplo',
    caps: [{at: 0, text: 'Cada canal tem a sua página nos Gráficos.'}, {at: 0.3, text: 'Acessos, pontos de audiência e posição geral, no gênero e na cidade.'}, {at: 0.62, text: 'E um gráfico com os acessos semana a semana.'}], zoom: 1.4, ox: 960, oy: 60},
  {id: 'contamos', dur: 17, kind: 'facts', rec: 'contamos', recDur: 5.53, recDurM: 5.53, title: 'Como a audiência é contada',
    facts: ['1 acesso = alguém assistindo ou ouvindo o canal ao vivo por pelo menos 1 minuto.', 'Voltou no mesmo dia? Conta de novo, a cada entrada de pelo menos 1 minuto. Acessos da equipe não contam.', '10 acessos = 0,1 ponto de audiência.', 'A semana vai de domingo a sábado. O resultado sai todo domingo.', 'Tudo público: qualquer pessoa pode conferir o ranking.']},
  {id: 'cta', dur: 9, kind: 'cta'},
];
const NDUR: Record<string, number[]> = {
  n: [10.22, 10.66, 6.29, 15.12, 15.43, 16.70, 7.42, 19.80, 9.36, 26.59, 9.58],
  f: [8.30, 9.29, 6.02, 13.22, 14.16, 14.86, 6.53, 16.73, 8.33, 22.97, 7.22],
};
const LEAD = 0.4, TAIL = 0.7;
export const durs = (voz?: string) => SCENES.map((s, i) => (voz ? Math.max(s.dur, NDUR[voz][i] + LEAD + TAIL) : s.dur));
export const totalDe = (voz?: string) => durs(voz).reduce((a, b) => a + b, 0);
export const TOTAL = totalDe();
// Versão com a narração do dono (arquivo único narr_user.wav)
const UP = [0, 8.40, 22.21, 31.97, 51.06, 69.19, 86.76, 93.59, 116.88, 128.78, 157.99, 164.69];
export const UDUR = UP.slice(1).map((t, i) => t - UP[i]).map((d, i, a) => (i === a.length - 1 ? d + 2.3 : d));
export const UTOTAL = UDUR.reduce((a, b) => a + b, 0);
const UFACTS = [0, 9.12, 17.34, 21.35, 25.77];
// Versão "legenda = narração": cada legenda é uma fala (c01..c33)
import NARR2 from './narr2.json';
export const LINES: Record<string, string[]> = {"intro": ["Web TV, web rádio, TV ou rádio? Coloque o seu canal no Qui+, de graça."], "porque": ["No Qui+, seu canal fica ao vivo ao lado de filmes, séries e programas.", "Todo mundo assiste de graça, no celular, no computador e na Smart TV."], "acesso": ["Passo 1: entre em quiplus.com.br.", "Toque em \"Mais\" e depois em \"Enviar canal\".", "Abre o formulário \"Envie seu canal\"."], "tipos": ["Passo 2: escolha o que vai enviar.", "Canal de TV: use o link .m3u8 da sua transmissão.", "Rádio: use o link do stream de áudio da sua rádio.", "Live especial: use o link da live no YouTube.", "Serve para web TV, web rádio, TV e rádio tradicionais."], "preencher": ["Passo 3: escreva o nome do canal e o gênero (Notícias, Música, Esporte…).", "Cole o link da transmissão ao vivo.", "Informe cidade, estado e região: eles viram filtros nos Gráficos.", "Conte um pouco sobre o seu canal."], "enviar": ["Passo 4: envie a capa e os banners do canal (16:9 e 9:16).", "Se quiser, cadastre a programação: aparece o \"agora\" e o \"a seguir\".", "Deixe um e-mail de contato. Só a nossa equipe vê.", "Confirme que o link é público e toque em \"Enviar canal\"."], "aprova": ["A equipe do Qui+ avalia o seu envio e, se aprovado, o canal entra na plataforma de graça."], "graficos": ["Depois de aprovado, acompanhe a audiência em \"Mais\" e \"Gráficos\".", "Ranking público das TVs e das rádios, com os líderes de cada gênero e cidade.", "Veja acessos, pontos, percentual e quantas posições o canal subiu ▲ ou desceu ▼.", "Filtre por período, local e gênero. Tem ranking de TV e de rádio."], "foco": ["Cada canal tem a sua página nos Gráficos.", "Acessos, pontos de audiência e posição geral, no gênero e na cidade.", "E um gráfico com os acessos semana a semana."], "contamos": ["1 acesso é alguém assistindo ou ouvindo o canal ao vivo por pelo menos 1 minuto.", "Voltou no mesmo dia? Conta de novo, a cada entrada de pelo menos 1 minuto. Acessos da equipe não contam.", "10 acessos valem 0,1 ponto de audiência.", "A semana vai de domingo a sábado. O resultado sai todo domingo.", "Tudo público: qualquer pessoa pode conferir o ranking."], "cta": ["Envie seu canal grátis: quiplus.com.br › Mais › Enviar canal."]};
const ORDER = SCENES.map((s) => s.id);
const L2 = (() => { let n = 0; const o: Record<string, {file: string; text: string; d: number}[]> = {};
  ORDER.forEach((id) => { o[id] = LINES[id].map((text) => { n++; const k = 'c' + String(n).padStart(2, '0'); return {file: k, text, d: (NARR2 as any)[k] ?? 3}; }); }); return o; })();
const GAP = 0.3, L_LEAD = 0.35, L_TAIL = 0.6;
export const plan2 = () => SCENES.map((s) => { let t = L_LEAD; const items = L2[s.id].map((l) => { const at = t; t += l.d + GAP; return {...l, at}; }); return {id: s.id, items, dur: Math.max(s.dur * 0.6, t - GAP + L_TAIL)}; });
export const total2 = () => plan2().reduce((a, b) => a + b.dur, 0);

const Caption: React.FC<{caps: Cap[]; dur: number; vertical: boolean}> = ({caps, dur, vertical}) => {
  const f = useCurrentFrame();
  const t = f / FPS / dur;
  let i = 0; caps.forEach((c, k) => { if (t >= c.at) i = k; });
  const start = caps[i].at * dur * FPS;
  const end = (caps[i + 1]?.at ?? 1) * dur * FPS;
  const o = Math.min(interpolate(f, [start, start + 6], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}), interpolate(f, [end - 5, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const y = interpolate(f, [start, start + 8], [14, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  return (
    <div style={{position: 'absolute', left: 0, right: 0, bottom: vertical ? 70 : 34, display: 'flex', justifyContent: 'center', padding: '0 50px'}}>
      <div style={{opacity: o, transform: `translateY(${y}px)`, background: 'rgba(0,0,0,.78)', color: '#fff', fontFamily, fontWeight: 600, fontSize: vertical ? 44 : 40, lineHeight: 1.3, padding: vertical ? '20px 30px' : '14px 30px', borderRadius: 16, textAlign: 'center', maxWidth: vertical ? 980 : 1500, boxShadow: '0 8px 30px rgba(0,0,0,.4)'}}>{caps[i].text}</div>
    </div>
  );
};

const Head: React.FC<{step?: string; title?: string; badge?: string; vertical: boolean}> = ({step, title, badge, vertical}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const sp = spring({frame: f, fps, config: {damping: 16}});
  if (!title) return null;
  return (
    <div style={{position: 'absolute', left: vertical ? 0 : 70, right: vertical ? 0 : undefined, top: vertical ? 90 : 36, display: 'flex', flexDirection: vertical ? 'column' : 'row', alignItems: 'center', gap: vertical ? 14 : 20, fontFamily, opacity: sp, transform: `translateY(${(1 - sp) * -20}px)`}}>
      {step && <div style={{background: GRAD, color: '#fff', fontWeight: 800, fontSize: vertical ? 34 : 28, padding: vertical ? '8px 26px' : '6px 22px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: 2}}>{step}</div>}
      <div style={{color: '#fff', fontWeight: 800, fontSize: vertical ? 62 : 50, letterSpacing: -1, textAlign: 'center'}}>{title}</div>
      {badge && <div style={{border: '2px solid #ffffff55', color: '#ffffffcc', fontWeight: 600, fontSize: vertical ? 26 : 22, padding: '4px 16px', borderRadius: 999}}>{badge}</div>}
    </div>
  );
};

// Tela gravada dentro de uma janela de navegador (horizontal) ou de um celular (vertical)
const Screen: React.FC<{s: Scene; vertical: boolean}> = ({s, vertical}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const sp = spring({frame: f, fps, config: {damping: 18, stiffness: 120}});
  const isImg = s.kind === 'img';
  const dir = s.rt && !isImg ? 'rt' : 'recs';
  const src = vertical ? `${dir}/${s.rec}M` : `${dir}/${s.rec}`;
  const rate = s.rt ? 1 : ((vertical ? s.recDurM : s.recDur) ?? s.dur) / s.dur;
  const kb = isImg ? interpolate(f, [0, s.dur * fps], [1, 1.08]) : 1;
  const media = isImg
    ? <Img src={staticFile(src + '.jpg')} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kb})`}} />
    : <OffthreadVideo src={staticFile(src + '.mp4')} playbackRate={rate} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />;
  if (vertical) {
    const W = 620, H = 1342;
    return (
      <div style={{position: 'absolute', left: (1080 - W) / 2 - 14, top: 335, width: W + 28, height: H + 28, borderRadius: 70, background: '#111', padding: 14, boxShadow: '0 30px 80px rgba(0,0,0,.6), 0 0 0 3px #333', transform: `translateY(${(1 - sp) * 80}px)`, opacity: sp}}>
        <div style={{width: W, height: H, borderRadius: 58, overflow: 'hidden', position: 'relative', background: '#000'}}>{media}</div>
      </div>
    );
  }
  const W = 1600, H = 900, z = s.zoom ?? 1, ox = s.ox ?? 960, oy = s.oy ?? 0;
  return (
    <div style={{position: 'absolute', left: (1920 - W) / 2, top: 112, width: W, height: H - 38, borderRadius: 18, overflow: 'hidden', background: '#000', boxShadow: '0 30px 80px rgba(0,0,0,.6), 0 0 0 1px #ffffff22', transform: `translateY(${(1 - sp) * 60}px) scale(${0.96 + 0.04 * sp})`, opacity: sp}}>
      <div style={{height: 44, background: '#1c1a22', display: 'flex', alignItems: 'center', padding: '0 18px', gap: 10}}>
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{width: 13, height: 13, borderRadius: 7, background: c}} />)}
        <div style={{marginLeft: 20, flex: 1, maxWidth: 700, height: 28, borderRadius: 14, background: '#2c2a33', color: '#ddd', fontFamily, fontSize: 17, display: 'flex', alignItems: 'center', padding: '0 16px'}}>🔒&nbsp; {s.url}</div>
      </div>
      <div style={{position: 'absolute', top: 44, left: 0, width: W, height: H - 82, overflow: 'hidden'}}>
        <div style={{width: 1920, height: 1080, transformOrigin: '0 0', transform: `translate(${W / 2 - ox * (W / 1920) * z}px, ${-oy * (W / 1920) * z}px) scale(${(W / 1920) * z})`}}>{media}</div>
      </div>
    </div>
  );
};

const Stamp: React.FC<{text: string; delay?: number; size: number}> = ({text, delay = 0, size}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const sp = spring({frame: f - delay, fps, config: {damping: 11, stiffness: 200}});
  return <div style={{fontFamily, fontWeight: 900, color: '#fff', fontSize: size, letterSpacing: -3, transform: `scale(${interpolate(sp, [0, 1], [1.5, 1])})`, opacity: sp, textAlign: 'center', lineHeight: 1.05}}>{text}</div>;
};

const Intro: React.FC<{vertical: boolean; u?: boolean}> = ({vertical, u}) => {
  const f0 = useCurrentFrame();
  const SH = u ? 57 : 0;
  const f = f0 - SH;
  const words = ['Web TV', 'Web rádio', 'TV', 'Rádio'];
  return (
    <AbsoluteFill style={{background: BG, justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 40}}>
      {f < 105 ? (
        <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 24, maxWidth: vertical ? 900 : 1500}}>
          {words.map((w, i) => {
            const sp = spring({frame: u ? f0 - 25 - i * 30 : f - 8 - i * 12, fps: FPS, config: {damping: 12}});
            return <div key={w} style={{fontFamily, fontWeight: 900, fontSize: vertical ? 96 : 120, color: '#fff', padding: '6px 34px', borderRadius: 24, background: i % 2 ? GRAD : 'rgba(255,255,255,.08)', transform: `scale(${sp})`, opacity: sp}}>{w}</div>;
          })}
        </div>
      ) : (
        <>
          <Stamp text="Coloque seu canal" delay={105} size={vertical ? 110 : 130} />
          <div style={{display: 'flex', alignItems: 'center', gap: 30}}>
            <Stamp text="no" delay={115} size={vertical ? 110 : 130} />
            <Img src={staticFile('logo-quiplus.png')} style={{height: vertical ? 150 : 170, transform: `scale(${spring({frame: f - 120, fps: FPS, config: {damping: 10}})})`}} />
          </div>
          <div style={{transform: `scale(${spring({frame: f - 140, fps: FPS, config: {damping: 9}})})`, background: GRAD, color: '#fff', fontFamily, fontWeight: 900, fontSize: vertical ? 70 : 76, padding: '10px 50px', borderRadius: 999}}>100% GRÁTIS</div>
        </>
      )}
    </AbsoluteFill>
  );
};

const Approve: React.FC<{vertical: boolean; u?: boolean}> = ({vertical, u}) => {
  const f = useCurrentFrame();
  const steps = ['Você envia', 'A equipe avalia', 'Canal no ar!'];
  return (
    <AbsoluteFill style={{background: BG, justifyContent: 'center', alignItems: 'center'}}>
      <div style={{display: 'flex', flexDirection: vertical ? 'column' : 'row', alignItems: 'center', gap: vertical ? 30 : 40, marginTop: vertical ? -200 : -80}}>
        {steps.map((s, i) => {
          const sp = spring({frame: f - (u ? [6, 36, 100][i] : 6 + i * 22), fps: FPS, config: {damping: 13}});
          return (
            <React.Fragment key={s}>
              {i > 0 && <div style={{fontSize: 70, color: '#9a00ff', opacity: sp, transform: vertical ? 'rotate(90deg)' : undefined}}>➜</div>}
              <div style={{transform: `scale(${sp})`, opacity: sp, background: i === 2 ? GRAD : 'rgba(255,255,255,.07)', border: '2px solid #ffffff22', borderRadius: 30, padding: '34px 44px', minWidth: 380, textAlign: 'center', fontFamily, color: '#fff'}}>
                <div style={{fontSize: 80}}>{['📤', '🔎', '✅'][i]}</div>
                <div style={{fontWeight: 800, fontSize: 44, marginTop: 10}}>{s}</div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Facts: React.FC<{s: Scene; vertical: boolean; times?: number[]}> = ({s, vertical, times}) => {
  const f = useCurrentFrame();
  const per = (s.dur * FPS) / s.facts!.length;
  const st = times ? times.map((t) => t * FPS) : s.facts!.map((_, k) => k * per);
  let i = 0; st.forEach((t, k) => { if (f >= t - (times ? 6 : 0)) i = k; });
  const lf = f - Math.max(0, st[i] - (times ? 6 : 0));
  const sp = spring({frame: lf, fps: FPS, config: {damping: 14}});
  const big = ['1 minuto', 'Conta de novo', '0,1 ponto', 'Todo domingo', 'Transparência'][i];
  return (
    <AbsoluteFill style={{background: BG}}>
      <AbsoluteFill style={{opacity: 0.1, filter: 'blur(4px)'}}><OffthreadVideo src={staticFile(vertical ? 'recs/contamosM.mp4' : 'recs/contamos.mp4')} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} /></AbsoluteFill>
      <Head title={s.title} step="Transparência" vertical={vertical} />
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 40, padding: 80}}>
        <div style={{display: 'flex', gap: 16}}>{s.facts!.map((_, k) => <div key={k} style={{width: 60, height: 8, borderRadius: 4, background: k <= i ? '#9a00ff' : '#ffffff33'}} />)}</div>
        <div style={{transform: `scale(${interpolate(sp, [0, 1], [0.7, 1])})`, opacity: sp, background: GRAD, color: '#fff', fontFamily, fontWeight: 900, fontSize: vertical ? 110 : 130, padding: '10px 60px', borderRadius: 40, letterSpacing: -3, textAlign: 'center'}}>{big}</div>
        <div style={{opacity: interpolate(lf, [6, 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}), color: '#fff', fontFamily, fontWeight: 600, fontSize: vertical ? 54 : 52, textAlign: 'center', maxWidth: vertical ? 940 : 1400, lineHeight: 1.3}}>{s.facts![i]}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Cta: React.FC<{vertical: boolean; u?: boolean}> = ({vertical, u}) => {
  const f = useCurrentFrame();
  const sp = spring({frame: f, fps: FPS, config: {damping: 12, stiffness: 120}});
  const t1 = spring({frame: f - (u ? 10 : 20), fps: FPS, config: {damping: 16}});
  const t2 = spring({frame: f - (u ? 48 : 40), fps: FPS, config: {damping: 16}});
  const t3 = spring({frame: f - (u ? 117 : 60), fps: FPS, config: {damping: 16}});
  return (
    <AbsoluteFill style={{background: BG, justifyContent: 'center', alignItems: 'center', flexDirection: 'column', fontFamily, gap: 30}}>
      <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 42%, rgba(122,31,255,.45) 0%, rgba(0,0,0,0) 60%)'}} />
      <Img src={staticFile('logo-quiplus.png')} style={{width: vertical ? 700 : 720, transform: `scale(${interpolate(sp, [0, 1], [0.6, 1])})`, opacity: sp, filter: 'drop-shadow(0 10px 40px rgba(122,31,255,.6))'}} />
      <div style={{opacity: t1, transform: `translateY(${(1 - t1) * 30}px)`, color: '#fff', fontWeight: 900, fontSize: vertical ? 80 : 84, letterSpacing: -2, textAlign: 'center'}}>Envie seu canal grátis</div>
      <div style={{opacity: t2, transform: `translateY(${(1 - t2) * 30}px)`, color: '#fff', fontWeight: 600, fontSize: vertical ? 50 : 50, textAlign: 'center'}}>quiplus.com.br › Mais › Enviar canal</div>
      <div style={{opacity: t3, transform: `translateY(${(1 - t3) * 30}px)`, background: GRAD, color: '#fff', fontWeight: 700, fontSize: vertical ? 40 : 40, padding: '16px 46px', borderRadius: vertical ? 30 : 999, maxWidth: vertical ? 900 : undefined, textAlign: 'center'}}>Audiência pública todo domingo em quiplus.com.br/graficos</div>
    </AbsoluteFill>
  );
};

export const Convite: React.FC<{vertical: boolean; voz?: string; leg?: boolean; u?: boolean}> = ({vertical, voz, leg, u}) => {
  let acc = 0;
  const P2 = plan2();
  const D = u ? UDUR : leg ? P2.map((p) => p.dur) : durs(voz);
  return (
    <AbsoluteFill style={{background: BG}}>
      {u && <Audio src={staticFile('narr_user.wav')} />}
      <Audio src={staticFile(u ? 'music_convite_u.m4a' : leg ? 'music_convite_l.m4a' : voz ? `music_convite_${voz}.m4a` : 'music_convite.m4a')} volume={u ? 0.16 : voz || leg ? 0.22 : 0.55} />
      {SCENES.map((s0, idx) => {
        const s: Scene = {...s0, dur: D[idx], ...(u ? {caps: undefined, rt: true} : {})};
        const it = P2[idx].items;
        if (leg) { s.caps = s.kind === 'facts' || s.kind === 'cta' ? undefined : it.map((l) => ({at: Math.max(0, l.at - 0.15) / s.dur, text: l.text})); if (s.kind === 'facts') s.facts = it.map((l) => l.text); }
        const from = Math.round(acc * FPS); acc += s.dur;
        const d = Math.round(s.dur * FPS);
        return (
          <Sequence key={s.id} from={from} durationInFrames={d}>
            {s.kind === 'intro' && <Intro vertical={vertical} u={u} />}
            {(s.kind === 'rec' || s.kind === 'img') && (
              <AbsoluteFill style={{background: BG}}>
                <Screen s={s} vertical={vertical} />
                <Head step={s.step} title={s.title} badge={s.badge} vertical={vertical} />
              </AbsoluteFill>
            )}
            {s.kind === 'approve' && <Approve vertical={vertical} u={u} />}
            {s.kind === 'facts' && <Facts s={s} vertical={vertical} times={u ? UFACTS : leg ? it.map((l) => l.at) : undefined} />}
            {s.kind === 'cta' && <Cta vertical={vertical} u={u} />}
            {s.caps && <Caption caps={s.caps} dur={s.dur} vertical={vertical} />}
            {leg && it.map((l) => <Sequence key={l.file} from={Math.round(l.at * FPS)}><Audio src={staticFile(`narr2/${l.file}.mp3`)} /></Sequence>)}
            {voz && !leg && <Sequence from={Math.round(LEAD * FPS)}><Audio src={staticFile(`narr/${voz}${String(idx + 1).padStart(2, '0')}.mp3`)} /></Sequence>}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
