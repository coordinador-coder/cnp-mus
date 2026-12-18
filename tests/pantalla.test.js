const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');
const A = require('../js/nucleo/avance.js');
const P = require('../js/nucleo/pantalla.js');

const dia = (d, h) => new Date(2027, 0, d, h).getTime();
function enJuego(n) {
  let t = T.crearTorneo({ modo: 'real', ahora: 1 });
  for (let i = 1; i <= n; i++) {
    t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', t: 1, miembros: [
      { nombre: 'Ana', apellidos: 'Goñi Ruiz', numSocio: 'A' + i }, { nombre: 'Luis' + i, apellidos: 'Sola', numSocio: null }] }).torneo;
  }
  t = T.aplicar(t, { tipo: 'PROPONER_SORTEO', rng: () => 0.4, t: 2 }).torneo;
  return T.aplicar(t, { tipo: 'CONFIRMAR_SORTEO', t: 3 }).torneo;
}
const apuntar = (t, id, lado = 'a', hora = 10) => {
  const p = t.partidas.find((x) => x.id === id);
  const r = T.aplicar(t, { tipo: 'APUNTAR_RESULTADO', partida: id, ganadora: T.resolverHueco(t, p[lado]),
    juegos: A.resultadosPosibles(t.mejorDe[p.cuadro + ':' + p.ronda])[0], t: hora });
  assert.strictEqual(r.error, null);
  return r.torneo;
};

test('avisoLista: sin lista, de hoy y de otro día', () => {
  assert.strictEqual(P.avisoLista(0, null, dia(2, 16)).tipo, 'sin-lista');
  assert.strictEqual(P.avisoLista(500, dia(2, 0), dia(2, 23)), null);
  const a = P.avisoLista(500, dia(1, 23), dia(2, 0));
  assert.strictEqual(a.tipo, 'vieja');
  assert.ok(a.texto.startsWith('Lista del 01/01/2027'));
});

test('parejaDeSocio y parejaConNombre, con exclusión al editar', () => {
  const t = enJuego(3);
  assert.strictEqual(P.parejaDeSocio(t, 'A2'), 2);
  assert.strictEqual(P.parejaDeSocio(t, 'A2', 2), null);
  assert.strictEqual(P.parejaDeSocio(t, 'A9'), null);
  assert.strictEqual(P.parejaDeSocio(t, null), null);
  assert.strictEqual(P.parejaConNombre(t, { nombre: 'LUIS3', apellidos: 'sola' }), 3);
  assert.strictEqual(P.parejaConNombre(t, { nombre: 'Luis3', apellidos: 'Sola' }, 3), null);
});

test('columnasManuales: uno o dos apellidos, faltas y repetidas', () => {
  assert.deepStrictEqual(P.columnasManuales({ nombre: 1, apellidos: 0, apellido2: null, numero: 4 }).cols, { nombre: 1, apellidos: 0, numero: 4 });
  assert.deepStrictEqual(P.columnasManuales({ nombre: 2, apellidos: 0, apellido2: 1, numero: 4 }).cols, { nombre: 2, apellido1: 0, apellido2: 1, numero: 4 });
  assert.strictEqual(P.columnasManuales({ nombre: null, apellidos: 0, apellido2: null, numero: 4 }).ok, false);
  assert.strictEqual(P.columnasManuales({ nombre: 0, apellidos: 0, apellido2: null, numero: 4 }).ok, false);
});

test('legible traduce los identificadores de partida', () => {
  assert.strictEqual(P.legible('la partida P-octavos-3 ya tiene resultado'), 'la partida octavos 3 ya tiene resultado');
  assert.strictEqual(P.legible('C-previa-1'), 'previa 1 (consolación)');
  assert.strictEqual(P.legible('P-final-1'), 'final');
});

test('gruposPartidas: cada partida en un solo grupo, en juego por mesa y resultados del último al primero', () => {
  let t = enJuego(6);
  t = T.aplicar(t, { tipo: 'CAMBIAR_MESAS', n: 1, t: 4 }).torneo;
  let g = P.gruposPartidas(t);
  assert.strictEqual(Object.values(g).flat().length, t.partidas.length);
  assert.deepStrictEqual(g.enJuego.map((p) => p.mesa), g.enJuego.map((p) => p.mesa).slice().sort((a, b) => a - b));
  t = apuntar(t, 'P-previa-1', 'a', 10);
  t = apuntar(t, 'P-previa-2', 'a', 20);
  g = P.gruposPartidas(t);
  assert.deepStrictEqual(g.conResultado.map((p) => p.id), ['P-previa-2', 'P-previa-1']);
  assert.ok(g.esperandoMesa.length > 0, 'con una sola mesa alguna espera');
});

for (const n of [2, 3, 5, 16, 28, 33, 63]) {
  test('arbol con ' + n + ' parejas: todas las partidas una vez y un grupo por partida siguiente', () => {
    const t = enJuego(n);
    for (const cuadro of ['principal', 'consolacion']) {
      const suyas = t.partidas.filter((p) => p.cuadro === cuadro);
      const cols = P.arbol(t.partidas, cuadro);
      const ids = cols.flatMap((c) => c.grupos.flat().map((p) => p.id));
      assert.deepStrictEqual(ids.slice().sort(), suyas.map((p) => p.id).sort());
      for (let i = 0; i < cols.length - 1; i++) {
        assert.strictEqual(cols[i].grupos.length, cols[i + 1].grupos.flat().length);
        assert.ok(cols[i].grupos.flat().every((p) => p.ronda === cols[i].ronda));
      }
    }
  });
}

test('efectoCorreccion: sin cambio, con cambio y bloqueada; no toca el torneo', () => {
  let t = enJuego(6);
  t = apuntar(t, 'P-previa-1');
  const p = t.partidas.find((x) => x.id === 'P-previa-1');
  const a = T.resolverHueco(t, p.a);
  const b = T.resolverHueco(t, p.b);
  const copia = JSON.stringify(t);
  assert.deepStrictEqual(P.efectoCorreccion(t, p.id, a, [2, 1]), { error: null, cambian: [] });
  const e = P.efectoCorreccion(t, p.id, b, [2, 0]);
  assert.strictEqual(e.error, null);
  assert.strictEqual(e.cambian.length, 2); // la siguiente del principal y la de consolación
  assert.strictEqual(JSON.stringify(t), copia);
  t = apuntar(t, 'P-previa-2');
  t = apuntar(t, 'C-final-1');
  assert.match(P.efectoCorreccion(t, p.id, b, [2, 0]).error, /No se puede corregir/);
});

test('columnasManuales: nombre completo en una columna', () => {
  assert.deepStrictEqual(P.columnasManuales({ completo: true, nombre: 2, apellidos: null, apellido2: null, numero: 0 }),
    { ok: true, cols: { completo: 2, numero: 0 } });
  assert.strictEqual(P.columnasManuales({ completo: true, nombre: 0, apellidos: null, apellido2: null, numero: 0 }).ok, false);
  assert.strictEqual(P.columnasManuales({ completo: true, nombre: null, apellidos: null, apellido2: null, numero: 0 }).ok, false);
});

test('avisoArranqueVacio: dice desde dónde está abierta la app y dónde buscar el torneo', () => {
  const web = P.avisoArranqueVacio('https:');
  assert.match(web, /desde internet/);
  assert.match(web, /¿Esperabas un torneo en curso\?/);
  assert.match(web, /Restaurar respaldo/);
  const archivo = P.avisoArranqueVacio('file:');
  assert.match(archivo, /archivo del ordenador/);
  assert.match(archivo, /¿Esperabas un torneo en curso\? Ábrelo desde la app instalada/);
  assert.match(archivo, /coordinador-coder\.github\.io\/cnp-mus/);
  assert.match(P.avisoArranqueVacio('http:'), /desde internet|esta dirección/);
});
