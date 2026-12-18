const test = require('node:test');
const assert = require('node:assert');
const { crearAlmacen, esCambioAjeno } = require('../js/almacen.js');

function falso({ cuota = Infinity } = {}) {
  const d = new Map();
  const tam = () => [...d.values()].reduce((a, v) => a + v.length, 0);
  return {
    d,
    getItem: (k) => (d.has(k) ? d.get(k) : null),
    setItem(k, v) {
      const previo = d.has(k) ? d.get(k).length : 0;
      if (tam() - previo + String(v).length > cuota) {
        const e = new Error('cuota'); e.name = 'QuotaExceededError'; throw e;
      }
      d.set(k, String(v));
    },
    removeItem: (k) => { d.delete(k); },
  };
}
// Torneo mínimo válido (el núcleo real llega en tareas posteriores): n = número de entradas del registro.
function torneoCon(n = 0, id = 'mus-1') {
  const registro = [];
  for (let i = 0; i < n; i++) registro.push({ t: 2000 + i * 1000, tipo: 'PRUEBA', datos: {} });
  return { version: 1, id, modo: 'real', creado: 1000, fase: 'inscripcion', config: { mesas: 16 },
    parejas: [], propuesta: null, partidas: [], mejorDe: {}, registro };
}

test('guardar y cargar devuelve un torneo igual', () => {
  const a = crearAlmacen(falso());
  const t = torneoCon(3);
  assert.deepStrictEqual(a.guardar(t), { ok: true });
  assert.deepStrictEqual(a.cargar(), t);
});

test('cargar sin nada guardado devuelve null', () => {
  assert.strictEqual(crearAlmacen(falso()).cargar(), null);
});

test('usa las claves cnp-mus-actual y cnp-mus-hist', () => {
  const st = falso();
  crearAlmacen(st).guardar(torneoCon(1));
  assert.ok(st.d.has('cnp-mus-actual'));
  assert.ok(st.d.has('cnp-mus-hist'));
  assert.ok(![...st.d.keys()].some((k) => /bingo/.test(k)));
});

test('un torneo es válido solo con parejas, partidas y registro como arrays', () => {
  const a = crearAlmacen(falso());
  for (const campo of ['parejas', 'partidas', 'registro']) {
    const t = torneoCon(1);
    t[campo] = {};
    assert.strictEqual(a.guardar(t).ok, false, campo + ' no array debe rechazarse');
  }
  assert.strictEqual(a.guardar(null).ok, false);
  assert.strictEqual(a.guardar([]).ok, false);
  assert.strictEqual(a.cargar(), null);
});

test('clave actual corrupta: recupera la última instantánea válida', () => {
  const st = falso();
  const a = crearAlmacen(st);
  a.guardar(torneoCon(1));
  const ultima = torneoCon(2);
  a.guardar(ultima);
  st.setItem('cnp-mus-actual', '{roto');
  assert.deepStrictEqual(a.cargar(), ultima);
});

test('clave actual con JSON válido pero forma incorrecta también recupera', () => {
  const st = falso();
  const a = crearAlmacen(st);
  const t = torneoCon(1);
  a.guardar(t);
  st.setItem('cnp-mus-actual', '[1,2]');
  assert.deepStrictEqual(a.cargar(), t);
  st.setItem('cnp-mus-actual', 'null');
  assert.deepStrictEqual(a.cargar(), t);
});

test('histórico corrupto no rompe nada', () => {
  const st = falso();
  const a = crearAlmacen(st);
  st.setItem('cnp-mus-hist', 'basura');
  assert.deepStrictEqual(a.instantaneas(), []);
  assert.strictEqual(a.guardar(torneoCon(1)).ok, true);
  assert.strictEqual(a.instantaneas().length, 1);
  assert.deepStrictEqual(Object.keys(a.instantaneas()[0]).sort(), ['t', 'torneo']);
});

test('QuotaExceededError: guardar devuelve error y no lanza', () => {
  const a = crearAlmacen(falso({ cuota: 10 }));
  assert.deepStrictEqual(a.guardar(torneoCon(2)), { ok: false, error: 'No se puede guardar en el navegador' });
});

test('setItem y getItem que lanzan siempre: nada lanza', () => {
  const roto = {
    getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); },
  };
  const a = crearAlmacen(roto);
  assert.strictEqual(a.guardar(torneoCon()).ok, false);
  assert.strictEqual(a.cargar(), null);
  assert.deepStrictEqual(a.instantaneas(), []);
  assert.deepStrictEqual(a.leerArchivo(), []);
});

test('con cuota justa se descartan instantáneas antiguas para poder guardar', () => {
  const n = JSON.stringify(torneoCon(2)).length;
  const a = crearAlmacen(falso({ cuota: Math.round(n * 3.5) }));
  for (let i = 0; i < 6; i++) assert.strictEqual(a.guardar(torneoCon(i % 3)).ok, true);
  assert.ok(a.instantaneas().length >= 1);
  assert.ok(a.instantaneas().length < 6);
});

test('el anillo guarda como mucho 20 instantáneas, las más recientes', () => {
  const a = crearAlmacen(falso());
  for (let i = 0; i < 25; i++) a.guardar(torneoCon(1, 'mus-' + i));
  const h = a.instantaneas();
  assert.strictEqual(h.length, 20);
  assert.strictEqual(h[19].torneo.id, 'mus-24');
  assert.strictEqual(h[0].torneo.id, 'mus-5');
});

test('archivar guarda el torneo en cnp-mus-archivo, limpia la actual y no resucita', () => {
  const st = falso();
  const a = crearAlmacen(st);
  const t = torneoCon(2);
  a.guardar(t);
  assert.deepStrictEqual(a.archivar(t), { ok: true });
  assert.ok(st.d.has('cnp-mus-archivo'));
  assert.strictEqual(st.getItem('cnp-mus-actual'), null);
  assert.strictEqual(a.cargar(), null);
  assert.deepStrictEqual(a.leerArchivo().map((x) => x.torneo), [t]);
  assert.deepStrictEqual(a.instantaneas(), []);
});

test('archivar no borra otro torneo que sea el actual', () => {
  const a = crearAlmacen(falso());
  const viejo = torneoCon(1, 'viejo');
  const nuevo = torneoCon(2, 'nuevo');
  a.guardar(nuevo);
  assert.deepStrictEqual(a.archivar(viejo), { ok: true });
  assert.deepStrictEqual(a.cargar(), nuevo);
});

test('lo archivado sobrevive a más de 20 guardados del torneo nuevo', () => {
  const a = crearAlmacen(falso());
  const viejo = torneoCon(2, 'viejo');
  a.guardar(viejo);
  a.archivar(viejo);
  for (let i = 0; i < 30; i++) a.guardar(torneoCon(1, 'nuevo-' + i));
  assert.deepStrictEqual(a.leerArchivo().map((x) => x.torneo), [viejo]);
});

test('archivar un torneo inválido devuelve ok false', () => {
  const a = crearAlmacen(falso());
  assert.strictEqual(a.archivar(null).ok, false);
  assert.strictEqual(a.archivar({ parejas: [] }).ok, false);
});

test('si el archivo no se puede escribir, el torneo actual no se borra', () => {
  const st = falso();
  const a = crearAlmacen(st);
  const t = torneoCon(2);
  a.guardar(t);
  st.setItem = () => { throw new Error('lleno'); };
  assert.strictEqual(a.archivar(t).ok, false);
  assert.deepStrictEqual(a.cargar(), t);
});

test('un guardar fallido deja intacto el torneo actual anterior', () => {
  const st = falso();
  const a = crearAlmacen(st);
  const t = torneoCon(2);
  a.guardar(t);
  const original = st.setItem;
  st.setItem = (k, v) => { if (k === 'cnp-mus-actual') throw new Error('x'); return original(k, v); };
  assert.strictEqual(a.guardar(torneoCon(3)).ok, false);
  assert.deepStrictEqual(a.cargar(), t);
});

test('registro con elemento nulo no hace lanzar a guardar', () => {
  const a = crearAlmacen(falso());
  const t = torneoCon(1);
  t.registro.push(null);
  assert.doesNotThrow(() => a.guardar(t));
});

test('esCambioAjeno detecta cambios del torneo hechos por otra ventana', () => {
  const area = {};
  assert.strictEqual(esCambioAjeno({ key: 'cnp-mus-actual', storageArea: area }, area), true);
  assert.strictEqual(esCambioAjeno({ key: null, storageArea: area }, area), true);
  assert.strictEqual(esCambioAjeno({ key: 'otra-cosa', storageArea: area }, area), false);
  assert.strictEqual(esCambioAjeno({ key: 'cnp-mus-actual', storageArea: {} }, area), false);
  assert.strictEqual(esCambioAjeno(null, area), false);
});

test('ensayo: con el prefijo, guardar, archivar y borrar no tocan nada de lo real', () => {
  const { conPrefijo, PREFIJO_ENSAYO } = require('../js/almacen.js');
  const { crearAlmacenSocios } = require('../js/almacen-socios.js');
  const st = falso();
  crearAlmacen(st).guardar(torneoCon(2, 'real'));
  crearAlmacenSocios(st).guardar([{ nombre: 'A', apellidos: 'B', numSocio: '1' }]);
  const antes = new Map(st.d);
  const pre = conPrefijo(st, PREFIJO_ENSAYO);
  const e = crearAlmacen(pre);
  assert.strictEqual(e.cargar(), null);
  e.guardar(torneoCon(1, 'ens'));
  crearAlmacenSocios(pre).guardar([{ nombre: 'X', apellidos: 'Y', numSocio: '2' }]);
  assert.strictEqual(e.archivar(e.cargar()).ok, true);
  crearAlmacenSocios(pre).borrar();
  for (const [k, v] of antes) assert.strictEqual(st.d.get(k), v, k);
  assert.ok([...st.d.keys()].filter((k) => !antes.has(k)).every((k) => k.startsWith('ensayo-')));
});

test('esCambioAjeno distingue el ensayo del torneo real', () => {
  const area = {};
  const ev = { key: 'ensayo-cnp-mus-actual', storageArea: area };
  assert.strictEqual(esCambioAjeno(ev, area), false);
  assert.strictEqual(esCambioAjeno(ev, area, 'ensayo-'), true);
  assert.strictEqual(esCambioAjeno({ key: 'cnp-mus-actual', storageArea: area }, area, 'ensayo-'), false);
});

test('guardarEnArchivo: copia el torneo al archivo sin tocar el actual ni sus instantáneas (para deshacer)', () => {
  const s = falso();
  const a = crearAlmacen(s);
  a.guardar(torneoCon(1));
  a.guardar(torneoCon(2));
  const hist = s.getItem('cnp-mus-hist');
  const actual = s.getItem('cnp-mus-actual');
  assert.deepStrictEqual(a.guardarEnArchivo(torneoCon(2)), { ok: true });
  assert.deepStrictEqual(a.guardarEnArchivo(torneoCon(2)), { ok: true }); // repetido: no se duplica
  assert.strictEqual(s.getItem('cnp-mus-hist'), hist);
  assert.strictEqual(s.getItem('cnp-mus-actual'), actual);
  assert.deepStrictEqual(a.leerArchivo().map((x) => x.torneo), [torneoCon(2)]);
  assert.strictEqual(a.guardarEnArchivo({}).ok, false);
});

test('guardarEnArchivo: si no cabe, avisa y no cambia nada', () => {
  const s = falso({ cuota: 1500 });
  const a = crearAlmacen(s);
  a.guardar(torneoCon(1));
  const antes = [...s.d.entries()];
  assert.strictEqual(a.guardarEnArchivo(torneoCon(40)).ok, false);
  assert.deepStrictEqual([...s.d.entries()], antes);
});
