// Canal entre la pantalla de control y la del bar (segunda ventana del portátil, en la tele).
// Usa postMessage sobre la referencia de window.open / window.opener: funciona también en file://.
// A la ventana del bar solo viaja vistaPublica(torneo), nunca el torneo (que lleva números de socio).
(function () {
  'use strict';

  const APP = 'cnp-mus';
  const NOMBRE_VENTANA = 'cnp-mus-bar';
  let bar = null; // ventana del bar (si la conocemos)
  let control = null; // en el bar: control nuevo que se ha identificado tras cerrarse el que lo abrió

  function abrirBar() {
    if (bar && !bar.closed) {
      try { bar.focus(); } catch (e) { /* nada */ }
      return bar;
    }
    const opciones = 'popup,width=1280,height=800,left=40,top=40,menubar=no,toolbar=no,location=no,status=no';
    // Tras recargar control se pierde la referencia: se intenta recuperar la ventana ya abierta
    // (mismo nombre) sin recargarla, para no perder la pantalla completa (F11).
    let w = null;
    try { w = window.open('', NOMBRE_VENTANA, opciones); } catch (e) { w = null; }
    if (w) {
      let cargada = true; // si no se puede mirar (file://, otro origen) se supone cargada
      try { cargada = w.location.href !== 'about:blank'; } catch (e) { cargada = true; }
      bar = w;
      if (cargada) {
        try { w.focus(); } catch (e) { /* nada */ }
      } else {
        w.location.href = 'bar.html';
      }
      return bar;
    }
    bar = window.open('bar.html', NOMBRE_VENTANA, opciones);
    return bar;
  }

  function hayBar() {
    return !!(bar && !bar.closed);
  }

  function enviarEstado(torneo) {
    if (!hayBar()) return false;
    try {
      bar.postMessage({ app: APP, tipo: 'estado', de: 'control', vista: torneo ? window.Mus.vistaPublica(torneo) : null }, '*');
      return true;
    } catch (e) {
      return false;
    }
  }

  const viva = (w) => { try { return !!w && !w.closed; } catch (e) { return false; } };

  // Para la ventana del bar: ¿hay una ventana de control viva (la que lo abrió o una nueva)?
  function hayControl() {
    return viva(window.opener) || viva(control);
  }

  // Para la ventana del bar: pide el estado a la de control.
  function pedirEstado() {
    const destino = viva(window.opener) ? window.opener : (viva(control) ? control : null);
    if (!destino) return false;
    try { destino.postMessage({ app: APP, tipo: 'pedir-estado' }, '*'); return true; } catch (e) { return false; }
  }

  // ¿Es la ventana del bar que abrimos nosotros? También vale si la abrió esta misma pestaña
  // antes de recargarse (su `opener` sigue siendo esta ventana). `opener` se puede leer entre orígenes.
  function esNuestroBar(w) {
    if (!w || w === window) return false;
    if (w === bar) return true;
    try { return w.opener === window; } catch (e) { return false; }
  }

  // fn(mensaje, evento) para cada mensaje de esta app que venga de una ventana conocida:
  // en control, del bar que abrimos; en el bar, de la ventana que lo abrió. Si esa ya no vive
  // (se cerró el control y se abrió otro), el bar acepta el estado de una ventana que se
  // identifica como control, y desde entonces habla con ella. Cualquier otra se ignora.
  function alRecibir(fn) {
    window.addEventListener('message', (ev) => {
      const m = ev.data;
      if (!m || typeof m !== 'object' || m.app !== APP) return;
      let deControl = !!window.opener && ev.source === window.opener;
      if (!deControl && ev.source && ev.source === control && viva(control)) deControl = true;
      if (!deControl && !viva(window.opener) && m.de === 'control' && m.tipo === 'estado' && viva(ev.source)) {
        control = ev.source;
        deControl = true;
      }
      if (!deControl && !esNuestroBar(ev.source)) return;
      if (m.tipo === 'pedir-estado' && !deControl) bar = ev.source; // reconexión tras recargar control
      fn(m, ev);
    });
  }

  const api = { abrirBar, enviarEstado, alRecibir, pedirEstado, hayBar, hayControl };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Mus = Object.assign(window.Mus || {}, api);
})();
