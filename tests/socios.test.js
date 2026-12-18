const test = require('node:test');
const assert = require('node:assert');
const S = require('../js/nucleo/socios.js');

test('normalizar: minúsculas, sin tildes, ñ->n, espacios juntados', () => {
  assert.strictEqual(S.normalizar('  GOÑI   Arráiza Güemes '), 'goni arraiza guemes');
  assert.strictEqual(S.normalizar(null), '');
});

test('detectarColumnas: apellidos juntos, con mayúsculas y tildes', () => {
  const r = S.detectarColumnas(['Nº Socio', 'NOMBRE', 'APELLIDOS', 'Teléfono']);
  assert.deepStrictEqual(r, { ok: true, cols: { numero: 0, nombre: 1, apellidos: 2 } });
});

test('detectarColumnas: apellidos en dos columnas', () => {
  const r = S.detectarColumnas(['Socio', 'Nombre', 'Primer apellido', 'Segundo apellido', 'Email']);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.cols.numero, 0);
  assert.strictEqual(r.cols.nombre, 1);
  assert.strictEqual(r.cols.apellido1, 2);
  assert.strictEqual(r.cols.apellido2, 3);
});

test('detectarColumnas: faltan columnas', () => {
  assert.deepStrictEqual(S.detectarColumnas(['Nombre', 'Email']), { ok: false, faltan: ['apellidos', 'numero'] });
  assert.deepStrictEqual(S.detectarColumnas(['x']).faltan, ['nombre', 'apellidos', 'numero']);
});

test('detectarColumnas: sinónimos de número', () => {
  for (const h of ['nº socio', 'n socio', 'numero', 'num socio', 'socio', 'codigo', 'Código', 'Número']) {
    const r = S.detectarColumnas(['Nombre', 'Apellidos', h]);
    assert.strictEqual(r.ok, true, h);
    assert.strictEqual(r.cols.numero, 2, h);
  }
});

test('filasASocios: ignora filas vacías, numSocio como texto sin espacios, apellidos en dos columnas', () => {
  const cols = { numero: 0, nombre: 1, apellido1: 2, apellido2: 3 };
  const socios = S.filasASocios([
    [1234, 'Mikel', 'Goñi', 'Arraiza'],
    ['', '', '', ''],
    [' 12 34 ', ' Ana ', 'Ruiz', ''],
    [null, null, null, null],
    ['77', '', '', ''],
    [],
  ], cols);
  assert.deepStrictEqual(socios[0], { nombre: 'Mikel', apellidos: 'Goñi Arraiza', numSocio: '1234' });
  assert.deepStrictEqual(socios[1], { nombre: 'Ana', apellidos: 'Ruiz', numSocio: '1234' });
  assert.strictEqual(socios.length, 3);
  assert.strictEqual(socios[2].numSocio, '77');
});

test('filasASocios: apellidos en una columna', () => {
  const s = S.filasASocios([['5', 'MIKEL', 'GOÑI ARRAIZA']], { numero: 0, nombre: 1, apellidos: 2 });
  assert.deepStrictEqual(s, [{ nombre: 'MIKEL', apellidos: 'GOÑI ARRAIZA', numSocio: '5' }]);
});

const LISTA = [
  { nombre: 'Mikel', apellidos: 'GOÑI ARRAIZA', numSocio: '1234' },
  { nombre: 'Ana', apellidos: 'Goñi Soto', numSocio: '55' },
  { nombre: 'Luis', apellidos: 'Aguirre Pérez', numSocio: '12345' },
  { nombre: 'Mikel', apellidos: 'Aguirre Lasa', numSocio: '9' },
];

test('buscar: por apellido sin tilde', () => {
  const r = S.buscar(LISTA, 'goni');
  assert.deepStrictEqual(r.map((x) => x.numSocio), ['1234', '55']);
});

test('buscar: todas las palabras deben aparecer', () => {
  const r = S.buscar(LISTA, 'mikel goñi');
  assert.deepStrictEqual(r.map((x) => x.numSocio), ['1234']);
  assert.deepStrictEqual(S.buscar(LISTA, 'goni mikel').map((x) => x.numSocio), ['1234']);
  assert.deepStrictEqual(S.buscar(LISTA, 'mikel luis'), []);
});

test('buscar: solo dígitos busca número exacto', () => {
  assert.deepStrictEqual(S.buscar(LISTA, '1234').map((x) => x.numSocio), ['1234']);
  assert.deepStrictEqual(S.buscar(LISTA, '9').map((x) => x.numSocio), ['9']);
  assert.deepStrictEqual(S.buscar(LISTA, '123'), []);
});

test('buscar: menos de 2 caracteres o vacío devuelve []', () => {
  assert.deepStrictEqual(S.buscar(LISTA, 'm'), []);
  assert.deepStrictEqual(S.buscar(LISTA, ' m '), []);
  assert.deepStrictEqual(S.buscar(LISTA, ''), []);
  assert.deepStrictEqual(S.buscar(LISTA, null), []);
});

test('buscar: ordenado por apellidos y nombre, y respeta max', () => {
  const r = S.buscar(LISTA, 'mi');
  assert.deepStrictEqual(r.map((x) => x.numSocio), ['9', '1234']);
  assert.strictEqual(S.buscar(LISTA, 'ag', 1).length, 1);
  const muchos = Array.from({ length: 30 }, (_, i) => ({ nombre: 'Juan' + i, apellidos: 'Perez', numSocio: String(i + 100) }));
  assert.strictEqual(S.buscar(muchos, 'perez').length, 12);
});

test('nombrePublico', () => {
  assert.strictEqual(S.nombrePublico({ nombre: 'MIKEL', apellidos: 'GOÑI ARRAIZA' }), 'Mikel Goñi');
  assert.strictEqual(S.nombrePublico({ nombre: 'ana', apellidos: 'DE LA FUENTE RUIZ' }), 'Ana De la Fuente');
  assert.strictEqual(S.nombrePublico({ nombre: 'Jon', apellidos: 'del Río Sanz' }), 'Jon Del Río');
  assert.strictEqual(S.nombrePublico({ nombre: 'Jon', apellidos: 'SAN MARTIN LOPEZ' }), 'Jon San Martin');
  assert.strictEqual(S.nombrePublico({ nombre: 'ROSA MARIA', apellidos: 'LOPEZ' }), 'Rosa Maria Lopez');
  assert.strictEqual(S.nombrePublico({ nombre: 'Luis', apellidos: '' }), 'Luis');
});

test('nombrePublico: con apellido1 separado usa apellido1', () => {
  assert.strictEqual(S.nombrePublico({ nombre: 'MIKEL', apellido1: 'GOÑI', apellido2: 'ARRAIZA', apellidos: 'GOÑI ARRAIZA' }), 'Mikel Goñi');
  assert.strictEqual(S.nombrePublico({ nombre: 'ANA', apellido1: 'DE LA FUENTE', apellido2: 'RUIZ' }), 'Ana De la Fuente');
});

test('sociosDeEnsayo: deterministas, ids E001.., únicos y distinguibles', () => {
  const a = S.sociosDeEnsayo(40);
  assert.strictEqual(a.length, 40);
  assert.deepStrictEqual(a, S.sociosDeEnsayo(40));
  assert.strictEqual(a[0].numSocio, 'E001');
  assert.strictEqual(a[39].numSocio, 'E040');
  assert.strictEqual(new Set(a.map((s) => s.numSocio)).size, 40);
  assert.strictEqual(new Set(a.map((s) => s.nombre + ' ' + s.apellidos)).size, 40);
  for (const s of a) assert.ok(s.nombre && s.apellidos);
  assert.deepStrictEqual(S.sociosDeEnsayo(0), []);
  assert.strictEqual(S.sociosDeEnsayo(150).length, 150);
  assert.strictEqual(S.sociosDeEnsayo(150)[149].numSocio, 'E150');
});

test('detectarColumnas: «Nº socio» gana a una columna «Socio» (sí/no) que va antes', () => {
  const r = S.detectarColumnas(['Nombre', 'Apellidos', 'Socio', 'Nº socio']);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.cols.numero, 3);
  for (const h of ['Número de socio', 'Num. socio', 'N.º socio', 'Código socio']) {
    assert.strictEqual(S.detectarColumnas(['Socio', 'Nombre', 'Apellidos', h]).cols.numero, 3, h);
  }
  // Sin una columna de número clara, «Socio» sigue valiendo.
  assert.strictEqual(S.detectarColumnas(['Nombre', 'Apellidos', 'Socio']).cols.numero, 2);
});

test('detectarColumnas: acepta una sola columna de nombre completo', () => {
  for (const h of ['Nombre y apellidos', 'Nombre completo', 'NOMBRE Y APELLIDOS', 'Apellidos, nombre']) {
    const r = S.detectarColumnas(['Nº socio', h, 'Teléfono']);
    assert.deepStrictEqual(r, { ok: true, cols: { numero: 0, completo: 1 } }, h);
  }
  // Si hay nombre y apellidos por separado, se usan esas.
  assert.deepStrictEqual(S.detectarColumnas(['Nº socio', 'Nombre completo', 'Nombre', 'Apellidos']).cols,
    { numero: 0, nombre: 2, apellidos: 3 });
  assert.deepStrictEqual(S.detectarColumnas(['Nombre completo', 'Email']), { ok: false, faltan: ['numero'] });
});

test('filasASocios: nombre completo en una columna, partido por el primer espacio (o por la coma)', () => {
  const r = S.filasASocios([
    ['17', '  Ana  María Goñi Arraiza '],
    ['18', 'Goñi Arraiza, Pedro'],
    ['19', 'Iker'],
    ['', ''],
  ], { numero: 0, completo: 1 });
  assert.deepStrictEqual(r, [
    { nombre: 'Ana', apellidos: 'María Goñi Arraiza', numSocio: '17' },
    { nombre: 'Pedro', apellidos: 'Goñi Arraiza', numSocio: '18' },
    { nombre: 'Iker', apellidos: '', numSocio: '19' },
  ]);
});

test('buscar: el número ignora los ceros a la izquierda', () => {
  const lista = [
    { nombre: 'Ana', apellidos: 'Uno', numSocio: '00123' },
    { nombre: 'Bea', apellidos: 'Dos', numSocio: '456' },
    { nombre: 'Cris', apellidos: 'Tres', numSocio: '1230' },
  ];
  assert.deepStrictEqual(S.buscar(lista, '123').map((x) => x.numSocio), ['00123']);
  assert.deepStrictEqual(S.buscar(lista, '0123').map((x) => x.numSocio), ['00123']);
  assert.deepStrictEqual(S.buscar(lista, '000456').map((x) => x.numSocio), ['456']);
  assert.deepStrictEqual(S.buscar(lista, '0'), []);
});

test('buscar: un número con letras se encuentra exacto, sin importar mayúsculas', () => {
  const lista = [
    { nombre: 'Ana', apellidos: 'Uno', numSocio: 'A-17' },
    { nombre: 'Bea', apellidos: 'Dos', numSocio: 'E001' },
    { nombre: 'Cris', apellidos: 'Tres', numSocio: 'E0011' },
  ];
  assert.deepStrictEqual(S.buscar(lista, 'e001').map((x) => x.numSocio), ['E001']);
  assert.deepStrictEqual(S.buscar(lista, 'a-17').map((x) => x.numSocio), ['A-17']);
  assert.deepStrictEqual(S.buscar(lista, 'bea').map((x) => x.numSocio), ['E001']);
});
