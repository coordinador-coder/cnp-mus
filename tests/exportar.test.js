const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');
const A = require('../js/nucleo/avance.js');
const E = require('../js/nucleo/exportar.js');

const par = (i, nom) => [
  { nombre: nom || 'Ana', apellidos: 'Garcia Ruiz', numSocio: String(1000 + i * 2) },
  { nombre: 'Luis', apellidos: 'Ruiz Sola', numSocio: String(1001 + i * 2) },
];
function terminado(n, primera) {
  let t = T.crearTorneo({ modo: 'real', ahora: 1000 });
  for (let i = 1; i <= n; i++) t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(i, i === 1 ? primera : undefined), t: 1000 + i }).torneo;
  t = T.aplicar(t, { tipo: 'PROPONER_SORTEO', rng: () => 0.3, t: 1 }).torneo;
  t = T.aplicar(t, { tipo: 'CONFIRMAR_SORTEO', t: 2 }).torneo;
  for (let g = 0; g < 200; g++) {
    const p = t.partidas.find((x) => A.jugable(t, x));
    if (!p) break;
    const ganadora = T.resolverHueco(t, p.a);
    const mejor = t.mejorDe[p.cuadro + ':' + p.ronda];
    const r = T.aplicar(t, { tipo: 'APUNTAR_RESULTADO', partida: p.id, ganadora, juegos: A.resultadosPosibles(mejor)[0], t: 5000 + g });
    assert.strictEqual(r.error, null, r.error);
    t = r.torneo;
  }
  return t;
}

test('nombreRespaldo', () => {
  const t = new Date(2027, 0, 2, 9, 5).getTime();
  assert.strictEqual(E.nombreRespaldo({}, t), 'mus-2027-01-02-0905.json');
});

test('CSV: BOM, cabecera, una fila por partida con resultado, sin numSocio', () => {
  const t = terminado(6);
  const csv = E.aCSV(t);
  assert.strictEqual(csv.charCodeAt(0), 0xFEFF);
  const lineas = csv.replace(/\r\n$/, '').split('\r\n');
  const i = lineas.indexOf('Cuadro;Ronda;Mesa;Pareja A;Pareja B;Ganadora;Juegos;Retirada;Hora');
  assert.ok(i > 0, 'tabla con su cabecera');
  const filas = lineas.slice(i + 1);
  assert.strictEqual(filas.length, t.partidas.filter((p) => p.resultado).length);
  assert.ok(t.partidas.every((p) => p.resultado));
  assert.ok(/\d+ · Ana Garcia y Luis Ruiz/.test(csv));
  assert.ok(!/100\d/.test(csv.replace(/\d{1,2}:\d{2}/g, '')), 'sin numSocio');
  const resumen = lineas.slice(0, i).join('\n');
  assert.ok(/Campe/i.test(resumen) && /Subcampe/i.test(resumen));
  assert.ok(/Principal/.test(resumen) && /Consolaci/.test(resumen));
});

test('CSV: apóstrofo delante de un nombre que empieza por =', () => {
  const t = terminado(4, '=SUMA(1)');
  const csv = E.aCSV(t);
  assert.ok(csv.includes("'=suma(1) Garcia"), 'campo protegido');
  assert.ok(!/[;\n]=suma/.test(csv));
});

test('CSV de un torneo sin partidas no falla', () => {
  const csv = E.aCSV(T.crearTorneo({ modo: 'real', ahora: 1 }));
  assert.ok(csv.includes('Cuadro;Ronda;Mesa'));
});

test('leerRespaldo: ida y vuelta y rechazos', () => {
  const t = terminado(4);
  const r = E.leerRespaldo(JSON.stringify(t));
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.torneo, t);
  for (const malo of ['', 'no json', '[]', 'null', '{"parejas":[]}', '{"parejas":[],"partidas":[],"registro":3}']) {
    const x = E.leerRespaldo(malo);
    assert.strictEqual(x.ok, false, malo);
    assert.ok(x.error);
  }
  assert.strictEqual(E.leerRespaldo(undefined).ok, false);
});

test('leerRespaldo: rechaza un torneo con la forma a medias', () => {
  const casos = {
    'sin config': (t) => { delete t.config; },
    'config lista': (t) => { t.config = []; },
    'sin mesas': (t) => { t.config = {}; },
    'sin mejorDe': (t) => { delete t.mejorDe; },
    'mejorDe null': (t) => { t.mejorDe = null; },
    'sin fase': (t) => { delete t.fase; },
    'fase desconocida': (t) => { t.fase = 'otra'; },
    'pareja null': (t) => { t.parejas[0] = null; },
    'pareja sin num': (t) => { delete t.parejas[0].num; },
    'pareja sin miembros': (t) => { delete t.parejas[0].miembros; },
    'partida texto': (t) => { t.partidas[0] = 'x'; },
    'partida sin id': (t) => { delete t.partidas[0].id; },
    'propuesta rota': (t) => { t.propuesta = { partidas: [null] }; },
  };
  for (const [nombre, romper] of Object.entries(casos)) {
    const t = terminado(4);
    romper(t);
    const r = E.leerRespaldo(JSON.stringify(t));
    assert.strictEqual(r.ok, false, nombre);
    assert.ok(r.error, nombre);
  }
});

test('leerRespaldo: repone el contador de parejas si falta', () => {
  const t = terminado(4);
  delete t.siguienteNum;
  assert.strictEqual(E.leerRespaldo(JSON.stringify(t)).torneo.siguienteNum, 5);
});
