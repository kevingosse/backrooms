import { build, context } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const watch = process.argv.includes('--watch'), given = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : '');
/** --page out.html: also write it without <html>, <head> and <body>, for hosts that put their own around it */
const page = given('--page');
/** --out other.html: a trial copy. The game lying next to this file stays as it is (tests take it with PAGE=other.html) */
const out = given('--out') || 'backrooms.html';
/** --site folder --url https://where.it/will-be: what a web server needs. The game as index.html, and a picture for those who share the link */
const site = given('--site'), url = given('--url').replace(/\/+$/, '');
const card = "A backrooms you walk through in the browser. It moves you somewhere else while you are looking, and you don't see it happen.";
const about = 'A first-person walk through endless backrooms-style places: yellow offices, tiled pools, hotel corridors, homes. While the player looks at one part of a room they are moved, without a seam, into another place that looks the same from there. A slider sets how noticeable it is. Dim, grainy and unsettling, with no monsters and no jump scares. Also known as a liminal space game or non-euclidean walking simulator. Mouse and keyboard, touch or gamepad.';
const common = { bundle: true, format: 'iife', target: 'es2022', minify: !process.argv.includes('--dev'), legalComments: 'none', write: false };

/** `import src from 'worker:path'` yields the bundled worker as a string, so the game stays one file */
const inlineWorker = {
  name: 'inline-worker',
  setup(b) {
    b.onResolve({ filter: /^worker:/ }, (a) => ({ path: new URL(a.path.slice(7), new URL('./src/', import.meta.url)).pathname.replace(/^\/([A-Za-z]:)/, '$1'), namespace: 'worker' }));
    b.onLoad({ filter: /.*/, namespace: 'worker' }, async (a) => {
      const r = await build({ ...common, entryPoints: [a.path] }), long = r.outputFiles[0].text.replace(/[%#?\r\n\t]|[^\x20-\x7e]/gu, encodeURIComponent).length;
      if (common.minify && long > 1.9e6) console.warn(`the worker has ${long} characters as an address, and 2097152 are allowed: see game/world.ts`);
      return { contents: 'export default ' + JSON.stringify(r.outputFiles[0].text), loader: 'js' };
    });
  },
};

async function once() {
  const t = Date.now();
  const r = await build({ ...common, entryPoints: ['src/main.ts'], plugins: [inlineWorker] });
  const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const html = readFileSync('src/index.html', 'utf8').replace('/*__APP__*/', () => js);
  writeFileSync(out, html);
  if (page) writeFileSync(page, `<title>Same from here</title>\n<meta name="claude:search" content="${about}">\n<meta name="claude:viewport-fit-sides" content="cover">\n` + html.slice(html.indexOf('<style>'), html.indexOf('</head>')) + html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>')));
  if (site) {
    mkdirSync(site, { recursive: true }); copyFileSync('src/preview.jpg', site + '/preview.jpg');
    const head = [`<meta name="description" content="${card}">`, '<meta property="og:type" content="website">', '<meta property="og:title" content="Same From Here">', `<meta property="og:description" content="${card}">`,
      ...(url ? [`<link rel="canonical" href="${url}/">`, `<meta property="og:url" content="${url}/">`, `<meta property="og:image" content="${url}/preview.jpg">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', '<meta name="twitter:card" content="summary_large_image">'] : [])];
    writeFileSync(site + '/index.html', html.replace('</title>', () => '</title>\n' + head.join('\n')));
  }
  console.log(`${out} ${(html.length / 1024).toFixed(0)} KB in ${Date.now() - t} ms`);
}
await once();
if (watch) {
  const { watch: w } = await import('node:fs');
  let t = 0; w('src', { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => once().catch((e) => console.error(e.message)), 80); });
}
