const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/movil.js');

const rival = { num: 9, nombres: ['Mikel Goñi', 'Ana Etxeberria'] };

test('tarjeta: os toca', () => {
  const t = M.textoTarjeta({ tipo: 'juega', cuadro: 'principal', ronda: 'octavos', mesa: 5, rival, mejorDe: 3 });
  assert.deepStrictEqual(t, {
    clase: 'juega', titulo: 'OS TOCA', grande: 'MESA 5',
    lineas: ['contra Pareja 9 (Mikel Goñi y Ana Etxeberria)', 'al mejor de 3'], nota: null,
  });
});

test('tarjeta: esperando mesa', () => {
  const t = M.textoTarjeta({ tipo: 'esperando-mesa', cuadro: 'principal', ronda: 'cuartos', rival, mejorDe: 3 });
  assert.strictEqual(t.titulo, 'OS TOCA ENSEGUIDA');
  assert.strictEqual(t.grande, 'Esperando mesa libre');
  assert.deepStrictEqual(t.lineas, ['contra Pareja 9 (Mikel Goñi y Ana Etxeberria)', 'al mejor de 3']);
});

test('tarjeta: descansáis', () => {
  const t = M.textoTarjeta({ tipo: 'descansa', cuadro: 'principal', ronda: 'octavos', espera: 'Ganadora de la mesa 3' });
  assert.strictEqual(t.clase, 'descansa');
  assert.strictEqual(t.titulo, 'Descansáis');
  assert.deepStrictEqual(t.lineas, ['Esperáis a la ganadora de la mesa 3']);
  assert.deepStrictEqual(M.textoTarjeta({ tipo: 'descansa', cuadro: 'principal', espera: null }).lineas, []);
});

test('tarjeta: consolación lleva la nota de eliminados del cuadro', () => {
  const t = M.textoTarjeta({ tipo: 'juega', cuadro: 'consolacion', ronda: 'cuartos', mesa: 2, rival, mejorDe: 3 });
  assert.strictEqual(t.titulo, 'OS TOCA');
  assert.strictEqual(t.nota, 'Eliminados del cuadro: jugáis la consolación');
  const d = M.textoTarjeta({ tipo: 'descansa', cuadro: 'consolacion', ronda: 'cuartos', espera: 'Perdedora de previa 3' });
  assert.strictEqual(d.nota, 'Eliminados del cuadro: jugáis la consolación');
});

test('tarjeta: eliminados, campeones, subcampeones, sin sorteo', () => {
  assert.strictEqual(M.textoTarjeta({ tipo: 'eliminada', cuadro: 'principal', ronda: 'octavos' }).titulo, 'Eliminados');
  assert.strictEqual(M.textoTarjeta({ tipo: 'campeona', cuadro: 'principal', ronda: 'final' }).titulo, '¡Campeones!');
  assert.strictEqual(M.textoTarjeta({ tipo: 'campeona', cuadro: 'consolacion', ronda: 'final' }).titulo, '¡Campeones de la consolación!');
  assert.strictEqual(M.textoTarjeta({ tipo: 'subcampeona', cuadro: 'principal', ronda: 'final' }).titulo, '¡Subcampeones!');
  assert.strictEqual(M.textoTarjeta({ tipo: 'sin-sorteo' }).titulo, 'Inscritos');
  assert.strictEqual(M.textoTarjeta(null).titulo, 'Pareja no encontrada');
});

test('datos frescos: 60 s como máximo sin latido nuevo', () => {
  assert.strictEqual(M.datosFrescos(1000, 61000), true);
  assert.strictEqual(M.datosFrescos(1000, 61001), false);
  assert.strictEqual(M.datosFrescos(0, 5), false); // nunca vimos latido
});

test('hora HH:MM', () => {
  const d = new Date(2027, 0, 2, 7, 5);
  assert.strictEqual(M.hora(d.getTime()), '07:05');
});

test('pareja guardada junto al id del torneo; se olvida si el torneo cambia', () => {
  const txt = M.textoGuardado(14, 'tor-a');
  assert.deepStrictEqual(JSON.parse(txt), { torneo: 'tor-a', pareja: 14 });
  assert.strictEqual(M.parejaGuardada(txt, 'tor-a'), 14);
  assert.strictEqual(M.parejaGuardada(txt, 'tor-b'), null); // de ensayo a real: otra vez a elegir
  assert.strictEqual(M.parejaGuardada('14', 'tor-a'), null); // formato viejo, sin torneo
  assert.strictEqual(M.parejaGuardada(null, 'tor-a'), null);
  assert.strictEqual(M.parejaGuardada('{roto', 'tor-a'), null);
  assert.strictEqual(M.parejaGuardada(JSON.stringify({ torneo: 'tor-a', pareja: 'x' }), 'tor-a'), null);
});
