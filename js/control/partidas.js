// Pestaña Partidas: partidas en juego por mesa, apuntar y corregir resultados, y retirar parejas.
(function () {
  'use strict';
  const C = window.MusControl;
  if (!C) return;
  const M = window.Mus;
  const { E, $, h, boton, repintar } = C;
  let caja = null;

  const parejaEn = (p, lado) => M.resolverHueco(E.torneo, p[lado]);
  const mejorDe = (p) => E.torneo.mejorDe[p.cuadro + ':' + p.ronda];
  const ronda = (p) => M.NOMBRE_RONDA[p.ronda] + (p.cuadro === 'consolacion' ? ' · Consolación' : '');
  const partidaDe = (id) => E.torneo.partidas.find((p) => p.id === id);
  const nombrePartida = (id) => { const p = partidaDe(id); return M.legible(id) + (p.mesa != null ? ' (mesa ' + p.mesa + ')' : ''); };

  // ---------- Apuntar o corregir ----------
  let res = null; // { id, ganadora, juegos, error }

  function abrirResultado(id) {
    if (!C.puedeEscribir()) return;
    const r = partidaDe(id).resultado;
    res = { id, ganadora: r ? r.ganadora : null, juegos: r && r.juegos ? r.juegos.slice() : null, error: null };
    $('resultado-contenido').replaceChildren();
    pintarResultado();
    $('dlg-resultado').showModal();
  }

  function elegir(cambio) {
    Object.assign(res, cambio, { error: null });
    pintarResultado();
  }

  function pintarResultado() {
    const p = partidaDe(res.id);
    const nums = [parejaEn(p, 'a'), parejaEn(p, 'b')];
    const correccion = !!p.resultado;
    const posibles = M.resultadosPosibles(mejorDe(p));
    const marcador = res.juegos ? res.juegos.join('-') : '';
    const listo = res.ganadora != null && !!marcador;
    // En una corrección se prueba ya (sin guardar) para avisar de lo que cambia o de que está bloqueada.
    const efecto = correccion ? M.efectoCorreccion(E.torneo, p.id, res.ganadora, res.juegos || posibles[0]) : { error: null, cambian: [] };
    const error = res.error || efecto.error;
    const bloqueada = !!efecto.error;
    const igual = correccion && p.resultado.ganadora === res.ganadora && !!p.resultado.juegos && p.resultado.juegos.join('-') === marcador;

    repintar($('resultado-contenido'), [
      h('h2', { text: (correccion ? 'Corregir resultado' : '¿Quién ha ganado?') + (p.mesa != null ? ' · Mesa ' + p.mesa : '') }),
      h('p', { class: 'nota', text: ronda(p) + ' · al mejor de ' + mejorDe(p) + (correccion && p.resultado.retirada ? ' · se resolvió por retirada' : '') }),
      h('div', { class: 'elegir-pareja' }, nums.map((num) => h('button', {
        type: 'button', class: 'btn-pareja', 'aria-pressed': String(res.ganadora === num), 'data-clave': 'gana-' + num,
        disabled: bloqueada, onclick: () => elegir({ ganadora: num }),
      }, h('b', { text: 'Pareja ' + num }), h('span', { text: C.nombresDe(num) })))),
      h('p', { class: 'etiqueta', text: 'Juegos de la ganadora y de la perdedora' }),
      h('div', { class: 'elegir-juegos' }, posibles.map((j) => h('button', {
        type: 'button', class: 'btn-juegos num', text: j.join('-'), 'data-clave': 'juegos-' + j.join('-'),
        disabled: bloqueada, 'aria-pressed': String(marcador === j.join('-')), onclick: () => elegir({ juegos: j }),
      }))),
      error ? h('p', { class: 'nota-error', role: 'alert', text: M.legible(error) }) : null,
      !error && efecto.cambian.length ? h('p', { class: 'nota-aviso', role: 'status',
        text: 'Ojo: cambia quién juega ' + efecto.cambian.map(nombrePartida).join(' y ') + '. Avisa a esas parejas.' }) : null,
      h('div', { class: 'fila-botones' },
        correccion ? null : boton('Una pareja se retira', 'btn-sec peligro', () => { $('dlg-resultado').close(); abrirRetirar(nums); }, { 'data-clave': 'a-retirar' }),
        boton('Cancelar', 'btn-sec', () => $('dlg-resultado').close(), { 'data-clave': 'cancelar' }),
        boton(listo ? 'Guardar: gana Pareja ' + res.ganadora + ' por ' + marcador : 'Elige pareja y juegos', 'btn-grande verde', guardarResultado,
          { disabled: !listo || bloqueada || igual, 'data-clave': 'guardar' })),
    ]);
  }

  function guardarResultado() {
    const cambian = partidaDe(res.id).resultado ? M.efectoCorreccion(E.torneo, res.id, res.ganadora, res.juegos).cambian : [];
    const r = C.despachar({ tipo: 'APUNTAR_RESULTADO', partida: res.id, ganadora: res.ganadora, juegos: res.juegos }, true);
    if (r.error) { res.error = r.error; pintarResultado(); return; }
    $('dlg-resultado').close();
    anunciar(cambian.concat(r.aviso ? r.aviso.partidas : []), 'Resultado guardado');
  }

  // Dice a qué mesa va cada partida nueva (o cambiada por una corrección), para cantarla en voz alta.
  function anunciar(ids, siNada) {
    const ps = [...new Set(ids)].map(partidaDe).filter((p) => p.mesa != null && M.jugable(E.torneo, p));
    const texto = ps.map((p) => 'Mesa ' + p.mesa + ': Pareja ' + parejaEn(p, 'a') + ' – Pareja ' + parejaEn(p, 'b')).join(' · ');
    C.avisar(texto || siNada, 'bien', ps.length ? 8000 : 3000);
  }

  // ---------- Retirar ----------
  function abrirRetirar(soloEstas) {
    if (!C.puedeEscribir()) return;
    const activas = E.torneo.parejas.filter((p) => !p.retirada && (!soloEstas || soloEstas.includes(p.num)));
    const sel = h('select', null, h('option', { value: '', text: 'Elige la pareja…' }),
      activas.map((p) => h('option', { value: String(p.num), text: 'Pareja ' + p.num + ' · ' + C.nombresDe(p.num) })));
    const palabra = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false' });
    const error = h('p', { class: 'nota-error', role: 'alert', hidden: true });
    const retirar = () => {
      const r = C.despachar({ tipo: 'RETIRAR_PAREJA', num: Number(sel.value) }, true);
      if (r.error) { error.textContent = M.legible(r.error); error.hidden = false; return; }
      $('dlg-retirar').close();
      anunciar(r.aviso ? r.aviso.partidas : [], 'Pareja ' + sel.value + ' retirada');
    };
    const mantener = C.botonMantener('Mantén pulsado para retirar', retirar, { disabled: true });
    const ok = boton('Retirar', 'btn-sec peligro', retirar, { disabled: true });
    const revisar = () => {
      mantener.disabled = !sel.value;
      ok.disabled = !sel.value || palabra.value.trim().toUpperCase() !== 'RETIRAR';
    };
    sel.addEventListener('change', revisar);
    palabra.addEventListener('input', revisar);
    palabra.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) retirar(); } });
    $('retirar-contenido').replaceChildren(
      h('h2', { text: 'Retirar una pareja' }),
      h('p', { text: 'Su rival pasa la ronda sin jugar. Si te equivocas de pareja, se arregla con «Deshacer».' }),
      h('label', { class: 'campo' }, 'Pareja que se retira', sel),
      error, mantener,
      h('div', { class: 'fila-palabra' }, h('label', { class: 'campo' }, 'O escribe RETIRAR', palabra), ok),
      h('div', { class: 'fila-botones' }, boton('Cancelar', 'btn-sec', () => $('dlg-retirar').close())));
    $('dlg-retirar').showModal();
    sel.focus();
  }

  // ---------- Deshacer: volver a como estaba antes de un resultado, una retirada… ----------
  function abrirDeshacer() {
    if (!C.puedeEscribir()) return;
    const ops = C.opcionesDeshacer();
    const elegir = async (op) => {
      $('dlg-deshacer').close();
      const tambien = op.perdidas.length ? ' Se deshacen también: ' + op.perdidas.join(' · ') + '.' : '';
      const ok = await C.confirmar({
        titulo: 'Deshacer «' + op.etiqueta + '»', palabra: 'DESHACER', boton: 'Deshacer',
        texto: 'El torneo vuelve a como estaba a las ' + C.hora(op.t) + ', justo antes de «' + op.etiqueta + '».' + tambien
          + ' Lo de ahora queda guardado en el archivo del navegador: no se borra nada.',
      });
      if (!ok || !C.deshacerHasta(op)) return;
      if (E.torneo.fase !== 'inscripcion') C.ir('partidas');
      C.avisar('Deshecho: ' + op.etiqueta + '. Revisa las mesas en juego y avisa a quien haga falta.', 'bien', 8000);
    };
    $('deshacer-contenido').replaceChildren(
      h('h2', { text: 'Deshacer' }),
      h('p', { text: 'Elige hasta dónde volver. Se deshace esa acción y todo lo que vino después.' }),
      ops.length ? h('div', { class: 'lista-deshacer' }, ops.map((op, i) => h('button', {
        type: 'button', class: 'opcion', 'data-clave': 'deshacer-' + i, onclick: () => elegir(op) },
        h('b', { text: op.etiqueta }),
        h('span', { text: 'A las ' + C.hora(op.t) }),
        op.perdidas.length ? h('small', { class: 'perdidas', text: 'Se deshacen también: ' + op.perdidas.join(' · ') }) : null)))
        : h('p', { class: 'nota-aviso', text: 'No hay nada que se pueda deshacer en este torneo.' }),
      h('div', { class: 'fila-botones' }, boton('Cancelar', 'btn-sec', () => $('dlg-deshacer').close())));
    $('dlg-deshacer').showModal();
    const primero = $('deshacer-contenido').querySelector('.opcion');
    if (primero) primero.focus();
  }
  C.abrirDeshacer = abrirDeshacer;

  // ---------- Pintar (v = partida de la vista pública, con los huecos ya resueltos) ----------
  function rotuloLado(v, lado) {
    const num = v[lado];
    if (num == null) return h('span', { class: 'lado espera', text: lado === 'a' ? v.origenA : v.origenB });
    const gana = !!v.resultado && v.resultado.ganadora === num;
    return h('span', { class: 'lado' + (gana ? ' gana' : '') }, h('b', { text: 'Pareja ' + num }), h('span', { text: C.nombresDe(num) }));
  }

  function tarjeta(v) {
    return h('button', { type: 'button', class: 'partida' + (v.cuadro === 'consolacion' ? ' consolacion' : ''), 'data-clave': v.id, onclick: () => abrirResultado(v.id) },
      h('span', { class: 'mesa', text: v.mesa != null ? 'Mesa ' + v.mesa : 'Esperando mesa' }),
      h('span', { class: 'ronda', text: ronda(v) + ' · al mejor de ' + v.mejorDe }),
      rotuloLado(v, 'a'), rotuloLado(v, 'b'));
  }

  function marcadorDe(v) {
    const r = v.resultado;
    if (!r) return '–';
    if (!r.juegos) return 'retirada';
    return (r.ganadora === v.a ? r.juegos : [r.juegos[1], r.juegos[0]]).join(' - ');
  }

  function fila(v) {
    return h('li', null, h('span', { class: 'ronda', text: ronda(v) }), rotuloLado(v, 'a'),
      h('span', { class: 'marcador num', text: marcadorDe(v) }), rotuloLado(v, 'b'),
      v.resultado ? boton('Corregir', 'btn-sec', () => abrirResultado(v.id), { 'data-clave': 'corregir-' + v.id }) : null);
  }

  function palmares() {
    const c = M.campeones(E.torneo, 'principal');
    const k = M.campeones(E.torneo, 'consolacion');
    return [
      c ? h('div', { class: 'palmares' }, h('b', { text: 'Campeones: Pareja ' + c.campeona }), h('span', { text: C.nombresDe(c.campeona) }),
        h('small', { text: 'Subcampeones: Pareja ' + c.subcampeona + ' · ' + C.nombresDe(c.subcampeona) })) : null,
      k ? h('div', { class: 'palmares segundo' }, h('b', { text: 'Ganan la consolación: Pareja ' + k.campeona }), h('span', { text: C.nombresDe(k.campeona) })) : null,
    ];
  }

  function pintar() {
    if (E.torneo.fase === 'inscripcion') {
      repintar(caja, [h('div', { class: 'tarjeta' }, h('h1', { text: 'Todavía no hay partidas' }),
        h('p', { text: 'Aparecerán aquí cuando confirmes el sorteo.' }),
        boton('Ir al sorteo', 'btn-grande azul', () => C.ir('sorteo'), { 'data-clave': 'ir-sorteo' }))]);
      return;
    }
    const vistas = new Map(M.vistaPublica(E.torneo).partidas.map((p) => [p.id, p]));
    const g = M.gruposPartidas(E.torneo);
    const pintadas = (lista, como) => lista.map((p) => como(vistas.get(p.id)));
    const seccion = (titulo, lista, cuerpo) => (lista.length ? h('section', null, h('h2', { text: titulo + ' (' + lista.length + ')' }), cuerpo) : null);
    const acabado = g.conResultado.length === E.torneo.partidas.length;
    repintar(caja, palmares().concat([
      acabado ? h('div', { class: 'tarjeta', text: 'Se han jugado todas las partidas. Descarga el resumen en «Más» y borra la lista de socios en «Socios».' }) : null,
      h('div', { class: 'barra' }, h('h1', { text: g.enJuego.length ? 'En juego: toca la partida que acabe' : 'No hay partidas en juego' }),
        boton('Deshacer…', 'btn-sec', abrirDeshacer, { 'data-clave': 'deshacer' }),
        acabado ? null : boton('Retirar pareja', 'btn-sec peligro', () => abrirRetirar(null), { 'data-clave': 'retirar' })),
      g.enJuego.length ? h('div', { class: 'tarjetas' }, pintadas(g.enJuego, tarjeta)) : null,
      seccion('Esperando mesa', g.esperandoMesa, h('div', { class: 'tarjetas esperando' }, pintadas(g.esperandoMesa, tarjeta))),
      seccion('Con resultado', g.conResultado, h('ul', { class: 'filas' }, pintadas(g.conResultado, fila))),
      seccion('Próximas', g.porVenir, h('ul', { class: 'filas' }, pintadas(g.porVenir, fila))),
    ]));
  }

  C.pestana({ id: 'partidas', titulo: 'Partidas', crear(c) { caja = h('div', { class: 'columna' }); c.append(caja); }, pintar,
    cuenta: () => (E.torneo.fase === 'inscripcion' ? null : M.gruposPartidas(E.torneo).enJuego.length || null) });
}());
