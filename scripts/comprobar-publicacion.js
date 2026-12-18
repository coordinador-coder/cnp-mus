// node scripts/comprobar-publicacion.js https://coordinador-coder.github.io/cnp-mus/
// 1) Pide cada archivo precargado a la web publicada e informa de los que no devuelven 200.
// 2) Compara la VERSION de precache.js publicado con la local (si no coinciden, falta subir o Pages aún no ha terminado).
const { leerPrecache } = require('./huella.js');

const base = process.argv[2];
if (!base) { console.error('Uso: node scripts/comprobar-publicacion.js <urlBase>'); process.exit(2); }
const raiz = base.endsWith('/') ? base : base + '/';
const p = leerPrecache();

(async () => {
  const malos = [];
  for (const a of [...p.ARCHIVOS, 'sw.js']) {
    try {
      const r = await fetch(new URL(a, raiz), { cache: 'no-store' });
      await r.arrayBuffer(); // leer el cuerpo entero (si no, Node puede fallar al cerrar)
      if (r.status !== 200) malos.push(a + ' -> ' + r.status);
    } catch (e) { malos.push(a + ' -> ' + e.message); }
  }
  try {
    const r = await fetch(new URL('precache.js', raiz), { cache: 'no-store' });
    const texto = await r.text();
    const v = /VERSION:\s*(\d+)/.exec(texto);
    const pub = v ? Number(v[1]) : null;
    if (pub !== p.VERSION) malos.push('versión publicada ' + pub + ' distinta de la local ' + p.VERSION);
  } catch (e) { malos.push('precache.js (versión) -> ' + e.message); }
  if (malos.length) { console.error('FALLAN ' + malos.length + ':\n' + malos.join('\n')); process.exit(1); }
  console.log('OK: ' + (p.ARCHIVOS.length + 1) + ' archivos devuelven 200 y la versión publicada coincide (v' + p.VERSION + ').');
})();
