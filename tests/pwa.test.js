const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const sandbox = {};
new Function('self', fs.readFileSync(path.join(RAIZ, 'precache.js'), 'utf8'))(sandbox);
const { CACHE, ARCHIVOS } = sandbox.CNP_PRECACHE;

function listar(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) out.push(...listar(rel)); else out.push(rel);
  }
  return out;
}
const existe = (f) => fs.existsSync(path.join(RAIZ, f));

test('cada archivo de la lista de precarga existe', () => {
  assert.ok(ARCHIVOS.length > 0);
  for (const a of ARCHIVOS) {
    assert.ok(!a.startsWith('/') && !a.startsWith('http'), 'ruta relativa: ' + a);
    const dir = path.dirname(path.join(RAIZ, a));
    // Exacto en mayúsculas/minúsculas: GitHub Pages distingue y Windows no.
    assert.ok(fs.existsSync(dir) && fs.readdirSync(dir).includes(path.basename(a)), 'no existe (o mayúsculas distintas): ' + a);
  }
  assert.strictEqual(new Set(ARCHIVOS).size, ARCHIVOS.length, 'hay archivos repetidos');
});

test('todo lo necesario sin internet está en la lista', () => {
  // Las páginas y el manifiesto se exigen en cuanto existen (se van añadiendo en tareas posteriores).
  const opcionales = ['index.html', 'bar.html', 'movil.html', 'qr.html', 'config.js', 'manifest.webmanifest'].filter(existe);
  const necesarios = [
    ...['css', 'js', 'vendor', 'assets'].filter(existe).flatMap(listar),
    ...opcionales, 'precache.js',
  ];
  const faltan = necesarios.filter((f) => !ARCHIVOS.includes(f));
  assert.deepStrictEqual(faltan, [], 'faltan en precache.js: ' + faltan.join(', '));
});

test('versión de caché con nombre y, si hay manifiesto, apunta a archivos de la lista', () => {
  assert.match(CACHE, /^cnp-mus-v\d+$/);
  if (!existe('manifest.webmanifest')) return;
  const m = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.webmanifest'), 'utf8'));
  assert.strictEqual(m.start_url, './index.html');
  assert.strictEqual(m.scope, './');
  for (const i of m.icons) assert.ok(ARCHIVOS.includes(i.src), 'icono fuera de la lista: ' + i.src);
  assert.ok(ARCHIVOS.includes(m.start_url.replace('./', '')));
});

test('movil.html no carga registro-sw.js (no precachear la app entera en cada móvil)', () => {
  if (!existe('movil.html')) return;
  const html = fs.readFileSync(path.join(RAIZ, 'movil.html'), 'utf8');
  assert.ok(!html.includes('registro-sw'));
  assert.ok(!html.includes('manifest'));
});

test('las páginas cargan registro-sw.js', () => {
  for (const p of ['index.html', 'bar.html', 'qr.html'].filter(existe)) {
    const html = fs.readFileSync(path.join(RAIZ, p), 'utf8');
    assert.ok(html.includes('js/registro-sw.js'), p + ' no registra el service worker');
  }
});

test('el manifiesto se enlaza solo por http(s) desde registro-sw.js', () => {
  const js = fs.readFileSync(path.join(RAIZ, 'js/registro-sw.js'), 'utf8');
  assert.ok(js.includes("'manifest.webmanifest'") && js.includes('https?'));
});

test('la huella de precache.js coincide con el contenido de los archivos', () => {
  const { calcular } = require('../scripts/huella.js');
  const real = calcular(ARCHIVOS);
  assert.strictEqual(real, sandbox.CNP_PRECACHE.HUELLA,
    'Has cambiado archivos de la app sin actualizar la versión. Ejecuta `npm run version` y vuelve a probar.');
  assert.ok(Number.isInteger(sandbox.CNP_PRECACHE.VERSION));
  assert.strictEqual(CACHE, 'cnp-mus-v' + sandbox.CNP_PRECACHE.VERSION);
});

test('el service worker registra con updateViaCache none, usa la caché cnp-mus- y todo es esencial', () => {
  assert.ok(fs.readFileSync(path.join(RAIZ, 'js/registro-sw.js'), 'utf8').includes("updateViaCache: 'none'"));
  const sw = fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8');
  assert.ok(sw.includes("'cnp-mus-'"));
  assert.ok(!/NO_FATALES|tesseract|audio|bingo/i.test(sw), 'sw.js no debe tener restos del bingo');
});

test('sin internet, abrir la raíz «./» sirve index.html desde la caché', async () => {
  const oyentes = {};
  const self = {
    CNP_PRECACHE: sandbox.CNP_PRECACHE,
    location: new URL('https://ejemplo.test/cnp-mus/sw.js'),
    addEventListener: (tipo, fn) => { oyentes[tipo] = fn; },
  };
  const cache = { match: async (r) => (r === 'index.html' ? 'INICIO' : undefined) };
  const sinRed = async () => { throw new Error('sin red'); };
  new Function('self', 'importScripts', 'caches', 'fetch', fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8'))(
    self, () => {}, { open: async () => cache }, sinRed);
  const pedir = (url, mode) => new Promise((res, rej) => oyentes.fetch({
    request: { method: 'GET', url, mode }, respondWith: (p) => p.then(res, rej) }));
  assert.strictEqual(await pedir('https://ejemplo.test/cnp-mus/', 'navigate'), 'INICIO');
  assert.strictEqual(await pedir('https://ejemplo.test/cnp-mus/?x=1', 'navigate'), 'INICIO');
  await assert.rejects(pedir('https://ejemplo.test/cnp-mus/js/no-esta.js', 'no-cors'));
});
