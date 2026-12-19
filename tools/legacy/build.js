// Gera legacy.js: versão do site para navegadores antigos (ex.: Smart TVs), a partir do <script type="module"> do index.html.
// Uso: cd tools/legacy && npm ci && node build.js ../../index.html ../../legacy.js
const fs = require('fs'), path = require('path'), esbuild = require('esbuild');
const src = process.argv[2], out = process.argv[3];
const html = fs.readFileSync(src, 'utf8');
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/); if (!m) throw new Error('script module não encontrado');
let js = m[1];
// tira a linha que desliga o script moderno no modo ?legacy=1
js = js.split('\n').filter(l => !l.includes('window.__qpModern = 1')).join('\n');
// Firebase vem do npm (mesma versão do gstatic) em vez de import dinâmico por URL
js = js.replace(/import\((?:FB\.)?base \+ 'firebase-([a-z-]+)\.js'\)/g, (_, n) => `import('firebase/${n}')`);
if (/import\(/.test(js.replace(/import\('firebase\/[a-z-]+'\)/g, ''))) throw new Error('import dinâmico não convertido');
js = `import 'core-js/stable';\nwindow.__qpLegacy = 1;\n(async () => {\n${js}\n})().catch(e => { console.error(e); });\n`;
const tmp = path.join(__dirname, '_app.js');
fs.writeFileSync(tmp, js);
esbuild.buildSync({ entryPoints: [tmp], bundle: true, format: 'iife', target: ['chrome53'], minify: true, outfile: out, legalComments: 'none', logLevel: 'warning', supported: { 'dynamic-import': false } });
fs.unlinkSync(tmp);
const s = fs.readFileSync(out, 'utf8');
require('acorn').parse(s, { ecmaVersion: 2015 }); // garante sintaxe ES2015 (sem async, ?. etc.)
console.log('legacy.js ok', (s.length / 1024 | 0) + ' KB');
// jogos (Games): cada jogo é um arquivo à parte, carregado só quando abre; gera a versão compatível de cada um
const dirJogos = path.join(path.dirname(src), 'jogos');
if (fs.existsSync(dirJogos)) fs.readdirSync(dirJogos).filter(f => f.endsWith('.js') && !f.endsWith('.legacy.js')).forEach(f => {
  const saida = path.join(dirJogos, f.replace(/\.js$/, '.legacy.js'));
  esbuild.buildSync({ entryPoints: [path.join(dirJogos, f)], bundle: false, format: 'iife', target: ['chrome53'], minify: true, outfile: saida, legalComments: 'none', logLevel: 'warning' });
  require('acorn').parse(fs.readFileSync(saida, 'utf8'), { ecmaVersion: 2015 });
  console.log('jogos/' + path.basename(saida) + ' ok');
});
