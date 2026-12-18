const test = require('node:test');
const assert = require('node:assert');
const B = require('../js/bar.js');

const P = (id, cuadro, ronda, a, b, mesa, extra) => Object.assign({ id, cuadro, ronda, a, b, mesa, mejorDe: 3, resultado: null }, extra);

test('repartir: en juego por mesa, esperando mesa y descansos', () => {
  const v = {
    fase: 'juego', modo: 'ensayo',
    parejas: [1, 2, 3, 4, 5, 6, 7, 8].map((num) => ({ num, nombres: ['A ' + num, 'B ' + num], retirada: false })),
    partidas: [
      P('P-previa-1', 'principal', 'previa', 1, 2, 7),
      P('P-previa-2', 'principal', 'previa', 3, 4, 2),
      P('P-previa-3', 'principal', 'previa', 5, 6, null),
      P('P-previa-4', 'principal', 'previa', 7, 8, 1, { resultado: { ganadora: 7, juegos: [2, 0], retirada: false } }),
      P('P-cuartos-1', 'principal', 'cuartos', null, 7, null, { origenA: 'Ganadora de la mesa 7' }),
      P('P-cuartos-2', 'principal', 'cuartos', null, null, null, { origenA: 'x', origenB: 'y' }),
    ],
    campeones: { principal: null, consolacion: null },
  };
  const r = B.repartir(v);
  assert.deepStrictEqual(r.enJuego.map((p) => p.id), ['P-previa-2', 'P-previa-1']);
  assert.deepStrictEqual(r.esperandoMesa.map((p) => p.id), ['P-previa-3']);
  assert.deepStrictEqual(r.descansan, [{ num: 7, espera: 'Ganadora de la mesa 7', cuadro: 'principal' }]);
});

test('textoPareja y rondas ordenadas', () => {
  const v = { parejas: [{ num: 14, nombres: ['Mikel Goñi', 'Ana Etxeberria'] }] };
  assert.strictEqual(B.textoPareja(v, 14), 'Pareja 14 · Mikel Goñi y Ana Etxeberria');
  assert.strictEqual(B.textoPareja(v, 3), 'Pareja 3');
  const ps = [P('a', 'principal', 'final'), P('b', 'principal', 'previa'), P('c', 'principal', 'octavos'), P('d', 'consolacion', 'previa')];
  assert.deepStrictEqual(B.rondasDe(ps, 'principal').map((r) => [r.ronda, r.partidas.length]), [['previa', 1], ['octavos', 1], ['final', 1]]);
  assert.strictEqual(B.NOMBRE_RONDA.semifinal, 'Semifinales');
});
