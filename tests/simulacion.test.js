// Simulación aleatoria (semilla fija) de torneos completos: resultados, correcciones, retiradas,
// cambios de mesas, nombres corregidos y «deshacer» sobre las instantáneas del almacén.
// En cada paso se comprueban las reglas que nunca se pueden romper.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');
const A = require('../js/nucleo/avance.js');
const P = require('../js/nucleo/publica.js');
const D = require('../js/nucleo/deshacer.js');
const { crearAlmacen } = require('../js/almacen.js');

const TAMANOS = [2, 3, 4, 5, 7, 8, 9, 12, 16, 17, 24, 28, 31, 32, 33, 48, 63];
const REPETICIONES = 3;

function generador(semilla) {
  let s = semilla;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
function almacenFalso() {
  const d = new Map();
  return crearAlmacen({ getItem: (k) => (d.has(k) ? d.get(k) : null), setItem: (k, v) => { d.set(k, String(v)); }, removeItem: (k) => { d.delete(k); } });
}

function comprobar(t, donde) {
  const mesas = new Map();
  const parejas = new Map();
  for (const p of t.partidas) {
    if (p.resultado) continue;
    if (p.mesa != null) {
      assert.ok(!mesas.has(p.mesa), donde + ': mesa ' + p.mesa + ' en dos partidas (' + mesas.get(p.mesa) + ', ' + p.id + ')');
      assert.ok(A.jugable(t, p), donde + ': mesa en una partida que no se puede jugar: ' + p.id);
      mesas.set(p.mesa, p.id);
    }
    if (A.jugable(t, p)) {
      for (const n of [T.resolverHueco(t, p.a), T.resolverHueco(t, p.b)]) {
        assert.ok(!parejas.has(n), donde + ': pareja ' + n + ' en dos partidas (' + parejas.get(n) + ', ' + p.id + ')');
        parejas.set(n, p.id);
      }
    }
  }
  const v = JSON.stringify(P.vistaPublica(t));
  assert.ok(!/numSocio|apellidos|"S\d+[ab]"|SECRETO/.test(v), donde + ': dato privado en la vista pública');
}

test('simulación: torneos aleatorios de 2 a 63 parejas siempre acaban bien', () => {
  const rng = generador(1);
  let deshechos = 0;
  for (const n of TAMANOS) {
    for (let rep = 0; rep < REPETICIONES; rep++) {
      const almacen = almacenFalso();
      let reloj = 0;
      let t = T.crearTorneo({ modo: 'real', ahora: 1 });
      const hacer = (accion, puedeFallar) => {
        const r = T.aplicar(t, Object.assign({ t: ++reloj }, accion));
        if (r.error) { assert.ok(puedeFallar, r.error); return false; }
        t = r.torneo;
        almacen.guardar(t);
        return true;
      };
      for (let i = 0; i < n; i++) {
        hacer({ tipo: 'INSCRIBIR_PAREJA', miembros: [
          { nombre: 'A' + i, apellidos: 'SECRETO', numSocio: 'S' + i + 'a' },
          { nombre: 'B' + i, apellidos: 'SECRETO', numSocio: 'S' + i + 'b' }] });
      }
      hacer({ tipo: 'PROPONER_SORTEO', rng });
      hacer({ tipo: 'CONFIRMAR_SORTEO' });
      const donde = n + ' parejas, vuelta ' + rep;
      assert.strictEqual(t.partidas.filter((p) => p.cuadro === 'principal').length, n - 1, donde + ': el cuadro principal tiene N−1 partidas');
      hacer({ tipo: 'CAMBIAR_MESAS', n: 1 + Math.floor(rng() * 16) });

      for (let pasos = 0; ; pasos++) {
        comprobar(t, donde);
        assert.ok(pasos < 600, donde + ': no termina');
        const vivas = t.partidas.filter((p) => A.jugable(t, p));
        if (!vivas.length) break;
        const p = vivas[Math.floor(rng() * vivas.length)];
        const a = T.resolverHueco(t, p.a);
        const b = T.resolverHueco(t, p.b);
        const x = rng();
        if (x < 0.05) { hacer({ tipo: 'RETIRAR_PAREJA', num: rng() < 0.5 ? a : b }, true); continue; }
        if (x < 0.08) { hacer({ tipo: 'CAMBIAR_MESAS', n: 1 + Math.floor(rng() * 16) }); continue; }
        if (x < 0.10) { hacer({ tipo: 'CORREGIR_NOMBRE_PUBLICO', num: a, publicos: ['Nuevo ' + a, 'Otro ' + a] }); continue; }
        if (x < 0.16) {
          // Deshacer hasta una de las últimas acciones (no deja el torneo antes del sorteo).
          const ops = D.opcionesDeshacer(t, almacen.instantaneas(), 4).filter((o) => o.torneo.fase !== 'inscripcion');
          if (ops.length) {
            assert.ok(almacen.guardarEnArchivo(t).ok);
            t = D.torneoDeshecho(t, ops[Math.floor(rng() * ops.length)], ++reloj);
            almacen.guardar(t);
            deshechos++;
          }
          continue;
        }
        const posibles = A.resultadosPosibles(t.mejorDe[p.cuadro + ':' + p.ronda]);
        hacer({ tipo: 'APUNTAR_RESULTADO', partida: p.id, ganadora: rng() < 0.5 ? a : b, juegos: posibles[Math.floor(rng() * posibles.length)] });
        if (rng() < 0.3) { // corregir alguna ya jugada (puede estar bloqueada)
          const hechas = t.partidas.filter((q) => q.resultado && !q.resultado.retirada);
          const q = hechas[Math.floor(rng() * hechas.length)];
          const qa = T.resolverHueco(t, q.a);
          const qb = T.resolverHueco(t, q.b);
          hacer({ tipo: 'APUNTAR_RESULTADO', partida: q.id, ganadora: q.resultado.ganadora === qa ? qb : qa,
            juegos: A.resultadosPosibles(t.mejorDe[q.cuadro + ':' + q.ronda])[0] }, true);
        }
      }
      assert.deepStrictEqual(t.partidas.filter((p) => !p.resultado).map((p) => p.id), [], donde + ': quedan partidas');
      assert.strictEqual(t.fase, 'terminado', donde);
    }
  }
  assert.ok(deshechos > 30, 'la simulación debe deshacer a menudo (' + deshechos + ')');
});
