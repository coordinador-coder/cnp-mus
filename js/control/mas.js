// Pestaña Más: respaldos, resumen, torneo nuevo, mesas, modo ensayo y versión.
(function () {
  'use strict';
  const C = window.MusControl;
  if (!C) return;
  const M = window.Mus;
  const { E, h, boton, repintar } = C;
  let caja = null;
  let archivo = null;
  let moviles = null; // tarjeta «Publicar en los móviles»: se crea una vez para no borrar lo que se escribe
  let mesas = null; // lo que se está escribiendo en «Número de mesas», o null si no se ha tocado

  // Cambia el torneo por otro. Si hay parejas inscritas pide NUEVO, descarga un respaldo y archiva el actual.
  async function cambiarPor(nuevo, { titulo, texto, textoBoton }) {
    if (!C.puedeEscribir()) return false;
    if (E.torneo.parejas.length) {
      const ok = await C.confirmar({
        titulo, palabra: 'NUEVO', boton: textoBoton,
        texto: texto + ' El de ahora (' + E.torneo.parejas.length + ' parejas) se archiva y se descarga un respaldo.',
      });
      if (!ok) return false;
      if (!C.descargarRespaldo() && !E.guardado.ok) return false; // sin respaldo ni guardado se perdería
    }
    return C.sustituirTorneo(nuevo);
  }

  async function torneoNuevo() {
    if (!E.torneo.parejas.length) { C.avisar('El torneo ya está vacío: puedes empezar a inscribir'); return; }
    const ok = await cambiarPor(C.nuevoTorneo(), {
      titulo: 'Empezar un torneo nuevo', texto: 'La pantalla queda vacía para inscribir desde cero.', textoBoton: 'Archivar y empezar otro',
    });
    if (!ok) return;
    C.ir('inscripcion');
    C.avisar('Torneo nuevo. El anterior está archivado.', 'bien', 5000);
  }

  async function leerArchivo() {
    const f = archivo.files[0];
    if (!f) return { ok: false, error: 'No has elegido ningún archivo.' };
    let r;
    try { r = M.leerRespaldo(await f.text()); } catch (e) { r = { ok: false, error: 'No se ha podido leer el archivo.' }; }
    archivo.value = ''; // para poder volver a elegir el mismo archivo
    if (!r.ok) return r;
    const deEnsayo = r.torneo.modo === 'ensayo';
    if (deEnsayo && E.modo !== 'ensayo') return { ok: false, error: 'Ese respaldo es de un ensayo: entra antes en el modo ensayo.' };
    if (!deEnsayo && E.modo === 'ensayo') return { ok: false, error: 'Ese respaldo es del torneo real: sal antes del modo ensayo.' };
    return r;
  }

  async function restaurar() {
    const r = await leerArchivo();
    if (!r.ok) { C.avisar(r.error, 'error', 8000); return; }
    const n = r.torneo.parejas.length;
    const ok = await cambiarPor(r.torneo, {
      titulo: 'Restaurar un respaldo', texto: 'Se pondrá el torneo del archivo, con ' + n + ' parejas.', textoBoton: 'Restaurar el respaldo',
    });
    if (!ok) return;
    C.ir(E.torneo.fase === 'inscripcion' ? 'inscripcion' : 'partidas');
    C.avisar('Respaldo restaurado: ' + n + ' parejas', 'bien', 5000);
  }

  async function entrarEnsayo() {
    const ok = await C.confirmar({
      titulo: 'Entrar en modo ensayo', boton: 'Entrar en el ensayo',
      texto: 'Es un torneo aparte, con socios inventados, para practicar. El torneo real se queda guardado como está.',
    });
    if (ok) C.cambiarModo('ensayo');
  }

  function cambiarMesas() {
    const n = Number(mesas);
    if (C.despachar({ tipo: 'CAMBIAR_MESAS', n }).error) return;
    mesas = null;
    C.pintar();
    C.avisar(n + (n === 1 ? ' mesa disponible' : ' mesas disponibles'), 'bien');
  }

  // ---------- Corregir el nombre público (errata en el bar o en los móviles), en cualquier fase ----------
  function abrirNombre() {
    if (!C.puedeEscribir()) return;
    if (!E.torneo.parejas.length) { C.avisar('Todavía no hay parejas inscritas'); return; }
    const sel = h('select', { 'data-clave': 'nombre-pareja' }, h('option', { value: '', text: 'Elige la pareja…' }),
      E.torneo.parejas.map((p) => h('option', { value: String(p.num), text: 'Pareja ' + p.num + ' · ' + C.nombresDe(p.num) })));
    const campos = [0, 1].map(() => h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '40', disabled: true }));
    const error = h('p', { class: 'nota-error', role: 'alert', hidden: true });
    const guardar = () => {
      const num = Number(sel.value);
      const r = C.despachar({ tipo: 'CORREGIR_NOMBRE_PUBLICO', num, publicos: campos.map((c) => c.value) }, true);
      if (r.error) { error.textContent = M.legible(r.error); error.hidden = false; return; }
      C.$('dlg-nombre').close();
      C.avisar('Nombre corregido: Pareja ' + num + ' · ' + C.nombresDe(num), 'bien', 5000);
    };
    const ok = boton('Guardar nombres', 'btn-grande verde', guardar, { disabled: true });
    sel.addEventListener('change', () => {
      const p = E.torneo.parejas.find((x) => x.num === Number(sel.value));
      campos.forEach((c, i) => { c.value = p ? p.miembros[i].publico : ''; c.disabled = !p; });
      ok.disabled = !p;
      error.hidden = true;
      if (p) campos[0].focus();
    });
    campos.forEach((c) => c.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !ok.disabled) { e.preventDefault(); guardar(); } }));
    C.$('nombre-contenido').replaceChildren(
      h('h2', { text: 'Corregir un nombre' }),
      h('p', { text: 'Cambia solo cómo sale el nombre en el bar y en los móviles. No toca el número de socio ni el cuadro.' }),
      h('label', { class: 'campo' }, 'Pareja', sel),
      h('label', { class: 'campo' }, 'Primera persona', campos[0]),
      h('label', { class: 'campo' }, 'Segunda persona', campos[1]),
      error,
      h('div', { class: 'fila-botones' }, boton('Cancelar', 'btn-sec', () => C.$('dlg-nombre').close()), ok));
    C.$('dlg-nombre').showModal();
    sel.focus();
  }

  // ---------- Publicar en los móviles ----------
  const pad2 = (n) => String(n).padStart(2, '0');
  const horaSeg = (t) => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); };

  function textoMoviles() {
    const e = C.espejo.estado();
    const ens = E.modo === 'ensayo' && !C.espejo.ensayoPermitido();
    if (e === 'detenido') return { txt: 'Esta ventana ya no publica: hay otra ventana de control abierta. Cierra una de las dos (o pulsa «Usar esta ventana» arriba).', clase: 'mal' };
    if (e === 'no-disponible') return { txt: 'No disponible en este ordenador (falta la librería). El torneo funciona igual.', clase: 'mal' };
    if (e === 'desconectado') return { txt: 'Sin conexión: no has entrado. Escribe el correo y la contraseña del operador.', clase: '' };
    if (e === 'conectando') return { txt: 'Conectando…', clase: '' };
    if (e === 'sin-conexion') return { txt: 'Sin conexión: se reintenta solo cada 10 segundos. El torneo sigue igual aquí y en el bar.', clase: 'mal' };
    if (e === 'sin-permiso') return { txt: 'Error: ' + (C.espejo.ultimoError() || 'sin permiso para publicar'), clase: 'mal' };
    const ult = C.espejo.ultimoOk();
    if (ens) return { txt: 'Sesión iniciada, pero el ensayo no se publica (activa la casilla para probar con móviles).', clase: '' };
    return { txt: 'Publicando' + (ult ? ' · última ' + horaSeg(ult) : ''), clase: 'activo' };
  }

  function crearMoviles() {
    const email = h('input', { type: 'email', autocomplete: 'username', spellcheck: 'false', 'data-clave': 'moviles-email' });
    const clave = h('input', { type: 'password', autocomplete: 'current-password', 'data-clave': 'moviles-clave' });
    const campos = h('div', { class: 'columna' },
      h('label', { class: 'campo' }, 'Correo del operador', email), h('label', { class: 'campo' }, 'Contraseña', clave));
    const error = h('p', { class: 'nota-error', role: 'alert', hidden: true });
    const linea = h('p', { class: 'estado-linea', 'data-clave': 'moviles-estado', role: 'status' });
    const entrar = boton('Entrar', 'btn-grande', null, { type: 'submit', 'data-clave': 'moviles-entrar' });
    const salir = boton('Salir', 'btn-sec', async () => { await C.espejo.salir(); refrescar(); }, { 'data-clave': 'moviles-salir' });
    const casilla = h('input', { type: 'checkbox', 'data-clave': 'moviles-ensayo' });
    try { casilla.checked = C.espejo.ensayoPermitido(); } catch (e) { /* nada */ }
    casilla.addEventListener('change', () => {
      try { sessionStorage.setItem('cnp-mus-publicar-ensayo', casilla.checked ? '1' : '0'); } catch (e) { /* nada */ }
      C.espejo.permitirEnsayo(casilla.checked);
      refrescar();
    });
    const form = h('form', { class: 'columna', novalidate: true }, campos, error, h('div', { class: 'fila-botones' }, salir, entrar));
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (entrar.disabled) return;
      entrar.disabled = true;
      error.hidden = true;
      const r = await C.espejo.entrar(email.value, clave.value);
      clave.value = ''; // la contraseña no se queda en ningún sitio
      entrar.disabled = false;
      if (!r.ok) { error.textContent = r.error; error.hidden = false; }
      refrescar();
    });
    const caja2 = h('div', { class: 'tarjeta', id: 'tarjeta-moviles' }, h('h2', { text: 'Publicar en los móviles' }),
      h('p', { class: 'nota', text: 'Con internet, el torneo se copia a la página del móvil («Mi pareja») para que cada pareja vea su mesa y su rival. Si se va internet, el torneo sigue igual aquí y en el bar.' }),
      linea, form,
      h('label', { class: 'casilla' }, casilla, 'Publicar también el ensayo'),
      h('p', { class: 'nota', text: 'Solo para probar con móviles de verdad: los móviles mostrarán ENSAYO. Por defecto, el ensayo no se publica. Al desmarcar la casilla, los móviles conservan los últimos datos del ensayo hasta que vuelvas al torneo real.' }));
    caja2._refrescar = () => {
      const { txt, clase } = textoMoviles();
      linea.textContent = txt;
      linea.className = 'estado-linea ' + clase;
      const e = C.espejo.estado();
      const dentro = e === 'conectado' || e === 'conectando' || e === 'sin-conexion' || e === 'sin-permiso';
      campos.hidden = dentro;
      entrar.hidden = dentro;
      salir.hidden = !dentro;
      entrar.disabled = e === 'no-disponible' || e === 'detenido';
      casilla.checked = C.espejo.ensayoPermitido();
    };
    return caja2;
  }
  function refrescar() { if (moviles) moviles._refrescar(); }

  const opcion = (titulo, texto, fn, clase) => h('button', { type: 'button', class: 'opcion ' + (clase || ''), 'data-clave': titulo, onclick: fn },
    h('b', { text: titulo }), h('span', { text: texto }));

  function pintar() {
    const pre = window.CNP_PRECACHE;
    const inst = window.CNP_INSTALAR;
    const campoMesas = h('input', { type: 'text', inputmode: 'numeric', class: 'num', 'data-clave': 'mesas', value: mesas == null ? E.torneo.config.mesas : mesas });
    const btnMesas = boton('Cambiar', 'btn-sec', cambiarMesas, { disabled: mesas == null, 'data-clave': 'cambiar-mesas' });
    campoMesas.addEventListener('input', () => { mesas = campoMesas.value; btnMesas.disabled = false; });
    campoMesas.addEventListener('keydown', (e) => { if (e.key === 'Enter' && mesas != null) cambiarMesas(); });
    refrescar();
    repintar(caja, [
      h('div', { class: 'opciones' },
        opcion('Abrir pantalla del bar', 'Segunda ventana, para la tele', C.abrirBar),
        opcion('Descargar respaldo', 'Todo el torneo en un archivo', C.descargarRespaldo),
        opcion('Restaurar respaldo', 'Seguir desde un archivo descargado', () => archivo.click()),
        opcion('Descargar resumen (CSV)', 'Resultados para abrir en Excel', C.descargarCSV),
        E.torneo.registro.length ? opcion('Deshacer', 'Volver atrás un resultado, una retirada…', () => C.abrirDeshacer()) : null,
        E.torneo.parejas.length ? opcion('Corregir un nombre', 'Errata en el nombre que sale en el bar', abrirNombre) : null,
        h('a', { class: 'opcion', href: 'qr.html', target: '_blank', rel: 'noopener', 'data-clave': 'Imprimir QR' },
          h('b', { text: 'Imprimir QR' }), h('span', { text: 'Hoja A4 con el QR para los móviles' })),
        E.modo === 'ensayo' ? opcion('Salir del ensayo', 'Volver al torneo real', () => C.cambiarModo('real'))
          : opcion('Modo ensayo', 'Practicar con parejas inventadas', entrarEnsayo, 'naranja'),
        opcion('Torneo nuevo', 'Archiva el actual y empieza de cero', torneoNuevo, 'rojo'),
        inst && inst.disponible() ? opcion('Instalar en este ordenador', 'Para abrirla como un programa', () => inst.instalar()) : null),
      h('div', { class: 'tarjeta' }, h('h2', { text: 'Mesas' }),
        h('div', { class: 'fila-palabra' }, h('label', { class: 'campo corto' }, 'Mesas disponibles', campoMesas), btnMesas)),
      moviles,
      pre ? h('p', { class: 'nota', text: 'Versión v' + pre.VERSION + ' · ' + pre.HUELLA }) : null,
    ]);
  }

  function crear(c) {
    archivo = h('input', { type: 'file', id: 'archivo-respaldo', accept: '.json,application/json', hidden: true, 'aria-label': 'Archivo de respaldo' });
    archivo.addEventListener('change', restaurar);
    caja = h('div', { class: 'columna' });
    moviles = crearMoviles();
    c.append(archivo, caja);
    if (window.CNP_INSTALAR) window.CNP_INSTALAR.alCambiar(() => { if (C.pestanaActiva() === 'mas') C.pintar(); });
  }

  C.pestana({ id: 'mas', titulo: 'Más', crear, pintar });
  C.alReiniciar(() => { mesas = null; });
}());
