// Avance del torneo: resultados, propagación, mesas, retiradas, correcciones y fin.
// Registra sus acciones en torneo.manejadores (APUNTAR_RESULTADO, RETIRAR_PAREJA, CAMBIAR_MESAS)
// y amplía CONFIRMAR_SORTEO (aviso «nuevas») y CAMBIAR_MEJOR_DE (bloqueo con resultados).
(function () {
  'use strict';

  const esNode = typeof module !== 'undefined';
  const torneo = esNode ? require('./torneo.js') : window.Mus;
  const { resolverHueco, manejadores } = torneo;

  const FINAL_PRINCIPAL = 'P-final-1';

  // Los dos huecos resueltos y sin resultado.
  function jugable(t, p) {
    return !p.resultado && resolverHueco(t, p.a) != null && resolverHueco(t, p.b) != null;
  }

  // Marcadores válidos [ganados, perdidos] para un «mejor de» n.
  function resultadosPosibles(mejorDe) {
    const g = Math.ceil(mejorDe / 2);
    const out = [];
    for (let p = 0; p < g; p++) out.push([g, p]);
    return out;
  }

  // Partidas con un hueco que apunta directamente a idPartida (por ganadora o por perdedora).
  function dependientes(t, idPartida) {
    return t.partidas.filter((p) => (p.a && p.a.de === idPartida) || (p.b && p.b.de === idPartida));
  }

  // Una mesa está ocupada si la tiene una partida sin resultado. Las terminadas conservan
  // su número (historial), pero ya no ocupan. Recorre en el orden del array y da a cada
  // partida jugable sin mesa la libre más baja de 1..config.mesas. Muta t.
  // Devuelve los ids que reciben mesa ahora.
  function asignarMesas(t) {
    const ocupadas = new Set();
    for (const p of t.partidas) if (p.mesa != null && !p.resultado) ocupadas.add(p.mesa);
    const nuevas = [];
    for (const p of t.partidas) {
      if (p.mesa != null && !p.resultado) continue;
      if (!jugable(t, p)) continue;
      let m = 1;
      while (m <= t.config.mesas && ocupadas.has(m)) m++;
      if (m > t.config.mesas) break; // no hay más mesas libres: el resto espera
      p.mesa = m;
      ocupadas.add(m);
      nuevas.push(p.id);
    }
    return nuevas;
  }

  const retirada = (t, num) => {
    const pa = t.parejas.find((x) => x.num === num);
    return !!(pa && pa.retirada);
  };

  // Resuelve en bucle las partidas jugables con alguna pareja retirada: gana la rival,
  // sin juegos. Si las dos están retiradas, «gana» (pasa) la del hueco a, que a su vez
  // perderá por retirada su siguiente partida; así el cuadro siempre llega al final.
  function resolverRetiradas(t, instante) {
    let cambio = true;
    while (cambio) {
      cambio = false;
      for (const p of t.partidas) {
        if (!jugable(t, p)) continue;
        const a = resolverHueco(t, p.a);
        const b = resolverHueco(t, p.b);
        const ra = retirada(t, a);
        const rb = retirada(t, b);
        if (!ra && !rb) continue;
        p.resultado = { ganadora: ra && !rb ? b : a, juegos: null, retirada: true, t: instante };
        cambio = true;
      }
    }
  }

  function actualizarFase(t) {
    const fin = t.partidas.find((p) => p.id === FINAL_PRINCIPAL);
    if (fin && fin.resultado) t.fase = 'terminado';
  }

  // Lo que se hace después de cada acción de avance. Devuelve el aviso (o null).
  function avanzar(t, instante) {
    resolverRetiradas(t, instante);
    const nuevas = asignarMesas(t);
    actualizarFase(t);
    return nuevas.length ? { tipo: 'nuevas', partidas: nuevas } : null;
  }

  function campeones(t, cuadro) {
    const fin = t.partidas.find((p) => p.cuadro === cuadro && p.ronda === 'final');
    if (!fin || !fin.resultado) return null;
    const a = resolverHueco(t, fin.a);
    const b = resolverHueco(t, fin.b);
    const campeona = fin.resultado.ganadora;
    return { campeona, subcampeona: campeona === a ? b : a };
  }

  const confirmarOriginal = manejadores.CONFIRMAR_SORTEO;
  const mejorDeOriginal = manejadores.CAMBIAR_MEJOR_DE;

  Object.assign(manejadores, {
    // Igual que en torneo.js, más el aviso de las partidas que reciben mesa al empezar.
    CONFIRMAR_SORTEO(s, a) {
      const r = confirmarOriginal(s, a);
      if (r.error) return r;
      const nuevas = s.partidas.filter((p) => p.mesa != null && !p.resultado).map((p) => p.id);
      return Object.assign({}, r, nuevas.length ? { aviso: { tipo: 'nuevas', partidas: nuevas } } : {});
    },

    CAMBIAR_MEJOR_DE(s, a) {
      const con = s.partidas.find((p) => p.cuadro === a.cuadro && p.ronda === a.ronda && p.resultado);
      if (con) return { error: 'No se puede cambiar el «mejor de»: la partida ' + con.id + ' ya tiene resultado' };
      return mejorDeOriginal(s, a);
    },

    APUNTAR_RESULTADO(s, a) {
      if (s.fase !== 'juego' && s.fase !== 'terminado') return { error: 'El torneo aún no ha empezado' };
      const p = s.partidas.find((x) => x.id === a.partida);
      if (!p) return { error: 'No existe la partida ' + a.partida };
      const na = resolverHueco(s, p.a);
      const nb = resolverHueco(s, p.b);
      if (na == null || nb == null) return { error: 'La partida ' + p.id + ' aún no tiene sus dos parejas' };
      if (a.ganadora !== na && a.ganadora !== nb) {
        return { error: 'La pareja ' + a.ganadora + ' no juega la partida ' + p.id };
      }
      const n = s.mejorDe[p.cuadro + ':' + p.ronda];
      const validos = resultadosPosibles(n);
      const j = a.juegos;
      if (!Array.isArray(j) || j.length !== 2 || !validos.some((v) => v[0] === j[0] && v[1] === j[1])) {
        return { error: 'Resultado no válido al mejor de ' + n + ': ' + validos.map((v) => v.join('-')).join(', ') };
      }
      const correccion = !!p.resultado;
      if (correccion) {
        const bloquea = dependientes(s, p.id).find((d) => d.resultado);
        if (bloquea) return { error: 'No se puede corregir: la partida ' + bloquea.id + ' ya tiene resultado' };
      }
      p.resultado = { ganadora: a.ganadora, juegos: [j[0], j[1]], retirada: false, t: a.t };
      const aviso = avanzar(s, a.t);
      return { datos: { partida: p.id, ganadora: a.ganadora, juegos: [j[0], j[1]], correccion }, aviso };
    },

    RETIRAR_PAREJA(s, a) {
      if (s.fase !== 'juego' && s.fase !== 'terminado') return { error: 'Solo se puede retirar una pareja con el torneo en juego' };
      const pa = s.parejas.find((x) => x.num === a.num);
      if (!pa) return { error: 'No existe la pareja ' + a.num };
      if (pa.retirada) return { error: 'La pareja ' + a.num + ' ya está retirada' };
      pa.retirada = true;
      const aviso = avanzar(s, a.t);
      return { datos: { num: a.num }, aviso };
    },

    CAMBIAR_MESAS(s, a) {
      if (!Number.isInteger(a.n) || a.n < 1 || a.n > 99) return { error: 'El número de mesas debe ser un entero de 1 a 99' };
      s.config.mesas = a.n;
      const aviso = avanzar(s, a.t);
      return { datos: { n: a.n }, aviso };
    },
  });

  const api = { jugable, asignarMesas, resultadosPosibles, dependientes, campeones };
  if (esNode) module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
