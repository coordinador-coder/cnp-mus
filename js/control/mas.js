// Pestaña Más: respaldos, resumen, torneo nuevo, mesas, modo ensayo y versión.
(function () {
  'use strict';
  const C = window.MusControl;
  if (!C) return;
  const M = window.Mus;
  const { E, h, boton, repintar } = C;
  let caja = null;
  let archivo = null;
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

  const opcion = (titulo, texto, fn, clase) => h('button', { type: 'button', class: 'opcion ' + (clase || ''), 'data-clave': titulo, onclick: fn },
    h('b', { text: titulo }), h('span', { text: texto }));

  function pintar() {
    const pre = window.CNP_PRECACHE;
    const inst = window.CNP_INSTALAR;
    const campoMesas = h('input', { type: 'text', inputmode: 'numeric', class: 'num', 'data-clave': 'mesas', value: mesas == null ? E.torneo.config.mesas : mesas });
    const btnMesas = boton('Cambiar', 'btn-sec', cambiarMesas, { disabled: mesas == null, 'data-clave': 'cambiar-mesas' });
    campoMesas.addEventListener('input', () => { mesas = campoMesas.value; btnMesas.disabled = false; });
    campoMesas.addEventListener('keydown', (e) => { if (e.key === 'Enter' && mesas != null) cambiarMesas(); });
    repintar(caja, [
      h('div', { class: 'opciones' },
        opcion('Abrir pantalla del bar', 'Segunda ventana, para la tele', C.abrirBar),
        opcion('Descargar respaldo', 'Todo el torneo en un archivo', C.descargarRespaldo),
        opcion('Restaurar respaldo', 'Seguir desde un archivo descargado', () => archivo.click()),
        opcion('Descargar resumen (CSV)', 'Resultados para abrir en Excel', C.descargarCSV),
        E.modo === 'ensayo' ? opcion('Salir del ensayo', 'Volver al torneo real', () => C.cambiarModo('real'))
          : opcion('Modo ensayo', 'Practicar con parejas inventadas', entrarEnsayo, 'naranja'),
        opcion('Torneo nuevo', 'Archiva el actual y empieza de cero', torneoNuevo, 'rojo'),
        inst && inst.disponible() ? opcion('Instalar en este ordenador', 'Para abrirla como un programa', () => inst.instalar()) : null),
      h('div', { class: 'tarjeta' }, h('h2', { text: 'Mesas' }),
        h('div', { class: 'fila-palabra' }, h('label', { class: 'campo corto' }, 'Mesas disponibles', campoMesas), btnMesas)),
      pre ? h('p', { class: 'nota', text: 'Versión v' + pre.VERSION + ' · ' + pre.HUELLA }) : null,
    ]);
  }

  function crear(c) {
    archivo = h('input', { type: 'file', id: 'archivo-respaldo', accept: '.json,application/json', hidden: true, 'aria-label': 'Archivo de respaldo' });
    archivo.addEventListener('change', restaurar);
    caja = h('div', { class: 'columna' });
    c.append(archivo, caja);
    if (window.CNP_INSTALAR) window.CNP_INSTALAR.alCambiar(() => { if (C.pestanaActiva() === 'mas') C.pintar(); });
  }

  C.pestana({ id: 'mas', titulo: 'Más', crear, pintar });
  C.alReiniciar(() => { mesas = null; });
}());
