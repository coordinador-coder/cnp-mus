// Pantalla del bar: segunda ventana del portátil (en la tele por HDMI). Solo lectura.
// Recibe la vista pública por `canal` (postMessage) desde la pantalla de control; sin control, espera.
// Las funciones puras de arriba se exportan para Node (tests/bar.test.js).
(function () {
  'use strict';

  const ORDEN_RONDAS = ['previa', 'dieciseisavos', 'octavos', 'cuartos', 'semifinal', 'final'];
  const NOMBRE_RONDA = {
    previa: 'Previa', dieciseisavos: 'Dieciseisavos', octavos: 'Octavos',
    cuartos: 'Cuartos', semifinal: 'Semifinales', final: 'Final',
  };

  // Partidas en juego (con mesa, por número de mesa), esperando mesa, y parejas que descansan
  // (su partida siguiente aún no tiene rival).
  function repartir(v) {
    const pendientes = (v.partidas || []).filter((p) => !p.resultado);
    const ambas = pendientes.filter((p) => p.a != null && p.b != null);
    const enJuego = ambas.filter((p) => p.mesa != null).sort((x, y) => x.mesa - y.mesa);
    const esperandoMesa = ambas.filter((p) => p.mesa == null);
    const descansan = [];
    for (const p of pendientes) {
      if ((p.a == null) === (p.b == null)) continue;
      const num = p.a != null ? p.a : p.b;
      descansan.push({ num, espera: (p.a != null ? p.origenB : p.origenA) || null, cuadro: p.cuadro });
    }
    return { enJuego, esperandoMesa, descansan };
  }

  function nombres(v, num) {
    const p = (v.parejas || []).find((x) => x.num === num);
    return p && p.nombres && p.nombres.length ? p.nombres.join(' y ') : '';
  }

  function textoPareja(v, num) {
    const n = nombres(v, num);
    return 'Pareja ' + num + (n ? ' · ' + n : '');
  }

  function rondasDe(partidas, cuadro) {
    return ORDEN_RONDAS
      .map((ronda) => ({ ronda, partidas: partidas.filter((p) => p.cuadro === cuadro && p.ronda === ronda) }))
      .filter((r) => r.partidas.length);
  }

  if (typeof module !== 'undefined') {
    module.exports = { repartir, textoPareja, rondasDe, NOMBRE_RONDA };
    return;
  }

  // ------------------------------------------------------------------ navegador
  const M = window.Mus;
  const $ = (id) => document.getElementById(id);
  const PEDIR_CADA = 3000;
  const ALTERNAR_CADA = 15000;

  function h(tag, cls, texto) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (texto != null) e.textContent = texto;
    return e;
  }

  let vista = null;
  let cuadroVisible = 'principal';

  function hayControl() {
    return !!(window.opener && !window.opener.closed);
  }

  function pintar() {
    const v = hayControl() ? vista : null;
    $('marca-ensayo').hidden = !(v && v.modo === 'ensayo');
    if (!v) {
      $('espera').hidden = false;
      $('pantalla').hidden = true;
      $('espera-sub').textContent = 'Esperando a la pantalla de control…';
      return;
    }
    $('espera').hidden = true;
    $('pantalla').hidden = false;

    if (v.fase === 'inscripcion') {
      pintarInscripcion(v);
    } else {
      pintarJuego(v);
    }
    pintarCuadro(v);
    ajustar();
  }

  function pintarInscripcion(v) {
    $('tit-juego').textContent = 'INSCRIPCIÓN ABIERTA';
    $('pantalla').classList.remove('apretado');
    const caja = $('en-juego');
    caja.textContent = '';
    caja.className = 'en-juego aviso-grande';
    caja.append(h('div', 'gran-texto', v.parejas.length === 1 ? '1 pareja inscrita' : v.parejas.length + ' parejas inscritas'),
      h('div', 'gran-sub', 'El sorteo se hace al cerrar la inscripción.'));
    $('esperan').textContent = '';
    $('esperan').append(h('li', 'vacio', 'Todavía no hay cuadro.'));
  }

  function pintarJuego(v) {
    const r = repartir(v);
    const caja = $('en-juego');
    caja.textContent = '';
    $('tit-juego').textContent = 'EN JUEGO';

    const camp = v.campeones && v.campeones.principal;
    if (!r.enJuego.length) {
      $('pantalla').classList.remove('apretado');
      caja.className = 'en-juego aviso-grande';
      if (camp) {
        caja.append(h('div', 'gran-texto oro', '¡Campeones!'), h('div', 'gran-sub', textoPareja(v, camp.campeona)));
        if (camp.subcampeona != null) caja.append(h('div', 'gran-sub2', 'Subcampeones: ' + textoPareja(v, camp.subcampeona)));
        const cc = v.campeones.consolacion;
        if (cc) caja.append(h('div', 'gran-sub2', 'Consolación: ' + textoPareja(v, cc.campeona)));
      } else {
        caja.append(h('div', 'gran-texto', 'Ninguna partida en juego ahora mismo'));
      }
    } else {
      caja.className = 'en-juego' + (r.enJuego.length > 7 ? ' dos-columnas' : '');
      $('pantalla').classList.toggle('apretado', r.enJuego.length > 10);
      for (const p of r.enJuego) {
        const fila = h('div', 'partida' + (p.cuadro === 'consolacion' ? ' conso' : ''));
        const mesa = h('div', 'mesa');
        mesa.append(h('span', 'mesa-tit', 'MESA'), h('span', 'mesa-num num', String(p.mesa)));
        const quien = h('div', 'quien');
        quien.append(h('div', 'pareja', textoPareja(v, p.a)), h('div', 'pareja', textoPareja(v, p.b)));
        const info = h('div', 'info');
        info.append(h('span', null, (p.cuadro === 'consolacion' ? 'Consolación · ' : '') + NOMBRE_RONDA[p.ronda]),
          h('span', null, p.mejorDe ? 'al mejor de ' + p.mejorDe : ''));
        fila.append(mesa, quien, info);
        caja.append(fila);
      }
    }

    const lista = $('esperan');
    lista.textContent = '';
    for (const p of r.esperandoMesa) {
      const li = h('li', 'sin-mesa');
      li.append(h('b', null, 'Esperando mesa'), h('span', null, textoPareja(v, p.a)), h('span', null, textoPareja(v, p.b)));
      lista.append(li);
    }
    for (const d of r.descansan) {
      const li = h('li');
      li.append(h('b', null, textoPareja(v, d.num)));
      if (d.espera) li.append(h('span', null, 'Espera: ' + d.espera.charAt(0).toLowerCase() + d.espera.slice(1)));
      lista.append(li);
    }
    if (!lista.children.length) lista.append(h('li', 'vacio', 'Nadie esperando.'));
  }

  function textoMarcador(v, p, lado) {
    const num = lado === 'a' ? p.a : p.b;
    if (num == null) return '—';
    return String(num);
  }

  function pintarCuadro(v) {
    const hayConso = v.partidas.some((p) => p.cuadro === 'consolacion');
    if (!hayConso) cuadroVisible = 'principal';
    const zona = $('cuadro');
    zona.textContent = '';
    $('tit-cuadro').textContent = cuadroVisible === 'consolacion' ? 'CONSOLACIÓN' : 'CUADRO PRINCIPAL';
    $('cuadro-alterna').textContent = hayConso
      ? (cuadroVisible === 'consolacion' ? 'Luego: cuadro principal' : 'Luego: consolación') : '';
    const rondas = rondasDe(v.partidas, cuadroVisible);
    if (!rondas.length) {
      zona.append(h('div', 'vacio', v.fase === 'inscripcion' ? 'El cuadro aparecerá tras el sorteo.' : 'Sin partidas.'));
      return;
    }
    for (const r of rondas) {
      // Una ronda larga (la previa con 28 parejas tiene 12) va en dos subcolumnas para que quepa grande.
      const doble = r.partidas.length > 6;
      const col = h('div', 'ronda' + (doble ? ' doble' : ''));
      col.append(h('div', 'ronda-tit', NOMBRE_RONDA[r.ronda]));
      const cajas = h('div', 'ronda-partidas');
      if (doble) cajas.style.gridTemplateRows = 'repeat(' + Math.ceil(r.partidas.length / 2) + ', minmax(0, 1fr))';
      for (const p of r.partidas) {
        const res = p.resultado;
        const c = h('div', 'cruce' + (res ? ' hecho' : (p.mesa != null && p.a != null && p.b != null ? ' jugando' : '')));
        const a = h('span', 'cruce-p num' + (res && res.ganadora === p.a ? ' gana' : ''), textoMarcador(v, p, 'a'));
        const b = h('span', 'cruce-p num' + (res && res.ganadora === p.b ? ' gana' : ''), textoMarcador(v, p, 'b'));
        let medio;
        if (res) {
          medio = res.juegos ? (res.ganadora === p.a ? res.juegos[0] + '-' + res.juegos[1] : res.juegos[1] + '-' + res.juegos[0])
            : (res.retirada ? 'ret.' : '✓');
        } else {
          medio = p.mesa != null && p.a != null && p.b != null ? 'M' + p.mesa : '–';
        }
        c.append(a, h('span', 'cruce-m num', medio), b);
        cajas.append(c);
      }
      col.append(cajas);
      zona.append(col);
    }
  }

  // Si algo no cabe, se reduce la letra (la mesa nunca baja de 64 px: lo fija el CSS).
  // En «en juego» también se reduce un poco si algún nombre queda cortado con «…».
  const cortado = (el) => [...el.querySelectorAll('.pareja')].some((p) => p.scrollWidth > p.clientWidth + 1);
  function ajustar() {
    for (const id of ['en-juego', 'esperan', 'cuadro']) {
      const el = $(id);
      let escala = 1;
      el.style.setProperty('--escala', '1');
      const noCabe = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1 ||
        (id === 'en-juego' && escala > 0.8 && cortado(el));
      while (escala > 0.55 && noCabe()) {
        escala -= 0.05;
        el.style.setProperty('--escala', escala.toFixed(2));
      }
    }
  }

  M.alRecibir((m) => {
    if (m.tipo !== 'estado') return;
    vista = m.vista || null;
    pintar();
  });

  function pedir() {
    if (hayControl()) M.pedirEstado();
    else if (vista) { vista = null; }
    pintar();
  }

  setInterval(pedir, PEDIR_CADA);
  setInterval(() => {
    cuadroVisible = cuadroVisible === 'principal' ? 'consolacion' : 'principal';
    if (vista) { pintarCuadro(vista); ajustar(); }
  }, ALTERNAR_CADA);
  window.addEventListener('resize', () => { if (vista) ajustar(); });
  window.addEventListener('focus', pedir);

  // Pantalla completa con la tecla F o con el botón.
  function pantallaCompleta() {
    const d = document;
    if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
    else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(() => {});
  }
  $('btn-completa').addEventListener('click', pantallaCompleta);
  document.addEventListener('keydown', (e) => { if (e.key === 'f' || e.key === 'F') pantallaCompleta(); });

  // QR de la página del móvil: solo si config.js define URL_MOVIL.
  (function ponerQR() {
    const url = window.CNP_CONFIG && window.CNP_CONFIG.URL_MOVIL;
    const svg = url && typeof M.dibujarQR === 'function' ? M.dibujarQR(url, 'QR para seguir el campeonato en el móvil') : null;
    if (!svg) return;
    $('qr-img').append(svg);
    $('qr').hidden = false;
  }());

  pintar();
  pedir();
}());
