(function () {
  'use strict';

  const esNode = typeof module !== 'undefined';
  const socios = esNode ? require('./socios.js') : window.Mus;
  const cuadro = esNode ? require('./cuadro.js') : window.Mus;

  const MEJOR_DE_VALIDOS = [3, 5, 7];

  function crearTorneo({ modo, ahora }) {
    return {
      version: 1,
      id: 'tor-' + ahora.toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      modo,
      creado: ahora,
      fase: 'inscripcion',
      config: { mesas: 16 },
      parejas: [],
      siguienteNum: 1,
      propuesta: null,
      partidas: [],
      mejorDe: {},
      registro: [],
    };
  }

  // Gancho de asignación de mesas: lo aporta avance.js (Task 5). Se resuelve al llamar,
  // no al cargar, para que un avance.js posterior también valga.
  const ganchos = {};
  function funcionAsignarMesas() {
    if (typeof ganchos.asignarMesas === 'function') return ganchos.asignarMesas;
    if (typeof window !== 'undefined' && window.Mus && typeof window.Mus.asignarMesas === 'function') {
      return window.Mus.asignarMesas;
    }
    if (esNode) {
      try {
        const av = require('./avance.js');
        if (av && typeof av.asignarMesas === 'function') return av.asignarMesas;
      } catch (e) {
        if (!e || e.code !== 'MODULE_NOT_FOUND') throw e;
      }
    }
    return null;
  }

  const texto = (v) => (v == null ? '' : String(v)).trim();

  // Valida y normaliza los dos miembros. `excluir` = num de la pareja que se edita.
  function crearMiembros(s, miembros, excluir) {
    if (!Array.isArray(miembros) || miembros.length !== 2) return { error: 'Una pareja necesita exactamente 2 personas' };
    const out = [];
    for (const m of miembros) {
      if (!m || !texto(m.nombre)) return { error: 'Falta el nombre de una de las personas' };
      const numSocio = m.numSocio == null || texto(m.numSocio) === '' ? null : texto(m.numSocio);
      const nombre = texto(m.nombre);
      const apellidos = texto(m.apellidos);
      const publico = typeof m.publico === 'string' && texto(m.publico)
        ? texto(m.publico)
        : socios.nombrePublico({ nombre, apellidos });
      out.push({ nombre, apellidos, numSocio, socio: numSocio !== null, publico });
    }
    const vistos = new Map();
    for (const p of s.parejas) {
      if (p.num === excluir) continue;
      for (const m of p.miembros) if (m.numSocio !== null) vistos.set(m.numSocio, m);
    }
    for (const m of out) {
      if (m.numSocio === null) continue;
      if (vistos.has(m.numSocio)) {
        return { error: 'Ya está inscrito: ' + m.nombre + ' ' + m.apellidos + ' (socio ' + m.numSocio + ')' };
      }
      vistos.set(m.numSocio, m);
    }
    return { miembros: out };
  }

  const enInscripcion = (s) => (s.fase === 'inscripcion' ? null : { error: 'La inscripción ya está cerrada' });

  const manejadores = {
    INSCRIBIR_PAREJA(s, a) {
      const f = enInscripcion(s); if (f) return f;
      const r = crearMiembros(s, a.miembros, null);
      if (r.error) return r;
      const num = s.siguienteNum;
      s.siguienteNum = num + 1;
      s.parejas.push({ num, miembros: r.miembros, retirada: false });
      s.propuesta = null; // un sorteo propuesto con otras parejas ya no vale
      return { datos: { num, miembros: r.miembros } };
    },

    EDITAR_PAREJA(s, a) {
      const f = enInscripcion(s); if (f) return f;
      const p = s.parejas.find((x) => x.num === a.num);
      if (!p) return { error: 'No existe la pareja ' + a.num };
      const r = crearMiembros(s, a.miembros, a.num);
      if (r.error) return r;
      p.miembros = r.miembros;
      s.propuesta = null;
      return { datos: { num: a.num, miembros: r.miembros } };
    },

    // En cualquier fase: arregla una errata del nombre que se ve en el bar y en los móviles.
    // Solo toca `publico` (nada de nombre, apellidos ni número de socio).
    CORREGIR_NOMBRE_PUBLICO(s, a) {
      const p = s.parejas.find((x) => x.num === a.num);
      if (!p) return { error: 'No existe la pareja ' + a.num };
      if (!Array.isArray(a.publicos) || a.publicos.length !== 2) return { error: 'Faltan los dos nombres de la pareja ' + a.num };
      const nuevos = a.publicos.map((v) => texto(v).replace(/\s+/g, ' '));
      if (nuevos.some((v) => !v)) return { error: 'El nombre no puede quedar vacío' };
      if (nuevos.some((v) => v.length > 40)) return { error: 'El nombre es demasiado largo (máximo 40 letras)' };
      p.miembros.forEach((m, i) => { m.publico = nuevos[i]; });
      return { datos: { num: a.num } };
    },

    QUITAR_PAREJA(s, a) {
      const f = enInscripcion(s); if (f) return f;
      const i = s.parejas.findIndex((x) => x.num === a.num);
      if (i < 0) return { error: 'No existe la pareja ' + a.num };
      s.parejas.splice(i, 1);
      s.propuesta = null; // un sorteo propuesto con otras parejas ya no vale
      return { datos: { num: a.num } };
    },

    PROPONER_SORTEO(s, a) {
      const f = enInscripcion(s); if (f) return f;
      if (s.parejas.length < 2) return { error: 'Hacen falta al menos 2 parejas para sortear' };
      if (s.parejas.length > cuadro.MAX_PAREJAS) return { error: 'Máximo ' + cuadro.MAX_PAREJAS + ' parejas' };
      if (typeof a.rng !== 'function') return { error: 'Falta el generador del sorteo' };
      const partidas = cuadro.generarSorteo(s.parejas.map((p) => p.num), a.rng);
      s.propuesta = { partidas };
      return { datos: { parejas: s.parejas.length, partidas: partidas.length } };
    },

    CONFIRMAR_SORTEO(s) {
      const f = enInscripcion(s); if (f) return f;
      if (!s.propuesta) return { error: 'No hay sorteo propuesto que confirmar' };
      s.partidas = s.propuesta.partidas;
      s.propuesta = null;
      s.mejorDe = {};
      for (const p of s.partidas) {
        const clave = p.cuadro + ':' + p.ronda;
        if (!(clave in s.mejorDe)) s.mejorDe[clave] = cuadro.mejorDePorDefecto(p.cuadro, p.ronda);
      }
      s.fase = 'juego';
      const asignar = funcionAsignarMesas();
      if (asignar) asignar(s);
      return { datos: { partidas: s.partidas.length } };
    },

    CAMBIAR_MEJOR_DE(s, a) {
      if (s.fase !== 'juego') return { error: 'Solo se puede cambiar el «mejor de» durante el juego' };
      if (!MEJOR_DE_VALIDOS.includes(a.n)) return { error: 'El «mejor de» debe ser 3, 5 o 7' };
      const clave = a.cuadro + ':' + a.ronda;
      if (!Object.prototype.hasOwnProperty.call(s.mejorDe, clave)) return { error: 'Esa ronda no existe: ' + clave };
      s.mejorDe[clave] = a.n;
      return { datos: { cuadro: a.cuadro, ronda: a.ronda, n: a.n } };
    },
  };

  function aplicar(torneo, accion) {
    const tipo = accion && accion.tipo;
    const manejador = Object.prototype.hasOwnProperty.call(manejadores, tipo) ? manejadores[tipo] : null;
    if (!manejador) return { torneo, error: 'Acción desconocida: ' + tipo, aviso: null };
    const copia = JSON.parse(JSON.stringify(torneo));
    let r;
    try {
      r = manejador(copia, accion);
    } catch (e) {
      // Un fallo inesperado nunca deja el torneo a medias: se devuelve el original.
      return { torneo, error: 'Error interno: ' + (e && e.message ? e.message : String(e)), aviso: null };
    }
    if (r.error) return { torneo, error: r.error, aviso: null };
    copia.registro.push({ t: accion.t, tipo: accion.tipo, datos: r.datos || {} });
    return { torneo: copia, error: null, aviso: r.aviso || null };
  }

  // Num de pareja al que apunta un hueco, o null si aún no se sabe.
  function resolverHueco(torneo, hueco) {
    if (!hueco) return null;
    if (hueco.pareja != null) return hueco.pareja;
    const p = torneo.partidas.find((x) => x.id === hueco.de);
    if (!p || !p.resultado) return null;
    const ganadora = p.resultado.ganadora;
    if (hueco.toma === 'ganadora') return ganadora;
    const a = resolverHueco(torneo, p.a);
    const b = resolverHueco(torneo, p.b);
    if (a == null || b == null) return null;
    return ganadora === a ? b : a;
  }

  const api = { crearTorneo, aplicar, resolverHueco, manejadores, ganchos };
  if (esNode) module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
