/* QuiPlus no app de Smart TV (Samsung/Tizen): navegação pelo controle remoto.
   Carregado só quando o site abre dentro do app (?app=samsung ou objeto tizen).
   Escrito em ES5 de propósito: TVs antigas não rodam JavaScript moderno. */
(function () {
  'use strict';
  var doc = document, html = doc.documentElement;
  if (html.className.indexOf('tvapp') >= 0) return;
  html.className += ' tvapp';

  var TZ = window.tizen || null;
  var K = { L: 37, U: 38, R: 39, D: 40, OK: 13, BACK: 10009, ESC: 27, BKSP: 8,
    PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412 };

  /* teclas extras do controle (o Voltar e as setas já vêm por padrão) */
  try {
    if (TZ && TZ.tvinputdevice) {
      var quer = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind'];
      for (var i = 0; i < quer.length; i++) { try { TZ.tvinputdevice.registerKey(quer[i]); } catch (e) {} }
    }
  } catch (e) {}

  /* ---------- visual: foco grande e visível a 3 metros ---------- */
  var css = doc.createElement('style');
  css.textContent = [
    '.tvapp *:focus{outline:4px solid #fff!important;outline-offset:3px!important;box-shadow:0 0 0 8px rgba(124,77,255,.55)!important;border-radius:10px}',
    '.tvapp a:focus,.tvapp [tabindex]:focus,.tvapp .card:focus{position:relative;z-index:3}',
    '.tvapp .rail>*:focus,.tvapp .rail a:focus{transform:scale(1.06);transition:transform .12s}',
    '.tvapp .tvfull{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-width:none!important;margin:0!important;z-index:99999!important;background:#000!important;border-radius:0!important;aspect-ratio:auto!important;padding:0!important}',
    '.tvapp .tvfull iframe,.tvapp .tvfull video{position:absolute!important;left:0;top:0;width:100%!important;height:100%!important;border:0}',
    'html.tvcheio,html.tvcheio body{overflow:hidden!important}',
    'html.tvcheio *{content-visibility:visible!important;contain:none!important}',
    'html.tvcheio body>*:not(#app):not(#tvaviso){visibility:hidden!important}',
    '.tvapp .tvfull:focus{outline:none!important;box-shadow:none!important}',
    '#tvaviso{position:fixed;left:50%;bottom:6vh;transform:translateX(-50%);z-index:100000;background:rgba(11,7,20,.92);color:#fff;font:600 22px/1.3 Poppins,sans-serif;padding:14px 26px;border-radius:14px;border:1px solid rgba(255,255,255,.2);pointer-events:none}'
  ].join('\n');
  (doc.head || html).appendChild(css);

  function aviso(txt, ms) {
    var a = doc.getElementById('tvaviso');
    if (!a) { a = doc.createElement('div'); a.id = 'tvaviso'; doc.body.appendChild(a); }
    a.textContent = txt; a.style.display = 'block';
    clearTimeout(aviso.t); aviso.t = setTimeout(function () { a.style.display = 'none'; }, ms || 2500);
  }

  /* ---------- o que pode receber foco ---------- */
  var SEL = 'a[href],button,input:not([type=hidden]),select,textarea,[tabindex],[role=button],[data-ep],[data-trl],.player,video';
  function visivel(el) {
    if (el.disabled || el.getAttribute('tabindex') === '-1' || el.getAttribute('aria-hidden') === 'true') return false;
    if (el.tagName === 'IFRAME') return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    if (r.right < 0 || r.left > innerWidth + 2000 || r.bottom < -4000 || r.top > innerHeight + 4000) return false;
    var s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false;
    /* fora da área visível de uma fileira que rola de lado ainda conta (a fileira rola junto) */
    return true;
  }
  function camadaAtiva() {
    /* se houver janela aberta (modal, menu Mais, player de música em tela cheia), o foco fica preso nela */
    var cand = doc.querySelectorAll('.modal,#maisPop,#mpf:not([hidden]),.tvfull');
    for (var i = cand.length - 1; i >= 0; i--) { var r = cand[i].getBoundingClientRect(); if (r.width > 0 && r.height > 0) return cand[i]; }
    return doc.body;
  }
  function focaveis(raiz) {
    var l = (raiz || camadaAtiva()).querySelectorAll(SEL), out = [];
    for (var i = 0; i < l.length; i++) if (visivel(l[i]) && !l[i].hasAttribute('data-rail')) out.push(l[i]);   // setas ‹ › das fileiras: o controle já rola
    /* fileira (div com tabindex) que tem cartões dentro: o foco vai nos cartões, não na fileira */
    return out.filter(function (el) {
      if (/^(A|BUTTON|INPUT|SELECT|TEXTAREA|VIDEO)$/.test(el.tagName)) return true;
      for (var j = 0; j < out.length; j++) if (out[j] !== el && el.contains(out[j])) return false;
      return true;
    });
  }

  /* ---------- navegação espacial pelas setas ---------- */
  function mover(dir) {
    var atual = doc.activeElement, lista = focaveis();
    if (!lista.length) return false;
    if (!atual || atual === doc.body || lista.indexOf(atual) < 0) { focar(primeiro(lista)); return true; }
    var a = atual.getBoundingClientRect(), melhor = null, nota = Infinity;
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    for (var i = 0; i < lista.length; i++) {
      var el = lista[i]; if (el === atual || el.contains(atual) || atual.contains(el)) continue;
      var b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2, p, o;
      var ov = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) ? Math.abs(by - ay) : 0;
      if (dir === 'R') { if (b.left < ax) continue; p = Math.max(0, b.left - a.right); o = ov; }
      else if (dir === 'L') { if (b.right > ax) continue; p = Math.max(0, a.left - b.right); o = ov; }
      else if (dir === 'D') { if (b.top < ay) continue; p = Math.max(0, b.top - a.bottom); o = Math.abs(bx - ax); }
      else { if (b.bottom > ay) continue; p = Math.max(0, a.top - b.bottom); o = Math.abs(bx - ax); }
      /* na horizontal, quem está na mesma linha ganha; na vertical, prefere quem está mais à esquerda da linha de baixo quando a distância empata */
      var n = (dir === 'U' || dir === 'D') ? p * 1 + o * 0.6 + (b.left < 0 ? 400 : 0) : p + o * 3;
      if (n < nota) { nota = n; melhor = el; }
    }
    if (melhor) { focar(melhor); return true; }
    return false;
  }
  function primeiro(lista) {
    /* começa pelo conteúdo da página, não pelo menu do topo */
    var app = doc.getElementById('app'), camada = camadaAtiva();
    for (var i = 0; i < lista.length; i++) {
      if (camada !== doc.body || (app && app.contains(lista[i]))) { var r = lista[i].getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) return lista[i]; }
    }
    return lista[0];
  }
  function focar(el) {
    if (!el) return;
    if (!el.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute('tabindex', '0');
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    rolarAte(el);
  }
  function rolarAte(el) {
    /* fileiras horizontais: centraliza o cartão; página: deixa o item no meio da tela */
    var p = el.parentNode;
    while (p && p !== doc.body) {
      var s = getComputedStyle(p);
      if (p.scrollWidth > p.clientWidth + 4 && /(auto|scroll)/.test(s.overflowX)) {
        var rp = p.getBoundingClientRect(), re = el.getBoundingClientRect();
        if (re.left < rp.left + 40 || re.right > rp.right - 40) p.scrollLeft += (re.left + re.width / 2) - (rp.left + rp.width / 2);
        break;
      }
      p = p.parentNode;
    }
    if (camadaAtiva() !== doc.body) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {} return; }
    var r = el.getBoundingClientRect();
    if (r.top < innerHeight * 0.18 || r.bottom > innerHeight * 0.85) window.scrollBy(0, (r.top + r.height / 2) - innerHeight / 2);
    if (r.top + window.pageYOffset < innerHeight * 0.4) window.scrollTo(0, 0);
  }

  /* ---------- player em tela cheia ---------- */
  var cheio = null, ytPausado = false;
  function telaCheia(pl) {
    if (cheio === pl) return;
    sairTelaCheia();
    cheio = pl; ytPausado = false; pl.classList.add('tvfull'); html.classList.add('tvcheio');
    if (!pl.hasAttribute('tabindex')) pl.setAttribute('tabindex', '0');
    try { pl.focus({ preventScroll: true }); } catch (e) { try { pl.focus(); } catch (e2) {} }
    var f = pl.querySelector('iframe[src*="youtube"]');
    if (f && f.src.indexOf('enablejsapi') < 0) f.src += (f.src.indexOf('?') < 0 ? '?' : '&') + 'enablejsapi=1';
    aviso('OK pausa e continua · Voltar sai da tela cheia', 3500);
  }
  function sairTelaCheia() {
    if (!cheio) return false;
    var pl = cheio; cheio = null; pl.classList.remove('tvfull'); html.classList.remove('tvcheio'); focar(pl); return true;
  }
  function tocarPausar(tipo) {
    var raiz = cheio || doc;
    var v = raiz.querySelector('video,audio');
    if (!v && !cheio) { var todos = doc.querySelectorAll('video,audio'); for (var i = 0; i < todos.length; i++) if (!todos[i].paused) { v = todos[i]; break; } }
    if (v) {
      if (tipo === 'play' || (tipo !== 'pause' && v.paused)) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else v.pause();
      return true;
    }
    var f = raiz.querySelector('iframe[src*="youtube"]');
    if (f && f.contentWindow) {
      ytPausado = tipo === 'play' ? false : tipo === 'pause' ? true : !ytPausado;
      f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: ytPausado ? 'pauseVideo' : 'playVideo', args: [] }), '*');
      aviso(ytPausado ? 'Pausado' : 'Tocando', 1200);
      return true;
    }
    return false;
  }
  /* quando a pessoa aperta OK para assistir e um player aparece, ele abre em tela cheia */
  var pediuEm = 0;
  new MutationObserver(function () {
    if (Date.now() - pediuEm > 4000 || cheio) return;
    var pl = doc.querySelector('#stage .player, .player');
    if (pl && pl.querySelector('iframe,video')) { pediuEm = 0; telaCheia(pl); }
  }).observe(doc.documentElement, { childList: true, subtree: true });

  /* ---------- Voltar ---------- */
  var ultimoVoltar = 0;
  function voltar() {
    if (sairTelaCheia()) return;
    var camada = camadaAtiva();
    if (camada !== doc.body) {
      var esc = { key: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true };
      try { doc.dispatchEvent(new KeyboardEvent('keydown', esc)); } catch (e) {}
      try { window.dispatchEvent(new KeyboardEvent('keydown', esc)); } catch (e) {}
      if (doc.contains(camada) && camada.getBoundingClientRect().width > 0) {
        var x = camada.querySelector('[data-x],[aria-label="Fechar"],.fechar,.close');
        if (x) x.click(); else if (camada.classList.contains('modal') || camada.id === 'maisPop') camada.parentNode.removeChild(camada);
      }
      setTimeout(function () { if (!doc.activeElement || doc.activeElement === doc.body || !doc.contains(doc.activeElement)) focar(primeiro(focaveis())); }, 60);
      return;
    }
    var p = location.pathname.replace(/\/+$/, '');
    if (p && p !== '/inicio' && history.length > 1) { history.back(); return; }
    if (p && p !== '/inicio') { location.href = '/'; return; }
    if (Date.now() - ultimoVoltar < 2500) { sair(); return; }
    ultimoVoltar = Date.now();
    if (window.scrollY > 200) window.scrollTo(0, 0);
    aviso('Aperte Voltar de novo para sair do QuiPlus');
  }
  function sair() {
    try { if (TZ && TZ.application) { TZ.application.getCurrentApplication().exit(); return; } } catch (e) {}
    try { window.close(); } catch (e) {}
  }

  /* ---------- teclado do controle ---------- */
  function emCampo(el) { return el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); }
  doc.addEventListener('keydown', function (e) {
    var k = e.keyCode, el = doc.activeElement;
    var dir = k === K.L ? 'L' : k === K.R ? 'R' : k === K.U ? 'U' : k === K.D ? 'D' : null;
    if (k === K.BACK || (k === K.BKSP && !emCampo(el))) { e.preventDefault(); e.stopPropagation(); voltar(); return; }
    if (k === K.PLAYPAUSE || k === K.PLAY || k === K.PAUSE) { if (tocarPausar(k === K.PLAY ? 'play' : k === K.PAUSE ? 'pause' : '')) e.preventDefault(); return; }
    if (k === K.STOP) { if (cheio) { tocarPausar('pause'); sairTelaCheia(); } return; }
    if (cheio) {
      if (k === K.OK) { e.preventDefault(); tocarPausar(''); }
      else if (dir) e.preventDefault();
      return;
    }
    if (dir) {
      if (emCampo(el) && (dir === 'L' || dir === 'R')) return;   // anda o cursor dentro do texto
      if (el && el.tagName === 'SELECT' && (dir === 'U' || dir === 'D')) return;
      e.preventDefault(); e.stopPropagation();
      if (!mover(dir)) {
        if (dir === 'D') window.scrollBy(0, innerHeight * 0.4);
        else if (dir === 'U') window.scrollBy(0, -innerHeight * 0.4);
      }
      return;
    }
    if (k === K.OK && el && el !== doc.body && !emCampo(el)) {
      if (el.classList && el.classList.contains('player')) { e.preventDefault(); telaCheia(el); return; }
      if (el.tagName === 'VIDEO') { e.preventDefault(); tocarPausar(''); return; }
      e.preventDefault(); pediuEm = Date.now();
      var r0 = el.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
      el.click();
      /* se o item sumiu (a tela redesenhou), o foco vai para o que ficou no mesmo lugar */
      setTimeout(function () {
        var a = doc.activeElement; if (cheio || (a && a !== doc.body && doc.contains(a))) return;
        var l = focaveis(), m = null, d = Infinity;
        for (var i = 0; i < l.length; i++) { var r = l[i].getBoundingClientRect(), dd = Math.abs(r.left + r.width / 2 - cx) + Math.abs(r.top + r.height / 2 - cy); if (dd < d) { d = dd; m = l[i]; } }
        if (m) focar(m);
      }, 300);
    }
  }, true);

  /* ---------- foco inicial e depois de cada troca de tela ---------- */
  var caminho = null;
  function garantirFoco() {
    var a = doc.activeElement, app = doc.getElementById('app');
    if (cheio) return;
    var trocou = caminho !== location.pathname; caminho = location.pathname;
    /* tela nova: o foco vai para o conteúdo (não fica no menu do topo) */
    if (trocou && camadaAtiva() === doc.body && app && !(a && app.contains(a) && visivel(a))) {
      var l = focaveis(app); if (l.length) { focar(primeiro(l)); return; }
      caminho = null; return;   // ainda carregando: tenta de novo na próxima mudança
    }
    if (!a || a === doc.body || !doc.contains(a) || !visivel(a)) { var t2 = focaveis(); if (t2.length) focar(primeiro(t2)); }
  }
  var t = null;
  function agendar() { clearTimeout(t); t = setTimeout(garantirFoco, 250); }
  window.addEventListener('popstate', agendar);
  window.addEventListener('load', agendar);
  new MutationObserver(agendar).observe(doc.getElementById('app') || doc.body, { childList: true });
  agendar();
})();
