// Pantalla de control: lo común a todas las pestañas (estado, guardado, avisos, diálogos y arranque).
// Cada pestaña está en js/control/*.js y se apunta con MusControl.pestana({id, titulo, crear, pintar}).
(function () {
  'use strict';

  const M = window.Mus;
  const $ = (id) => document.getElementById(id);

  // ---------- Utilidades de DOM (siempre textContent: los nombres los escribe la gente) ----------
  function h(tag, props) {
    const e = document.createElement(tag);
    const p = props || {};
    Object.keys(p).forEach((k) => {
      const v = p[k];
      if (v == null || v === false || k === 'value') return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (let i = 2; i < arguments.length; i++) {
      [].concat(arguments[i]).forEach((c) => {
        if (c == null || c === false) return;
        e.append(c instanceof Node ? c : String(c));
      });
    }
    if (p.value != null) { // al final: un <select> necesita ya sus opciones
      if (tag === 'option') e.setAttribute('value', p.value); else e.value = p.value;
    }
    return e;
  }
  const boton = (texto, clase, fn, props) => h('button', Object.assign({ type: 'button', class: clase, text: texto, onclick: fn }, props));

  function errorFatal(msg) {
    console.error(msg);
    document.body.prepend(h('div', { class: 'banner-fatal', role: 'alert', text: msg }));
  }

  const NECESARIO = ['buscar', 'nombrePublico', 'sociosDeEnsayo', 'generarSorteo', 'crearTorneo', 'aplicar',
    'resultadosPosibles', 'vistaPublica', 'aCSV', 'leerRespaldo', 'gruposPartidas', 'crearAlmacen', 'conPrefijo',
    'crearAlmacenSocios', 'leerExcel', 'encontrarCabecera', 'abrirBar', 'enviarEstado', 'opcionesDeshacer', 'torneoDeshecho'];
  const falta = !M ? ['window.Mus'] : NECESARIO.filter((k) => typeof M[k] !== 'function');
  if (falta.length) {
    errorFatal('Error al cargar la aplicación (falta: ' + falta.join(', ') + '). No la uses así: avisa a Jon.');
    return;
  }

  // Cambia el contenido de `caja` sin perder el foco ni la selección: los elementos que pueden
  // tener el foco llevan data-clave.
  function repintar(caja, hijos) {
    const act = document.activeElement;
    const clave = act && caja.contains(act) ? act.dataset.clave : null;
    const sel = clave && act.tagName === 'INPUT' && act.type === 'text' ? [act.selectionStart, act.selectionEnd] : null;
    caja.replaceChildren(...hijos.filter(Boolean));
    if (!clave) return;
    const nuevo = [...caja.querySelectorAll('[data-clave]')].find((x) => x.dataset.clave === clave);
    if (!nuevo) return;
    nuevo.focus({ preventScroll: true });
    if (sel) nuevo.setSelectionRange(sel[0], sel[1]);
  }

  const pad = (n) => String(n).padStart(2, '0');
  const hora = (t) => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  // ---------- Estado ----------
  let local = null;
  try {
    local = window.localStorage;
    local.getItem('cnp-mus-prueba');
  } catch (e) {
    local = null;
  }

  // El modo va en sessionStorage: recargar conserva el ensayo, pero abrir la app de nuevo
  // siempre empieza en el torneo real.
  const CLAVE_MODO = 'cnp-mus-modo';
  function leerModo() {
    try { return sessionStorage.getItem(CLAVE_MODO) === 'ensayo' ? 'ensayo' : 'real'; } catch (e) { return 'real'; }
  }

  // Lo que comparten las pestañas. `socios` es null si no hay lista cargada.
  const E = { modo: 'real', torneo: null, socios: null, fechaSocios: null, bloqueada: false, guardado: { ok: !!local, t: null } };
  let almacen = null;
  let almacenSocios = null;
  const prefijoDe = (modo) => (modo === 'ensayo' ? M.PREFIJO_ENSAYO : '');
  const storageDe = (modo) => M.conPrefijo(local, prefijoDe(modo));
  const nuevoTorneo = () => M.crearTorneo({ modo: E.modo, ahora: Date.now() });

  function leerSocios() {
    const lista = almacenSocios ? almacenSocios.cargar() : null;
    E.socios = lista && lista.length ? lista : null;
    E.fechaSocios = E.socios ? almacenSocios.fecha() : null;
  }

  function cargarModo(modo) {
    E.modo = modo;
    try { sessionStorage.setItem(CLAVE_MODO, modo); } catch (e) { /* nada */ }
    almacen = local ? M.crearAlmacen(storageDe(modo)) : null;
    almacenSocios = local ? M.crearAlmacenSocios(storageDe(modo)) : null;
    E.torneo = (almacen && almacen.cargar()) || nuevoTorneo();
    E.guardado = { ok: !!local, t: null };
    leerSocios();
    if (modo === 'ensayo' && !E.socios) guardarSocios(M.sociosDeEnsayo(60));
  }

  // Deja la lista en uso aunque no se pueda guardar en el navegador. Devuelve {ok, error?}.
  function guardarSocios(lista) {
    E.socios = lista;
    E.fechaSocios = Date.now();
    return almacenSocios ? almacenSocios.guardar(lista) : { ok: false };
  }

  function borrarSocios() {
    if (almacenSocios) almacenSocios.borrar();
    // Desde el torneo real se vacía también la del ensayo, por si se probó allí con el Excel de verdad.
    if (local && E.modo === 'real') M.crearAlmacenSocios(storageDe('ensayo')).borrar();
    leerSocios();
    return !E.socios;
  }

  // ---------- Guardar, enviar y pintar ----------
  function guardar() {
    const r = almacen ? almacen.guardar(E.torneo) : { ok: false };
    E.guardado = { ok: r.ok, t: Date.now() };
  }
  // El espejo en Supabase (js/espejo.js) es opcional: si falta, el torneo funciona igual.
  const espejo = M.espejo || { iniciar() { return false; }, publicar() {}, detener() {}, estado: () => 'no-disponible', ultimoOk: () => 0,
    ultimoError: () => '', alCambiarEstado() {}, permitirEnsayo() {}, ensayoPermitido: () => false,
    entrar: async () => ({ ok: false, error: 'El espejo no está disponible en este ordenador' }), salir: async () => {} };
  // Una ventana bloqueada no envía nada: ni al bar ni a los móviles (pisaría el torneo bueno con uno viejo).
  const enviar = () => {
    if (E.bloqueada) return;
    M.enviarEstado(E.torneo);
    try { espejo.publicar(E.torneo); } catch (e) { /* el espejo nunca rompe el torneo */ }
  };

  // Otra ventana de control ha cambiado el torneo guardado: esta no escribe hasta recargarse.
  const ERROR_VENTANA = 'Hay otra ventana de control abierta: pulsa «Usar esta ventana»';
  function puedeEscribir() {
    if (E.bloqueada) avisar(ERROR_VENTANA, 'error');
    return !E.bloqueada;
  }

  // Aplica una acción del núcleo. Sin error: guardar → enviar al bar → pintar. Devuelve {torneo, error, aviso}.
  // silencioso: quien llama enseña el error en su sitio.
  function despachar(accion, silencioso) {
    const r = E.bloqueada ? { error: ERROR_VENTANA } : M.aplicar(E.torneo, Object.assign({ t: Date.now() }, accion));
    if (r.error) {
      if (!silencioso) avisar(M.legible(r.error), 'error');
      return r;
    }
    E.torneo = r.torneo;
    guardar();
    enviar();
    pintar();
    return r;
  }

  // Pone otro torneo (nuevo o restaurado) y archiva el actual. Si algo falla, se queda el que había.
  function sustituirTorneo(nuevo) {
    if (!puedeEscribir()) return false;
    const previo = E.torneo;
    const volver = (msg) => {
      E.torneo = previo;
      pintar();
      avisar(msg, 'error', 8000);
      return false;
    };
    try {
      // Si no se puede enseñar entero, mejor saberlo antes de guardar nada.
      E.torneo = nuevo;
      M.aCSV(nuevo);
      pintarCabecera();
      pestanas.forEach((p) => p.pintar());
    } catch (e) {
      console.warn(e);
      return volver('Ese torneo está dañado y no se puede abrir. Sigue el que había.');
    }
    if (almacen && previo.parejas.length) {
      const r = almacen.archivar(previo);
      if (!r.ok) return volver('No se ha podido archivar el torneo actual: no se ha cambiado nada.');
    }
    reiniciar();
    guardar();
    enviar();
    pintar();
    return true;
  }

  // ---------- Deshacer (sobre las instantáneas del almacén; la palabra DESHACER la pide la pestaña) ----------
  const opcionesDeshacer = () => (almacen ? M.opcionesDeshacer(E.torneo, almacen.instantaneas()) : []);

  // Guarda lo de ahora en el archivo (o, si no cabe, en un respaldo descargado) y vuelve a la opción.
  function deshacerHasta(opcion) {
    if (!puedeEscribir()) return false;
    const copia = almacen ? almacen.guardarEnArchivo(E.torneo) : { ok: false };
    if (!copia.ok && !descargarRespaldo()) {
      avisar('No se ha podido guardar una copia de lo de ahora: no se ha deshecho nada.', 'error', 8000);
      return false;
    }
    E.torneo = M.torneoDeshecho(E.torneo, opcion, Date.now());
    reiniciar();
    guardar();
    enviar();
    pintar();
    return true;
  }

  // Los diálogos modales están por encima de cualquier z-index: los avisos se meten dentro del abierto.
  function avisar(texto, tipo, ms) {
    const caja = $('avisos');
    const destino = document.querySelector('dialog[open]') || document.body;
    if (caja.parentNode !== destino) destino.append(caja);
    const a = h('div', { class: 'aviso ' + (tipo || ''), role: tipo === 'error' ? 'alert' : 'status', text: texto });
    caja.append(a);
    while (caja.children.length > 2) caja.firstChild.remove();
    setTimeout(() => a.remove(), ms || (tipo === 'error' ? 6000 : 3500));
  }

  // ---------- Pestañas ----------
  const pestanas = [];
  const alReiniciar = []; // olvidar lo que hay a medias al cambiar de torneo
  const reiniciar = () => alReiniciar.forEach((fn) => fn());
  let activa = null;

  function pestana(p) {
    p.caja = h('section', { class: 'pestana', id: 'pestana-' + p.id, 'aria-label': p.titulo, hidden: true });
    p.boton = boton('', 'btn-pestana', () => ir(p.id));
    pestanas.push(p);
  }
  function ir(id) {
    activa = pestanas.find((p) => p.id === id);
    pestanas.forEach((p) => {
      p.caja.hidden = p !== activa;
      if (p === activa) p.boton.setAttribute('aria-current', 'page'); else p.boton.removeAttribute('aria-current');
    });
    $('principal').scrollTop = 0;
    pintar();
    if (activa.alEntrar) activa.alEntrar();
  }
  function pestanaInicial() {
    if (E.torneo.fase !== 'inscripcion') return 'partidas';
    return E.socios || E.torneo.parejas.length ? 'inscripcion' : 'socios';
  }

  function textoFase(t) {
    const n = t.parejas.length;
    const parejas = n + (n === 1 ? ' pareja' : ' parejas');
    if (t.fase === 'inscripcion') return parejas + ' · ' + (t.propuesta ? 'sorteo sin confirmar' : 'inscripción abierta');
    const enJuego = M.gruposPartidas(t).enJuego.length;
    if (t.fase === 'terminado' && !enJuego) return parejas + ' · torneo terminado';
    return parejas + ' · ' + enJuego + (enJuego === 1 ? ' partida en juego' : ' partidas en juego');
  }

  // Pastilla de la cabecera: ¿llegan los datos a los móviles ahora mismo?
  function pintarMoviles() {
    const b = $('estado-moviles');
    if (!b) return;
    const e = espejo.estado();
    const publicando = e === 'conectado' && (E.modo !== 'ensayo' || espejo.ensayoPermitido());
    b.textContent = publicando ? 'Móviles: publicando' : e === 'detenido' ? 'Móviles: los publica la otra ventana' : 'Móviles: sin publicar';
    b.className = 'estado-moviles' + (publicando ? ' activo' : e === 'sin-conexion' || e === 'sin-permiso' || e === 'detenido' ? ' mal' : '');
  }

  let origenVisto = false; // «Entendido» lo oculta hasta recargar
  function pintarCabecera() {
    const ensayo = E.modo === 'ensayo';
    document.body.classList.toggle('ensayo', ensayo);
    $('franja-ensayo').hidden = !ensayo;
    $('info-torneo').textContent = textoFase(E.torneo);
    $('aviso-otra-ventana').hidden = !E.bloqueada;
    // Torneo real vacío: desde dónde está abierta la app (internet y archivo guardan cada uno lo suyo).
    $('aviso-origen').hidden = origenVisto || ensayo || E.torneo.parejas.length > 0 || E.torneo.registro.length > 0;

    const { ok, t } = E.guardado;
    $('estado-guardado').textContent = !ok ? 'SIN GUARDAR' : t ? 'Guardado ' + hora(t) : 'Se guarda solo';
    $('estado-guardado').className = 'estado-guardado ' + (ok ? 'ok' : 'mal');
    $('aviso-guardado').hidden = ok;
    $('aviso-guardado-texto').textContent = local
      ? 'No se ha podido guardar en el navegador. Lo que ves sigue aquí: descarga un respaldo ahora y no cierres esta ventana.'
      : 'Este navegador no deja guardar. Puedes seguir, pero descarga un respaldo a menudo y no cierres esta ventana.';
    pintarMoviles();
    const conBar = M.hayBar();
    $('btn-bar').textContent = conBar ? 'Pantalla del bar abierta' : 'Abrir pantalla del bar';
    $('btn-bar').classList.toggle('conectado', conBar);

    pestanas.forEach((p) => {
      const cuenta = p.cuenta ? p.cuenta() : null;
      p.boton.replaceChildren(p.titulo, ...(cuenta == null ? [] : [h('span', { class: 'cuenta num', text: cuenta })]));
    });
  }

  function pintar() {
    try {
      pintarCabecera();
      if (activa) activa.pintar();
    } catch (e) {
      console.error(e);
      if (!document.querySelector('.banner-fatal')) {
        errorFatal('Algo ha fallado al mostrar el torneo. Los datos siguen guardados: descarga un respaldo en «Más» y recarga la página.');
      }
    }
  }

  // ---------- Descargas ----------
  function descargar(nombre, contenido, tipo) {
    try {
      const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
      const a = h('a', { href: url, download: nombre });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return true;
    } catch (e) {
      avisar('No se ha podido descargar el archivo', 'error');
      return false;
    }
  }
  const nombreArchivo = () => prefijoDe(E.modo) + M.nombreRespaldo(E.torneo, Date.now());
  const descargarRespaldo = () => descargar(nombreArchivo(), JSON.stringify(E.torneo, null, 2), 'application/json');
  const descargarCSV = () => descargar(nombreArchivo().replace(/\.json$/, '-resumen.csv'), M.aCSV(E.torneo), 'text/csv;charset=utf-8');

  // ---------- Confirmación: con `palabra` hay que escribirla; sin ella, basta el botón ----------
  const hayDialogo = () => !!document.querySelector('dialog[open]');
  let resolver = null;
  function confirmar({ titulo, texto, palabra, boton: textoBoton }) {
    const inp = $('palabra-input');
    $('palabra-titulo').textContent = titulo;
    $('palabra-texto').textContent = texto;
    $('palabra-campo').hidden = !palabra;
    $('palabra-objetivo').textContent = palabra || '';
    inp.value = '';
    inp.dataset.palabra = palabra || '';
    $('palabra-ok').textContent = textoBoton;
    $('palabra-ok').disabled = !!palabra;
    if (resolver) terminar(false);
    $('dlg-palabra').showModal();
    (palabra ? inp : $('palabra-cancelar')).focus();
    return new Promise((res) => { resolver = res; });
  }
  const escrita = () => $('palabra-input').value.trim().toUpperCase() === $('palabra-input').dataset.palabra;
  function terminar(valor) {
    const res = resolver;
    resolver = null;
    if ($('dlg-palabra').open) $('dlg-palabra').close();
    if (res) res(valor);
  }
  $('palabra-input').addEventListener('input', () => { $('palabra-ok').disabled = !escrita(); });
  $('palabra-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (escrita()) terminar(true); }
  });
  $('palabra-ok').addEventListener('click', () => { if (escrita()) terminar(true); });
  $('palabra-cancelar').addEventListener('click', () => terminar(false));
  $('dlg-palabra').addEventListener('close', () => { if (!$('dlg-palabra').open && resolver) terminar(false); });

  // Al cerrarse un diálogo, los avisos vuelven a la página y la pestaña recupera su foco.
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', () => {
    if (hayDialogo()) return;
    if ($('avisos').parentNode !== document.body) document.body.append($('avisos'));
    if (activa && activa.alEntrar) activa.alEntrar();
  }));

  // Botón que solo actúa tras mantenerlo pulsado 1,5 s (ratón, dedo, o Espacio/Intro).
  const MS_MANTENER = 1500; // igual que la animación .btn-mantener de control.css
  function botonMantener(texto, fn, props) {
    const b = h('button', Object.assign({ type: 'button', class: 'btn-mantener' }, props),
      h('span', { class: 'relleno', 'aria-hidden': 'true' }), h('span', { class: 'rotulo', text: texto }));
    let reloj = null;
    const parar = () => { clearTimeout(reloj); reloj = null; b.classList.remove('pulsado'); };
    const empezar = () => {
      if (b.disabled || reloj) return;
      b.classList.add('pulsado');
      reloj = setTimeout(() => { parar(); fn(); }, MS_MANTENER);
    };
    b.addEventListener('pointerdown', (e) => { if (e.button === 0) empezar(); });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur', 'keyup'].forEach((ev) => b.addEventListener(ev, parar));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) empezar();
    });
    return b;
  }

  // ---------- Modo ensayo y pantalla del bar ----------
  function cambiarModo(modo) {
    if (!puedeEscribir()) return;
    if (!E.guardado.ok && E.torneo.parejas.length) {
      avisar('Este torneo no está guardado y se perdería: descarga un respaldo y arregla antes el guardado.', 'error', 8000);
      return;
    }
    cargarModo(modo);
    reiniciar();
    enviar();
    ir(pestanaInicial());
    avisar(modo === 'ensayo' ? 'Modo ensayo: puedes probar todo sin miedo' : 'Has vuelto al torneo real', 'bien');
  }

  function abrirBar() {
    if (!M.abrirBar()) {
      avisar('El navegador ha bloqueado la ventana: permite las ventanas emergentes para esta página', 'error', 7000);
      return;
    }
    setTimeout(() => { enviar(); pintarCabecera(); }, 400);
  }

  // ---------- Lo que usan las pestañas ----------
  const nombresDe = (num) => {
    const p = E.torneo.parejas.find((x) => x.num === num);
    return p ? p.miembros.map((m) => m.publico).join(' y ') : '';
  };
  window.MusControl = {
    E, $, h, boton, repintar, hora, nombresDe, pintar, avisar, confirmar, hayDialogo, botonMantener,
    pestana, alReiniciar: (fn) => alReiniciar.push(fn), ir, pestanaActiva: () => activa && activa.id,
    despachar, puedeEscribir, sustituirTorneo, nuevoTorneo, cambiarModo, abrirBar, opcionesDeshacer, deshacerHasta,
    guardarSocios, borrarSocios, descargarRespaldo, descargarCSV, espejo,
  };

  // ---------- Arranque (cuando ya se han cargado todas las pestañas) ----------
  document.addEventListener('DOMContentLoaded', () => {
    cargarModo(leerModo());
    pestanas.forEach((p) => {
      $('pestanas').append(p.boton);
      $('principal').append(p.caja);
      p.crear(p.caja);
    });

    $('btn-bar').addEventListener('click', abrirBar);
    $('estado-moviles').addEventListener('click', () => ir('mas'));
    const CONFIG = window.CNP_CONFIG || {};
    try { espejo.permitirEnsayo(sessionStorage.getItem('cnp-mus-publicar-ensayo') === '1'); } catch (e) { /* nada */ }
    espejo.alCambiarEstado(() => { pintarCabecera(); if (activa && activa.id === 'mas') activa.pintar(); });
    espejo.iniciar({ url: CONFIG.SUPABASE_URL, clave: CONFIG.SUPABASE_CLAVE });
    $('btn-salir-ensayo').addEventListener('click', () => cambiarModo('real'));
    $('btn-usar-ventana').addEventListener('click', () => location.reload());
    $('btn-respaldo-banner').addEventListener('click', descargarRespaldo);
    $('aviso-origen-texto').textContent = M.avisoArranqueVacio(location.protocol);
    $('btn-cerrar-origen').addEventListener('click', () => { origenVisto = true; pintarCabecera(); });

    // Otra ventana de control ha guardado: esta se bloquea, deja de publicar y enseña lo guardado
    // (así nunca se queda con un torneo viejo a la vista).
    window.addEventListener('storage', (ev) => {
      if (!M.esCambioAjeno(ev, local, prefijoDe(E.modo))) return;
      if (!E.bloqueada) {
        E.bloqueada = true;
        try { espejo.detener(); } catch (e) { /* el espejo nunca rompe el torneo */ }
      }
      const guardado = almacen ? almacen.cargar() : null;
      if (guardado) E.torneo = guardado;
      pintar();
    });
    M.alRecibir((m) => {
      if (m.tipo !== 'pedir-estado' || E.bloqueada) return;
      enviar();
      if (!$('btn-bar').classList.contains('conectado')) pintarCabecera();
    });
    // Solo la cabecera (¿sigue abierta la pantalla del bar?): repintar la pestaña podría comerse el clic que trae el foco.
    window.addEventListener('focus', pintarCabecera);
    window.addEventListener('beforeunload', (e) => {
      if (!E.guardado.ok && !E.bloqueada && E.torneo.parejas.length) e.preventDefault();
    });
    window.addEventListener('cnp-version-nueva', () => {
      avisar('Hay una versión nueva. Recarga la página cuando no haya prisa.', 'atencion', 15000);
    });

    ir(pestanaInicial());
    enviar();
    if (E.modo === 'real' && !E.torneo.parejas.length && local) {
      const ensayo = M.crearAlmacen(storageDe('ensayo')).cargar();
      if (ensayo && ensayo.parejas.length) avisar('Estás en el torneo real. El ensayo sigue guardado: entra desde «Más».', 'atencion', 8000);
    }
  });
}());
