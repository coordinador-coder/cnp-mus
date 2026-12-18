// Espejo en el móvil: el control (que manda y funciona sin internet) publica en Supabase la vista
// PÚBLICA y de solo lectura del torneo para que las parejas lo sigan en el móvil (QR).
// Reglas: nunca bloquea ni frena el torneo (todo es asíncrono y con try/catch) y lo único que se
// envía es vistaPublica(torneo) (js/nucleo/publica.js): sin números de socio ni segundos apellidos.
(function () {
  'use strict';

  const ESPERA_PUBLICAR = 300;   // ms: agrupa cambios seguidos en un solo envío
  const LATIDO_CADA = 20000;     // ms: «sigo vivo» aunque no haya cambios
  const REINTENTO_CADA = 10000;  // ms: si falla, se reintenta el último estado
  const LIMITE_ENVIO = 8000;     // ms: un envío colgado no puede dejar el espejo parado
  let limiteEntrar = 15000;      // ms: el inicio de sesión no puede quedarse colgado
  const TABLA = 'mus_espejo';

  const vistaDe = (t) => {
    const mod = typeof module !== 'undefined' ? require('./nucleo/publica.js') : window.Mus;
    return mod.vistaPublica(t);
  };

  // estado(): 'no-disponible' | 'desconectado' | 'conectando' | 'conectado' | 'sin-conexion' | 'sin-permiso'
  //           | 'detenido' (otra ventana de control manda: esta ya no publica nada, ni el latido)
  function crearEspejo() {
    let cliente = null;
    let estado = 'no-disponible';
    let haySesionAuth = false;
    let torneo = null;           // último torneo pedido
    let conEnsayo = false;       // ¿se publica también el modo ensayo?
    let ultimaVista = null;      // última vista serializada
    let cambio = true;           // hay algo sin publicar (o falló el último envío)
    let enVuelo = false;
    let ultimoOkT = 0;
    let ultimoErrorTxt = '';
    let ultimoIntento = 0;
    let temporizador = null;
    let reloj = null;
    let detenido = false;
    const oyentes = [];

    function poner(nuevo) {
      if (nuevo === estado) return;
      estado = nuevo;
      oyentes.forEach((fn) => { try { fn(estado); } catch (e) { /* nada */ } });
    }
    const avisarCambio = () => oyentes.forEach((fn) => { try { fn(estado); } catch (e) { /* nada */ } });

    // En ensayo no se publica nada (ni el latido) salvo que el operador lo permita.
    const bloqueado = () => detenido || !torneo || (torneo.modo === 'ensayo' && !conEnsayo);

    function clasificarError(error) {
      const code = String((error && error.code) || '');
      const msg = String((error && error.message) || '').toLowerCase();
      if (code === '42501' || msg.includes('row-level security') || msg.includes('permission denied')) return 'sin-permiso';
      if (code === 'PGRST301' || code === 'PGRST303' || msg.includes('jwt')) return 'desconectado';
      return 'sin-conexion';
    }
    const textoError = (tipo, error) => (tipo === 'sin-permiso' ? 'este usuario no tiene permiso para publicar'
      : tipo === 'desconectado' ? 'la sesión ha caducado: vuelve a entrar'
        : String((error && error.message) || 'sin conexión'));

    function enviarAhora() {
      if (!cliente || !haySesionAuth || enVuelo || bloqueado()) return;
      let fila;
      try {
        fila = { id: 'actual', estado: vistaDe(torneo), latido: new Date().toISOString() };
      } catch (e) {
        return;
      }
      ultimaVista = JSON.stringify(fila.estado); // lo que de verdad se envía (no lo último pedido)
      enVuelo = true;
      cambio = false;
      ultimoIntento = Date.now();
      let peticion;
      try {
        peticion = cliente.from(TABLA).upsert(fila);
        if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout && peticion.abortSignal) {
          peticion = peticion.abortSignal(AbortSignal.timeout(LIMITE_ENVIO));
        }
      } catch (e) {
        enVuelo = false; cambio = true; ultimoErrorTxt = 'sin conexión'; poner('sin-conexion');
        return;
      }
      Promise.resolve(peticion).then((r) => {
        if (r && r.error) {
          cambio = true;
          const tipo = clasificarError(r.error);
          ultimoErrorTxt = textoError(tipo, r.error);
          if (tipo === 'desconectado') haySesionAuth = false;
          poner(tipo);
        } else {
          ultimoOkT = Date.now();
          ultimoErrorTxt = '';
          if (estado === 'conectado') avisarCambio(); else poner('conectado');
        }
      }).catch(() => {
        cambio = true;
        ultimoErrorTxt = 'sin conexión';
        poner('sin-conexion');
      }).then(() => {
        enVuelo = false;
        if (cambio && estado === 'conectado') programar();
      });
    }

    function programar() {
      clearTimeout(temporizador);
      temporizador = setTimeout(enviarAhora, ESPERA_PUBLICAR);
    }

    function vigilar() {
      if (!haySesionAuth || enVuelo || bloqueado()) return;
      if (estado === 'sin-permiso') return; // no insistir: hace falta otro usuario
      const ahora = Date.now();
      if (ahora - ultimoIntento < REINTENTO_CADA - 500) return; // como mucho, un intento cada 10 s
      if (cambio || ahora - ultimoOkT >= LATIDO_CADA - 500) enviarAhora();
    }

    function alHaberSesion(s) {
      if (detenido) return;
      const antes = haySesionAuth;
      haySesionAuth = !!s;
      if (!haySesionAuth) { poner('desconectado'); return; }
      if (!antes) { poner('conectando'); cambio = true; enviarAhora(); }
    }

    // config: { url, clave, lib? }. Devuelve true si el cliente está disponible.
    function iniciar(config) {
      try {
        const lib = (config && config.lib) || (typeof window !== 'undefined' ? window.supabase : null);
        if (!config || !config.url || !config.clave || !lib || typeof lib.createClient !== 'function') {
          poner('no-disponible');
          return false;
        }
        if (config.limiteEntrar > 0) limiteEntrar = config.limiteEntrar;
        cliente = lib.createClient(config.url, config.clave, {
          auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cnp-mus-espejo-auth' },
        });
        poner('desconectado');
        cliente.auth.onAuthStateChange((evento, s) => {
          // Fuera del callback: la documentación pide no encadenar llamadas de Supabase dentro.
          setTimeout(() => alHaberSesion(s), 0);
        });
        if (!reloj) reloj = setInterval(vigilar, 2000);
        return true;
      } catch (e) {
        cliente = null;
        poner('no-disponible');
        return false;
      }
    }

    // Sin await en el torneo: solo apunta el último estado y programa el envío.
    function publicar(t) {
      try {
        torneo = t || null;
        if (bloqueado()) return;
        // Solo se publica si la vista pública ha cambiado (el latido de 20 s sigue aparte).
        const ser = JSON.stringify(vistaDe(torneo));
        if (ser === ultimaVista && !cambio) return;
        ultimaVista = ser;
        cambio = true;
        // Sin conexión no se insiste en cada cambio: ya lo reintenta vigilar() cada 10 s.
        if (haySesionAuth && estado !== 'sin-permiso' && estado !== 'sin-conexion') programar();
      } catch (e) { /* el espejo nunca rompe el torneo */ }
    }

    // «Publicar también el ensayo»: para probar con móviles de verdad. Por defecto, apagado.
    function permitirEnsayo(si) {
      conEnsayo = !!si;
      if (conEnsayo && !detenido) { cambio = true; if (haySesionAuth && estado !== 'sin-permiso') programar(); }
      avisarCambio();
    }

    // La contraseña la escribe el operador; no se guarda aquí (supabase-js guarda solo la sesión).
    async function entrar(email, contrasena) {
      if (!cliente) return { ok: false, error: 'El espejo no está disponible en este ordenador' };
      if (detenido) return { ok: false, error: 'Esta ventana ya no publica: usa la otra ventana de control' };
      try {
        let temporizadorEntrar;
        const tiempo = new Promise((resolve) => { temporizadorEntrar = setTimeout(() => resolve(null), limiteEntrar); });
        const r = await Promise.race([
          cliente.auth.signInWithPassword({ email: String(email || '').trim(), password: String(contrasena || '') }),
          tiempo,
        ]);
        clearTimeout(temporizadorEntrar);
        if (!r) return { ok: false, error: 'Tarda demasiado: comprueba la conexión a internet y vuelve a intentarlo' };
        if (r.error) {
          const m = String(r.error.message || '').toLowerCase();
          return { ok: false, error: m.includes('invalid') ? 'Correo o contraseña incorrectos' : 'No se ha podido entrar: ' + r.error.message };
        }
        haySesionAuth = false; // usuario nuevo: vuelve a publicar enseguida
        alHaberSesion(r.data && r.data.session);
        return { ok: true };
      } catch (e) {
        return { ok: false, error: 'Sin conexión a internet' };
      }
    }

    async function salir() {
      if (!cliente) return;
      try { await cliente.auth.signOut({ scope: 'local' }); } catch (e) { /* nada */ }
      alHaberSesion(null);
    }

    // Para siempre (hasta recargar la página): otra ventana de control ha tomado el mando y esta
    // no puede pisar en los móviles el torneo bueno con el suyo, que ya es viejo.
    function detener() {
      detenido = true;
      clearTimeout(temporizador);
      clearInterval(reloj);
      reloj = null;
      poner('detenido');
    }

    return {
      iniciar, publicar, entrar, salir, permitirEnsayo, detener,
      estado: () => estado,
      ultimoOk: () => ultimoOkT,
      ultimoError: () => ultimoErrorTxt,
      ensayoPermitido: () => conEnsayo,
      alCambiarEstado(fn) { oyentes.push(fn); },
      parar() { clearTimeout(temporizador); clearInterval(reloj); reloj = null; },
    };
  }

  const api = { crearEspejo };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, { espejo: crearEspejo() });
})();
