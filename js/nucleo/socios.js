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

  const SIN_NUMERO = ['n socio', 'no socio', 'numero', 'num socio', 'numero socio', 'num', 'n', 'socio', 'codigo', 'cod socio', 'codigo socio'];
  const SIN_NOMBRE = ['nombre'];
  const SIN_APELLIDOS = ['apellidos', 'apellido'];
  const SIN_AP1 = ['primer apellido', 'apellido 1', 'apellido1', '1 apellido', '1er apellido'];
  const SIN_AP2 = ['segundo apellido', 'apellido 2', 'apellido2', '2 apellido', '2o apellido'];

  function detectarColumnas(cabecera) {
    const cab = (cabecera || []).map(clave);
    const hallar = (lista) => cab.findIndex((h) => lista.includes(h));
    const nombre = hallar(SIN_NOMBRE);
    const numero = hallar(SIN_NUMERO);
    const apellidos = hallar(SIN_APELLIDOS);
    const apellido1 = hallar(SIN_AP1);
    const apellido2 = hallar(SIN_AP2);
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

  function filasASocios(filas, cols) {
    const out = [];
    for (const fila of filas || []) {
      if (!Array.isArray(fila)) continue;
      const nombre = texto(fila[cols.nombre]);
      const numSocio = String(fila[cols.numero] == null ? '' : fila[cols.numero]).replace(/\s+/g, '');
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

  function buscar(socios, consulta, max = 12) {
    const q = normalizar(consulta);
    if (!q) return [];
    let res;
    if (/^\d+$/.test(q)) {
      res = (socios || []).filter((s) => String(s.numSocio) === q);
    } else {
      if (q.replace(/\s/g, '').length < 2) return [];
      const palabras = q.split(' ');
      res = (socios || []).filter((s) => {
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
