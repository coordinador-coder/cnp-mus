const test = require('node:test');
const assert = require('node:assert');
const { crearAlmacenSocios } = require('../js/almacen-socios.js');

function falso(rompe = false) {
  const d = new Map();
  return { d,
    getItem: (k) => (d.has(k) ? d.get(k) : null),
    setItem(k, v) { if (rompe) throw new Error('cuota'); d.set(k, String(v)); },
    removeItem: (k) => { d.delete(k); } };
}

test('guardar y cargar solo conserva los campos permitidos', () => {
  const st = falso();
  const a = crearAlmacenSocios(st);
  const r = a.guardar([{ nombre: 'Ana', apellidos: 'Goñi Ruiz', apellido1: 'Goñi', numSocio: '1', email: 'x@y', dni: '123' }]);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(a.cargar(), [{ nombre: 'Ana', apellidos: 'Goñi Ruiz', apellido1: 'Goñi', numSocio: '1' }]);
  assert.ok(!st.getItem('cnp-mus-socios').includes('email'));
  assert.ok(Number.isFinite(a.fecha()));
});

test('sin guardar: cargar y fecha son null; borrar vacía', () => {
  const a = crearAlmacenSocios(falso());
  assert.strictEqual(a.cargar(), null);
  assert.strictEqual(a.fecha(), null);
  a.guardar([{ nombre: 'A', apellidos: 'B', numSocio: '1' }]);
  a.borrar();
  assert.strictEqual(a.cargar(), null);
});

test('JSON corrupto o forma errónea: null', () => {
  const st = falso();
  const a = crearAlmacenSocios(st);
  st.setItem('cnp-mus-socios', '{no json');
  assert.strictEqual(a.cargar(), null);
  assert.strictEqual(a.fecha(), null);
  st.setItem('cnp-mus-socios', JSON.stringify({ t: 1, socios: 'x' }));
  assert.strictEqual(a.cargar(), null);
});

test('guardar nunca lanza: almacenamiento roto o datos inválidos', () => {
  const a = crearAlmacenSocios(falso(true));
  const r = a.guardar([{ nombre: 'A', apellidos: 'B', numSocio: '1' }]);
  assert.strictEqual(r.ok, false);
  assert.ok(r.error);
  assert.strictEqual(crearAlmacenSocios(falso()).guardar('mal').ok, false);
});
