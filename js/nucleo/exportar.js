// Respaldo JSON y resumen CSV del torneo. El CSV usa nombres públicos: nunca lleva el número de socio.
(function () {
  'use strict';

  const esNode = typeof module !== 'undefined';
  const { resolverHueco } = esNode ? require('./torneo.js') : window.Mus;
  const { campeones } = esNode ? require('./avance.js') : window.Mus;

  const CABECERA = ['Cuadro', 'Ronda', 'Mesa', 'Pareja A', 'Pareja B', 'Ganadora', 'Juegos', 'Retirada', 'Hora'];
  const RONDAS = { previa: 'Previa', dieciseisavos: 'Dieciseisavos', octavos: 'Octavos', cuartos: 'Cuartos', semifinal: 'Semifinal', final: 'Final' };
  const CUADROS = { principal: 'Principal', consolacion: 'Consolación' };
  const pad = (n) => String(n).padStart(2, '0');

  function nombreRespaldo(torneo, t) {
    const d = new Date(t);
    return 'mus-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
  }

  function hhmm(t) {
    if (!Number.isFinite(t)) return '';
    const d = new Date(t);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  // Evita la inyección de fórmulas en Excel (= + - @) con un apóstrofo delante.
  const protegido = (s) => (/^[=+\-@\t\r]/.test(s) ? "'" + s : s);

  function campo(v) {
    const s = protegido(v == null ? '' : String(v));
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  // «14 · Mikel Goñi y Ana Etxeberria» (nombres públicos, sin número de socio).
  function etiqueta(torneo, num) {
    if (num == null) return '';
    const p = torneo.parejas.find((x) => x.num === num);
    if (!p) return String(num);
    const nombres = p.miembros.map((m) => protegido(String(m.publico || ''))).filter(Boolean);
    return num + ' · ' + nombres.join(' y ');
  }

  function filaResumen(torneo, cuadro, rol, num) {
    return [CUADROS[cuadro] || cuadro, rol, etiqueta(torneo, num)];
  }

  function aCSV(torneo) {
    const filas = [['Resumen del torneo']];
    for (const cuadro of ['principal', 'consolacion']) {
      const c = campeones(torneo, cuadro);
      filas.push(filaResumen(torneo, cuadro, 'Campeones', c ? c.campeona : null));
      filas.push(filaResumen(torneo, cuadro, 'Subcampeones', c ? c.subcampeona : null));
    }
    filas.push([]);
    filas.push(CABECERA);
    for (const p of torneo.partidas) {
      const r = p.resultado;
      if (!r) continue;
      filas.push([
        CUADROS[p.cuadro] || p.cuadro,
        RONDAS[p.ronda] || p.ronda,
        p.mesa == null ? '' : p.mesa,
        etiqueta(torneo, resolverHueco(torneo, p.a)),
        etiqueta(torneo, resolverHueco(torneo, p.b)),
        etiqueta(torneo, r.ganadora),
        Array.isArray(r.juegos) ? r.juegos[0] + '-' + r.juegos[1] : '',
        r.retirada ? 'Sí' : '',
        hhmm(r.t),
      ]);
    }
    return '\uFEFF' + filas.map((f) => f.map(campo).join(';')).join('\r\n') + '\r\n';
  }

  const FASES = ['inscripcion', 'juego', 'terminado'];
  const esObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const esPartida = (p) => esObjeto(p) && typeof p.id === 'string' && !!p.id;
  const esPareja = (p) => esObjeto(p) && Number.isInteger(p.num) && Array.isArray(p.miembros) && p.miembros.every(esObjeto);

  // Más estricta que la del almacén: un archivo de fuera puede venir a medias o tocado a mano.
  const esTorneo = (t) => esObjeto(t)
    && Array.isArray(t.parejas) && t.parejas.every(esPareja)
    && Array.isArray(t.partidas) && t.partidas.every(esPartida)
    && Array.isArray(t.registro)
    && esObjeto(t.config) && Number.isInteger(t.config.mesas) && t.config.mesas >= 1
    && esObjeto(t.mejorDe) && FASES.includes(t.fase)
    && (t.propuesta == null || (esObjeto(t.propuesta) && Array.isArray(t.propuesta.partidas) && t.propuesta.partidas.every(esPartida)));

  function leerRespaldo(texto) {
    if (typeof texto !== 'string' || !texto.trim()) return { ok: false, error: 'El archivo está vacío.' };
    let d;
    try { d = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch (e) {
      return { ok: false, error: 'El archivo no es un respaldo válido.' };
    }
    if (!esTorneo(d)) return { ok: false, error: 'El archivo no es un respaldo del torneo de mus.' };
    // Sin contador (o atrasado), la siguiente pareja repetiría número.
    const siguiente = d.parejas.reduce((m, p) => Math.max(m, p.num), 0) + 1;
    if (!Number.isInteger(d.siguienteNum) || d.siguienteNum < siguiente) d.siguienteNum = siguiente;
    return { ok: true, torneo: d };
  }

  const api = { nombreRespaldo, aCSV, leerRespaldo };
  if (esNode) module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
