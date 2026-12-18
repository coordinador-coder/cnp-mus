// Vista pública: lo único que sale del portátil. Se construye campo a campo (lista blanca):
// nunca se copia ni se borra de un objeto del torneo, para que un dato privado nuevo no se cuele.
// Y estadoPareja, que usa SOLO la Vista (el móvil no tiene nada más).
(function () {
  'use strict';

  const esNode = typeof module !== 'undefined';
  // torneo.js y avance.js se buscan al usarlos, no al cargar: la página del móvil carga solo
  // este archivo (para estadoPareja y debeAvisar) y nunca llama a vistaPublica.
  const modTorneo = () => (esNode ? require('./torneo.js') : window.Mus);
  const modAvance = () => (esNode ? require('./avance.js') : window.Mus);
  const avance = {
    jugable: (t, p) => modAvance().jugable(t, p),
    campeones: (t, cuadro) => modAvance().campeones(t, cuadro),
  };
  const resolverHueco = (t, hueco) => modTorneo().resolverHueco(t, hueco);

  // Texto humano de un hueco sin resolver.
  function textoOrigen(t, hueco) {
    if (!hueco || hueco.de == null) return null;
    const quien = hueco.toma === 'perdedora' ? 'Perdedora' : 'Ganadora';
    const fuente = t.partidas.find((x) => x.id === hueco.de);
    if (fuente && avance.jugable(t, fuente) && fuente.mesa != null) {
      return quien + ' de la mesa ' + fuente.mesa;
    }
    const m = /^[PC]-([a-z]+)-(\d+)$/.exec(hueco.de);
    const ronda = fuente ? fuente.ronda : (m ? m[1] : hueco.de);
    const k = m ? m[2] : '';
    const sufijo = fuente && fuente.cuadro === 'consolacion' ? ' (consolación)' : '';
    return quien + ' de ' + ronda + (k ? ' ' + k : '') + sufijo;
  }

  function vistaPartida(t, p) {
    const a = resolverHueco(t, p.a);
    const b = resolverHueco(t, p.b);
    const out = {
      id: p.id,
      cuadro: p.cuadro,
      ronda: p.ronda,
      a: a == null ? null : a,
      b: b == null ? null : b,
      mesa: p.mesa == null ? null : p.mesa,
      mejorDe: t.mejorDe[p.cuadro + ':' + p.ronda] == null ? null : t.mejorDe[p.cuadro + ':' + p.ronda],
      resultado: null,
    };
    if (a == null) out.origenA = textoOrigen(t, p.a);
    if (b == null) out.origenB = textoOrigen(t, p.b);
    if (p.resultado) {
      out.resultado = {
        ganadora: p.resultado.ganadora,
        juegos: Array.isArray(p.resultado.juegos) ? [p.resultado.juegos[0], p.resultado.juegos[1]] : null,
        retirada: !!p.resultado.retirada,
      };
    }
    return out;
  }

  function vistaCampeones(t, cuadro) {
    const c = avance.campeones(t, cuadro);
    return c ? { campeona: c.campeona, subcampeona: c.subcampeona } : null;
  }

  function vistaPublica(t) {
    return {
      id: t.id, // identifica el torneo (no es un dato personal): el móvil olvida la pareja si cambia
      fase: t.fase,
      modo: t.modo,
      parejas: t.parejas.map((p) => ({
        num: p.num,
        nombres: p.miembros.map((m) => m.publico),
        retirada: !!p.retirada,
      })),
      partidas: t.partidas.map((p) => vistaPartida(t, p)),
      campeones: { principal: vistaCampeones(t, 'principal'), consolacion: vistaCampeones(t, 'consolacion') },
    };
  }

  // ---- Estado de una pareja, solo con la Vista ----

  function estadoPareja(v, num) {
    const pareja = v.parejas.find((p) => p.num === num);
    if (!pareja) return null;
    if (v.fase === 'inscripcion') return { tipo: 'sin-sorteo' };

    // Un título se conserva aunque la pareja se retire después de su final.
    const titulo = tituloPareja(v, num);
    if (titulo) return titulo;
    if (pareja.retirada) return eliminada(v, num);

    const nombresDe = (n) => {
      const p = v.parejas.find((x) => x.num === n);
      return p ? p.nombres : [];
    };
    const pendientes = v.partidas.filter((p) => !p.resultado && (p.a === num || p.b === num));
    if (pendientes.length) {
      // La consolación gana a la principal; dentro de eso, jugar gana a descansar.
      const puntos = (p) => (p.cuadro === 'consolacion' ? 2 : 0) + (p.a != null && p.b != null ? 1 : 0);
      const p = pendientes.slice().sort((x, y) => puntos(y) - puntos(x))[0];
      const esA = p.a === num;
      const rivalNum = esA ? p.b : p.a;
      if (rivalNum == null) {
        return { tipo: 'descansa', cuadro: p.cuadro, ronda: p.ronda, espera: esA ? p.origenB : p.origenA };
      }
      const e = {
        tipo: p.mesa == null ? 'esperando-mesa' : 'juega',
        cuadro: p.cuadro,
        ronda: p.ronda,
        rival: { num: rivalNum, nombres: nombresDe(rivalNum) },
        mejorDe: p.mejorDe,
      };
      if (p.mesa != null) e.mesa = p.mesa;
      return e;
    }
    return eliminada(v, num);
  }

  function tituloPareja(v, num) {
    for (const cuadro of ['principal', 'consolacion']) {
      const c = v.campeones && v.campeones[cuadro];
      if (!c) continue;
      if (c.campeona === num) return { tipo: 'campeona', cuadro, ronda: 'final' };
      if (c.subcampeona === num) return { tipo: 'subcampeona', cuadro, ronda: 'final' };
    }
    return null;
  }

  // Eliminada: cuadro y ronda de su última partida jugada (la consolación va por delante);
  // si no ha jugado (retirada antes de empezar), la de su partida pendiente, o null.
  function eliminada(v, num) {
    const suyas = v.partidas.filter((p) => p.a === num || p.b === num);
    const ultima = (lista) => (lista.length ? lista[lista.length - 1] : null);
    const jugadas = suyas.filter((p) => p.resultado);
    const p = ultima(jugadas.filter((x) => x.cuadro === 'consolacion')) || ultima(jugadas) ||
      ultima(suyas.filter((x) => x.cuadro === 'consolacion')) || ultima(suyas);
    return { tipo: 'eliminada', cuadro: p ? p.cuadro : null, ronda: p ? p.ronda : null };
  }

  // ¿Debe sonar el aviso en el móvil? Solo con datos frescos y cuando empieza una partida
  // nueva (otra mesa u otro rival), nunca por repetir el mismo estado.
  function debeAvisar(antes, ahora, datosFrescos) {
    if (!datosFrescos || !ahora || ahora.tipo !== 'juega') return false;
    if (!antes || antes.tipo !== 'juega') return true;
    return antes.mesa !== ahora.mesa || antes.rival.num !== ahora.rival.num;
  }

  const api = { vistaPublica, estadoPareja, debeAvisar };
  if (esNode) module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
