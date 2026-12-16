const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/nucleo/cuadro.js');

// Generador fijo (mulberry32): mismas parejas, mismo sorteo.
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
const nums = (n) => Array.from({ length: n }, (_, i) => i + 1);
const principal = (ps) => ps.filter((p) => p.cuadro === 'principal');
const consolacion = (ps) => ps.filter((p) => p.cuadro === 'consolacion');

test('planCuadro: potencia de 2, previa y directas', () => {
  assert.deepStrictEqual(C.planCuadro(28), { tam: 16, previa: 12, directas: 4 });
  assert.deepStrictEqual(C.planCuadro(16), { tam: 16, previa: 0, directas: 16 });
  assert.deepStrictEqual(C.planCuadro(17), { tam: 16, previa: 1, directas: 15 });
  assert.deepStrictEqual(C.planCuadro(2), { tam: 2, previa: 0, directas: 2 });
  assert.throws(() => C.planCuadro(1));
  assert.throws(() => C.planCuadro(0));
});

test('nombreRonda: 2, 4, 8, 16 y 32 parejas', () => {
  assert.strictEqual(C.nombreRonda(2), 'final');
  assert.strictEqual(C.nombreRonda(4), 'semifinal');
  assert.strictEqual(C.nombreRonda(8), 'cuartos');
  assert.strictEqual(C.nombreRonda(16), 'octavos');
  assert.strictEqual(C.nombreRonda(32), 'dieciseisavos');
});

for (const n of [2, 3, 5, 16, 17, 28, 33]) {
  test(`generarSorteo con ${n} parejas: estructura correcta`, () => {
    const ps = C.generarSorteo(nums(n), mulberry32(42));
    const porId = new Map(ps.map((p) => [p.id, p]));
    assert.strictEqual(porId.size, ps.length, 'ids únicos');
    const pr = principal(ps);
    assert.strictEqual(pr.length, n - 1);

    // Cada pareja aparece una sola vez, solo en la previa o en la primera ronda.
    const { tam } = C.planCuadro(n);
    const primera = C.nombreRonda(tam);
    const vistas = [];
    for (const p of ps) {
      for (const h of [p.a, p.b]) {
        if ('pareja' in h) {
          assert.strictEqual(p.cuadro, 'principal');
          assert.ok(p.ronda === 'previa' || p.ronda === primera, `${p.id} lleva pareja fija`);
          vistas.push(h.pareja);
        }
      }
      assert.strictEqual(p.mesa, null);
      assert.strictEqual(p.resultado, null);
    }
    assert.deepStrictEqual(vistas.slice().sort((x, y) => x - y), nums(n));

    // Los huecos {de} apuntan a una partida existente de la ronda anterior.
    for (const cuadro of ['principal', 'consolacion']) {
      const rondas = [...new Set(ps.filter((p) => p.cuadro === cuadro).map((p) => p.ronda))];
      for (const p of ps.filter((q) => q.cuadro === cuadro)) {
        for (const h of [p.a, p.b]) {
          if (!('de' in h)) continue;
          const origen = porId.get(h.de);
          assert.ok(origen, `${p.id} apunta a ${h.de}, que no existe`);
          if (h.toma === 'ganadora') {
            assert.strictEqual(origen.cuadro, cuadro);
            assert.strictEqual(rondas.indexOf(origen.ronda), rondas.indexOf(p.ronda) - 1);
          } else {
            assert.strictEqual(h.toma, 'perdedora');
            assert.strictEqual(cuadro, 'consolacion');
            assert.strictEqual(origen.cuadro, 'principal');
          }
        }
      }
    }
    // Cada partida alimenta como mucho a una sola partida por «ganadora» y otra por «perdedora».
    const usos = new Map();
    for (const p of ps) for (const h of [p.a, p.b]) {
      if ('de' in h) { const k = h.de + ':' + h.toma; usos.set(k, (usos.get(k) || 0) + 1); }
    }
    for (const [k, v] of usos) assert.strictEqual(v, 1, `${k} se usa ${v} veces`);

    // La final es única.
    assert.deepStrictEqual(pr.filter((p) => p.ronda === 'final').map((p) => p.id), ['P-final-1']);
  });
}

test('consolación con 28: 12 perdedoras de la previa, previa de 4 y cuadro de 8', () => {
  const ps = C.generarSorteo(nums(28), mulberry32(7));
  const co = consolacion(ps);
  const semillas = co.flatMap((p) => [p.a, p.b]).filter((h) => h.toma === 'perdedora');
  assert.strictEqual(semillas.length, 12);
  assert.ok(semillas.every((h) => /^P-previa-\d+$/.test(h.de)));
  assert.strictEqual(new Set(semillas.map((h) => h.de)).size, 12);
  assert.strictEqual(co.filter((p) => p.ronda === 'previa').length, 4);
  assert.ok(co.filter((p) => p.ronda === 'previa').every((p) => /^C-previa-\d$/.test(p.id)));
  assert.strictEqual(co.filter((p) => p.ronda === 'cuartos').length, 4);
  assert.strictEqual(co.filter((p) => p.ronda === 'final').length, 1);
  assert.strictEqual(co.length, 11);
  // Orden: principal entero y luego consolación, cada uno en orden de juego.
  const idxPrimeraC = ps.findIndex((p) => p.cuadro === 'consolacion');
  assert.ok(ps.slice(idxPrimeraC).every((p) => p.cuadro === 'consolacion'));
  assert.deepStrictEqual([...new Set(principal(ps).map((p) => p.ronda))],
    ['previa', 'octavos', 'cuartos', 'semifinal', 'final']);
  assert.deepStrictEqual([...new Set(co.map((p) => p.ronda))], ['previa', 'cuartos', 'semifinal', 'final']);
});

test('consolación con 16: las 8 perdedoras de octavos', () => {
  const ps = C.generarSorteo(nums(16), mulberry32(3));
  const co = consolacion(ps);
  const semillas = co.flatMap((p) => [p.a, p.b]).filter((h) => h.toma === 'perdedora');
  assert.strictEqual(semillas.length, 8);
  assert.ok(semillas.every((h) => /^P-octavos-\d$/.test(h.de)));
  assert.strictEqual(new Set(semillas.map((h) => h.de)).size, 8);
  assert.strictEqual(co.filter((p) => p.ronda === 'previa').length, 0);
  assert.strictEqual(co.length, 7);
});

test('con 17: una sola perdedora de la previa, sin consolación', () => {
  assert.strictEqual(consolacion(C.generarSorteo(nums(17), mulberry32(1))).length, 0);
});

test('con 2: solo P-final-1, sin consolación', () => {
  const ps = C.generarSorteo([5, 9], mulberry32(1));
  assert.deepStrictEqual(ps.map((p) => p.id), ['P-final-1']);
  assert.deepStrictEqual([ps[0].a.pareja, ps[0].b.pareja].sort(), [5, 9]);
});

test('generarSorteo: el mismo rng da el mismo sorteo y no toca la lista de entrada', () => {
  const lista = nums(28);
  const a = C.generarSorteo(lista, mulberry32(99));
  const b = C.generarSorteo(lista, mulberry32(99));
  assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(lista, nums(28));
});

test('mejorDePorDefecto', () => {
  assert.strictEqual(C.mejorDePorDefecto('principal', 'semifinal'), 5);
  assert.strictEqual(C.mejorDePorDefecto('principal', 'final'), 5);
  assert.strictEqual(C.mejorDePorDefecto('principal', 'cuartos'), 3);
  assert.strictEqual(C.mejorDePorDefecto('principal', 'previa'), 3);
  assert.strictEqual(C.mejorDePorDefecto('consolacion', 'final'), 3);
});

test('más de 63 parejas: mensaje claro; con 63 funciona', () => {
  assert.throws(() => C.generarSorteo(nums(64), mulberry32(1)), { message: 'Máximo 63 parejas' });
  assert.strictEqual(principal(C.generarSorteo(nums(63), mulberry32(1))).length, 62);
});
