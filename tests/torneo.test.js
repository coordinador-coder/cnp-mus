const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');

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
  { nombre: 'luis', apellidos: 'de la Fuente Ruiz', numSocio: String(i * 2 + 1) },
];
function conParejas(n) {
  let t = T.crearTorneo({ modo: 'ensayo', ahora: 1000 });
  for (let i = 1; i <= n; i++) {
    const r = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(i), t: 1000 + i });
    assert.strictEqual(r.error, null);
    t = r.torneo;
  }
  return t;
}
const sorteado = (n) => {
  let t = conParejas(n);
  t = T.aplicar(t, { tipo: 'PROPONER_SORTEO', rng: mulberry32(7), t: 1 }).torneo;
  return T.aplicar(t, { tipo: 'CONFIRMAR_SORTEO', t: 2 });
};

test('crearTorneo: estado inicial', () => {
  const t = T.crearTorneo({ modo: 'real', ahora: 5 });
  assert.strictEqual(t.version, 1);
  assert.strictEqual(t.modo, 'real');
  assert.strictEqual(t.creado, 5);
  assert.strictEqual(t.fase, 'inscripcion');
  assert.deepStrictEqual(t.config, { mesas: 16 });
  assert.deepStrictEqual(t.parejas, []);
  assert.strictEqual(t.propuesta, null);
  assert.deepStrictEqual(t.partidas, []);
});

test('inscribir: num correlativo, socio, publico y registro', () => {
  const t = conParejas(2);
  assert.deepStrictEqual(t.parejas.map((p) => p.num), [1, 2]);
  const m = t.parejas[0].miembros[0];
  assert.strictEqual(m.socio, true);
  assert.strictEqual(m.publico, 'Ana Garcia');
  assert.strictEqual(t.parejas[0].miembros[1].publico, 'Luis De la Fuente');
  assert.strictEqual(t.parejas[0].retirada, false);
  assert.strictEqual(t.registro.length, 2);
  assert.strictEqual(t.registro[0].tipo, 'INSCRIBIR_PAREJA');
});

test('inscribir: no socio y publico explícito', () => {
  let t = T.crearTorneo({ modo: 'real', ahora: 1 });
  const r = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 2, miembros: [
    { nombre: 'Pepe', apellidos: 'Gil Gil', numSocio: null, publico: 'Pepito G.' },
    { nombre: 'Rosa', apellidos: 'Mena', numSocio: null },
  ] });
  assert.strictEqual(r.error, null);
  const [a, b] = r.torneo.parejas[0].miembros;
  assert.strictEqual(a.socio, false);
  assert.strictEqual(a.publico, 'Pepito G.');
  assert.strictEqual(b.publico, 'Rosa Mena');
});

test('inscribir: numSocio repetido entre parejas o en la misma pareja', () => {
  const t = conParejas(1);
  let r = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: [
    { nombre: 'X', apellidos: 'Y', numSocio: '2' }, { nombre: 'Z', apellidos: 'W', numSocio: '99' }] });
  assert.match(r.error, /^Ya está inscrito: /);
  assert.strictEqual(r.torneo, t);
  r = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: [
    { nombre: 'X', apellidos: 'Y', numSocio: '50' }, { nombre: 'Z', apellidos: 'W', numSocio: '50' }] });
  assert.match(r.error, /^Ya está inscrito: /);
});

test('inscribir: dos no socios no cuentan como duplicados', () => {
  const t = T.crearTorneo({ modo: 'real', ahora: 1 });
  const r = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: [
    { nombre: 'X', apellidos: 'Y', numSocio: null }, { nombre: 'Z', apellidos: 'W', numSocio: null }] });
  assert.strictEqual(r.error, null);
});

test('inscribir: error si no son 2 miembros o si no es inscripción', () => {
  const t = conParejas(1);
  assert.ok(T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: [par(5)[0]] }).error);
  assert.ok(T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1 }).error);
  const j = sorteado(4).torneo;
  const r = T.aplicar(j, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: par(9) });
  assert.ok(r.error);
  assert.strictEqual(r.torneo, j);
});

test('quitar: números no se reutilizan', () => {
  let t = conParejas(3);
  t = T.aplicar(t, { tipo: 'QUITAR_PAREJA', num: 3, t: 1 }).torneo;
  assert.deepStrictEqual(t.parejas.map((p) => p.num), [1, 2]);
  t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(10), t: 2 }).torneo;
  assert.deepStrictEqual(t.parejas.map((p) => p.num), [1, 2, 4]);
  assert.ok(T.aplicar(t, { tipo: 'QUITAR_PAREJA', num: 77, t: 1 }).error);
});

test('editar: cambia miembros, permite conservar sus propios socios, rechaza los de otra', () => {
  const t = conParejas(2);
  let r = T.aplicar(t, { tipo: 'EDITAR_PAREJA', num: 1, t: 1, miembros: [
    { nombre: 'Ana', apellidos: 'Garcia', numSocio: '2' }, { nombre: 'Nueva', apellidos: 'Persona', numSocio: '300' }] });
  assert.strictEqual(r.error, null);
  assert.strictEqual(r.torneo.parejas[0].miembros[1].numSocio, '300');
  r = T.aplicar(t, { tipo: 'EDITAR_PAREJA', num: 1, t: 1, miembros: [
    { nombre: 'Ana', apellidos: 'Garcia', numSocio: '4' }, { nombre: 'N', apellidos: 'P', numSocio: '300' }] });
  assert.match(r.error, /^Ya está inscrito: /);
  assert.ok(T.aplicar(t, { tipo: 'EDITAR_PAREJA', num: 9, t: 1, miembros: par(1) }).error);
});

test('editar y quitar solo en inscripción', () => {
  const j = sorteado(4).torneo;
  assert.ok(T.aplicar(j, { tipo: 'EDITAR_PAREJA', num: 1, t: 1, miembros: par(1) }).error);
  assert.ok(T.aplicar(j, { tipo: 'QUITAR_PAREJA', num: 1, t: 1 }).error);
});

test('PROPONER_SORTEO: menos de 2 parejas da error; con 28 rellena propuesta y se repite', () => {
  assert.ok(T.aplicar(conParejas(1), { tipo: 'PROPONER_SORTEO', rng: Math.random, t: 1 }).error);
  const t = conParejas(28);
  const r1 = T.aplicar(t, { tipo: 'PROPONER_SORTEO', rng: mulberry32(1), t: 1 });
  assert.strictEqual(r1.error, null);
  assert.strictEqual(r1.torneo.fase, 'inscripcion');
  assert.ok(r1.torneo.propuesta.partidas.length >= 27);
  assert.deepStrictEqual(r1.torneo.partidas, []);
  const r2 = T.aplicar(r1.torneo, { tipo: 'PROPONER_SORTEO', rng: mulberry32(2), t: 2 });
  assert.strictEqual(r2.error, null);
  assert.notDeepStrictEqual(r2.torneo.propuesta, r1.torneo.propuesta);
});

test('PROPONER_SORTEO no guarda la función rng en el registro', () => {
  const r = T.aplicar(conParejas(4), { tipo: 'PROPONER_SORTEO', rng: mulberry32(1), t: 1 });
  const e = r.torneo.registro[r.torneo.registro.length - 1];
  assert.strictEqual(e.tipo, 'PROPONER_SORTEO');
  assert.doesNotThrow(() => JSON.stringify(r.torneo));
  assert.strictEqual(e.datos.rng, undefined);
});

test('CONFIRMAR_SORTEO sin propuesta da error', () => {
  assert.ok(T.aplicar(conParejas(4), { tipo: 'CONFIRMAR_SORTEO', t: 1 }).error);
});

test('CONFIRMAR_SORTEO: copia partidas, mejorDe por defecto, fase juego, limpia propuesta', () => {
  const r = sorteado(28);
  assert.strictEqual(r.error, null);
  const t = r.torneo;
  assert.strictEqual(t.fase, 'juego');
  assert.strictEqual(t.propuesta, null);
  assert.ok(t.partidas.length >= 27);
  assert.strictEqual(t.mejorDe['principal:previa'], 3);
  assert.strictEqual(t.mejorDe['principal:cuartos'], 3);
  assert.strictEqual(t.mejorDe['principal:semifinal'], 5);
  assert.strictEqual(t.mejorDe['principal:final'], 5);
  assert.strictEqual(t.mejorDe['consolacion:previa'], 3);
  const claves = new Set(t.partidas.map((p) => p.cuadro + ':' + p.ronda));
  assert.deepStrictEqual([...claves].sort(), Object.keys(t.mejorDe).sort());
  assert.ok(T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(99), t: 1 }).error);
  assert.ok(T.aplicar(t, { tipo: 'PROPONER_SORTEO', rng: Math.random, t: 1 }).error);
});

test('CONFIRMAR_SORTEO llama a asignarMesas si está disponible', () => {
  const av = require('../js/nucleo/torneo.js');
  av.ganchos.asignarMesas = (t) => { t.config.marca = true; };
  try {
    assert.strictEqual(sorteado(4).torneo.config.marca, true);
  } finally { delete av.ganchos.asignarMesas; }
});

test('CAMBIAR_MEJOR_DE', () => {
  const j = sorteado(8).torneo;
  const ok = T.aplicar(j, { tipo: 'CAMBIAR_MEJOR_DE', cuadro: 'principal', ronda: 'cuartos', n: 5, t: 1 });
  assert.strictEqual(ok.error, null);
  assert.strictEqual(ok.torneo.mejorDe['principal:cuartos'], 5);
  assert.ok(T.aplicar(j, { tipo: 'CAMBIAR_MEJOR_DE', cuadro: 'principal', ronda: 'cuartos', n: 4, t: 1 }).error);
  assert.ok(T.aplicar(j, { tipo: 'CAMBIAR_MEJOR_DE', cuadro: 'principal', ronda: 'octavos', n: 3, t: 1 }).error);
  assert.ok(T.aplicar(conParejas(4), { tipo: 'CAMBIAR_MEJOR_DE', cuadro: 'principal', ronda: 'final', n: 3, t: 1 }).error);
  assert.strictEqual(T.aplicar(j, { tipo: 'CAMBIAR_MEJOR_DE', cuadro: 'principal', ronda: 'final', n: 7, t: 1 }).error, null);
});

test('acción desconocida: error y torneo intacto', () => {
  const t = conParejas(2);
  const r = T.aplicar(t, { tipo: 'NOPE', t: 1 });
  assert.ok(r.error);
  assert.strictEqual(r.torneo, t);
  assert.ok(T.aplicar(t, { tipo: 'constructor', t: 1 }).error);
});

test('resolverHueco', () => {
  const t = sorteado(4).torneo;
  const sem = t.partidas.find((p) => p.cuadro === 'principal' && p.ronda === 'semifinal');
  assert.strictEqual(T.resolverHueco(t, { pareja: 3 }), 3);
  assert.strictEqual(T.resolverHueco(t, { de: sem.id, toma: 'ganadora' }), null);
  const c = JSON.parse(JSON.stringify(t));
  const p = c.partidas.find((x) => x.id === sem.id);
  const a = T.resolverHueco(c, p.a), b = T.resolverHueco(c, p.b);
  p.resultado = { ganadora: a, juegos: [2, 0], retirada: false, t: 1 };
  assert.strictEqual(T.resolverHueco(c, { de: p.id, toma: 'ganadora' }), a);
  assert.strictEqual(T.resolverHueco(c, { de: p.id, toma: 'perdedora' }), b);
});

test('cambiar las parejas invalida la propuesta', () => {
  let t = T.aplicar(conParejas(4), { tipo: 'PROPONER_SORTEO', rng: mulberry32(1), t: 1 }).torneo;
  t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(20), t: 2 }).torneo;
  assert.strictEqual(t.propuesta, null);
});

test('PROPONER_SORTEO con 64 parejas: error y no excepción', () => {
  const { crearTorneo, aplicar } = require('../js/nucleo/torneo.js');
  let t = crearTorneo({ modo: 'real', ahora: 1 });
  for (let i = 0; i < 64; i++) {
    t = aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: [{ nombre: 'A', apellidos: 'B' }, { nombre: 'C', apellidos: 'D' }] }).torneo;
  }
  const r = aplicar(t, { tipo: 'PROPONER_SORTEO', rng: () => 0.1, t: 2 });
  assert.strictEqual(r.error, 'Máximo 63 parejas');
  assert.strictEqual(r.torneo, t);
});

test('aplicar: si un manejador lanza una excepción, error y torneo intacto', () => {
  const t = T.crearTorneo({ modo: 'ensayo', ahora: 1 });
  T.manejadores.__PRUEBA_LANZA = () => { throw new Error('fallo de prueba'); };
  try {
    const r = T.aplicar(t, { tipo: '__PRUEBA_LANZA', t: 2 });
    assert.strictEqual(r.torneo, t);
    assert.strictEqual(r.error, 'Error interno: fallo de prueba');
    assert.strictEqual(r.aviso, null);
    assert.strictEqual(t.registro.length, 0);
  } finally { delete T.manejadores.__PRUEBA_LANZA; }
});

test('CORREGIR_NOMBRE_PUBLICO: en cualquier fase, solo el nombre público, recortado y no vacío', () => {
  require('../js/nucleo/avance.js');
  const V = require('../js/nucleo/publica.js');
  const antes = conParejas(2);
  const enInscripcion = T.aplicar(antes, { tipo: 'CORREGIR_NOMBRE_PUBLICO', num: 1, publicos: ['  Ana  Garcia ', 'Luis Fuente'], t: 3 });
  assert.strictEqual(enInscripcion.error, null);
  assert.deepStrictEqual(enInscripcion.torneo.parejas[0].miembros.map((m) => m.publico), ['Ana Garcia', 'Luis Fuente']);

  let t = sorteado(6).torneo;
  const r = T.aplicar(t, { tipo: 'CORREGIR_NOMBRE_PUBLICO', num: 3, publicos: ['Txema Goñi', 'Mari Etxe'], t: 9 });
  assert.strictEqual(r.error, null);
  const m = r.torneo.parejas.find((p) => p.num === 3).miembros;
  const m0 = t.parejas.find((p) => p.num === 3).miembros;
  assert.deepStrictEqual(m.map((x) => x.publico), ['Txema Goñi', 'Mari Etxe']);
  // Nada más cambia: ni nombre, ni apellidos, ni número de socio.
  assert.deepStrictEqual(m.map((x) => [x.nombre, x.apellidos, x.numSocio, x.socio]), m0.map((x) => [x.nombre, x.apellidos, x.numSocio, x.socio]));
  assert.deepStrictEqual(r.torneo.registro.at(-1), { t: 9, tipo: 'CORREGIR_NOMBRE_PUBLICO', datos: { num: 3 } });
  // La vista pública lo refleja y sigue sin datos de socio.
  const v = JSON.stringify(V.vistaPublica(r.torneo));
  assert.ok(v.includes('Txema Goñi') && v.includes('Mari Etxe'));
  for (const x of m) assert.ok(!v.includes('"' + x.numSocio + '"'), 'sale un número de socio');
  assert.ok(!v.includes('numSocio') && !v.includes('apellidos'));

  t = T.aplicar(r.torneo, { tipo: 'CORREGIR_NOMBRE_PUBLICO', num: 3, publicos: ['  ', 'Mari'], t: 10 });
  assert.match(t.error, /nombre/i);
  assert.match(T.aplicar(r.torneo, { tipo: 'CORREGIR_NOMBRE_PUBLICO', num: 99, publicos: ['A', 'B'], t: 10 }).error, /99/);
  assert.ok(T.aplicar(r.torneo, { tipo: 'CORREGIR_NOMBRE_PUBLICO', num: 3, publicos: ['A'], t: 10 }).error);
  assert.ok(T.aplicar(r.torneo, { tipo: 'CORREGIR_NOMBRE_PUBLICO', num: 3, publicos: ['A'.repeat(41), 'B'], t: 10 }).error);
});
