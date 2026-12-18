const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');
const A = require('../js/nucleo/avance.js');
const V = require('../js/nucleo/publica.js');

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
  { nombre: 'ana', apellidos: 'garcia ARRAIZA', numSocio: i === 2 ? null : String(98765 + i * 2) },
  { nombre: 'luis', apellidos: 'ruiz ARRAIZA', numSocio: String(98765 + i * 2 + 1) },
];
function conParejas(n, modo = 'ensayo') {
  let t = T.crearTorneo({ modo, ahora: 1000 });
  for (let i = 1; i <= n; i++) t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(i), t: 1000 + i }).torneo;
  return t;
}
function propuesto(n) {
  return T.aplicar(conParejas(n), { tipo: 'PROPONER_SORTEO', rng: mulberry32(7), t: 1 }).torneo;
}
function propuestoConMesas(n, mesas) {
  const t = propuesto(n);
  t.config.mesas = mesas;
  return t;
}
const sorteado = (n) => T.aplicar(propuesto(n), { tipo: 'CONFIRMAR_SORTEO', t: 2 }).torneo;
const P = (t, id) => t.partidas.find((p) => p.id === id);
const lados = (t, id) => [T.resolverHueco(t, P(t, id).a), T.resolverHueco(t, P(t, id).b)];
const mejorDe = (t, id) => t.mejorDe[P(t, id).cuadro + ':' + P(t, id).ronda];
function apuntar(t, id, lado = 0) {
  const r = T.aplicar(t, { tipo: 'APUNTAR_RESULTADO', partida: id, ganadora: lados(t, id)[lado],
    juegos: A.resultadosPosibles(mejorDe(t, id))[0], t: 50 });
  assert.strictEqual(r.error, null, r.error);
  return r.torneo;
}
function jugarTodo(t) {
  for (let g = 0; g < 200; g++) {
    const p = t.partidas.find((x) => A.jugable(t, x));
    if (!p) break;
    t = apuntar(t, p.id, 0);
  }
  return t;
}

test('privacidad: la vista no contiene datos privados en ninguna fase', () => {
  const conRetirada = T.aplicar(sorteado(5), { tipo: 'RETIRAR_PAREJA', num: 1, t: 9 }).torneo;
  const fases = [conParejas(5), propuesto(5), sorteado(5), conRetirada, jugarTodo(sorteado(5))];
  assert.strictEqual(fases[4].fase, 'terminado');
  assert.ok(fases[1].propuesta);
  for (const t of fases) {
    const crudo = JSON.stringify(t);
    const numeros = t.parejas.flatMap((p) => p.miembros.map((m) => m.numSocio)).filter((n) => n !== null);
    assert.ok(numeros.length > 0);
    for (const n of numeros) assert.ok(crudo.includes(n), 'el torneo debe contener ' + n);
    assert.ok(/arraiza/i.test(crudo));
    const s = JSON.stringify(V.vistaPublica(t));
    for (const n of numeros) assert.ok(!s.includes(n), 'filtra el socio ' + n + ' en fase ' + t.fase);
    for (const x of ['arraiza', 'numsocio', 'apellidos', 'socio', 'registro', 'propuesta', 'config']) {
      assert.ok(!s.toLowerCase().includes(x), 'filtra ' + x + ' en fase ' + t.fase);
    }
    const v = JSON.parse(s);
    const claves = (o) => Object.keys(o).sort();
    assert.deepStrictEqual(claves(v), ['campeones', 'fase', 'id', 'modo', 'parejas', 'partidas']);
    assert.deepStrictEqual(claves(v.campeones), ['consolacion', 'principal']);
    for (const c of Object.values(v.campeones)) if (c) assert.deepStrictEqual(claves(c), ['campeona', 'subcampeona']);
    for (const p of v.parejas) assert.deepStrictEqual(claves(p), ['nombres', 'num', 'retirada']);
    const base = ['a', 'b', 'cuadro', 'id', 'mejorDe', 'mesa', 'resultado', 'ronda'];
    const permitidas = [base, base.concat('origenA'), base.concat('origenB'), base.concat('origenA', 'origenB')]
      .map((k) => k.slice().sort().join());
    for (const p of v.partidas) {
      assert.ok(permitidas.includes(claves(p).join()), 'claves de partida: ' + claves(p));
      if (p.resultado) assert.deepStrictEqual(claves(p.resultado), ['ganadora', 'juegos', 'retirada']);
    }
  }
});

test('la vista lleva modo, fase y nombres públicos', () => {
  const v = V.vistaPublica(sorteado(4));
  assert.strictEqual(v.modo, 'ensayo');
  assert.strictEqual(v.fase, 'juego');
  assert.deepStrictEqual(v.parejas[0].nombres, ['ana garcia', 'luis ruiz'].map((s, i) =>
    sorteado(4).parejas[0].miembros[i].publico));
  assert.deepStrictEqual(Object.keys(v.parejas[0]).sort(), ['nombres', 'num', 'retirada']);
});

test('huecos sin resolver dan texto de origen', () => {
  const t = sorteado(4); // 2 semifinales + final
  const v = V.vistaPublica(t);
  const fin = v.partidas.find((p) => p.id === 'P-final-1');
  assert.strictEqual(fin.a, null);
  const sf1 = P(t, 'P-semifinal-1');
  assert.strictEqual(fin.origenA, 'Ganadora de la mesa ' + sf1.mesa);
  assert.strictEqual(fin.mejorDe, 5);
});

test('origen sin mesa usa ronda y número', () => {
  let t = sorteado(5); // 1 previa, 2 semifinales, final
  const v = V.vistaPublica(t);
  const sf = v.partidas.filter((p) => p.ronda === 'semifinal');
  const textos = sf.flatMap((p) => [p.origenA, p.origenB]).filter(Boolean);
  assert.ok(textos.some((x) => /^Ganadora de (la mesa \d+|previa 1)$/.test(x)), textos.join('|'));
  // con 1 sola mesa, la previa no deja mesa libre: sigue teniendo mesa 1; fuerzo origen sin mesa
  t = T.aplicar(propuestoConMesas(4, 1), { tipo: 'CONFIRMAR_SORTEO', t: 2 }).torneo;
  const fin = V.vistaPublica(t).partidas.find((p) => p.id === 'P-final-1');
  assert.strictEqual(fin.origenA, 'Ganadora de la mesa 1');
  assert.strictEqual(fin.origenB, 'Ganadora de semifinal 2');
});

test('estado: juega, descansa, esperando mesa', () => {
  const t = sorteado(5);
  const v = V.vistaPublica(t);
  const previa = t.partidas.find((p) => p.ronda === 'previa' && p.cuadro === 'principal');
  const [a, b] = lados(t, previa.id);
  const ea = V.estadoPareja(v, a);
  assert.strictEqual(ea.tipo, 'juega');
  assert.strictEqual(ea.cuadro, 'principal');
  assert.strictEqual(ea.mesa, previa.mesa);
  assert.strictEqual(ea.rival.num, b);
  assert.strictEqual(ea.mejorDe, 3);
  assert.ok(Array.isArray(ea.rival.nombres));
  const sf = v.partidas.find((p) => p.ronda === 'semifinal' && (p.a === null || p.b === null));
  const directa = sf.a === null ? sf.b : sf.a;
  const ed = V.estadoPareja(v, directa);
  assert.strictEqual(ed.tipo, 'descansa');
  assert.ok(/^Ganadora de (la mesa \d+|previa 1)$/.test(ed.espera), ed.espera);
  assert.strictEqual(ed.espera, sf.a === null ? sf.origenA : sf.origenB);
  assert.strictEqual(V.estadoPareja(v, 999), null);
});

test('estado: esperando mesa cuando no hay mesa libre', () => {
  const t = T.aplicar(propuestoConMesas(4, 1), { tipo: 'CONFIRMAR_SORTEO', t: 2 }).torneo;
  const v = V.vistaPublica(t);
  const sf2 = P(t, 'P-semifinal-2');
  assert.strictEqual(sf2.mesa, null);
  const [a] = lados(t, 'P-semifinal-2');
  const e = V.estadoPareja(v, a);
  assert.strictEqual(e.tipo, 'esperando-mesa');
  assert.strictEqual(e.mesa, undefined);
  assert.ok(e.rival);
});

test('sin sorteo en inscripcion', () => {
  const v = V.vistaPublica(conParejas(3));
  assert.strictEqual(V.estadoPareja(v, 1).tipo, 'sin-sorteo');
  assert.strictEqual(V.estadoPareja(v, 99), null);
});

test('perdedora de la previa con consolación pendiente: cuadro consolacion', () => {
  let t = sorteado(6); // 2 previas -> consolación con 1 partida entre las dos perdedoras
  const c = t.partidas.find((p) => p.cuadro === 'consolacion');
  assert.ok(c);
  t = apuntar(t, 'P-previa-1', 0);
  const perdedora = lados(t, 'P-previa-1')[1];
  const e = V.estadoPareja(V.vistaPublica(t), perdedora);
  assert.strictEqual(e.tipo, 'descansa');
  assert.strictEqual(e.cuadro, 'consolacion');
  assert.strictEqual(e.espera, 'Perdedora de la mesa ' + P(t, 'P-previa-2').mesa);
  t = apuntar(t, 'P-previa-2', 0);
  const e2 = V.estadoPareja(V.vistaPublica(t), perdedora);
  assert.strictEqual(e2.tipo, 'juega');
  assert.strictEqual(e2.cuadro, 'consolacion');
  assert.strictEqual(e2.mejorDe, 3);
});

test('eliminada, campeona y subcampeona', () => {
  let t = sorteado(4);
  t = apuntar(t, 'P-semifinal-1', 0);
  const perdedora = lados(t, 'P-semifinal-1')[1];
  // pierde en el principal con consolación pendiente: no está eliminada
  assert.strictEqual(V.estadoPareja(V.vistaPublica(t), perdedora).cuadro, 'consolacion');
  t = jugarTodo(t);
  // en la consolación gana el lado a: la perdedora de la consolación queda eliminada
  const cf = P(t, 'C-final-1');
  const [ca, cb] = lados(t, 'C-final-1');
  assert.strictEqual(V.estadoPareja(V.vistaPublica(t), cf.resultado.ganadora === ca ? cb : ca).tipo, 'subcampeona');
  const v = V.vistaPublica(t);
  const fin = P(t, 'P-final-1');
  const [a, b] = lados(t, 'P-final-1');
  assert.strictEqual(v.campeones.principal.campeona, fin.resultado.ganadora);
  const perd = fin.resultado.ganadora === a ? b : a;
  assert.strictEqual(V.estadoPareja(v, fin.resultado.ganadora).tipo, 'campeona');
  assert.strictEqual(V.estadoPareja(v, perd).tipo, 'subcampeona');
  assert.strictEqual(V.estadoPareja(v, perd).cuadro, 'principal');
});

test('perdedora en una semifinal de consolación: eliminada', () => {
  let t = sorteado(8);
  for (const p of t.partidas.filter((x) => x.cuadro === 'principal' && x.ronda === 'cuartos')) t = apuntar(t, p.id, 0);
  t = apuntar(t, 'C-semifinal-1', 0);
  const perd = lados(t, 'C-semifinal-1')[1];
  assert.strictEqual(V.estadoPareja(V.vistaPublica(t), perd).tipo, 'eliminada');
});

test('pareja retirada: eliminada', () => {
  let t = sorteado(4);
  t = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: 1, t: 5 }).torneo;
  const v = V.vistaPublica(t);
  assert.strictEqual(v.parejas.find((p) => p.num === 1).retirada, true);
  assert.strictEqual(V.estadoPareja(v, 1).tipo, 'eliminada');
});

test('eliminada lleva cuadro y ronda de su última partida', () => {
  let t = sorteado(8);
  for (const p of t.partidas.filter((x) => x.cuadro === 'principal' && x.ronda === 'cuartos')) t = apuntar(t, p.id, 0);
  t = apuntar(t, 'C-semifinal-1', 0);
  const perd = lados(t, 'C-semifinal-1')[1];
  const e = V.estadoPareja(V.vistaPublica(t), perd);
  assert.deepStrictEqual([e.tipo, e.cuadro, e.ronda], ['eliminada', 'consolacion', 'semifinal']);
  // retirada antes de jugar: cae a su partida pendiente
  const r = T.aplicar(sorteado(8), { tipo: 'RETIRAR_PAREJA', num: 3, t: 5 }).torneo;
  const er = V.estadoPareja(V.vistaPublica(r), 3);
  assert.strictEqual(er.tipo, 'eliminada');
  assert.ok(er.cuadro === 'principal' && er.ronda === 'cuartos', JSON.stringify(er));
  // sin partida alguna: null
  const solo = V.estadoPareja({ fase: 'juego', campeones: {}, partidas: [], parejas: [{ num: 1, nombres: [], retirada: true }] }, 1);
  assert.deepStrictEqual(solo, { tipo: 'eliminada', cuadro: null, ronda: null });
});

test('el título se conserva si la pareja se retira después de la final', () => {
  let t = jugarTodo(sorteado(4));
  const fin = P(t, 'P-final-1');
  const [a, b] = lados(t, 'P-final-1');
  const perd = fin.resultado.ganadora === a ? b : a;
  t = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: fin.resultado.ganadora, t: 99 }).torneo;
  t = T.aplicar(t, { tipo: 'RETIRAR_PAREJA', num: perd, t: 99 }).torneo;
  const v = V.vistaPublica(t);
  assert.strictEqual(V.estadoPareja(v, fin.resultado.ganadora).tipo, 'campeona');
  assert.strictEqual(V.estadoPareja(v, perd).tipo, 'subcampeona');
});

test('debeAvisar', () => {
  const j = (mesa, rival) => ({ tipo: 'juega', mesa, rival: { num: rival } });
  assert.strictEqual(V.debeAvisar(null, j(5, 2), true), true);
  assert.strictEqual(V.debeAvisar(j(5, 2), j(5, 2), true), false);
  assert.strictEqual(V.debeAvisar(j(5, 2), j(5, 3), true), true);
  assert.strictEqual(V.debeAvisar(j(4, 2), j(5, 2), true), true);
  assert.strictEqual(V.debeAvisar({ tipo: 'descansa' }, j(5, 2), true), true);
  assert.strictEqual(V.debeAvisar(null, j(5, 2), false), false);
  assert.strictEqual(V.debeAvisar(null, { tipo: 'descansa' }, true), false);
  assert.strictEqual(V.debeAvisar(null, null, true), false);
});

test('publica.js se carga en el navegador sin torneo.js ni avance.js (página del móvil)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const codigo = fs.readFileSync(path.join(__dirname, '../js/nucleo/publica.js'), 'utf8');
  const ventana = {};
  ventana.window = ventana;
  vm.runInNewContext(codigo, ventana);
  const M = ventana.window.Mus;
  assert.strictEqual(typeof M.estadoPareja, 'function');
  assert.strictEqual(typeof M.debeAvisar, 'function');
  const v = { fase: 'inscripcion', parejas: [{ num: 1, nombres: ['A B', 'C D'], retirada: false }], partidas: [] };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(M.estadoPareja(v, 1))), { tipo: 'sin-sorteo' });
});

test('vistaPublica lleva el id del torneo (el móvil olvida la pareja al cambiar de torneo)', () => {
  const t = T.crearTorneo({ modo: 'ensayo', ahora: 5 });
  assert.ok(t.id);
  assert.strictEqual(V.vistaPublica(t).id, t.id);
});
