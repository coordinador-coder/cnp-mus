// Pestaña Cuadro: árbol del principal y de la consolación (solo lectura) y el «mejor de» de cada ronda.
(function () {
  'use strict';
  const C = window.MusControl;
  if (!C) return;
  const M = window.Mus;
  const { E, h, repintar } = C;
  let caja = null;

  function selector(cuadro, ronda, partidas) {
    const cerrada = partidas.some((p) => p.resultado);
    const s = h('select', { value: String(E.torneo.mejorDe[cuadro + ':' + ronda]), disabled: cerrada, 'data-clave': cuadro + ronda,
      title: cerrada ? 'Ya hay un resultado en esta ronda' : null }, [3, 5, 7].map((x) => h('option', { value: String(x), text: x })));
    s.addEventListener('change', () => {
      const n = Number(s.value);
      if (C.despachar({ tipo: 'CAMBIAR_MEJOR_DE', cuadro, ronda, n }).error) C.pintar();
      else C.avisar(M.NOMBRE_RONDA[ronda] + ': al mejor de ' + n, 'bien');
    });
    return h('label', null, 'Al mejor de ', s);
  }

  function linea(v, lado) {
    const num = v[lado];
    if (num == null) return h('div', { class: 'linea espera', text: lado === 'a' ? v.origenA : v.origenB });
    const r = v.resultado;
    const gana = !!r && r.ganadora === num;
    const tanteo = !r ? null : r.juegos ? r.juegos[gana ? 0 : 1] : gana ? null : 'ret.';
    return h('div', { class: 'linea' + (gana ? ' gana' : r ? ' pierde' : '') },
      h('b', { class: 'num', text: num }), h('span', { text: C.nombresDe(num) }),
      tanteo == null ? null : h('b', { class: 'num tanteo', text: tanteo }));
  }

  function cruce(v) {
    const jugando = !v.resultado && v.mesa != null;
    return h('div', { class: 'cruce' + (jugando ? ' jugando' : '') }, jugando ? h('small', { text: 'Mesa ' + v.mesa }) : null, linea(v, 'a'), linea(v, 'b'));
  }

  function dibujar(cuadro, titulo, vistas) {
    const columnas = M.arbol(E.torneo.partidas, cuadro);
    if (!columnas.length) return null;
    return h('section', { class: 'tarjeta' }, h('h2', { text: titulo }),
      h('div', { class: 'arbol', tabindex: '0', role: 'group', 'aria-label': titulo }, columnas.map((col) => h('div', { class: 'col-ronda' },
        h('div', { class: 'cab-ronda' }, h('h3', { text: M.NOMBRE_RONDA[col.ronda] }), selector(cuadro, col.ronda, col.grupos.flat())),
        h('div', { class: 'grupos' }, col.grupos.map((g) => h('div', { class: 'grupo' }, g.map((p) => cruce(vistas.get(p.id))))))))));
  }

  function pintar() {
    if (E.torneo.fase === 'inscripcion') {
      repintar(caja, [h('div', { class: 'tarjeta' }, h('h1', { text: 'Todavía no hay cuadro' }), h('p', { text: 'Aparecerá aquí cuando confirmes el sorteo.' }))]);
      return;
    }
    const vistas = new Map(M.vistaPublica(E.torneo).partidas.map((p) => [p.id, p]));
    const desplazados = [...caja.querySelectorAll('.arbol')].map((a) => a.scrollLeft);
    repintar(caja, [dibujar('principal', 'Cuadro principal', vistas), dibujar('consolacion', 'Consolación', vistas)]);
    caja.querySelectorAll('.arbol').forEach((a, i) => { a.scrollLeft = desplazados[i] || 0; });
  }

  C.pestana({ id: 'cuadro', titulo: 'Cuadro', crear(c) { caja = h('div', { class: 'columna' }); c.append(caja); }, pintar });
}());
