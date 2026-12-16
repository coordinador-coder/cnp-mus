// Pestaña Sorteo: proponer, revisar, repetir y confirmar (escribiendo SORTEO).
(function () {
  'use strict';
  const C = window.MusControl;
  if (!C) return;
  const M = window.Mus;
  const { E, h, boton, repintar } = C;
  let caja = null;

  const rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

  function sortear() {
    if (!C.despachar({ tipo: 'PROPONER_SORTEO', rng }).error) C.$('principal').scrollTop = 0;
  }

  async function confirmarSorteo() {
    const ok = await C.confirmar({
      titulo: 'Confirmar el sorteo', palabra: 'SORTEO', boton: 'Confirmar el sorteo',
      texto: 'Empieza el torneo con ' + E.torneo.parejas.length + ' parejas. Después no se puede repetir el sorteo ni apuntar a nadie más.',
    });
    if (!ok || C.despachar({ tipo: 'CONFIRMAR_SORTEO' }).error) return;
    C.ir('partidas');
    C.avisar('¡Empieza el torneo!', 'bien');
  }

  const dato = (cifra, texto) => h('div', { class: 'dato' }, h('b', { class: 'num', text: cifra }), h('span', { text: texto }));
  const pareja = (num) => h('span', { class: 'pareja' }, h('b', { text: 'Pareja ' + num }), ' ' + C.nombresDe(num));
  const lado = (num, origen) => (num != null ? pareja(num) : h('span', { class: 'pareja', text: origen }));
  const cruces = (partidas) => h('ol', { class: 'cruces' }, partidas.map((p) => h('li', null,
    lado(p.a, p.origenA), h('span', { class: 'contra', text: '–' }), lado(p.b, p.origenB))));
  const primeraTanda = (partidas) => partidas.filter((p) => p.ronda === partidas[0].ronda);

  function juegosPorRonda(partidas, cuadro) {
    return h('ul', { class: 'rondas' }, M.RONDAS.filter((r) => partidas.some((p) => p.ronda === r)).map((r) => h('li', null,
      M.NOMBRE_RONDA[r], h('b', { text: 'al mejor de ' + (E.torneo.mejorDe[cuadro + ':' + r] || M.mejorDePorDefecto(cuadro, r)) }))));
  }

  // `partidas`: la propuesta o, ya confirmado, las del torneo (se enseñan como salieron, sin resultados).
  function vista(partidas) {
    const limpias = partidas.map((p) => Object.assign({}, p, { mesa: null, resultado: null }));
    const v = M.vistaPublica(Object.assign({}, E.torneo, { partidas: limpias })).partidas;
    const plan = M.planCuadro(E.torneo.parejas.length);
    const principal = v.filter((p) => p.cuadro === 'principal');
    const consolacion = v.filter((p) => p.cuadro === 'consolacion');
    const primera = primeraTanda(principal);
    const nombrePrimera = M.NOMBRE_RONDA[primera[0].ronda];
    const directas = plan.previa ? principal.filter((p) => p.ronda !== 'previa').flatMap((p) => [p.a, p.b]).filter((x) => x != null) : [];
    const aDonde = plan.previa ? M.nombreRonda(plan.tam) : '';
    return [
      h('div', { class: 'datos' },
        dato(E.torneo.parejas.length, 'parejas'),
        dato(primera.length, (primera.length === 1 ? 'partida de ' : 'partidas de ') + nombrePrimera.toLowerCase()),
        plan.previa ? dato(plan.directas, (plan.directas === 1 ? 'pareja directa a ' : 'parejas directas a ') + aDonde) : null,
        dato(consolacion.length ? primera.length : 0, 'parejas irán a la consolación')),
      h('div', { class: 'dos-columnas iguales' },
        h('div', { class: 'columna' },
          h('div', { class: 'tarjeta' }, h('h2', { text: nombrePrimera + ' del cuadro principal' }), cruces(primera)),
          directas.length ? h('div', { class: 'tarjeta' }, h('h2', { text: 'Directas a ' + aDonde }),
            h('ul', { class: 'cruces' }, directas.map((n) => h('li', null, pareja(n))))) : null),
        h('div', { class: 'columna' },
          h('div', { class: 'tarjeta' }, h('h2', { text: 'Juegos por ronda' }), juegosPorRonda(principal, 'principal'),
            consolacion.length ? [h('h3', { text: 'Consolación' }), juegosPorRonda(consolacion, 'consolacion')] : null,
            h('p', { class: 'nota', text: 'Se cambian en «Cuadro», con el sorteo confirmado y antes del primer resultado de la ronda.' })),
          h('div', { class: 'tarjeta' }, h('h2', { text: 'Consolación' }),
            consolacion.length ? cruces(primeraTanda(consolacion)) : h('p', { text: 'No hay: hacen falta al menos 2 parejas que pierdan la primera tanda.' })))),
    ];
  }

  function pintar() {
    const t = E.torneo;
    const n = t.parejas.length;
    if (t.fase !== 'inscripcion') {
      const r = t.registro.filter((x) => x.tipo === 'CONFIRMAR_SORTEO').pop();
      repintar(caja, [h('h1', { text: 'Sorteo confirmado' + (r && Number.isFinite(r.t) ? ' a las ' + C.hora(r.t) : '') })].concat(vista(t.partidas)));
      return;
    }
    if (t.propuesta) {
      repintar(caja, [h('div', { class: 'barra fija' },
        h('h1', { text: 'Sorteo propuesto, sin confirmar' }),
        boton('Repetir sorteo', 'btn-sec', sortear, { 'data-clave': 'repetir' }),
        boton('Confirmar sorteo', 'btn-grande verde', confirmarSorteo, { 'data-clave': 'confirmar' }))].concat(vista(t.propuesta.partidas)));
      return;
    }
    const noSocios = t.parejas.reduce((s, p) => s + p.miembros.filter((m) => !m.socio).length, 0);
    const problema = n < 2 ? 'Hacen falta al menos 2 parejas para sortear.'
      : n > M.MAX_PAREJAS ? 'Máximo ' + M.MAX_PAREJAS + ' parejas. Ahora hay ' + n + '.' : null;
    repintar(caja, [h('div', { class: 'tarjeta' },
      h('h1', { class: 'cifra', text: n + (n === 1 ? ' pareja inscrita' : ' parejas inscritas') }),
      noSocios ? h('p', { class: 'nota-aviso', text: noSocios + (noSocios === 1 ? ' persona marcada' : ' personas marcadas') + ' como NO SOCIO.' }) : null,
      problema ? h('p', { class: 'nota-error', text: problema })
        : h('p', { text: 'Primero verás el sorteo para revisarlo. No empieza nada hasta que lo confirmes.' }),
      h('div', { class: 'fila-botones izquierda' },
        boton('Cerrar inscripción y sortear', 'btn-grande azul', sortear, { disabled: !!problema, 'data-clave': 'sortear' })))]);
  }

  C.pestana({ id: 'sorteo', titulo: 'Sorteo', crear(c) { caja = h('div', { class: 'columna' }); c.append(caja); }, pintar });
}());
