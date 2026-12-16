// Pestaña Inscripción: buscar a los dos miembros con el teclado e inscribir la pareja.
// Escribir → flechas + Intro elige a uno → el campo se vacía → el otro → Intro otra vez inscribe. Esc vacía.
(function () {
  'use strict';
  const C = window.MusControl;
  if (!C) return;
  const M = window.Mus;
  const { E, h, boton, repintar } = C;

  const N_PRUEBA = 28;
  const MAX_RESULTADOS = 12;
  const el = {};
  let miembros = [];      // 0, 1 o 2 personas de la pareja en curso
  let editando = null;    // n.º de la pareja que se está editando
  let resultados = [];    // [{socio, motivo}]: con motivo no se puede elegir
  let marcado = -1;
  let ultima = null;      // n.º de la última pareja inscrita, en grande

  const abierta = () => E.torneo.fase === 'inscripcion';
  const completo = (m) => m.nombre + ' ' + m.apellidos;

  function crear(c) {
    el.buscar = h('input', { type: 'text', id: 'buscador', class: 'buscador', role: 'combobox', 'aria-expanded': 'false',
      'aria-controls': 'resultados', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false',
      'aria-label': 'Buscar socio', placeholder: 'Nombre, apellido o n.º de socio' });
    el.buscar.addEventListener('input', () => { buscar(); pintarResultados(); });
    el.buscar.addEventListener('keydown', tecla);
    el.resultados = h('ul', { id: 'resultados', class: 'resultados', role: 'listbox', 'aria-label': 'Socios encontrados' });
    el.pista = h('p', { class: 'pista', role: 'status' });

    el.nombre = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false' });
    el.apellidos = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false' });
    el.manual = h('form', { class: 'manual', hidden: true },
      h('label', { class: 'campo' }, 'Nombre', el.nombre),
      h('label', { class: 'campo' }, 'Apellidos', el.apellidos),
      h('button', { type: 'submit', class: 'btn-sec', text: 'Añadir como NO SOCIO' }),
      boton('Cancelar', 'btn-sec', cerrarManual));
    el.manual.addEventListener('submit', (e) => { e.preventDefault(); anadirManual(); });
    el.btnManual = boton('No está en la lista', 'btn-sec', abrirManual);

    el.avisos = h('div', { class: 'columna' });
    el.titulo = h('h2');
    el.pareja = h('div', { class: 'pareja-curso' });
    el.entrada = h('div', { class: 'tarjeta' }, el.titulo, h('div', { class: 'caja-buscador' }, el.buscar, el.resultados), el.pista, el.btnManual, el.manual, el.pareja);
    el.ultima = h('div', { class: 'ultima', role: 'status' });
    el.lista = h('div', { class: 'tarjeta lista-parejas' });
    c.append(el.avisos, h('div', { class: 'dos-columnas' },
      h('div', { class: 'columna' }, el.entrada), h('div', { class: 'columna' }, el.ultima, el.lista)));

    // Esc vacía la pareja desde cualquier sitio de la pestaña; y escribir sin foco va al buscador.
    document.addEventListener('keydown', (e) => {
      if (C.pestanaActiva() !== 'inscripcion' || C.hayDialogo() || !abierta() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (el.manual.hidden) vaciar(); else cerrarManual();
      } else if (e.key.length === 1 && e.key !== ' ' && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) {
        el.buscar.focus();
      }
    });
  }

  const enfocar = () => { if (abierta() && el.manual.hidden) el.buscar.focus(); };

  // ---------- Buscar y elegir ----------
  function buscar() {
    resultados = M.buscar(E.socios, el.buscar.value, MAX_RESULTADOS).map((socio) => {
      const num = M.parejaDeSocio(E.torneo, socio.numSocio, editando);
      const enCurso = socio.numSocio && miembros.some((m) => m.numSocio === socio.numSocio);
      return { socio, motivo: num != null ? 'ya en Pareja ' + num : enCurso ? 'ya elegido' : null };
    });
    marcado = resultados.findIndex((r) => !r.motivo);
  }

  function mover(paso) {
    let i = marcado;
    do i += paso; while (resultados[i] && resultados[i].motivo);
    if (resultados[i]) marcado = i;
    pintarResultados();
  }

  function tecla(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      mover(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return; // Intro mantenido: no debe elegir e inscribir de golpe
    if (!el.buscar.value.trim()) {
      if (miembros.length === 2) inscribir();
    } else if (resultados.length) {
      elegir(resultados[Math.max(marcado, 0)]);
    }
  }

  function elegir(r) {
    if (r.motivo) { C.avisar(completo(r.socio) + ': ' + r.motivo, 'error'); return; }
    anadir({ nombre: r.socio.nombre, apellidos: r.socio.apellidos, numSocio: r.socio.numSocio || null, publico: M.nombrePublico(r.socio) });
  }

  function anadir(m) {
    if (miembros.length >= 2) {
      C.avisar('La pareja ya está completa: borra lo escrito e Intro la inscribe; Esc la vacía', 'error');
      return false;
    }
    miembros.push(m);
    limpiarBusqueda();
    C.pintar();
    enfocar();
    return true;
  }

  function limpiarBusqueda() {
    el.buscar.value = '';
    resultados = [];
    marcado = -1;
  }

  function vaciar() {
    miembros = [];
    editando = null;
    limpiarBusqueda();
    C.pintar();
    enfocar();
  }

  // ---------- A mano ----------
  function abrirManual() {
    if (miembros.length >= 2) { C.avisar('La pareja ya está completa', 'error'); return; }
    const [nombre, ...resto] = el.buscar.value.trim().split(/\s+/);
    el.nombre.value = nombre || '';
    el.apellidos.value = resto.join(' ');
    el.manual.hidden = false;
    el.btnManual.hidden = true;
    (nombre && !resto.length ? el.apellidos : el.nombre).focus();
  }

  function cerrarManual() {
    el.manual.hidden = true;
    el.btnManual.hidden = false;
    enfocar();
  }

  function anadirManual() {
    const m = { nombre: el.nombre.value.trim(), apellidos: el.apellidos.value.trim(), numSocio: null };
    if (!m.nombre || !m.apellidos) {
      C.avisar('Escribe el nombre y los apellidos', 'error');
      (m.nombre ? el.apellidos : el.nombre).focus();
      return;
    }
    m.publico = M.nombrePublico(m);
    const repetida = M.parejaConNombre(E.torneo, m, editando);
    if (!anadir(m)) return;
    cerrarManual();
    if (repetida != null) C.avisar('Ojo: en la Pareja ' + repetida + ' ya hay alguien con ese nombre', 'atencion', 7000);
  }

  // ---------- Inscribir, editar y quitar ----------
  function inscribir() {
    if (miembros.length !== 2) return;
    const num = editando;
    const r = C.despachar(num == null ? { tipo: 'INSCRIBIR_PAREJA', miembros } : { tipo: 'EDITAR_PAREJA', num, miembros });
    if (r.error) return;
    ultima = num == null ? r.torneo.parejas[r.torneo.parejas.length - 1].num : num;
    if (num != null) C.avisar('Pareja ' + num + ' cambiada', 'bien');
    vaciar();
  }

  function editar(p) {
    if (miembros.length && editando !== p.num) { C.avisar('Termina o vacía antes la pareja que tienes a medias', 'error'); return; }
    editando = p.num;
    miembros = p.miembros.map((m) => ({ nombre: m.nombre, apellidos: m.apellidos, numSocio: m.numSocio, publico: m.publico }));
    limpiarBusqueda();
    C.pintar();
    C.$('principal').scrollTop = 0;
    enfocar();
  }

  async function quitar(p) {
    const ok = await C.confirmar({
      titulo: 'Quitar la Pareja ' + p.num, boton: 'Quitar la Pareja ' + p.num,
      texto: C.nombresDe(p.num) + '. El número ' + p.num + ' no se vuelve a usar.',
    });
    if (!ok || C.despachar({ tipo: 'QUITAR_PAREJA', num: p.num }).error) return;
    if (ultima === p.num) ultima = null;
    if (editando === p.num) vaciar();
    C.pintar();
  }

  function rellenar() {
    const faltan = N_PRUEBA - E.torneo.parejas.length;
    const libres = M.sociosDeEnsayo(210).filter((s) => M.parejaDeSocio(E.torneo, s.numSocio) == null);
    for (let i = 0; i < faltan; i++) {
      if (C.despachar({ tipo: 'INSCRIBIR_PAREJA', miembros: libres.slice(2 * i, 2 * i + 2) }).error) return;
    }
    vaciar();
  }

  // ---------- Pintar ----------
  function textoPista() {
    if (resultados.length === MAX_RESULTADOS) return 'Hay más: sigue escribiendo para afinar.';
    if (resultados.length) return 'Flechas para moverte, Intro para elegir.';
    if (el.buscar.value.trim().length >= 2) {
      return E.socios ? 'Nadie con ese nombre en la lista.' : 'No hay lista cargada: usa «No está en la lista».';
    }
    if (miembros.length === 2) return editando == null ? 'Intro inscribe la pareja. Esc la vacía.' : 'Intro guarda los cambios. Esc los descarta.';
    return miembros.length ? 'Ahora busca al segundo miembro.' : 'Busca al primer miembro.';
  }

  function pintarResultados() {
    el.resultados.replaceChildren(...resultados.map((r, i) => h('li', {
      id: 'res-' + i, role: 'option', class: r.motivo ? 'inscrito' : null,
      'aria-selected': String(i === marcado), 'aria-disabled': r.motivo ? 'true' : null,
      onpointerdown: (e) => e.preventDefault(), // el foco se queda en el buscador
      onclick: () => elegir(r),
    },
    h('span', null, h('b', { text: r.socio.apellidos.toLocaleUpperCase('es') }), ', ' + r.socio.nombre + (r.socio.numSocio ? ' · ' + r.socio.numSocio : '')),
    r.motivo ? h('em', { text: r.motivo }) : null)));
    el.buscar.setAttribute('aria-expanded', String(resultados.length > 0));
    if (marcado >= 0) {
      el.buscar.setAttribute('aria-activedescendant', 'res-' + marcado);
      el.resultados.children[marcado].scrollIntoView({ block: 'nearest' });
    } else {
      el.buscar.removeAttribute('aria-activedescendant');
    }
    el.pista.textContent = textoPista();
  }

  function hueco(i) {
    const m = miembros[i];
    const rotulo = h('span', { class: 'etiqueta', text: 'Miembro ' + (i + 1) });
    if (!m) return h('div', { class: 'hueco vacio' }, rotulo, h('span', { text: 'por elegir' }));
    const pub = h('input', { type: 'text', 'data-clave': 'publico-' + i, value: m.publico, autocomplete: 'off', spellcheck: 'false' });
    pub.addEventListener('input', () => { m.publico = pub.value; });
    pub.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enfocar(); } });
    return h('div', { class: 'hueco' },
      h('div', { class: 'cab-hueco' }, rotulo,
        m.numSocio == null ? h('span', { class: 'no-socio', text: 'NO SOCIO' }) : h('span', { class: 'num', text: 'Socio ' + m.numSocio }),
        boton('Cambiar', 'btn-sec', () => { miembros.splice(i, 1); C.pintar(); enfocar(); }, { 'aria-label': 'Cambiar a ' + m.nombre })),
      h('b', { text: completo(m) }),
      h('label', { class: 'campo' }, 'Así saldrá en público', pub));
  }

  function fila(p) {
    const n = p.num;
    return h('li', { class: n === editando ? 'en-edicion' : null },
      h('b', { class: 'num numero', text: n }),
      h('span', { class: 'quienes' }, p.miembros.map((m) => h('span', null, m.publico, m.socio ? null : h('span', { class: 'no-socio', text: 'NO SOCIO' })))),
      abierta() ? boton('Editar', 'btn-sec', () => editar(p), { 'data-clave': 'editar-' + n, 'aria-label': 'Editar la Pareja ' + n }) : null,
      abierta() ? boton('Quitar', 'btn-sec peligro', () => quitar(p), { 'data-clave': 'quitar-' + n, 'aria-label': 'Quitar la Pareja ' + n }) : null);
  }

  function pintarAvisos(n) {
    if (!abierta()) {
      repintar(el.avisos, [h('div', { class: 'franja-aviso', text: 'La inscripción está cerrada: el sorteo ya se ha confirmado.' })]);
      return;
    }
    const aviso = M.avisoLista(E.socios ? E.socios.length : 0, E.fechaSocios, Date.now());
    const sobran = n - M.MAX_PAREJAS;
    repintar(el.avisos, [
      aviso ? h('div', { class: 'franja-aviso ' + aviso.tipo, role: 'status' }, h('span', { text: aviso.texto }),
        boton(aviso.tipo === 'vieja' ? 'Cargar la de hoy' : 'Cargar la lista de socios', 'btn-sec', () => C.ir('socios'), { 'data-clave': 'ir-socios' })) : null,
      sobran > 0 ? h('div', { class: 'franja-aviso sin-lista', role: 'alert', text: 'Máximo ' + M.MAX_PAREJAS + ' parejas: quita ' + sobran + ' para poder sortear.' }) : null,
      E.torneo.propuesta ? h('div', { class: 'franja-aviso vieja', text: 'Hay un sorteo propuesto. Si cambias alguna pareja habrá que volver a sortear.' }) : null,
    ]);
  }

  function pintar() {
    const t = E.torneo;
    const n = t.parejas.length;
    pintarAvisos(n);

    el.entrada.hidden = !abierta();
    el.titulo.textContent = editando == null ? 'Nueva pareja' : 'Cambiar la Pareja ' + editando;
    const antes = marcado; // repintar no debe mover lo que ya estaba marcado con las flechas
    buscar();
    if (resultados[antes] && !resultados[antes].motivo) marcado = antes;
    pintarResultados();
    repintar(el.pareja, [hueco(0), hueco(1),
      boton(editando == null ? 'Inscribir pareja' : 'Guardar cambios', 'btn-grande verde', inscribir, { disabled: miembros.length !== 2, 'data-clave': 'inscribir' }),
      miembros.length || editando != null
        ? boton(editando == null ? 'Vaciar (Esc)' : 'Dejarla como estaba (Esc)', 'btn-sec', vaciar, { 'data-clave': 'vaciar' }) : null]);

    const u = abierta() && t.parejas.find((p) => p.num === ultima);
    el.ultima.hidden = !u;
    el.ultima.replaceChildren(...(u ? [h('b', { text: 'Pareja ' + u.num }), h('span', { text: C.nombresDe(u.num) })] : []));
    const noSocios = t.parejas.reduce((s, p) => s + p.miembros.filter((m) => !m.socio).length, 0);
    repintar(el.lista, [
      h('h2', null, n + (n === 1 ? ' pareja inscrita' : ' parejas inscritas'), noSocios ? h('span', { class: 'no-socio', text: noSocios + ' NO SOCIO' }) : null),
      E.modo === 'ensayo' && abierta() && n < N_PRUEBA ? boton('Rellenar 28 parejas de prueba', 'btn-sec', rellenar, { 'data-clave': 'rellenar' }) : null,
      n ? h('ol', { class: 'parejas' }, t.parejas.slice().reverse().map(fila)) : h('p', { class: 'nota', text: 'Todavía no hay ninguna.' }),
    ]);
  }

  C.pestana({ id: 'inscripcion', titulo: 'Inscripción', crear, pintar, alEntrar: enfocar, cuenta: () => E.torneo.parejas.length || null });
  C.alReiniciar(() => {
    miembros = [];
    editando = null;
    ultima = null;
    limpiarBusqueda();
    el.manual.hidden = true;
    el.btnManual.hidden = false;
  });
}());
