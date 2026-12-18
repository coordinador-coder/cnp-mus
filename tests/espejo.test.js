const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/nucleo/torneo.js');
const V = require('../js/nucleo/publica.js');
const { crearEspejo } = require('../js/espejo.js');

const par = (i) => [
  { nombre: 'ana', apellidos: 'garcia ARRAIZA', numSocio: String(98765 + i * 2) },
  { nombre: 'luis', apellidos: 'ruiz ARRAIZA', numSocio: String(98765 + i * 2 + 1) },
];
function torneo(modo = 'real', n = 6) {
  let t = T.crearTorneo({ modo, ahora: 1000 });
  for (let i = 1; i <= n; i++) t = T.aplicar(t, { tipo: 'INSCRIBIR_PAREJA', miembros: par(i), t: 1000 + i }).torneo;
  return t;
}

// ---------- Librería falsa (sin red) ----------
function libFalsa(respuestas) {
  const filas = [];
  const tablas = [];
  let avisarAuth = null;
  const cliente = {
    auth: {
      onAuthStateChange(cb) { avisarAuth = cb; return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithPassword: async () => ({ data: { session: { access_token: 'x' } }, error: null }),
      signOut: async () => ({ error: null }),
    },
    from(tabla) {
      tablas.push(tabla);
      return {
        upsert(fila) {
          filas.push(fila);
          const r = respuestas.length ? respuestas.shift() : { error: null };
          const p = r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
          p.abortSignal = () => p;
          return p;
        },
      };
    },
  };
  return { lib: { createClient: () => cliente }, filas, tablas, entrarSesion: () => avisarAuth('SIGNED_IN', { access_token: 'x' }) };
}
const vaciar = () => new Promise((r) => setImmediate(r));
async function avanzar(t, ms) { t.mock.timers.tick(ms); for (let i = 0; i < 5; i++) await vaciar(); }
const MOCK = { apis: ['setTimeout', 'setInterval', 'Date'] };

test('espejo: sin librería queda «no-disponible» y publicar no rompe nada', () => {
  const e = crearEspejo();
  assert.strictEqual(e.iniciar({ url: 'u', clave: 'k', lib: null }), false);
  assert.strictEqual(e.estado(), 'no-disponible');
  assert.doesNotThrow(() => e.publicar(torneo()));
});

test('espejo: publica exactamente vistaPublica(torneo) en la fila «actual» de mus_espejo, sin números de socio', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([]);
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  assert.strictEqual(e.estado(), 'desconectado');
  const tor = torneo();
  e.publicar(tor);
  assert.strictEqual(f.filas.length, 0, 'sin sesión no se envía');
  f.entrarSesion();
  await avanzar(t, 1);
  assert.strictEqual(f.filas.length, 1, 'al entrar se publica enseguida');
  assert.strictEqual(e.estado(), 'conectado');
  assert.deepStrictEqual(f.tablas, ['mus_espejo']);
  const fila = f.filas[0];
  assert.strictEqual(fila.id, 'actual');
  assert.deepStrictEqual(fila.estado, V.vistaPublica(tor));
  assert.deepStrictEqual(Object.keys(fila).sort(), ['estado', 'id', 'latido']);
  assert.ok(!isNaN(Date.parse(fila.latido)));
  const json = JSON.stringify(fila);
  for (const m of tor.parejas.flatMap((p) => p.miembros)) assert.ok(!json.includes(m.numSocio), 'sale un número de socio');
  assert.ok(!json.includes('ARRAIZA'), 'sale un segundo apellido');
  e.parar();
});

test('espejo: agrupa cambios seguidos en un solo envío (300 ms)', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([]);
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  e.publicar(torneo('real', 4));
  f.entrarSesion();
  await avanzar(t, 1);
  assert.strictEqual(f.filas.length, 1);
  e.publicar(torneo('real', 5));
  e.publicar(torneo('real', 6));
  const ultimo = torneo('real', 7);
  e.publicar(ultimo);
  await avanzar(t, 299);
  assert.strictEqual(f.filas.length, 1);
  await avanzar(t, 2);
  assert.strictEqual(f.filas.length, 2);
  assert.deepStrictEqual(f.filas[1].estado, V.vistaPublica(ultimo));
  e.parar();
});

test('espejo: un fallo de red no lanza, queda «sin-conexion» y se reintenta cada 10 s', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([new Error('Failed to fetch'), { error: { code: '', message: 'TypeError: Failed to fetch' } }]);
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  assert.doesNotThrow(() => e.publicar(torneo()));
  f.entrarSesion();
  await avanzar(t, 1);
  assert.strictEqual(e.estado(), 'sin-conexion');
  await avanzar(t, 2000);
  assert.strictEqual(f.filas.length, 1, 'no reintenta antes de 10 s');
  await avanzar(t, 10000);
  assert.strictEqual(f.filas.length, 2);
  assert.strictEqual(e.estado(), 'sin-conexion');
  await avanzar(t, 10000);
  assert.strictEqual(f.filas.length, 3);
  assert.strictEqual(e.estado(), 'conectado');
  assert.ok(e.ultimoOk() > 0);
  e.parar();
});

test('espejo: el latido se reenvía a los 20 s aunque no haya cambios (con la vista actual)', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([]);
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  const tor = torneo();
  e.publicar(tor);
  f.entrarSesion();
  await avanzar(t, 1);
  assert.strictEqual(f.filas.length, 1);
  await avanzar(t, 18000);
  assert.strictEqual(f.filas.length, 1, 'sin cambios no hay envío antes del latido');
  await avanzar(t, 2500);
  assert.strictEqual(f.filas.length, 2, 'latido a los 20 s');
  assert.deepStrictEqual(f.filas[1].estado, V.vistaPublica(tor));
  assert.notStrictEqual(f.filas[1].latido, f.filas[0].latido, 'el latido se renueva');
  e.parar();
});

test('espejo: el ensayo no se publica salvo que el operador lo active', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([]);
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  const ens = torneo('ensayo');
  e.publicar(ens);
  f.entrarSesion();
  await avanzar(t, 1);
  assert.strictEqual(f.filas.length, 0, 'ensayo: no se envía');
  await avanzar(t, 60000);
  assert.strictEqual(f.filas.length, 0, 'ni siquiera el latido');
  e.permitirEnsayo(true);
  await avanzar(t, 2500);
  assert.strictEqual(f.filas.length, 1, 'activado: se publica');
  assert.strictEqual(f.filas[0].estado.modo, 'ensayo', 'los móviles verán ENSAYO');
  e.permitirEnsayo(false);
  e.publicar(torneo('ensayo', 7));
  await avanzar(t, 60000);
  assert.strictEqual(f.filas.length, 1, 'desactivado otra vez: se para');
  e.publicar(torneo('real'));
  await avanzar(t, 400);
  assert.strictEqual(f.filas.length, 2, 'al volver al real se publica');
  assert.strictEqual(f.filas[1].estado.modo, 'real');
  e.parar();
});

test('espejo: RLS (42501) → «sin-permiso» y deja de insistir', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([{ error: { code: '42501', message: 'new row violates row-level security policy for table "mus_espejo"' } }]);
  const e = crearEspejo();
  const vistos = [];
  e.alCambiarEstado((s) => vistos.push(s));
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  e.publicar(torneo());
  f.entrarSesion();
  await avanzar(t, 1);
  assert.strictEqual(e.estado(), 'sin-permiso');
  assert.match(e.ultimoError(), /permiso/i);
  e.publicar(torneo('real', 8));
  await avanzar(t, 60000);
  assert.strictEqual(f.filas.length, 1);
  assert.ok(vistos.includes('sin-permiso'));
  e.parar();
});

test('publicar no bloquea ni lanza aunque el torneo sea inválido', () => {
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: libFalsa([]).lib });
  assert.doesNotThrow(() => e.publicar(null));
  assert.doesNotThrow(() => e.publicar({}));
  e.parar();
});

test('el inicio de sesión no se cuelga: a los 15 s da un mensaje en español', async () => {
  const f = libFalsa([]);
  const cliente = f.lib.createClient();
  cliente.auth.signInWithPassword = () => new Promise(() => {});
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib, limiteEntrar: 30 });
  const r = await e.entrar('a@b.c', 'x');
  e.parar();
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /demasiado/);
});

test('espejo: tras publicar el ensayo con la casilla y volver al real, el real se envía enseguida (sin esperar al latido)', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([]);
  const e = crearEspejo();
  e.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  f.entrarSesion();
  const real = torneo('real');
  e.publicar(real);
  await avanzar(t, 1);
  assert.strictEqual(f.filas.length, 1);
  e.publicar(torneo('ensayo'));            // casilla apagada: se ignora
  e.permitirEnsayo(true);                  // casilla activada: sale el ensayo
  await avanzar(t, 400);
  assert.strictEqual(f.filas.length, 2);
  assert.strictEqual(f.filas[1].estado.modo, 'ensayo');
  e.publicar(real);                        // vuelta al real, misma vista que antes
  await avanzar(t, 400);
  assert.strictEqual(f.filas.length, 3, 'el real debe enviarse sin esperar al latido');
  assert.strictEqual(f.filas[2].estado.modo, 'real');
  e.parar();
});

test('espejo: una ventana bloqueada (detener) deja de publicar del todo, también el latido; la otra sigue', async (t) => {
  t.mock.timers.enable(MOCK);
  const f = libFalsa([]);
  const vieja = crearEspejo();
  const nueva = crearEspejo();
  vieja.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  nueva.iniciar({ url: 'u', clave: 'k', lib: f.lib });
  const antiguo = torneo('real', 4);
  const actual = torneo('real', 6);
  vieja.publicar(antiguo);
  nueva.publicar(actual);
  await vieja.entrar('a@b.c', 'x'); // cada ventana con su sesión
  await nueva.entrar('a@b.c', 'x');
  await avanzar(t, 1);
  assert.strictEqual(f.filas.length, 2);
  vieja.detener(); // la otra ventana ha guardado: esta se bloquea
  assert.strictEqual(vieja.estado(), 'detenido');
  const desde = f.filas.length;
  vieja.publicar(antiguo);
  vieja.permitirEnsayo(true);
  await vieja.entrar('a@b.c', 'x');
  for (let i = 0; i < 33; i++) await avanzar(t, 2000);
  const despues = f.filas.slice(desde);
  assert.ok(despues.length >= 2, 'la ventana buena sigue con su latido');
  for (const fila of despues) assert.deepStrictEqual(fila.estado, V.vistaPublica(actual), 'la ventana bloqueada ha publicado su torneo viejo');
  vieja.parar();
  nueva.parar();
});
