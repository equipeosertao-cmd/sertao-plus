import React from 'react';
import {AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import cuts from './cuts.json';
import {continueRender, delayRender} from 'remotion';
const fontFamily = 'PoppinsLocal';
if (typeof document !== 'undefined') {
  const h = delayRender('fonts');
  Promise.all(['400','600','700','800','900'].map((w) => new FontFace(fontFamily, `url(${staticFile(`fonts/poppins-latin-${w}-normal.woff2`)})`, {weight: w}).load().then((f) => (document as any).fonts.add(f)))).then(() => continueRender(h));
}
const FPS = 30;
const GRAD = 'linear-gradient(135deg,#3b2bff 0%,#7a1fff 55%,#b01fff 100%)';
type Cut = {src: string; from: number; dur: number; seek?: number; label?: string; kind?: string};

const Clip: React.FC<{c: Cut}> = ({c}) => {
  const f = useCurrentFrame();
  const d = Math.round(c.dur * FPS);
  const s = interpolate(f, [0, d], [1.04, 1.12]);
  const flash = interpolate(f, [0, 3], [0.35, 0], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <OffthreadVideo src={staticFile(c.src)} startFrom={Math.round((c.seek ?? 0) * FPS)} muted
        style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${s})`}} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg,rgba(0,0,0,.35) 0%,rgba(0,0,0,0) 30%,rgba(0,0,0,0) 55%,rgba(0,0,0,.75) 100%)'}} />
      <AbsoluteFill style={{background: '#fff', opacity: flash}} />
    </AbsoluteFill>
  );
};

const Label: React.FC<{c: Cut; vertical: boolean}> = ({c, vertical}) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [2, 7], [0, 1], {extrapolateRight: 'clamp'});
  const x = interpolate(f, [2, 9], [-20, 0], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  if (!c.label) return null;
  return (
    <div style={{position: 'absolute', left: vertical ? 60 : 80, bottom: vertical ? 120 : 64, opacity: o, transform: `translateX(${x}px)`, fontFamily, color: '#fff', display: 'flex', alignItems: 'center', gap: 14}}>
      <div style={{width: 6, height: 40, borderRadius: 3, background: GRAD}} />
      <div>
        <div style={{fontSize: 30, fontWeight: 700, lineHeight: 1.1, textShadow: '0 2px 12px rgba(0,0,0,.6)'}}>{c.label}</div>
        {c.kind && <div style={{fontSize: 20, fontWeight: 400, opacity: .8, textTransform: 'uppercase', letterSpacing: 3}}>{c.kind}</div>}
      </div>
    </div>
  );
};

// Phrase: words pop in one by one; `hi` = indices of words to paint with gradient
const Phrase: React.FC<{text: string; hi?: number[]; dur: number; vertical: boolean; size?: number; box?: boolean}> = ({text, hi = [], dur, vertical, size, box = true}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const words = text.split(' ');
  const out = interpolate(f, [dur * fps - 8, dur * fps], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const fs = size ?? (vertical ? 96 : 108);
  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', padding: vertical ? 70 : 140, opacity: out}}>
      {box && <AbsoluteFill style={{background: 'radial-gradient(ellipse at center,rgba(0,0,0,.55) 0%,rgba(0,0,0,.15) 70%)'}} />}
      <div style={{fontFamily, fontWeight: 900, fontSize: fs, lineHeight: 1.08, color: '#fff', textAlign: 'center', letterSpacing: -2, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: fs * 0.28, maxWidth: vertical ? 940 : 1500}}>
        {words.map((w, i) => {
          const sp = spring({frame: f - i * 4, fps, config: {damping: 14, stiffness: 180}});
          const y = interpolate(sp, [0, 1], [60, 0]);
          const isHi = hi.includes(i);
          return (
            <span key={i} style={{display: 'inline-block', opacity: sp, transform: `translateY(${y}px)`, textShadow: isHi ? 'none' : '0 4px 24px rgba(0,0,0,.6)',
              ...(isHi ? {background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: 'drop-shadow(0 4px 18px rgba(122,31,255,.55))'} : {})}}>{w}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Corner: React.FC<{vertical: boolean}> = ({vertical}) => (
  <Img src={staticFile('logo-quiplus.png')} style={{position: 'absolute', top: vertical ? 70 : 48, right: vertical ? 50 : 60, width: vertical ? 200 : 190, filter: 'drop-shadow(0 2px 10px rgba(0,0,0,.5))'}} />
);

const Intro: React.FC<{vertical: boolean}> = ({vertical}) => {
  const f = useCurrentFrame();
  const g = interpolate(f, [0, 120], [0, 1]);
  return (
    <AbsoluteFill style={{background: '#050508'}}>
      <AbsoluteFill style={{background: `radial-gradient(circle at 50% ${60 - g * 10}%, rgba(122,31,255,${0.25 * g}) 0%, rgba(0,0,0,0) 60%)`}} />
      <Phrase text="Chegou o streaming que fala a nossa língua." hi={[6, 7]} dur={4} vertical={vertical} box={false} />
    </AbsoluteFill>
  );
};

const Stamp: React.FC<{lines: string[]; vertical: boolean}> = ({lines, vertical}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const per = 40; // frames per line
  const idx = Math.min(lines.length - 1, Math.floor(f / per));
  const lf = f - idx * per;
  const sp = spring({frame: lf, fps, config: {damping: 11, stiffness: 220}});
  const sc = interpolate(sp, [0, 1], [1.6, 1]);
  return (
    <AbsoluteFill style={{background: GRAD, justifyContent: 'center', alignItems: 'center'}}>
      <AbsoluteFill style={{background: 'radial-gradient(circle,rgba(0,0,0,0) 30%,rgba(0,0,0,.45) 100%)'}} />
      <div style={{fontFamily, fontWeight: 900, color: '#fff', fontSize: vertical ? 130 : 170, letterSpacing: -4, transform: `scale(${sc})`, opacity: sp, textAlign: 'center', padding: 40}}>{lines[idx]}</div>
    </AbsoluteFill>
  );
};

const Outro: React.FC<{vertical: boolean}> = ({vertical}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const sp = spring({frame: f, fps, config: {damping: 12, stiffness: 120}});
  const sc = interpolate(sp, [0, 1], [0.6, 1]);
  const t1 = spring({frame: f - 25, fps, config: {damping: 16}});
  const t2 = spring({frame: f - 45, fps, config: {damping: 16}});
  const pulse = 1 + 0.03 * Math.sin(f / 6);
  const glow = interpolate(f, [0, 30, 270], [1, 0.5, 0.7]);
  return (
    <AbsoluteFill style={{background: '#050508', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', fontFamily}}>
      <AbsoluteFill style={{background: `radial-gradient(circle at 50% 45%, rgba(122,31,255,${0.55 * glow}) 0%, rgba(59,43,255,${0.2 * glow}) 35%, rgba(0,0,0,0) 65%)`}} />
      <Img src={staticFile('logo-quiplus.png')} style={{width: vertical ? 760 : 820, transform: `scale(${sc})`, opacity: sp, filter: 'drop-shadow(0 10px 40px rgba(122,31,255,.6))'}} />
      <div style={{marginTop: 50, color: '#fff', fontWeight: 800, fontSize: vertical ? 78 : 86, letterSpacing: -1, opacity: t1, transform: `translateY(${(1 - t1) * 40}px)`}}>quiplus.com.br</div>
      <div style={{marginTop: 28, opacity: t2, transform: `translateY(${(1 - t2) * 40}px) scale(${f > 70 ? pulse : 1})`, background: GRAD, color: '#fff', fontWeight: 700, fontSize: vertical ? 44 : 46, padding: '18px 54px', borderRadius: 999, boxShadow: '0 10px 40px rgba(122,31,255,.5)'}}>▶ Já disponível. Assista grátis!</div>
    </AbsoluteFill>
  );
};

const PHRASES: {at: number; dur: number; text: string; hi: number[]}[] = [
  {at: 5.0, dur: 6.5, text: 'Filmes que marcaram o Brasil.', hi: [4]},
  {at: 13.0, dur: 6.5, text: 'Séries pra maratonar sem parar.', hi: [2]},
  {at: 21.0, dur: 6.5, text: 'Jornalismo, esporte e entretenimento.', hi: [1, 3]},
  {at: 29.0, dur: 6.5, text: 'Do Sertão para o mundo.', hi: [1, 4]},
  {at: 36.5, dur: 5.0, text: 'Mais de 280 títulos.', hi: [2]},
  {at: 42.5, dur: 4.3, text: 'E ainda TV e rádio ao vivo.', hi: [2, 4]},
];

export const Commercial: React.FC<{vertical: boolean}> = ({vertical}) => {
  const cs = cuts as Cut[];
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Audio src={staticFile('music.m4a')} />
      <Sequence durationInFrames={120}><Intro vertical={vertical} /></Sequence>
      {cs.map((c, i) => (
        <Sequence key={i} from={Math.round(c.from * FPS)} durationInFrames={Math.round(c.dur * FPS)}>
          <Clip c={c} />
          <Label c={c} vertical={vertical} />
        </Sequence>
      ))}
      <Sequence from={120} durationInFrames={1290}><Corner vertical={vertical} /></Sequence>
      {PHRASES.map((p, i) => (
        <Sequence key={i} from={Math.round(p.at * FPS)} durationInFrames={Math.round(p.dur * FPS)}>
          <Phrase text={p.text} hi={p.hi} dur={p.dur} vertical={vertical} />
        </Sequence>
      ))}
      <Sequence from={1410} durationInFrames={120}><Stamp lines={['100% grátis.', 'Sem cadastro.', 'Já disponível.']} vertical={vertical} /></Sequence>
      <Sequence from={1530} durationInFrames={270}><Outro vertical={vertical} /></Sequence>
    </AbsoluteFill>
  );
};
