// Deshacer: volver a como estaba el torneo justo antes de una acción, usando las instantáneas que
// guarda el almacén (js/almacen.js, las 20 últimas). Lógica pura, sin DOM y con pruebas.
// La pantalla pide escribir DESHACER y archiva antes el estado de ahora: nada se borra.
(function () {
  'use strict';

  const esNode = typeof module !== 'undefined';
  const { legible, NOMBRE_RONDA } = esNode ? require('./pantalla.js') : window.Mus;

  // Texto legible de una línea del registro (sin datos de socio: solo números de pareja y de mesa).
  function etiquetaRegistro(torneo, e) {
    const d = (e && e.datos) || {};
    switch (e && e.tipo) {
      case 'APUNTAR_RESULTADO': {
        const p = torneo.partidas.find((x) => x.id === d.partida);
        const donde = p && p.mesa != null ? 'Mesa ' + p.mesa : legible(d.partida);
        const juegos = Array.isArray(d.juegos) ? ' (' + d.juegos.join('-') + ')' : '';
        return (d.correccion ? 'Corrección ' : 'Resultado ') + donde + ': gana Pareja ' + d.ganadora + juegos;
      }
      case 'RETIRAR_PAREJA': return 'Retirada Pareja ' + d.num;
      case 'CAMBIAR_MESAS': return 'Mesas disponibles: ' + d.n;
      case 'CAMBIAR_MEJOR_DE': return 'Al mejor de ' + d.n + ': ' + (NOMBRE_RONDA[d.ronda] || d.ronda)
        + (d.cuadro === 'consolacion' ? ' (consolación)' : '');
      case 'CORREGIR_NOMBRE_PUBLICO': return 'Nombre corregido Pareja ' + d.num;
      case 'INSCRIBIR_PAREJA': return 'Inscrita Pareja ' + d.num;
      case 'EDITAR_PAREJA': return 'Cambiada Pareja ' + d.num;
      case 'QUITAR_PAREJA': return 'Quitada Pareja ' + d.num;
      case 'PROPONER_SORTEO': return 'Sorteo propuesto';
      case 'CONFIRMAR_SORTEO': return 'Sorteo confirmado';
      case 'DESHACER': return 'Deshacer' + (d.etiqueta ? ': ' + d.etiqueta : '');
      default: return String((e && e.tipo) || 'Acción');
    }
  }

  const mismoRegistro = (a, b) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

  // Lo que se puede deshacer, de lo último a lo primero (como mucho `max`). Cada opción vuelve al
  // torneo tal como estaba justo ANTES de esa acción: la instantánea más reciente del MISMO torneo (id)
  // cuyo registro es exactamente el de ahora hasta esa acción. `perdidas`: lo que se deshace también.
  function opcionesDeshacer(torneo, instantaneas, max = 6) {
    const out = [];
    if (!torneo || !Array.isArray(torneo.registro)) return out;
    const suyas = (instantaneas || []).filter((x) => x && x.torneo && x.torneo.id === torneo.id
      && Array.isArray(x.torneo.registro) && x.torneo.registro.length < torneo.registro.length);
    const reg = torneo.registro;
    for (let i = reg.length - 1; i >= 0 && out.length < max; i--) {
      if (reg[i].tipo === 'DESHACER') continue; // deshacer un «deshacer» no lleva a nada nuevo
      const previo = reg.slice(0, i);
      let inst = null;
      for (let k = suyas.length - 1; k >= 0; k--) {
        if (mismoRegistro(suyas[k].torneo.registro, previo)) { inst = suyas[k]; break; }
      }
      if (!inst) continue;
      out.push({
        indice: i,
        etiqueta: etiquetaRegistro(torneo, reg[i]),
        t: reg[i].t,
        perdidas: reg.slice(i + 1).map((e) => etiquetaRegistro(torneo, e)),
        torneo: inst.torneo,
      });
    }
    return out;
  }

  // El torneo de la opción (copia), con una línea DESHACER en el registro para que quede constancia.
  function torneoDeshecho(actual, opcion, t) {
    const nuevo = JSON.parse(JSON.stringify(opcion.torneo));
    nuevo.registro.push({ t, tipo: 'DESHACER', datos: { etiqueta: opcion.etiqueta, deshechas: actual.registro.length - opcion.indice } });
    return nuevo;
  }

  const api = { etiquetaRegistro, opcionesDeshacer, torneoDeshecho };
  if (esNode) module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
