const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');
const A = require('../js/nucleo/avance.js');

function mulberry32(semilla) {
  let a = semilla >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const par = (i) => [
  { nombre: 'ana', apellidos: 'garcia lopez', numSocio: String(i * 2) },
  { nombre: 'luis', apellidos: 'ruiz', numSocio: String(i * 2 + 1) },
];
function conParejas(n) {
  let t = T.crearTorneo({ modo: 'ensayo', ahora: 1000 });
  for (let i = 1; i <= n; i++) t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(i), t: 1000 + i }).torneo;
  return t;
}
function sortear(t) {
  t = T.aplicar(t, { tipo: 'PROPONER_SORTEO', rng: mulberry32(7), t: 1 }).torneo;
  const r = T.aplicar(t, { tipo: 'CONFIRMAR_SORTEO', t: 2 });
  assert.strictEqual(r.error, null);
  return r;
}
const sorteado = (n) => sortear(conParejas(n)).torneo;
const P = (t, id) => t.partidas.find((p) => p.id === id);
const lados = (t, id) => [T.resolverHueco(t, P(t, id).a), T.resolverHueco(t, P(t, id).b)];
const mejorDe = (t, id) => t.mejorDe[P(t, id).cuadro + ':' + P(t, id).ronda];
// Apunta un resultado válido; lado 0 = gana el hueco a, 1 = gana el hueco b.
function apuntar(t, id, lado = 0, juegos) {
  const r = T.aplicar(t, { tipo: 'APUNTAR_RESULTADO', partida: id, ganadora: lados(t, id)[lado],
    juegos: juegos || A.resultadosPosibles(mejorDe(t, id))[0], t: 50 });
  assert.strictEqual(r.error, null, r.error);
  return r;
}

test('resultadosPosibles', () => {
  assert.deepStrictEqual(A.resultadosPosibles(3), [[2, 0], [2, 1]]);
  assert.deepStrictEqual(A.resultadosPosibles(5), [[3, 0], [3, 1], [3, 2]]);
  assert.deepStrictEqual(A.resultadosPosibles(7), [[4, 0], [4, 1], [4, 2], [4, 3]]);
});

test('al confirmar: las 12 previas con mesas 1-12, el resto sin mesa', () => {
  const r = sortear(conParejas(28));
  const t = r.torneo;
  const previas = t.partidas.filter((p) => p.cuadro === 'principal' && p.ronda === 'previa');
  assert.strictEqual(previas.length, 12);
  assert.deepStrictEqual(previas.map((p) => p.mesa), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const p of t.partidas) {
    if (!previas.includes(p)) {
      assert.strictEqual(p.mesa, null, p.id);
      assert.strictEqual(A.jugable(t, p), false, p.id);
    } else assert.strictEqual(A.jugable(t, p), true);
  }
  assert.deepStrictEqual(r.aviso, { tipo: 'nuevas', partidas: previas.map((p) => p.id) });
});

test('dependientes: directas, por ganadora y por perdedora', () => {
  const t = sorteado(28);
  const ids = A.dependientes(t, 'P-previa-1').map((p) => p.id);
  assert.ok(ids.includes('P-octavos-5'));
  assert.ok(ids.some((id) => id.startsWith('C-')));
  assert.strictEqual(ids.length, 2);
  assert.deepStrictEqual(A.dependientes(t, 'P-final-1'), []);
});

test('APUNTAR_RESULTADO: errores de validación', () => {
  const t = sorteado(28);
  const [a, b] = lados(t, 'P-previa-1');
  const mal = (accion) => {
    const r = T.aplicar(t, Object.assign({ tipo: 'APUNTAR_RESULTADO', t: 3 }, accion));
    assert.ok(r.error, JSON.stringify(accion));
    assert.strictEqual(r.torneo, t);
  };
  mal({ partida: 'P-previa-1', ganadora: a, juegos: [3, 0] });
  mal({ partida: 'P-previa-1', ganadora: a, juegos: [2, 2] });
  mal({ partida: 'P-previa-1', ganadora: a, juegos: null });
  mal({ partida: 'P-previa-1', ganadora: a, juegos: '2-0' });
  const otra = lados(t, 'P-previa-2')[0];
  mal({ partida: 'P-previa-1', ganadora: otra, juegos: [2, 0] });
  mal({ partida: 'P-octavos-1', ganadora: a, juegos: [2, 0] });
  mal({ partida: 'P-nada-1', ganadora: a, juegos: [2, 0] });
  assert.strictEqual(T.aplicar(t, { tipo: 'APUNTAR_RESULTADO', partida: 'P-previa-1', ganadora: b, juegos: [2, 1], t: 3 }).error, null);
  // En inscripción no se puede.
  assert.ok(T.aplicar(conParejas(4), { tipo: 'APUNTAR_RESULTADO', partida: 'P-semifinal-1', ganadora: 1, juegos: [3, 0], t: 1 }).error);
});

test('apuntar libera la mesa; la siguiente jugable recibe la más baja y el aviso nuevas', () => {
  let t = sorteado(28);
  let r = apuntar(t, 'P-previa-9');
  t = r.torneo;
  const res = P(t, 'P-previa-9').resultado;
  assert.strictEqual(res.ganadora, lados(t, 'P-previa-9')[0]);
  assert.deepStrictEqual(res.juegos, [2, 0]);
  assert.strictEqual(res.retirada, false);
  assert.strictEqual(res.t, 50);
  assert.strictEqual(P(t, 'P-previa-9').mesa, 9); // se guarda para el historial
  assert.strictEqual(P(t, 'P-octavos-5').mesa, null);
  assert.strictEqual(r.aviso, null);
  r = apuntar(t, 'P-previa-1');
  t = r.torneo;
  assert.strictEqual(A.jugable(t, P(t, 'P-octavos-5')), true);
  assert.strictEqual(P(t, 'P-octavos-5').mesa, 1);
  assert.ok(r.aviso.partidas.includes('P-octavos-5'));
  assert.strictEqual(r.aviso.tipo, 'nuevas');
  assert.strictEqual(t.registro[t.registro.length - 1].tipo, 'APUNTAR_RESULTADO');
});

test('una partida de consolación es jugable al tener resultado sus dos previas de origen', () => {
  let t = sorteado(28);
  const c = t.partidas.find((p) => p.cuadro === 'consolacion' && p.a.toma === 'perdedora' && p.b.toma === 'perdedora');
  assert.ok(c);
  t = apuntar(t, c.a.de).torneo;
  assert.strictEqual(A.jugable(t, P(t, c.id)), false);
  const r = apuntar(t, c.b.de, 1);
  t = r.torneo;
  assert.strictEqual(A.jugable(t, P(t, c.id)), true);
  assert.notStrictEqual(P(t, c.id).mesa, null);
  assert.ok(r.aviso.partidas.includes(c.id));
  const [x, y] = lados(t, c.id);
  assert.notStrictEqual(x, null);
  assert.notStrictEqual(y, null);
});

test('con 2 mesas: las demás esperan y reciben mesa al liberarse una', () => {
  let t = conParejas(8);
  let r = T.aplicar(t, { tipo: 'CAMBIAR_MESAS', n: 2, t: 1 });
  assert.strictEqual(r.error, null);
  t = sortear(r.torneo).torneo;
  assert.deepStrictEqual(t.partidas.filter((p) => p.ronda === 'cuartos').map((p) => p.mesa), [1, 2, null, null]);
  assert.deepStrictEqual(t.partidas.filter((p) => A.jugable(t, p)).length, 4);
  r = apuntar(t, 'P-cuartos-2');
  t = r.torneo;
  assert.strictEqual(P(t, 'P-cuartos-3').mesa, 2);
  assert.strictEqual(P(t, 'P-cuartos-4').mesa, null);
  assert.deepStrictEqual(r.aviso, { tipo: 'nuevas', partidas: ['P-cuartos-3'] });
  // Más mesas: la que esperaba la recibe.
  r = T.aplicar(t, { tipo: 'CAMBIAR_MESAS', n: 3, t: 5 });
  assert.strictEqual(r.error, null);
  assert.strictEqual(P(r.torneo, 'P-cuartos-4').mesa, 3);
  assert.deepStrictEqual(r.aviso, { tipo: 'nuevas', partidas: ['P-cuartos-4'] });
  assert.strictEqual(r.torneo.config.mesas, 3);
  for (const n of [0, 100, 2.5, '3', null]) assert.ok(T.aplicar(t, { tipo: 'CAMBIAR_MESAS', n, t: 5 }).error, String(n));
});

test('corrección sin dependientes con resultado: válida, conserva mesas y propaga', () => {
  let t = sorteado(28);
  t = apuntar(t, 'P-previa-9').torneo;
  t = apuntar(t, 'P-previa-1', 0).torneo;
  const [a, b] = lados(t, 'P-previa-1');
  const mesa = P(t, 'P-octavos-5').mesa;
  assert.notStrictEqual(mesa, null);
  const cons = A.dependientes(t, 'P-previa-1').find((p) => p.cuadro === 'consolacion');
  const hueco = cons.a.de === 'P-previa-1' ? cons.a : cons.b;
  assert.strictEqual(T.resolverHueco(t, hueco), b);
  const r = apuntar(t, 'P-previa-1', 1, [2, 1]);
  assert.strictEqual(r.aviso, null);
  t = r.torneo;
  assert.strictEqual(P(t, 'P-previa-1').resultado.ganadora, b);
  assert.deepStrictEqual(P(t, 'P-previa-1').resultado.juegos, [2, 1]);
  assert.strictEqual(P(t, 'P-octavos-5').mesa, mesa);
  assert.ok(lados(t, 'P-octavos-5').includes(b));
  assert.ok(!lados(t, 'P-octavos-5').includes(a));
  assert.strictEqual(T.resolverHueco(t, hueco), a);
});

test('corrección con una dependiente con resultado: error y torneo igual', () => {
  let t = sorteado(28);
  t = apuntar(t, 'P-previa-9').torneo;
  t = apuntar(t, 'P-previa-1').torneo;
  t = apuntar(t, 'P-octavos-5').torneo;
  const r = T.aplicar(t, { tipo: 'APUNTAR_RESULTADO', partida: 'P-previa-1',
    ganadora: lados(t, 'P-previa-1')[1], juegos: [2, 0], t: 9 });
  assert.strictEqual(r.error, 'No se puede corregir: la partida P-octavos-5 ya tiene resultado');
  assert.strictEqual(r.torneo, t);
});

test('retirada de una pareja que está jugando: gana la rival y se libera la mesa', () => {
  let t = sorteado(28);
  const [a, b] = lados(t, 'P-previa-1');
  let r = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: a, t: 7 });
  assert.strictEqual(r.error, null);
  t = r.torneo;
  assert.strictEqual(t.parejas.find((p) => p.num === a).retirada, true);
  assert.deepStrictEqual(P(t, 'P-previa-1').resultado, { ganadora: b, juegos: null, retirada: true, t: 7 });
  // La mesa 1 está libre: la siguiente partida en hacerse jugable la recibe.
  t = apuntar(t, 'P-previa-9').torneo;
  assert.strictEqual(P(t, 'P-octavos-5').mesa, 1);
  // Errores
  assert.ok(T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: a, t: 8 }).error);
  assert.ok(T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: 999, t: 8 }).error);
  assert.ok(T.aplicar(conParejas(4), { tipo: 'RETIRAR_PAREJA', num: 1, t: 8 }).error);
});

test('retirada pendiente: se resuelve sola al aparecer la rival, sin mesa', () => {
  let t = sorteado(28);
  t = apuntar(t, 'P-previa-1').torneo;
  const x = P(t, 'P-previa-1').resultado.ganadora;
  t = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: x, t: 8 }).torneo;
  assert.strictEqual(P(t, 'P-octavos-5').resultado, null);
  const r = apuntar(t, 'P-previa-9');
  t = r.torneo;
  const rival = P(t, 'P-previa-9').resultado.ganadora;
  assert.deepStrictEqual(P(t, 'P-octavos-5').resultado, { ganadora: rival, juegos: null, retirada: true, t: 50 });
  assert.strictEqual(P(t, 'P-octavos-5').mesa, null);
  assert.ok(!(r.aviso && r.aviso.partidas.includes('P-octavos-5')));
});

test('retirada en la final del principal: fase terminado', () => {
  let t = sorteado(2);
  assert.strictEqual(P(t, 'P-final-1').mesa, 1);
  const [a, b] = lados(t, 'P-final-1');
  t = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: b, t: 9 }).torneo;
  assert.strictEqual(t.fase, 'terminado');
  assert.deepStrictEqual(A.campeones(t, 'principal'), { campeona: a, subcampeona: b });
  assert.strictEqual(A.campeones(t, 'consolacion'), null);
});

test('fin: la final del principal termina el torneo; la consolación puede seguir', () => {
  let t = sorteado(4);
  t = apuntar(t, 'P-semifinal-1').torneo;
  t = apuntar(t, 'P-semifinal-2').torneo;
  assert.notStrictEqual(P(t, 'P-final-1').mesa, null);
  assert.notStrictEqual(P(t, 'C-final-1').mesa, null);
  assert.strictEqual(A.campeones(t, 'principal'), null);
  t = apuntar(t, 'P-final-1', 1, [3, 2]).torneo;
  assert.strictEqual(t.fase, 'terminado');
  const [a, b] = lados(t, 'P-final-1');
  assert.deepStrictEqual(A.campeones(t, 'principal'), { campeona: b, subcampeona: a });
  assert.strictEqual(A.campeones(t, 'consolacion'), null);
  // La consolación aún se apunta en 'terminado'.
  t = apuntar(t, 'C-final-1').torneo;
  const [c, d] = lados(t, 'C-final-1');
  assert.deepStrictEqual(A.campeones(t, 'consolacion'), { campeona: c, subcampeona: d });
  // Corregir la final mantiene 'terminado' y cambia los campeones.
  t = apuntar(t, 'P-final-1', 0).torneo;
  assert.strictEqual(t.fase, 'terminado');
  assert.deepStrictEqual(A.campeones(t, 'principal'), { campeona: a, subcampeona: b });
});

test('fin: la consolación puede acabar antes que el principal', () => {
  let t = sorteado(4);
  t = apuntar(t, 'P-semifinal-1').torneo;
  t = apuntar(t, 'P-semifinal-2').torneo;
  t = apuntar(t, 'C-final-1').torneo;
  assert.strictEqual(t.fase, 'juego');
  assert.ok(A.campeones(t, 'consolacion'));
  t = apuntar(t, 'P-final-1').torneo;
  assert.strictEqual(t.fase, 'terminado');
});

test('CAMBIAR_MEJOR_DE sobre una ronda con algún resultado da error', () => {
  let t = sorteado(28);
  t = apuntar(t, 'P-previa-3').torneo;
  const r = T.aplicar(t, { tipo: 'CAMBIAR_MEJOR_DE', cuadro: 'principal', ronda: 'previa', n: 5, t: 9 });
  assert.ok(r.error);
  assert.strictEqual(r.torneo, t);
  assert.strictEqual(T.aplicar(t, { tipo: 'CAMBIAR_MEJOR_DE', cuadro: 'principal', ronda: 'octavos', n: 5, t: 9 }).error, null);
});

test('retiradas en cadena: semifinal y final se resuelven solas, sin mesa', () => {
  let t = sorteado(4);
  t = apuntar(t, 'P-semifinal-1').torneo;
  const x = P(t, 'P-semifinal-1').resultado.ganadora;
  t = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: x, t: 3 }).torneo;
  const y = lados(t, 'P-semifinal-2')[0];
  t = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: y, t: 4 }).torneo;
  // y pierde su semifinal por retirada; su rival llega a la final contra x (retirada) y gana.
  assert.strictEqual(P(t, 'P-semifinal-2').resultado.retirada, true);
  assert.strictEqual(t.fase, 'terminado');
  assert.strictEqual(P(t, 'P-final-1').mesa, null);
  assert.strictEqual(A.campeones(t, 'principal').subcampeona, x);
});

test('retirada en fase terminado: la consolación pendiente se resuelve sola', () => {
  let t = sorteado(4);
  t = apuntar(t, 'P-semifinal-1').torneo;
  t = apuntar(t, 'P-semifinal-2').torneo;
  t = apuntar(t, 'P-final-1').torneo;
  assert.strictEqual(t.fase, 'terminado');
  const [c, d] = lados(t, 'C-final-1');
  const r = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: c, t: 60 });
  assert.strictEqual(r.error, null);
  t = r.torneo;
  assert.deepStrictEqual(P(t, 'C-final-1').resultado, { ganadora: d, juegos: null, retirada: true, t: 60 });
  assert.strictEqual(t.fase, 'terminado');
  assert.deepStrictEqual(A.campeones(t, 'consolacion'), { campeona: d, subcampeona: c });
});
