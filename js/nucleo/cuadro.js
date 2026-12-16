(function () {
  'use strict';

  // n parejas -> tam (mayor potencia de 2 <= n), previa (partidas de previa) y directas.
  function planCuadro(n) {
    if (!Number.isInteger(n) || n < 2) throw new Error('Hacen falta al menos 2 parejas para el cuadro.');
    let tam = 1;
    while (tam * 2 <= n) tam *= 2;
    const previa = n - tam;
    return { tam, previa, directas: tam - previa };
  }

  const NOMBRES = { 2: 'final', 4: 'semifinal', 8: 'cuartos', 16: 'octavos', 32: 'dieciseisavos' };

  // Nombre de una ronda según cuántas parejas la juegan.
  function nombreRonda(numParejas) {
    const nombre = NOMBRES[numParejas];
    if (!nombre) throw new Error('No hay nombre de ronda para ' + numParejas + ' parejas.');
    return nombre;
  }

  // Fisher-Yates sobre una copia.
  function barajar(lista, rng) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function partida(cuadro, ronda, k, a, b) {
    const prefijo = cuadro === 'principal' ? 'P' : 'C';
    return { id: prefijo + '-' + ronda + '-' + k, cuadro, ronda, a, b, mesa: null, resultado: null };
  }

  // Monta un cuadro a partir de huecos ya barajados. Devuelve las partidas en orden de juego
  // y los ids de la «primera tanda» (la previa si la hay, si no la primera ronda).
  function montarCuadro(cuadro, huecos) {
    const { tam, previa } = planCuadro(huecos.length);
    const out = [];
    const previas = [];
    for (let k = 0; k < previa; k++) {
      const p = partida(cuadro, 'previa', k + 1, huecos[2 * k], huecos[2 * k + 1]);
      previas.push(p);
      out.push(p);
    }
    // Fuentes de la primera ronda: primero las directas, luego las ganadoras de la previa.
    const fuentes = huecos.slice(2 * previa)
      .concat(previas.map((p) => ({ de: p.id, toma: 'ganadora' })));
    let m = tam / 2;
    let ronda = nombreRonda(tam);
    let anterior = [];
    for (let i = 0; i < m; i++) {
      const p = partida(cuadro, ronda, i + 1, fuentes[i], fuentes[m + i]);
      anterior.push(p);
      out.push(p);
    }
    const primeraTanda = previa > 0 ? previas : anterior;
    while (m > 1) {
      m /= 2;
      ronda = nombreRonda(m * 2);
      const siguiente = [];
      for (let i = 0; i < m; i++) {
        const p = partida(cuadro, ronda, i + 1,
          { de: anterior[2 * i].id, toma: 'ganadora' },
          { de: anterior[2 * i + 1].id, toma: 'ganadora' });
        siguiente.push(p);
        out.push(p);
      }
      anterior = siguiente;
    }
    return { partidas: out, primeraTanda };
  }

  // Las rondas con nombre llegan hasta 32 parejas: con 64 o más no hay cuadro.
  const MAX_PAREJAS = 63;

  // Sorteo completo: cuadro principal y, si hay 2 o más perdedoras de la primera tanda, consolación.
  function generarSorteo(nums, rng) {
    if (nums.length > MAX_PAREJAS) throw new Error('Máximo ' + MAX_PAREJAS + ' parejas');
    const huecos = barajar(nums, rng).map((num) => ({ pareja: num }));
    const principal = montarCuadro('principal', huecos);
    const semillas = principal.primeraTanda.map((p) => ({ de: p.id, toma: 'perdedora' }));
    if (semillas.length < 2) return principal.partidas;
    const consolacion = montarCuadro('consolacion', barajar(semillas, rng));
    return principal.partidas.concat(consolacion.partidas);
  }

  // Principal: semifinal y final al mejor de 5; lo demás (y toda la consolación), al mejor de 3.
  function mejorDePorDefecto(cuadro, ronda) {
    return cuadro === 'principal' && (ronda === 'semifinal' || ronda === 'final') ? 5 : 3;
  }

  const api = { MAX_PAREJAS, planCuadro, nombreRonda, generarSorteo, mejorDePorDefecto };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
