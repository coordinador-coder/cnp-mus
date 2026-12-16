// Lista de socios en este navegador. Nunca forma parte del respaldo ni sale del portátil.
(function () {
  'use strict';

  const CLAVE = 'cnp-mus-socios';
  const ERROR_GUARDADO = 'No se puede guardar la lista de socios en el navegador';
  const texto = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));

  // Solo estos campos, aunque lleguen más (correo, teléfono...).
  function limpiar(s) {
    if (!s || typeof s !== 'object') return null;
    const o = { nombre: texto(s.nombre), apellidos: texto(s.apellidos) };
    if (s.apellido1 != null && s.apellido1 !== '') o.apellido1 = texto(s.apellido1);
    o.numSocio = texto(s.numSocio);
    return o;
  }

  function crearAlmacenSocios(storage) {
    function leer() {
      try {
        const d = JSON.parse(storage.getItem(CLAVE));
        if (!d || typeof d !== 'object' || !Number.isFinite(d.t) || !Array.isArray(d.socios)) return null;
        return d;
      } catch (e) { return null; }
    }

    function guardar(socios) {
      try {
        if (!Array.isArray(socios)) return { ok: false, error: ERROR_GUARDADO };
        const lista = socios.map(limpiar).filter(Boolean);
        storage.setItem(CLAVE, JSON.stringify({ t: Date.now(), socios: lista }));
        return { ok: true };
      } catch (e) {
        return { ok: false, error: ERROR_GUARDADO };
      }
    }

    function cargar() {
      const d = leer();
      return d ? d.socios.map(limpiar).filter(Boolean) : null;
    }

    function fecha() {
      const d = leer();
      return d ? d.t : null;
    }

    function borrar() {
      try { storage.removeItem(CLAVE); } catch (e) { /* nada */ }
    }

    return { guardar, cargar, fecha, borrar };
  }

  const api = { crearAlmacenSocios };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
