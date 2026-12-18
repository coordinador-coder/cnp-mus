const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');
const A = require('../js/nucleo/avance.js');
const V = require('../js/nucleo/publica.js');
const D = require('../js/nucleo/deshacer.js');
const { crearAlmacen } = require('../js/almacen.js');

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
function falso() {
  const d = new Map();
  return { getItem: (k) => (d.has(k) ? d.get(k) : null), setItem: (k, v) => { d.set(k, String(v)); }, removeItem: (k) => { d.delete(k); } };
}

// Simula la pantalla de control: cada acción se aplica y se guarda (el almacén hace las instantáneas).
function sesion(n, mesas, modo = 'real') {
  const almacen = crearAlmacen(falso());
  let reloj = 1000;
  const s = { almacen, t: T.crearTorneo({ modo, ahora: 1 }) };
  s.hacer = (accion) => {
    const r = T.aplicar(s.t, Object.assign({ t: (reloj += 60000) }, accion));
    assert.strictEqual(r.error, null, JSON.stringify(accion));
    s.t = r.torneo;
    assert.deepStrictEqual(almacen.guardar(s.t), { ok: true });
    return r;
  };
  for (let i = 1; i <= n; i++) {
    s.hacer({ tipo: 'INSCRIBIR_PAREJA', miembros: [
      { nombre: 'ana' + i, apellidos: 'garcia ARRAIZA', numSocio: String(70000 + i * 2) },
      { nombre: 'luis' + i, apellidos: 'ruiz', numSocio: String(70001 + i * 2) }] });
  }
  s.hacer({ tipo: 'CAMBIAR_MESAS', n: mesas });
  s.hacer({ tipo: 'PROPONER_SORTEO', rng: mulberry32(3) });
  s.hacer({ tipo: 'CONFIRMAR_SORTEO' });
  return s;
}

function sinDobles(t) {
  const mesas = new Map();
  const parejas = new Map();
  for (const p of t.partidas) {
    if (p.resultado) continue;
    if (p.mesa != null) {
      assert.ok(!mesas.has(p.mesa), 'mesa ' + p.mesa + ' en dos partidas: ' + mesas.get(p.mesa) + ' y ' + p.id);
      assert.ok(A.jugable(t, p), 'mesa en una partida que no se puede jugar: ' + p.id);
      mesas.set(p.mesa, p.id);
    }
    if (A.jugable(t, p)) {
      for (const n of [T.resolverHueco(t, p.a), T.resolverHueco(t, p.b)]) {
        assert.ok(!parejas.has(n), 'pareja ' + n + ' en dos partidas');
        parejas.set(n, p.id);
      }
    }
  }
}

const enMesa = (t, m) => t.partidas.find((p) => p.mesa === m && !p.resultado);

test('resultado en la partida equivocada → deshacer → vuelve a su mesa y la que la ocupó se queda sin mesa', () => {
  const s = sesion(16, 3);
  const antes = s.t;
  const real = enMesa(antes, 3); // la que de verdad ha terminado
  const equivocada = enMesa(antes, 2); // la que se tocó por error
  const esperando = antes.partidas.filter((p) => A.jugable(antes, p) && p.mesa == null);
  assert.ok(esperando.length, 'hace falta alguna partida esperando mesa');
  const na = T.resolverHueco(antes, equivocada.a);
  s.hacer({ tipo: 'APUNTAR_RESULTADO', partida: equivocada.id, ganadora: na, juegos: [2, 0] });
  const ocupa = enMesa(s.t, 2);
  assert.ok(ocupa && ocupa.id !== equivocada.id, 'otra partida ha cogido la mesa 2');

  const ops = D.opcionesDeshacer(s.t, s.almacen.instantaneas());
  assert.strictEqual(ops[0].etiqueta, 'Resultado Mesa 2: gana Pareja ' + na + ' (2-0)');
  assert.deepStrictEqual(ops[0].perdidas, []);
  assert.strictEqual(ops[0].t, s.t.registro.at(-1).t);

  const vuelta = D.torneoDeshecho(s.t, ops[0], 99);
  const p = vuelta.partidas.find((x) => x.id === equivocada.id);
  assert.strictEqual(p.resultado, null);
  assert.strictEqual(p.mesa, 2);
  assert.strictEqual(vuelta.partidas.find((x) => x.id === ocupa.id).mesa, null, 'la dependiente vuelve a esperar mesa');
  assert.strictEqual(enMesa(vuelta, 3).id, real.id);
  sinDobles(vuelta);
  // Lo único que cambia respecto a antes del error es la línea del registro que lo cuenta.
  assert.deepStrictEqual(Object.assign({}, vuelta, { registro: antes.registro }), antes);
  assert.deepStrictEqual(vuelta.registro.at(-1), { t: 99, tipo: 'DESHACER',
    datos: { etiqueta: 'Resultado Mesa 2: gana Pareja ' + na + ' (2-0)', deshechas: 1 } });

  // Y ahora el resultado bueno, en su mesa.
  s.t = vuelta;
  s.almacen.guardar(s.t);
  s.hacer({ tipo: 'APUNTAR_RESULTADO', partida: real.id, ganadora: T.resolverHueco(s.t, real.a), juegos: [2, 1] });
  assert.strictEqual(enMesa(s.t, 2).id, equivocada.id);
  sinDobles(s.t);
});

test('deshacer varias acciones dice cuáles se pierden; DESHACER no se ofrece y se puede seguir deshaciendo', () => {
  const s = sesion(8, 4);
  const p1 = enMesa(s.t, 1);
  const p2 = enMesa(s.t, 2);
  s.hacer({ tipo: 'APUNTAR_RESULTADO', partida: p1.id, ganadora: T.resolverHueco(s.t, p1.b), juegos: [2, 1] });
  s.hacer({ tipo: 'RETIRAR_PAREJA', num: T.resolverHueco(s.t, p2.a) });
  s.hacer({ tipo: 'CAMBIAR_MESAS', n: 6 });
  const ops = D.opcionesDeshacer(s.t, s.almacen.instantaneas(), 3);
  assert.deepStrictEqual(ops.map((o) => o.etiqueta), [
    'Mesas disponibles: 6',
    'Retirada Pareja ' + T.resolverHueco(s.t, p2.a),
    'Resultado Mesa 1: gana Pareja ' + T.resolverHueco(s.t, p1.b) + ' (2-1)',
  ]);
  assert.deepStrictEqual(ops[2].perdidas, ['Retirada Pareja ' + T.resolverHueco(s.t, p2.a), 'Mesas disponibles: 6']);
  const vuelta = D.torneoDeshecho(s.t, ops[2], 5);
  assert.strictEqual(vuelta.partidas.find((x) => x.id === p1.id).resultado, null);
  assert.strictEqual(vuelta.registro.at(-1).datos.deshechas, 3);
  s.t = vuelta;
  s.almacen.guardar(s.t);
  const otra = D.opcionesDeshacer(s.t, s.almacen.instantaneas());
  assert.ok(otra.length && otra.every((o) => o.etiqueta !== 'Deshacer'));
  assert.strictEqual(otra[0].etiqueta, 'Sorteo confirmado');
  assert.deepStrictEqual(otra[0].perdidas, ['Deshacer: Resultado Mesa 1: gana Pareja ' + T.resolverHueco(s.t, p1.b) + ' (2-1)']);
});

test('retirada equivocada → deshacer → la pareja vuelve a estar activa y su partida a su mesa', () => {
  const s = sesion(8, 4);
  const p = enMesa(s.t, 3);
  const num = T.resolverHueco(s.t, p.b);
  s.hacer({ tipo: 'RETIRAR_PAREJA', num });
  assert.ok(s.t.parejas.find((x) => x.num === num).retirada);
  const ops = D.opcionesDeshacer(s.t, s.almacen.instantaneas());
  assert.strictEqual(ops[0].etiqueta, 'Retirada Pareja ' + num);
  const vuelta = D.torneoDeshecho(s.t, ops[0], 7);
  assert.strictEqual(vuelta.parejas.find((x) => x.num === num).retirada, false);
  const q = vuelta.partidas.find((x) => x.id === p.id);
  assert.strictEqual(q.resultado, null);
  assert.strictEqual(q.mesa, 3);
  sinDobles(vuelta);
  assert.strictEqual(V.estadoPareja(V.vistaPublica(vuelta), num).tipo !== 'eliminada', true);
});

test('nunca se ofrecen instantáneas de otro torneo ni del ensayo', () => {
  const s = sesion(6, 3);
  const p = enMesa(s.t, 1);
  s.hacer({ tipo: 'APUNTAR_RESULTADO', partida: p.id, ganadora: T.resolverHueco(s.t, p.a), juegos: [2, 0] });
  // Otro torneo (p. ej. el ensayo o uno archivado) con exactamente el mismo registro.
  const otro = JSON.parse(JSON.stringify(s.t));
  otro.id = 'tor-otro';
  otro.modo = 'ensayo';
  const ajenas = s.almacen.instantaneas().map((x) => ({ t: x.t, torneo: Object.assign({}, x.torneo, { id: 'tor-otro', modo: 'ensayo' }) }));
  assert.deepStrictEqual(D.opcionesDeshacer(s.t, ajenas), []);
  assert.deepStrictEqual(D.opcionesDeshacer(otro, s.almacen.instantaneas()), []);
  const mezcla = ajenas.concat(s.almacen.instantaneas());
  for (const o of D.opcionesDeshacer(s.t, mezcla)) assert.strictEqual(o.torneo.id, s.t.id);
  // Una instantánea con el mismo id pero de otra rama (registro distinto) tampoco vale.
  const rama = JSON.parse(JSON.stringify(s.almacen.instantaneas().at(-2)));
  rama.torneo.registro[rama.torneo.registro.length - 1].t = 1;
  const ops = D.opcionesDeshacer(s.t, [rama]);
  assert.deepStrictEqual(ops, []);
});

test('sin instantáneas no hay nada que deshacer; las etiquetas no llevan datos de socio', () => {
  const s = sesion(4, 2);
  assert.deepStrictEqual(D.opcionesDeshacer(s.t, []), []);
  const ops = D.opcionesDeshacer(s.t, s.almacen.instantaneas(), 50);
  assert.ok(ops.length > 4);
  const texto = JSON.stringify(ops.map((o) => [o.etiqueta, o.perdidas]));
  assert.ok(!/7\d{4}|ARRAIZA|garcia/i.test(texto), texto);
  assert.ok(ops.some((o) => o.etiqueta === 'Inscrita Pareja 4'));
  assert.ok(ops.some((o) => o.etiqueta === 'Sorteo confirmado'));
});
