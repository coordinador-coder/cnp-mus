// Lógica pura de la pantalla de control: avisos, textos y agrupaciones. Sin DOM, con pruebas.
(function () {
  'use strict';

  const esNode = typeof module !== 'undefined';
  const { normalizar } = esNode ? require('./socios.js') : window.Mus;
  const { aplicar } = esNode ? require('./torneo.js') : window.Mus;
  const { jugable, dependientes } = esNode ? require('./avance.js') : window.Mus;

  const RONDAS = ['previa', 'dieciseisavos', 'octavos', 'cuartos', 'semifinal', 'final'];
  const NOMBRE_RONDA = { previa: 'Previa', dieciseisavos: 'Dieciseisavos', octavos: 'Octavos', cuartos: 'Cuartos', semifinal: 'Semifinal', final: 'Final' };
  const pad = (n) => String(n).padStart(2, '0');

  function mismoDia(t1, t2) {
    const a = new Date(t1);
    const b = new Date(t2);
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function fechaCorta(t) {
    const d = new Date(t);
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  // Aviso sobre la lista de socios, o null si hay lista y es de hoy.
  function avisoLista(numSocios, fecha, ahora) {
    if (!numSocios) return { tipo: 'sin-lista', texto: 'No hay lista de socios cargada: no se puede comprobar quién es socio.' };
    if (fecha == null || mismoDia(fecha, ahora)) return null;
    return { tipo: 'vieja', texto: 'Lista del ' + fechaCorta(fecha) + ': no es de hoy.' };
  }

  // Número de la pareja en la que ya está inscrito ese socio, o null. `excluir` = pareja que se edita.
  function parejaDeSocio(torneo, numSocio, excluir) {
    if (numSocio == null || String(numSocio) === '') return null;
    const p = torneo.parejas.find((x) => x.num !== excluir && x.miembros.some((m) => m.numSocio === String(numSocio)));
    return p ? p.num : null;
  }

  // Lo mismo por nombre completo: sirve para avisar (no bloquear) con quien se apunta a mano.
  function parejaConNombre(torneo, persona, excluir) {
    const clave = (m) => normalizar((m.nombre || '') + ' ' + (m.apellidos || ''));
    const k = clave(persona);
    const p = torneo.parejas.find((x) => x.num !== excluir && x.miembros.some((m) => clave(m) === k));
    return p ? p.num : null;
  }

  // Columnas elegidas a mano en los desplegables (índices, o null si no se ha elegido).
  // completo: el nombre y los apellidos van juntos en la columna `nombre`.
  function columnasManuales({ completo, nombre, apellidos, apellido2, numero }) {
    if (completo) {
      if (nombre == null || numero == null) return { ok: false, error: 'Elige las columnas de nombre completo y n.º de socio.' };
      if (nombre === numero) return { ok: false, error: 'Has elegido la misma columna dos veces.' };
      return { ok: true, cols: { completo: nombre, numero } };
    }
    if (nombre == null || apellidos == null || numero == null) {
      return { ok: false, error: 'Elige las columnas de nombre, apellidos y n.º de socio.' };
    }
    const usadas = [nombre, apellidos, numero].concat(apellido2 == null ? [] : [apellido2]);
    if (new Set(usadas).size !== usadas.length) return { ok: false, error: 'Has elegido la misma columna dos veces.' };
    return { ok: true, cols: apellido2 == null ? { nombre, apellidos, numero } : { nombre, apellido1: apellidos, apellido2, numero } };
  }

  // «P-octavos-3» -> «octavos 3»; «C-previa-1» -> «previa 1 (consolación)». Vale para textos enteros.
  function legible(texto) {
    return String(texto == null ? '' : texto).replace(/\b([PC])-([a-z]+)-(\d+)\b/g,
      (_, c, ronda, k) => ronda + (ronda === 'final' ? '' : ' ' + k) + (c === 'C' ? ' (consolación)' : ''));
  }

  // Partidas repartidas para la pestaña Partidas.
  function gruposPartidas(torneo) {
    const g = { enJuego: [], esperandoMesa: [], porVenir: [], conResultado: [] };
    for (const p of torneo.partidas) {
      if (p.resultado) g.conResultado.push(p);
      else if (!jugable(torneo, p)) g.porVenir.push(p);
      else if (p.mesa == null) g.esperandoMesa.push(p);
      else g.enJuego.push(p);
    }
    g.enJuego.sort((a, b) => a.mesa - b.mesa);
    g.conResultado.sort((a, b) => (b.resultado.t || 0) - (a.resultado.t || 0));
    return g;
  }

  // Cuadro por columnas, de la primera ronda a la final. Cada columna tiene un grupo por partida de
  // la ronda siguiente, para que al pintarla cada partida quede a la altura de aquella a la que lleva.
  function arbol(partidas, cuadro) {
    const suyas = partidas.filter((p) => p.cuadro === cuadro);
    const final = suyas.find((p) => p.ronda === 'final');
    if (!final) return [];
    const columnas = [];
    let grupos = [[final]];
    while (grupos.some((g) => g.length)) {
      const enColumna = grupos.flat();
      columnas.unshift({ ronda: enColumna[0].ronda, grupos });
      grupos = enColumna.map((p) => [p.a, p.b]
        .map((hueco) => (hueco && hueco.de ? suyas.find((x) => x.id === hueco.de) : null)).filter(Boolean));
    }
    return columnas;
  }

  // Qué partidas cambian de pareja si el resultado de `id` pasa a tener otra ganadora.
  // error: texto del núcleo si la corrección está bloqueada.
  function efectoCorreccion(torneo, id, ganadora, juegos) {
    const r = aplicar(torneo, { tipo: 'APUNTAR_RESULTADO', partida: id, ganadora, juegos, t: 0 });
    if (r.error) return { error: r.error, cambian: [] };
    const antes = torneo.partidas.find((p) => p.id === id).resultado;
    const cambia = !!antes && antes.ganadora !== ganadora;
    return { error: null, cambian: cambia ? dependientes(torneo, id).map((p) => p.id) : [] };
  }

  // El navegador guarda aparte lo abierto desde internet y lo abierto con doble clic en un archivo:
  // si el torneo real sale vacío, se dice desde dónde está abierta y dónde puede estar el torneo.
  const DIRECCION = 'https://coordinador-coder.github.io/cnp-mus/';
  function avisoArranqueVacio(protocolo) {
    if (protocolo === 'file:') {
      return 'Abierta desde un archivo del ordenador (copia de emergencia). ¿Esperabas un torneo en curso? '
        + 'Ábrelo desde la app instalada (' + DIRECCION + ') o, si no puedes, usa «Más» → «Restaurar respaldo».';
    }
    return 'Abierta desde internet (la app instalada). ¿Esperabas un torneo en curso? Si se empezó con la copia del USB '
      + '(doble clic en index.html), ábrelo desde ahí, o usa «Más» → «Restaurar respaldo» con el último respaldo.';
  }

  const api = { RONDAS, avisoArranqueVacio, NOMBRE_RONDA, mismoDia, fechaCorta, avisoLista, parejaDeSocio, parejaConNombre,
    columnasManuales, legible, gruposPartidas, arbol, efectoCorreccion };
  if (esNode) module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
