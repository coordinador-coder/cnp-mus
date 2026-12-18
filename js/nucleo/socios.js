(function () {
  'use strict';

  // minúsculas, sin tildes ni diéresis, ñ -> n, espacios juntados
  function normalizar(texto) {
    return String(texto == null ? '' : texto)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // Encabezado -> forma comparable: sin tildes, sin º ª ° ni signos, espacios juntados.
  const clave = (h) => normalizar(h).replace(/[ºª°.,:;_\-/]/g, ' ').replace(/\s+/g, ' ').trim();

  // Primero se busca un título claro de número de socio; solo si no hay, valen los genéricos
  // («Socio» puede ser una columna sí/no que va antes de «Nº socio»).
  const SIN_NUMERO = ['n socio', 'no socio', 'num socio', 'numero socio', 'n de socio', 'num de socio', 'numero de socio',
    'cod socio', 'codigo socio', 'codigo de socio'];
  const SIN_NUMERO_GENERICO = ['numero', 'num', 'n', 'socio', 'codigo'];
  const SIN_NOMBRE = ['nombre'];
  const SIN_COMPLETO = ['nombre completo', 'nombre y apellidos', 'nombre apellidos', 'apellidos y nombre', 'apellidos nombre'];
  const SIN_APELLIDOS = ['apellidos', 'apellido'];
  const SIN_AP1 = ['primer apellido', 'apellido 1', 'apellido1', '1 apellido', '1er apellido'];
  const SIN_AP2 = ['segundo apellido', 'apellido 2', 'apellido2', '2 apellido', '2o apellido'];

  function detectarColumnas(cabecera) {
    const cab = (cabecera || []).map(clave);
    const hallar = (lista) => cab.findIndex((h) => lista.includes(h));
    const nombre = hallar(SIN_NOMBRE);
    const fuerte = hallar(SIN_NUMERO);
    const numero = fuerte >= 0 ? fuerte : hallar(SIN_NUMERO_GENERICO);
    const apellidos = hallar(SIN_APELLIDOS);
    const apellido1 = hallar(SIN_AP1);
    const apellido2 = hallar(SIN_AP2);
    const completo = hallar(SIN_COMPLETO);
    // Una sola columna con el nombre completo, si no hay nombre y apellidos por separado.
    if (completo >= 0 && (nombre < 0 || (apellidos < 0 && apellido1 < 0))) {
      return numero < 0 ? { ok: false, faltan: ['numero'] } : { ok: true, cols: { numero, completo } };
    }
    const faltan = [];
    if (nombre < 0) faltan.push('nombre');
    if (apellidos < 0 && apellido1 < 0) faltan.push('apellidos');
    if (numero < 0) faltan.push('numero');
    if (faltan.length) return { ok: false, faltan };
    const cols = { nombre, numero };
    if (apellidos >= 0) cols.apellidos = apellidos;
    if (apellido1 >= 0) cols.apellido1 = apellido1;
    if (apellido2 >= 0) cols.apellido2 = apellido2;
    return { ok: true, cols };
  }

  const texto = (v) => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();

  // «Ana María Goñi» -> nombre «Ana», apellidos «María Goñi» (por el primer espacio: luego se corrige a mano
  // el nombre público si hace falta). «Goñi Arraiza, Pedro» -> nombre «Pedro», apellidos «Goñi Arraiza».
  // Nubapp lo da todo EN MAYÚSCULAS: «OCHOA DE ALDA» -> «Ochoa de Alda». Lo que no va en mayúsculas se respeta.
  function sinMayusculas(t) {
    if (!/\p{L}/u.test(t) || t !== t.toLocaleUpperCase('es')) return t;
    return t.split(' ').map((p, i) => (i > 0 && PARTICULAS.includes(normalizar(p)) ? p.toLocaleLowerCase('es') : capitalizar(p))).join(' ');
  }

  function partirCompleto(v) {
    const t = sinMayusculas(texto(v));
    const coma = t.indexOf(',');
    if (coma >= 0) return { nombre: texto(t.slice(coma + 1)), apellidos: texto(t.slice(0, coma)) };
    const esp = t.indexOf(' ');
    return esp < 0 ? { nombre: t, apellidos: '' } : { nombre: t.slice(0, esp), apellidos: texto(t.slice(esp + 1)) };
  }

  function filasASocios(filas, cols) {
    const out = [];
    for (const fila of filas || []) {
      if (!Array.isArray(fila)) continue;
      const numSocio = String(fila[cols.numero] == null ? '' : fila[cols.numero]).replace(/\s+/g, '');
      if (cols.completo != null) {
        const p = partirCompleto(fila[cols.completo]);
        if (!p.nombre && !numSocio) continue;
        out.push({ nombre: p.nombre, apellidos: p.apellidos, numSocio });
        continue;
      }
      const nombre = texto(fila[cols.nombre]);
      if (!nombre && !numSocio) continue;
      let apellidos;
      if (cols.apellido1 != null) {
        apellidos = [texto(fila[cols.apellido1]), cols.apellido2 != null ? texto(fila[cols.apellido2]) : '']
          .filter(Boolean).join(' ');
      } else {
        apellidos = texto(fila[cols.apellidos]);
      }
      out.push({ nombre, apellidos, numSocio });
    }
    return out;
  }

  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  // Número de socio igual al buscado: sin mayúsculas ni espacios y, si son solo cifras, sin ceros a la izquierda.
  const sinCeros = (n) => (/^\d+$/.test(n) ? n.replace(/^0+(?=\d)/, '') : n);
  function mismoNumero(numSocio, q) {
    if (numSocio == null) return false;
    const n = normalizar(numSocio).replace(/\s/g, '');
    return !!n && sinCeros(n) === sinCeros(q.replace(/\s/g, ''));
  }

  function buscar(socios, consulta, max = 12) {
    const q = normalizar(consulta);
    if (!q) return [];
    let res;
    if (/^\d+$/.test(q)) {
      res = (socios || []).filter((s) => mismoNumero(s.numSocio, q));
    } else {
      if (q.replace(/\s/g, '').length < 2) return [];
      const palabras = q.split(' ');
      res = (socios || []).filter((s) => {
        if (mismoNumero(s.numSocio, q)) return true;
        const t = normalizar((s.nombre || '') + ' ' + (s.apellidos || ''));
        return palabras.every((p) => t.includes(p));
      });
    }
    res = res.slice().sort((a, b) =>
      cmp(normalizar(a.apellidos), normalizar(b.apellidos)) || cmp(normalizar(a.nombre), normalizar(b.nombre)));
    return res.slice(0, max);
  }

  const PARTICULAS = ['de', 'del', 'la', 'las', 'los', 'y', 'san'];

  function capitalizar(p) {
    return p.charAt(0).toLocaleUpperCase('es') + p.slice(1).toLocaleLowerCase('es');
  }

  // Primer apellido real: las partículas se unen a la palabra que las sigue.
  // Partículas en minúscula salvo si abren el apellido ("De la Fuente").
  function primerApellido(texto) {
    const pal = texto.split(/\s+/).filter(Boolean);
    const out = [];
    for (let i = 0; i < pal.length; i++) {
      const esPart = PARTICULAS.includes(normalizar(pal[i]));
      out.push(!esPart || i === 0 ? capitalizar(pal[i]) : pal[i].toLocaleLowerCase('es'));
      if (!esPart) break;
    }
    return out.join(' ');
  }

  function nombrePublico(socio) {
    const nombre = texto(socio.nombre).split(' ').filter(Boolean).map(capitalizar).join(' ');
    const ap = primerApellido(texto(socio.apellido1 != null && texto(socio.apellido1) ? socio.apellido1 : socio.apellidos));
    return [nombre, ap].filter(Boolean).join(' ');
  }

  const NOMBRES = ['Iker', 'Amaia', 'Unai', 'Maite', 'Jon', 'Nerea', 'Aitor', 'Itziar', 'Mikel', 'Leire', 'Xabier', 'Ainhoa', 'Pedro', 'Carmen', 'Javier'];
  const APELLIDOS = ['Etxeberria Goñi', 'Urdangarin Saez', 'Garcia Lopez', 'Zubiri Arana', 'Martinez Ruiz', 'Iturralde Perez', 'Otegi Mendia',
    'Fernandez Sola', 'Lasa Aizpurua', 'Sanchez Mena', 'Ugarte Beltran', 'Ochoa de Alda', 'Aranburu Gil', 'Jimenez Lizarraga'];

  // Socios falsos y deterministas: número "E001", "E002"... (hasta 210 nombres distintos).
  function sociosDeEnsayo(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({
        nombre: NOMBRES[i % NOMBRES.length],
        apellidos: APELLIDOS[i % APELLIDOS.length],
        numSocio: 'E' + String(i + 1).padStart(3, '0'),
      });
    }
    return out;
  }

  const api = { normalizar, detectarColumnas, filasASocios, buscar, nombrePublico, sociosDeEnsayo };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
