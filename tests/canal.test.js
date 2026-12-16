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
  assert.deepStrictEqual(mensajes, [{ app: 'cnp-mus', tipo: 'estado', vista: vistaPublica(t) }]);
  assert.ok(!/98765|Secreto|Oculto|numSocio|socio/.test(JSON.stringify(mensajes)));
});
