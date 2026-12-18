(function () {
  'use strict';

  const CLAVE_ACTUAL = 'cnp-mus-actual';
  const CLAVE_HIST = 'cnp-mus-hist';
  const CLAVE_ARCHIVO = 'cnp-mus-archivo';
  const MAX_INSTANTANEAS = 20;
  const ERROR_GUARDADO = 'No se puede guardar en el navegador';

  // Un torneo es válido si es un objeto con `parejas`, `partidas` y `registro` como listas.
  const esTorneo = (t) => !!t && typeof t === 'object' && !Array.isArray(t)
    && Array.isArray(t.parejas) && Array.isArray(t.partidas) && Array.isArray(t.registro);

  // Hora de la instantánea: la del último registro del torneo o, si no hay, Date.now().
  function horaInstantanea(torneo) {
    const r = torneo.registro;
    const ult = r.length ? r[r.length - 1] : null;
    const t = ult && typeof ult === 'object' ? ult.t : null;
    return Number.isFinite(t) ? t : Date.now();
  }

  // storage: objeto tipo Storage (getItem/setItem/removeItem). Ninguna llamada a él puede lanzar hacia fuera.
  function crearAlmacen(storage) {
    function leer(clave) {
      try { return storage.getItem(clave); } catch (e) { return null; }
    }
    function escribir(clave, texto) {
      try { storage.setItem(clave, texto); return true; } catch (e) { return false; }
    }
    function parsear(texto) {
      if (typeof texto !== 'string') return null;
      try { return JSON.parse(texto); } catch (e) { return null; }
    }

    // Instantáneas válidas, de la más antigua a la más reciente.
    function leerHist() {
      const arr = parsear(leer(CLAVE_HIST));
      if (!Array.isArray(arr)) return [];
      return arr.filter((x) => x && typeof x === 'object' && esTorneo(x.torneo)
        && Number.isFinite(x.t)).slice(-MAX_INSTANTANEAS);
    }

    // Escribe el histórico; si no cabe, descarta las más antiguas y reintenta.
    function escribirHist(lista) {
      let l = lista.slice(-MAX_INSTANTANEAS);
      if (!l.length) return escribir(CLAVE_HIST, '[]');
      while (l.length) {
        if (escribir(CLAVE_HIST, JSON.stringify(l))) return true;
        l = l.slice(1);
      }
      return false;
    }

    function guardar(torneo) {
      try {
        if (!esTorneo(torneo)) return { ok: false, error: ERROR_GUARDADO };
        const texto = JSON.stringify(torneo);
        let hist = leerHist();
        let escrita = escribir(CLAVE_ACTUAL, texto);
        // Sin sitio: liberar espacio descartando instantáneas antiguas, de una en una.
        while (!escrita && hist.length) {
          hist = hist.slice(1);
          escribirHist(hist);
          escrita = escribir(CLAVE_ACTUAL, texto);
        }
        if (!escrita) return { ok: false, error: ERROR_GUARDADO };
        // El torneo actual ya está a salvo; el histórico es un extra que se hace lo mejor posible.
        const ultima = hist[hist.length - 1];
        if (!ultima || JSON.stringify(ultima.torneo) !== texto) {
          hist.push({ t: horaInstantanea(torneo), torneo: JSON.parse(texto) });
          escribirHist(hist);
        }
        return { ok: true };
      } catch (e) {
        return { ok: false, error: ERROR_GUARDADO };
      }
    }

    // Torneos archivados (clave aparte: nunca los desaloja el anillo de instantáneas). Nada se borra.
    function leerArchivo() {
      const arr = parsear(leer(CLAVE_ARCHIVO));
      if (!Array.isArray(arr)) return [];
      return arr.filter((x) => x && typeof x === 'object' && esTorneo(x.torneo) && Number.isFinite(x.t));
    }

    // Si la clave actual no existe (p. ej. tras archivar) devuelve null. Solo si existe pero está
    // corrupta o no es un torneo, recupera la instantánea válida más reciente del anillo.
    function cargar() {
      const crudo = leer(CLAVE_ACTUAL);
      if (crudo === null || crudo === undefined) return null;
      const actual = parsear(crudo);
      if (esTorneo(actual)) return actual;
      const hist = leerHist();
      return hist.length ? hist[hist.length - 1].torneo : null;
    }

    function instantaneas() {
      return leerHist();
    }

    // Solo añade una copia del torneo al archivo (sin repetirla): no toca el actual ni las instantáneas.
    // Lo usa «Deshacer» para guardar el estado de ahora antes de volver atrás.
    function guardarEnArchivo(torneo) {
      try {
        if (!esTorneo(torneo)) return { ok: false, error: ERROR_GUARDADO };
        const archivo = leerArchivo();
        const texto = JSON.stringify(torneo);
        if (archivo.some((x) => JSON.stringify(x.torneo) === texto)) return { ok: true };
        archivo.push({ t: horaInstantanea(torneo), torneo: JSON.parse(texto) });
        return escribir(CLAVE_ARCHIVO, JSON.stringify(archivo)) ? { ok: true } : { ok: false, error: ERROR_GUARDADO };
      } catch (e) {
        return { ok: false, error: ERROR_GUARDADO };
      }
    }

    // Archiva el torneo dado en `cnp-mus-archivo` y, solo si ya está a salvo allí, quita sus instantáneas
    // del anillo y, si era el torneo actual, la clave actual. Si no se puede archivar no se toca nada.
    // La confirmación escrita (`NUEVO`) la pide la pantalla, no el almacén.
    function archivar(torneo) {
      try {
        if (!esTorneo(torneo)) return { ok: false, error: ERROR_GUARDADO };
        const archivo = leerArchivo();
        const texto = JSON.stringify(torneo);
        if (!archivo.some((x) => JSON.stringify(x.torneo) === texto)) {
          archivo.push({ t: horaInstantanea(torneo), torneo: JSON.parse(texto) });
          if (!escribir(CLAVE_ARCHIVO, JSON.stringify(archivo))) return { ok: false, error: ERROR_GUARDADO };
        }
        if (torneo.id !== undefined) {
          escribirHist(leerHist().filter((x) => x.torneo.id !== torneo.id));
          const actual = parsear(leer(CLAVE_ACTUAL));
          if (esTorneo(actual) && actual.id === torneo.id) {
            try { storage.removeItem(CLAVE_ACTUAL); } catch (e) { /* nada */ }
          }
        }
        return { ok: true };
      } catch (e) {
        return { ok: false, error: ERROR_GUARDADO };
      }
    }

    return { guardar, cargar, instantaneas, archivar, guardarEnArchivo, leerArchivo };
  }

  // El mismo almacenamiento con todas las claves prefijadas: el modo ensayo usa 'ensayo-' y así
  // no puede leer, pisar ni archivar nada del torneo real ni de la lista de socios real.
  const PREFIJO_ENSAYO = 'ensayo-';
  function conPrefijo(storage, prefijo) {
    return {
      getItem: (k) => storage.getItem(prefijo + k),
      setItem: (k, v) => storage.setItem(prefijo + k, v),
      removeItem: (k) => storage.removeItem(prefijo + k),
    };
  }

  // ¿Este evento «storage» indica que OTRA ventana ha cambiado el torneo guardado?
  // (key null = el navegador vació todo el almacenamiento). `prefijo`: el del modo en que está esta ventana.
  function esCambioAjeno(ev, storage, prefijo = '') {
    if (!ev || typeof ev !== 'object') return false;
    if (storage && ev.storageArea && ev.storageArea !== storage) return false;
    return ev.key === prefijo + CLAVE_ACTUAL || ev.key === null;
  }

  const api = { crearAlmacen, esCambioAjeno, conPrefijo, PREFIJO_ENSAYO };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
