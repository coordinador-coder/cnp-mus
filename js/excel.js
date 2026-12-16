// Lectura de Excel (.xlsx, .xls) y CSV con SheetJS. Devuelve la primera hoja como filas (arrays de texto).
(function () {
  'use strict';

  const esNode = typeof module !== 'undefined';
  const socios = esNode ? require('./nucleo/socios.js') : window.Mus;

  function libreria() {
    if (esNode) return require('../vendor/xlsx.full.min.js');
    return window.XLSX;
  }

  const ERR_LEER = 'No se ha podido leer el archivo. Comprueba que es un Excel (.xlsx, .xls) o un CSV.';
  const ERR_VACIO = 'El archivo no tiene filas con datos.';

  function bytesDe(datos) {
    if (datos instanceof ArrayBuffer) return new Uint8Array(datos);
    if (ArrayBuffer.isView(datos)) return new Uint8Array(datos.buffer, datos.byteOffset, datos.byteLength);
    return null;
  }

  // Los .xlsx son ZIP ("PK") y los .xls antiguos son OLE2 (D0 CF 11 E0); lo demás se trata como texto CSV.
  function esBinario(b) {
    return (b.length > 3 && b[0] === 0x50 && b[1] === 0x4B) || (b.length > 3 && b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0);
  }

  // UTF-8 si los bytes lo son; si no, Windows-1252 (lo habitual al exportar CSV desde Excel en español).
  function decodificar(b) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, '');
    } catch (e) {
      return new TextDecoder('windows-1252').decode(b);
    }
  }

  // Un número entero se muestra tal cual ("1234", no "1,234" ni "1234.0").
  function sinFormatoEnEnteros(hoja) {
    for (const k of Object.keys(hoja)) {
      if (k[0] === '!') continue;
      const c = hoja[k];
      if (c && c.t === 'n' && Number.isInteger(c.v)) c.w = String(c.v);
    }
  }

  function leerExcel(datos) {
    const XLSX = libreria();
    const b = bytesDe(datos);
    if (!b || !b.length) throw new Error(ERR_LEER);
    let libro;
    try {
      libro = esBinario(b)
        ? XLSX.read(b, { type: 'array', raw: false })
        // CSV: raw conserva los ceros a la izquierda de los números de socio ("00123").
        : XLSX.read(decodificar(b), { type: 'string', raw: true, FS: ';' });
    } catch (e) {
      throw new Error(ERR_LEER);
    }
    const hoja = libro && libro.SheetNames && libro.SheetNames.length ? libro.Sheets[libro.SheetNames[0]] : null;
    if (!hoja) throw new Error(ERR_LEER);
    sinFormatoEnEnteros(hoja);
    let filas;
    try {
      filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '', raw: false, blankrows: false });
    } catch (e) {
      throw new Error(ERR_LEER);
    }
    // Filas con solo celdas vacías (texto en blanco) tampoco cuentan.
    filas = filas.filter((f) => f.some((c) => String(c).trim() !== ''));
    if (!filas.length) throw new Error(ERR_VACIO);
    return filas;
  }

  // La cabecera puede no ser la primera fila (títulos arriba): se buscan las 10 primeras.
  function encontrarCabecera(filas) {
    if (!Array.isArray(filas)) return null;
    for (let i = 0; i < Math.min(10, filas.length); i++) {
      if (!Array.isArray(filas[i])) continue;
      const det = socios.detectarColumnas(filas[i]);
      if (det.ok) return { indice: i, cols: det.cols };
    }
    return null;
  }

  const api = { leerExcel, encontrarCabecera };
  if (esNode) module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
