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

  // Subcolumnas de una ronda en el cuadro compacto: 5 partidas por subcolumna como máximo,
  // para que la letra no baje de 20 px.
  function subcolumnas(n) {
    return Math.max(1, Math.ceil(n / 5));
  }

  // Si el cuadro entero no cabe, lo que se prueba después (en este orden): desde la primera
  // ronda sin terminar hasta el final, y luego solo esa ronda y la siguiente.
  function candidatosRondas(rondas) {
    const out = [rondas];
    const terminada = (r) => r.partidas.every((p) => p.resultado);
    let i = rondas.findIndex((r) => !terminada(r));
    if (i < 0) i = rondas.length - 1;
    const anadir = (l) => { if (l.length && l.length < out[out.length - 1].length) out.push(l); };
    anadir(rondas.slice(i));
    anadir(rondas.slice(i, i + 2));
    return out;
  }

  if (typeof module !== 'undefined') {
    module.exports = { repartir, textoPareja, rondasDe, subcolumnas, candidatosRondas, NOMBRE_RONDA };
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

  let vista = null;          // la última que llegó: nunca se borra (si se cierra el control, se queda)
  let ultimaVez = 0;         // cuándo llegó
  let cuadroVisible = 'principal';
  let paginaEsperan = 0;

  const hora = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const desborda = (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;

  function pintar() {
    const v = vista;
    $('marca-ensayo').hidden = !(v && v.modo === 'ensayo');
    // «Esperando…» solo antes de recibir nada; después se queda lo último con un aviso.
    $('sin-control').hidden = !v || M.hayControl();
    if (v) $('sin-control').textContent = 'Sin conexión con el control · ' + hora(ultimaVez);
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
    ajustar();
    pintarCuadro(v);
  }

  function pintarInscripcion(v) {
    $('tit-juego').textContent = 'INSCRIPCIÓN ABIERTA';
    $('pantalla').classList.remove('apretado');
    const caja = $('en-juego');
    caja.textContent = '';
    caja.className = 'en-juego aviso-grande';
    caja.append(h('div', 'gran-texto', v.parejas.length === 1 ? '1 pareja inscrita' : v.parejas.length + ' parejas inscritas'),
      h('div', 'gran-sub', 'El sorteo se hace al cerrar la inscripción.'));
    pintarEsperan([], 'Todavía no hay cuadro.');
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
        const conso = p.cuadro === 'consolacion';
        const fila = h('div', 'partida' + (conso ? ' conso' : ''));
        const mesa = h('div', 'mesa');
        mesa.append(h('span', 'mesa-tit', 'MESA'), h('span', 'mesa-num num', String(p.mesa)));
        const quien = h('div', 'quien');
        quien.append(h('div', 'pareja', textoPareja(v, p.a)), h('div', 'pareja', textoPareja(v, p.b)));
        const info = h('div', 'info');
        info.append(h('span', null, (conso ? 'Consolación · ' : '') + NOMBRE_RONDA[p.ronda]),
          h('span', null, p.mejorDe ? 'al mejor de ' + p.mejorDe : ''));
        fila.append(mesa, quien, info);
        if (conso) fila.append(h('span', 'tag-cons', 'CONS.'));
        caja.append(fila);
      }
    }

    const items = [];
    for (const p of r.esperandoMesa) items.push({ clase: 'sin-mesa', titulo: 'Esperando mesa', lineas: [textoPareja(v, p.a), textoPareja(v, p.b)] });
    for (const d of r.descansan) {
      items.push({ clase: '', titulo: textoPareja(v, d.num),
        lineas: d.espera ? ['Espera: ' + d.espera.charAt(0).toLowerCase() + d.espera.slice(1)] : [] });
    }
    pintarEsperan(items, 'Nadie esperando.');
  }

  // ESPERAN, con letra fija (legible a 5 m). Si no caben todos, se enseñan por páginas que
  // van rotando, con una línea «y k más · 1/3».
  function pintarEsperan(items, vacio) {
    const lista = $('esperan');
    lista.textContent = '';
    if (!items.length) { lista.append(h('li', 'vacio', vacio)); return; }
    const nodos = items.map((it) => {
      const li = h('li', it.clase || null);
      li.append(h('b', null, it.titulo));
      it.lineas.forEach((l) => li.append(h('span', null, l)));
      return li;
    });
    nodos.forEach((n) => lista.append(n));
    if (!desborda(lista)) return;
    // ¿Cuántos caben dejando sitio a la línea de «y k más»?
    lista.textContent = '';
    const pie = h('li', 'mas', 'y ' + items.length + ' más · 9/9');
    lista.append(pie);
    let cabe = 0;
    for (const n of nodos) {
      lista.insertBefore(n, pie);
      if (desborda(lista)) { n.remove(); break; }
      cabe++;
    }
    cabe = Math.max(1, cabe);
    const paginas = Math.ceil(items.length / cabe);
    const p = paginaEsperan % paginas;
    const trozo = nodos.slice(p * cabe, p * cabe + cabe);
    lista.textContent = '';
    trozo.forEach((n) => lista.append(n));
    pie.textContent = 'y ' + (items.length - trozo.length) + ' más · ' + (p + 1) + '/' + paginas;
    lista.append(pie);
  }

  function textoMarcador(v, p, lado) {
    const num = lado === 'a' ? p.a : p.b;
    if (num == null) return '—';
    return String(num);
  }

  function dibujarRondas(zona, v, rondas) {
    zona.textContent = '';
    for (const r of rondas) {
      // Una ronda larga (la previa con 28 parejas tiene 12) va en subcolumnas de 5 como máximo.
      const cols = subcolumnas(r.partidas.length);
      const col = h('div', 'ronda');
      col.style.flexGrow = String(cols);
      col.append(h('div', 'ronda-tit', NOMBRE_RONDA[r.ronda]));
      const cajas = h('div', 'ronda-partidas');
      if (cols > 1) {
        cajas.classList.add('varias');
        cajas.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
        cajas.style.gridTemplateRows = 'repeat(' + Math.ceil(r.partidas.length / cols) + ', auto)';
      }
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

  // Cuadro compacto con letra de 20 px como mínimo: si no cabe entero, se enseñan solo las
  // rondas que quedan por jugar (y, si aún no cabe, la ronda en juego y la siguiente).
  function pintarCuadro(v) {
    const hayConso = v.partidas.some((p) => p.cuadro === 'consolacion');
    if (!hayConso) cuadroVisible = 'principal';
    const zona = $('cuadro');
    zona.textContent = '';
    $('tit-cuadro').textContent = cuadroVisible === 'consolacion' ? 'CONSOLACIÓN' : 'CUADRO PRINCIPAL';
    const luego = hayConso ? (cuadroVisible === 'consolacion' ? 'Luego: cuadro principal' : 'Luego: consolación') : '';
    $('cuadro-alterna').textContent = luego;
    const rondas = rondasDe(v.partidas, cuadroVisible);
    if (!rondas.length) {
      zona.append(h('div', 'vacio', v.fase === 'inscripcion' ? 'El cuadro aparecerá tras el sorteo.' : 'Sin partidas.'));
      return;
    }
    const candidatos = candidatosRondas(rondas);
    for (let i = 0; i < candidatos.length; i++) {
      dibujarRondas(zona, v, candidatos[i]);
      if (!desborda(zona)) {
        if (i > 0) $('cuadro-alterna').textContent = 'Rondas en juego' + (luego ? ' · ' + luego : '');
        break;
      }
    }
  }

  // EN JUEGO: si algo no cabe, se reduce la letra (la mesa nunca baja de 64 px ni los nombres
  // de 20 px: lo fija el CSS). También se reduce un poco si algún nombre queda cortado con «…».
  const cortado = (el) => [...el.querySelectorAll('.pareja')].some((p) => p.scrollWidth > p.clientWidth + 1);
  function ajustar() {
    const el = $('en-juego');
    let escala = 1;
    el.style.setProperty('--escala', '1');
    const noCabe = () => desborda(el) || (escala > 0.8 && cortado(el));
    while (escala > 0.55 && noCabe()) {
      escala -= 0.05;
      el.style.setProperty('--escala', escala.toFixed(2));
    }
  }

  M.alRecibir((m) => {
    if (m.tipo !== 'estado' || !m.vista) return;
    vista = m.vista;
    ultimaVez = Date.now();
    pintar();
  });

  // Se pide siempre: sin control conocido, la petición va por el BroadcastChannel y la oye
  // un control nuevo abierto en otra pestaña.
  function pedir() {
    M.pedirEstado();
    pintar();
  }

  setInterval(pedir, PEDIR_CADA);
  setInterval(() => {
    cuadroVisible = cuadroVisible === 'principal' ? 'consolacion' : 'principal';
    if (vista) pintarCuadro(vista);
  }, ALTERNAR_CADA);
  setInterval(() => { paginaEsperan++; if (vista) pintar(); }, 8000);
  window.addEventListener('resize', () => { if (vista) pintar(); });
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
