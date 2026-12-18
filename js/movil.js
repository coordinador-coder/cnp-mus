// Página «Mi pareja» (la del QR): solo lectura. Lee la fila «actual» de mus_espejo en Supabase
// ({estado: Vista, latido}), se suscribe a Realtime y además consulta cada 15 s, como el bingo.
// Las funciones puras de arriba se exportan para Node (tests/movil.test.js); debeAvisar y
// estadoPareja están en js/nucleo/publica.js.
//
// Gancho de prueba: window.__musRecibir(fila) pinta una fila como si llegara de Supabase
// (por ejemplo {estado: vista, latido: new Date().toISOString()}). Solo cambia lo que se ve en
// ese móvil, no escribe nada ni manda nada: es inofensivo publicado.
(function () {
  'use strict';

  const SIN_LATIDO = 60000; // más de 60 s sin latido nuevo → datos viejos
  const NOMBRE_RONDA = {
    previa: 'previa', dieciseisavos: 'dieciseisavos', octavos: 'octavos',
    cuartos: 'cuartos', semifinal: 'semifinales', final: 'final',
  };
  const NOTA_CONSO = 'Eliminados del cuadro: jugáis la consolación';

  const contra = (r) => 'contra Pareja ' + r.num + (r.nombres && r.nombres.length ? ' (' + r.nombres.join(' y ') + ')' : '');
  const minuscula = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  // Textos de la tarjeta grande para un EstadoPareja (diseño 5.8).
  function textoTarjeta(e) {
    const t = { clase: '', titulo: '', grande: null, lineas: [], nota: null };
    if (!e) return Object.assign(t, { clase: 'nada', titulo: 'Pareja no encontrada', lineas: ['Elige otra vez tu número de pareja.'] });
    if (e.cuadro === 'consolacion' && (e.tipo === 'juega' || e.tipo === 'esperando-mesa' || e.tipo === 'descansa')) t.nota = NOTA_CONSO;
    const mejor = e.mejorDe ? 'al mejor de ' + e.mejorDe : null;
    switch (e.tipo) {
      case 'juega':
        return Object.assign(t, { clase: 'juega', titulo: 'OS TOCA', grande: 'MESA ' + e.mesa,
          lineas: [contra(e.rival), mejor].filter(Boolean) });
      case 'esperando-mesa':
        return Object.assign(t, { clase: 'juega', titulo: 'OS TOCA ENSEGUIDA', grande: 'Esperando mesa libre',
          lineas: [contra(e.rival), mejor].filter(Boolean) });
      case 'descansa':
        return Object.assign(t, { clase: 'descansa', titulo: 'Descansáis',
          lineas: e.espera ? ['Esperáis a la ' + minuscula(e.espera)] : [] });
      case 'eliminada':
        return Object.assign(t, { clase: 'eliminada', titulo: 'Eliminados',
          lineas: e.ronda ? ['Último partido: ' + (e.cuadro === 'consolacion' ? 'consolación' : 'cuadro principal') +
            ' · ' + (NOMBRE_RONDA[e.ronda] || e.ronda)] : [] });
      case 'campeona':
        return Object.assign(t, { clase: 'campeona', titulo: e.cuadro === 'consolacion' ? '¡Campeones de la consolación!' : '¡Campeones!' });
      case 'subcampeona':
        return Object.assign(t, { clase: 'campeona', titulo: e.cuadro === 'consolacion' ? '¡Subcampeones de la consolación!' : '¡Subcampeones!' });
      case 'sin-sorteo':
        return Object.assign(t, { clase: 'descansa', titulo: 'Inscritos', lineas: ['El sorteo aún no se ha hecho.'] });
      default:
        return Object.assign(t, { clase: 'nada', titulo: '…' });
    }
  }

  function datosFrescos(vivoDesde, ahora) {
    return vivoDesde > 0 && ahora - vivoDesde <= SIN_LATIDO;
  }

  function hora(ms) {
    const d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // La pareja elegida se guarda con el id del torneo: si el torneo cambia (de ensayo a real),
  // se olvida y hay que elegir otra vez.
  function textoGuardado(pareja, idTorneo) {
    return JSON.stringify({ torneo: idTorneo, pareja });
  }
  function parejaGuardada(texto, idTorneo) {
    let g;
    try { g = JSON.parse(texto); } catch (e) { return null; }
    if (!g || typeof g !== 'object' || g.torneo == null || g.torneo !== idTorneo) return null;
    return Number.isInteger(g.pareja) ? g.pareja : null;
  }

  if (typeof module !== 'undefined') {
    module.exports = { textoTarjeta, datosFrescos, hora, textoGuardado, parejaGuardada };
    return;
  }

  // ------------------------------------------------------------------ navegador
  const Mus = window.Mus;
  const $ = (id) => document.getElementById(id);
  const C = window.CNP_CONFIG || {};
  const lib = window.supabase;
  const sinConfig = !lib || typeof lib.createClient !== 'function' || !C.SUPABASE_URL || !C.SUPABASE_CLAVE;
  let consultar = () => {};
  const CONSULTA_CADA = 15000;
  const CLAVE = 'cnp-mus-mi-pareja';
  const ORDEN = ['previa', 'dieciseisavos', 'octavos', 'cuartos', 'semifinal', 'final'];
  const TITULO_RONDA = { previa: 'Previa', dieciseisavos: 'Dieciseisavos', octavos: 'Octavos', cuartos: 'Cuartos', semifinal: 'Semifinales', final: 'Final' };

  function h(tag, cls, texto) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function leerGuardado() {
    try { return localStorage.getItem(CLAVE); } catch (e) { return null; }
  }
  function guardarPareja(n) {
    try {
      if (n == null || !vista) localStorage.removeItem(CLAVE);
      else localStorage.setItem(CLAVE, textoGuardado(n, vista.id));
    } catch (e) { /* nada */ }
  }

  let vista = null;
  let latidoVisto = null;
  let vivoDesde = 0;     // hora LOCAL en que vimos cambiar el latido
  let idTorneo;          // id del torneo de la vista (se sabe al llegar la primera)
  let miPareja = null;
  let eligiendo = true;
  let antes = null;      // último EstadoPareja con el que se decidió el aviso
  let pestana = 'principal';
  let avisosActivos = false;
  let wakeLock = null;
  const sonido = new Audio('assets/aviso.wav');
  sonido.preload = 'auto';

  // ---------- Recibir datos ----------
  function recibir(fila) {
    if (!fila || !fila.estado) {
      vista = null;
      pintar();
      return;
    }
    if (fila.latido !== latidoVisto) {
      const t = Date.parse(fila.latido);
      // La primera vez se fía del reloj del servidor (sin pasar de «ahora»); luego, de cuándo cambia.
      vivoDesde = latidoVisto == null && Number.isFinite(t) ? Math.min(Date.now(), t) : Date.now();
      latidoVisto = fila.latido;
    }
    vista = fila.estado;
    if (vista.id !== idTorneo) {
      // Primera vista, o torneo nuevo: la pareja guardada solo vale si es de este torneo.
      idTorneo = vista.id;
      miPareja = parejaGuardada(leerGuardado(), idTorneo);
      if (miPareja == null) guardarPareja(null);
      eligiendo = miPareja == null;
      antes = null;
    }
    pintar();
    decidirAviso();
  }

  function decidirAviso() {
    if (!vista || miPareja == null || eligiendo) return;
    const ahora = Mus.estadoPareja(vista, miPareja);
    const frescos = datosFrescos(vivoDesde, Date.now());
    if (!frescos) return; // con datos viejos ni suena ni se da por visto
    if (Mus.debeAvisar(antes, ahora, frescos)) avisar();
    antes = ahora;
  }

  function avisar() {
    if (avisosActivos) {
      try { sonido.currentTime = 0; sonido.volume = 1; const p = sonido.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* nada */ }
    }
    if (navigator.vibrate) { try { navigator.vibrate([400, 200, 400]); } catch (e) { /* nada */ } }
    const tarjeta = $('tarjeta');
    tarjeta.classList.remove('parpadea');
    void tarjeta.offsetWidth;
    tarjeta.classList.add('parpadea');
    setTimeout(() => tarjeta.classList.remove('parpadea'), 5000);
  }

  // ---------- Pintar ----------
  function pintar() {
    comprobarConexion();
    if (!vista) {
      $('espera').hidden = false;
      $('elegir').hidden = true;
      $('mia').hidden = true;
      $('marca-ensayo').hidden = true;
      $('espera-texto').textContent = sinConfig ? 'Aún no está publicado.' : 'El campeonato aún no ha empezado. ¡Enseguida!';
      return;
    }
    $('espera').hidden = true;
    $('marca-ensayo').hidden = vista.modo !== 'ensayo';
    if (eligiendo || miPareja == null) pintarElegir();
    else pintarMia();
  }

  function pintarElegir() {
    $('elegir').hidden = false;
    $('mia').hidden = true;
    const rej = $('rejilla');
    rej.textContent = '';
    for (const p of vista.parejas) {
      const b = h('button', 'boton-pareja' + (p.num === miPareja ? ' actual' : ''));
      b.type = 'button';
      b.append(h('span', 'bp-num num', String(p.num)), h('span', 'bp-nombres', p.nombres.join(' y ')));
      b.addEventListener('click', () => elegir(p.num));
      rej.append(b);
    }
    if (!vista.parejas.length) rej.append(h('p', 'nota', 'Todavía no hay parejas inscritas.'));
  }

  function elegir(num) {
    miPareja = num;
    eligiendo = false;
    guardarPareja(num);
    // Lo que ya se ve al elegir no hace sonar el aviso.
    antes = vista ? Mus.estadoPareja(vista, num) : null;
    $('tarjeta').classList.remove('parpadea'); // el parpadeo era de la pareja anterior
    pintar();
    window.scrollTo(0, 0);
  }

  function pintarMia() {
    $('elegir').hidden = true;
    $('mia').hidden = false;
    const p = vista.parejas.find((x) => x.num === miPareja);
    $('mia-num').textContent = 'Pareja ' + miPareja;
    $('mia-nombres').textContent = p ? p.nombres.join(' y ') : '';
    $('btn-avisos').hidden = avisosActivos;
    $('avisos-ok').hidden = !avisosActivos;

    const t = textoTarjeta(Mus.estadoPareja(vista, miPareja));
    const tarjeta = $('tarjeta');
    const parpadeando = tarjeta.classList.contains('parpadea');
    tarjeta.className = 'tarjeta ' + t.clase + (parpadeando ? ' parpadea' : '');
    tarjeta.textContent = '';
    if (t.nota) tarjeta.append(h('div', 't-nota', t.nota));
    tarjeta.append(h('div', 't-titulo', t.titulo));
    if (t.grande) tarjeta.append(h('div', 't-grande num', t.grande));
    t.lineas.forEach((l) => tarjeta.append(h('div', 't-linea', l)));

    const hayConso = vista.partidas.some((x) => x.cuadro === 'consolacion');
    $('tab-consolacion').hidden = !hayConso;
    if (!hayConso) pestana = 'principal';
    $('tab-principal').setAttribute('aria-selected', String(pestana === 'principal'));
    $('tab-consolacion').setAttribute('aria-selected', String(pestana === 'consolacion'));
    pintarCuadro();
  }

  function nombreDe(num) {
    const p = vista.parejas.find((x) => x.num === num);
    return p ? p.nombres.join(' y ') : '';
  }

  function pintarCuadro() {
    const zona = $('cuadro');
    zona.textContent = '';
    const partidas = vista.partidas.filter((p) => p.cuadro === pestana);
    if (!partidas.length) {
      zona.append(h('p', 'nota', vista.fase === 'inscripcion' ? 'El cuadro aparecerá tras el sorteo.' : 'Sin partidas.'));
      return;
    }
    for (const ronda of ORDEN) {
      const lista = partidas.filter((p) => p.ronda === ronda);
      if (!lista.length) continue;
      const sec = h('section', 'ronda');
      const mejor = lista[0].mejorDe ? ' · al mejor de ' + lista[0].mejorDe : '';
      sec.append(h('h3', null, TITULO_RONDA[ronda] + mejor));
      for (const p of lista) {
        const mia = p.a === miPareja || p.b === miPareja;
        const c = h('div', 'cruce' + (mia ? ' mia' : ''));
        const lado = (num, origen) => {
          const res = p.resultado;
          const fila = h('div', 'lado' + (res && res.ganadora === num && num != null ? ' gana' : ''));
          if (num == null) {
            fila.append(h('span', 'l-num', '—'), h('span', 'l-nom pendiente', origen || 'Por decidir'));
          } else {
            fila.append(h('span', 'l-num num', String(num)), h('span', 'l-nom', nombreDe(num)));
          }
          return fila;
        };
        const res = p.resultado;
        let estado;
        if (res) {
          estado = res.juegos ? res.juegos[0] + '-' + res.juegos[1] : (res.retirada ? 'Retirada' : 'Hecho');
          if (res.juegos && res.ganadora !== p.a) estado = res.juegos[1] + '-' + res.juegos[0];
        } else if (p.a != null && p.b != null) {
          estado = p.mesa != null ? 'Mesa ' + p.mesa : 'Esperando mesa';
        } else estado = '';
        const cuerpo = h('div', 'c-cuerpo');
        cuerpo.append(lado(p.a, p.origenA), lado(p.b, p.origenB));
        c.append(cuerpo, h('div', 'c-estado num' + (res ? ' hecho' : ''), estado));
        sec.append(c);
      }
      zona.append(sec);
    }
  }

  function comprobarConexion() {
    const viejo = !!vista && !datosFrescos(vivoDesde, Date.now());
    $('sin-conexion').hidden = !viejo;
    if (viejo) $('sin-conexion').textContent = 'Sin conexión · datos de las ' + hora(vivoDesde || Date.now());
  }

  // ---------- Botones ----------
  $('btn-cambiar').addEventListener('click', () => { eligiendo = true; pintar(); });
  $('tab-principal').addEventListener('click', () => { pestana = 'principal'; pintar(); });
  $('tab-consolacion').addEventListener('click', () => { pestana = 'consolacion'; pintar(); });

  async function pedirPantalla() {
    if (!('wakeLock' in navigator) || document.hidden) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) { wakeLock = null; }
  }

  $('btn-avisos').addEventListener('click', () => {
    // El primer sonido tiene que salir de un toque: así el navegador deja sonar los siguientes.
    try { sonido.currentTime = 0; sonido.volume = 1; const p = sonido.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* nada */ }
    avisosActivos = true;
    pedirPantalla();
    pintar();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (avisosActivos && !wakeLock) pedirPantalla();
    consultar();
  });

  window.__musRecibir = (fila) => recibir(fila);

  // ---------- Conexión ----------
  setInterval(comprobarConexion, 5000);
  if (sinConfig) {
    pintar();
    return;
  }
  const cliente = lib.createClient(C.SUPABASE_URL, C.SUPABASE_CLAVE, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  let consultando = false;
  consultar = async function () {
    if (consultando) return;
    consultando = true;
    try {
      const { data, error } = await cliente.from('mus_espejo').select('estado, latido').eq('id', 'actual').maybeSingle();
      if (error) throw error;
      recibir(data);
    } catch (e) {
      if (!vista) $('espera-texto').textContent = 'Sin conexión a internet. Reintentando…';
      comprobarConexion();
    } finally {
      consultando = false;
    }
  };

  cliente.channel('espejo-mus-movil')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'mus_espejo', filter: 'id=eq.actual' }, (payload) => {
      if (payload && payload.new && payload.new.estado) recibir(payload.new);
    })
    .subscribe((estado) => { if (estado === 'SUBSCRIBED') consultar(); });

  pintar();
  consultar();
  setInterval(() => consultar(), CONSULTA_CADA);
  window.addEventListener('online', () => consultar());
}());
