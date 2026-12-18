// Pestaña Socios: cargar el Excel de Nubapp (solo en este ordenador) y borrarlo al terminar.
(function () {
  'use strict';
  const C = window.MusControl;
  if (!C) return;
  const M = window.Mus;
  const { E, h, boton, repintar } = C;

  const MAX_FILAS_VISTA = 10;
  let caja = null;
  let archivo = null;
  let error = null;
  let filas = null;    // último Excel leído, por si hay que corregir las columnas (no se guarda)
  let eleccion = null; // { cabecera: índice o -1, nombre, apellidos, apellido2, numero } mientras se elige a mano

  function crear(c) {
    archivo = h('input', { type: 'file', id: 'archivo-socios', accept: '.xlsx,.xls,.csv', hidden: true, 'aria-label': 'Excel de socios' });
    archivo.addEventListener('change', leerArchivo);
    caja = h('div', { class: 'columna' });
    c.append(archivo, caja);
  }

  async function leerArchivo() {
    const f = archivo.files[0];
    if (!f) return;
    error = null;
    eleccion = null;
    try {
      const datos = await f.arrayBuffer();
      archivo.value = ''; // para poder volver a elegir el mismo archivo
      filas = M.leerExcel(datos);
      const cab = M.encontrarCabecera(filas);
      if (cab) usar(cab.indice, cab.cols);
      else empezarEleccion();
    } catch (e) {
      console.warn(e);
      filas = null;
      error = e && /archivo/i.test(e.message) ? e.message : 'No se ha podido leer ese archivo. Comprueba que es el Excel de socios.';
    }
    C.pintar();
  }

  function usar(cabecera, cols) {
    if (!C.puedeEscribir()) return;
    const lista = M.filasASocios(filas.slice(cabecera + 1), cols);
    if (!lista.length) {
      error = 'No se ha encontrado ningún socio con esas columnas.';
      if (!eleccion) empezarEleccion();
      return;
    }
    const r = C.guardarSocios(lista);
    eleccion = null;
    error = r.ok ? null : 'La lista funciona, pero no se ha podido guardar en el navegador: si recargas la página habrá que cargarla otra vez.';
    C.avisar(lista.length + ' socios cargados', 'bien');
  }

  function empezarEleccion() {
    eleccion = { cabecera: 0, completo: false, nombre: null, apellidos: null, apellido2: null, numero: null };
  }

  const letra = (i) => (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

  function desplegable(clave, rotulo, columnas, opcional) {
    const s = h('select', { 'data-clave': 'col-' + clave, value: eleccion[clave] == null ? '' : String(eleccion[clave]) },
      h('option', { value: '', text: opcional ? '(no hay)' : 'Elige columna…' }), columnas);
    s.addEventListener('change', () => { eleccion[clave] = s.value === '' ? null : Number(s.value); error = null; C.pintar(); });
    return h('label', { class: 'campo' }, rotulo, s);
  }

  function panelEleccion() {
    const vista = filas.slice(0, MAX_FILAS_VISTA);
    const ancho = Math.max(...vista.map((f) => f.length));
    const cab = eleccion.cabecera >= 0 ? filas[eleccion.cabecera] : [];
    const indices = Array.from({ length: ancho }, (_, i) => i);
    const opciones = () => indices.map((i) => h('option', { value: String(i), text: 'Columna ' + letra(i) + (cab[i] ? ': ' + cab[i] : '') }));
    const radio = (i, rotulo) => h('input', { type: 'radio', name: 'cabecera', 'aria-label': rotulo, checked: eleccion.cabecera === i,
      'data-clave': 'cab-' + i, onchange: () => { eleccion.cabecera = i; C.pintar(); } });
    return h('div', { class: 'tarjeta' },
      h('h2', { text: 'No reconozco las columnas: dime cuáles son' }),
      h('p', { text: '1. Marca la fila que tiene los títulos de las columnas.' }),
      h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla' },
        h('thead', null, h('tr', null, h('th', { text: 'Títulos' }), indices.map((i) => h('th', { text: letra(i) })))),
        h('tbody', null, vista.map((f, i) => h('tr', { class: eleccion.cabecera === i ? 'elegida' : null },
          h('td', null, radio(i, 'Los títulos están en la fila ' + (i + 1))),
          indices.map((j) => h('td', { text: f[j] == null ? '' : f[j] }))))))),
      h('label', { class: 'linea' }, radio(-1, 'No hay fila de títulos'), 'No hay fila de títulos: los socios empiezan en la primera'),
      h('p', { text: '2. Di qué hay en cada columna.' }),
      h('label', { class: 'linea' }, h('input', { type: 'checkbox', checked: eleccion.completo, 'data-clave': 'col-completo',
        onchange: (ev) => { eleccion.completo = ev.target.checked; error = null; C.pintar(); } }),
      'Nombre completo (en una columna): nombre y apellidos van juntos'),
      h('div', { class: 'rejilla-campos' },
        desplegable('nombre', eleccion.completo ? 'Nombre completo' : 'Nombre', opciones()),
        eleccion.completo ? null : desplegable('apellidos', 'Apellidos (o primer apellido)', opciones()),
        eleccion.completo ? null : desplegable('apellido2', 'Segundo apellido, si va aparte', opciones(), true),
        desplegable('numero', 'N.º de socio', opciones())),
      eleccion.completo ? h('p', { class: 'nota', text: 'Se separa por el primer espacio: «Ana María Goñi» queda como nombre «Ana». Si el nombre público sale mal, corrígelo al inscribir.' }) : null,
      error ? h('p', { class: 'nota-error', role: 'alert', text: error }) : null,
      h('div', { class: 'fila-botones' },
        boton('Cancelar', 'btn-sec', () => { eleccion = null; error = null; C.pintar(); }, { 'data-clave': 'cancelar-col' }),
        boton('Usar estas columnas', 'btn-grande azul', () => {
          const r = M.columnasManuales(eleccion);
          if (r.ok) { error = null; usar(eleccion.cabecera, r.cols); } else error = r.error;
          C.pintar();
        }, { 'data-clave': 'usar-col' })));
  }

  async function borrar() {
    const ok = await C.confirmar({
      titulo: 'Borrar la lista de socios', palabra: 'BORRAR', boton: 'Borrar la lista',
      texto: 'Se borra de este ordenador. Las parejas ya inscritas no cambian. Para volver a comprobar socios habrá que cargar el Excel otra vez.',
    });
    if (!ok || !C.puedeEscribir()) return;
    filas = null;
    eleccion = null;
    error = C.borrarSocios() ? null : 'No se ha podido borrar la lista. Cierra el navegador y vuelve a intentarlo.';
    C.pintar();
    if (!error) C.avisar('Lista de socios borrada', 'bien');
  }

  function pintar() {
    const n = E.socios ? E.socios.length : 0;
    const aviso = M.avisoLista(n, E.fechaSocios, Date.now());
    const sinNumero = n ? E.socios.filter((s) => !s.numSocio).length : 0;
    repintar(caja, [
      h('div', { class: 'tarjeta' },
        h('h1', { class: 'cifra', text: n ? n + ' socios cargados' : 'No hay socios cargados' }),
        n ? h('p', { text: 'Cargados el ' + M.fechaCorta(E.fechaSocios) + ' a las ' + C.hora(E.fechaSocios) }) : null,
        aviso ? h('p', { class: 'nota-aviso', text: aviso.texto }) : null,
        sinNumero ? h('p', { class: 'nota-aviso', text: sinNumero + ' filas no tienen n.º de socio: saldrán como «NO SOCIO».' }) : null,
        error && !eleccion ? h('p', { class: 'nota-error', role: 'alert', text: error }) : null,
        h('div', { class: 'fila-botones izquierda' },
          boton(n ? 'Cargar otro Excel de socios' : 'Cargar Excel de socios', 'btn-grande azul', () => archivo.click(), { 'data-clave': 'cargar' }),
          n ? boton('Borrar lista de socios', 'btn-sec peligro', borrar, { 'data-clave': 'borrar' }) : null),
        h('p', { class: 'nota', text: 'La lista se queda solo en este ordenador: nunca se publica. Bórrala al terminar el torneo.' })),
      eleccion ? panelEleccion() : null,
      n && !eleccion ? h('div', { class: 'tarjeta' },
        h('h2', { text: 'Comprueba que se ha leído bien' }),
        h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla' },
          h('thead', null, h('tr', null, ['Apellidos', 'Nombre', 'N.º de socio', 'Así saldrá en público'].map((t) => h('th', { text: t })))),
          h('tbody', null, E.socios.slice(0, 5).map((s) => h('tr', null,
            h('td', { text: s.apellidos }), h('td', { text: s.nombre }), h('td', { class: 'num', text: s.numSocio }), h('td', { text: M.nombrePublico(s) })))))),
        filas ? boton('Las columnas están mal: elegirlas a mano', 'btn-sec', () => { empezarEleccion(); C.pintar(); }, { 'data-clave': 'a-mano' }) : null) : null,
    ]);
  }

  C.pestana({ id: 'socios', titulo: 'Socios', crear, pintar });
  C.alReiniciar(() => { filas = null; eleccion = null; error = null; });
}());
