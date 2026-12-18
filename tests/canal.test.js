const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../js/nucleo/torneo.js');
const { vistaPublica } = require('../js/nucleo/publica.js');

test('a la ventana del bar solo le llega la vista pública', () => {
  const mensajes = [];
  const bar = { closed: false, location: { href: 'bar.html' }, focus() {}, postMessage: (m) => mensajes.push(m) };
  const window = { Mus: { vistaPublica }, open: () => bar, addEventListener() {} };
  new Function('window', 'module', fs.readFileSync(path.join(__dirname, '../js/canal.js'), 'utf8'))(window, undefined);
  let t = T.crearTorneo({ modo: 'real', ahora: 1 });
  t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: [
    { nombre: 'Ana', apellidos: 'Goñi Secreto', numSocio: '98765' }, { nombre: 'Luis', apellidos: 'Sola Oculto', numSocio: null }] }).torneo;
  assert.strictEqual(window.Mus.enviarEstado(t), false, 'sin ventana no envía');
  window.Mus.abrirBar();
  assert.strictEqual(window.Mus.enviarEstado(t), true);
  assert.deepStrictEqual(mensajes, [{ app: 'cnp-mus', tipo: 'estado', de: 'control', vista: vistaPublica(t) }]);
  assert.ok(!/98765|Secreto|Oculto|numSocio|socio/.test(JSON.stringify(mensajes)));
});

// Ventana del bar de mentira: guarda el manejador de 'message' para simular mensajes.
function barFalso(opener) {
  let manejador = null;
  const w = { opener, addEventListener: (tipo, fn) => { if (tipo === 'message') manejador = fn; } };
  new Function('window', 'module', fs.readFileSync(path.join(__dirname, '../js/canal.js'), 'utf8'))(w, undefined);
  const recibidos = [];
  w.Mus.alRecibir((m) => recibidos.push(m));
  const llega = (data, source) => manejador({ data, source });
  return { w, recibidos, llega };
}
const estado = { app: 'cnp-mus', tipo: 'estado', de: 'control', vista: { id: 'x' } };

test('el bar acepta el estado de su opener y rechaza el de otras ventanas mientras el opener vive', () => {
  const opener = { closed: false, postMessage() {} };
  const extrana = { closed: false, postMessage() {} };
  const { w, recibidos, llega } = barFalso(opener);
  llega(estado, opener);
  llega(estado, extrana);
  assert.strictEqual(recibidos.length, 1);
  assert.strictEqual(w.Mus.hayControl(), true);
});

test('con el control cerrado, el bar acepta un control nuevo que se identifica y le pide el estado a él', () => {
  const viejo = { closed: true, postMessage() { throw new Error('cerrado'); } };
  const pedidos = [];
  const nuevo = { closed: false, postMessage: (m) => pedidos.push(m) };
  const { w, recibidos, llega } = barFalso(viejo);
  assert.strictEqual(w.Mus.hayControl(), false);
  assert.strictEqual(w.Mus.pedirEstado(), false);
  llega({ app: 'cnp-mus', tipo: 'estado', vista: {} }, nuevo); // sin «de: control»: no
  llega({ app: 'cnp-mus', tipo: 'otra', de: 'control' }, nuevo); // solo vale el estado
  llega({ app: 'otra', tipo: 'estado', de: 'control' }, nuevo);
  assert.strictEqual(recibidos.length, 0);
  llega(estado, nuevo);
  assert.strictEqual(recibidos.length, 1);
  assert.strictEqual(w.Mus.hayControl(), true);
  assert.strictEqual(w.Mus.pedirEstado(), true);
  assert.deepStrictEqual(pedidos, [{ app: 'cnp-mus', tipo: 'pedir-estado' }]);
});

test('bar abierto a mano (sin opener) tampoco acepta mensajes sin identificar', () => {
  const { recibidos, llega } = barFalso(null);
  llega({ app: 'cnp-mus', tipo: 'estado', vista: {} }, { closed: false });
  assert.strictEqual(recibidos.length, 0);
  llega(estado, { closed: false });
  assert.strictEqual(recibidos.length, 1);
});
