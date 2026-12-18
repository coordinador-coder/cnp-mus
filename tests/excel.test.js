const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('../vendor/xlsx.full.min.js');
const { leerExcel, encontrarCabecera } = require('../js/excel.js');
const S = require('../js/nucleo/socios.js');

function xlsxEn(filas, fmt = 'xlsx') {
  const ws = XLSX.utils.aoa_to_sheet(filas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Socios');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: fmt });
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}
const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

const CAB = ['Nº Socio', 'NOMBRE', 'APELLIDOS', 'Email'];

test('xlsx -> filas -> detectarColumnas -> filasASocios conserva la ñ', () => {
  const filas = leerExcel(xlsxEn([CAB, ['1234', 'Mikel', 'GOÑI ARANA', 'a@b.c']]));
  const det = S.detectarColumnas(filas[0]);
  assert.strictEqual(det.ok, true);
  assert.deepStrictEqual(S.filasASocios(filas.slice(1), det.cols),
    [{ nombre: 'Mikel', apellidos: 'GOÑI ARANA', numSocio: '1234' }]);
});

test('xls antiguo también se lee', () => {
  const filas = leerExcel(xlsxEn([CAB, ['7', 'Ana', 'Peña', 'x']], 'biff8'));
  assert.strictEqual(filas[1][2], 'Peña');
});

test('número de socio numérico sale como texto sin decimales ni separador de miles', () => {
  const ws = XLSX.utils.aoa_to_sheet([CAB, [1234, 'Ana', 'Peña', 'x'], [56789.0, 'Luis', 'Ruiz', 'y']]);
  ws.A2.z = '#,##0'; ws.A3.z = '0.0';
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'S');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const filas = leerExcel(ab(buf));
  assert.strictEqual(filas[1][0], '1234');
  assert.strictEqual(filas[2][0], '56789');
});

test('CSV con ; en UTF-8 (con BOM) conserva la ñ', () => {
  const csv = '\uFEFFNº Socio;NOMBRE;APELLIDOS\r\n1234;Mikel;GOÑI\r\n';
  const filas = leerExcel(ab(Buffer.from(csv, 'utf8')));
  assert.deepStrictEqual(filas[1], ['1234', 'Mikel', 'GOÑI']);
  assert.strictEqual(filas[0][0], 'Nº Socio');
});

test('CSV con ; en Windows-1252 conserva la ñ', () => {
  const csv = 'Nº Socio;NOMBRE;APELLIDOS\r\n1234;Mikel;GOÑI\r\n';
  const filas = leerExcel(ab(Buffer.from(csv, 'latin1')));
  assert.deepStrictEqual(filas[1], ['1234', 'Mikel', 'GOÑI']);
  assert.strictEqual(filas[0][0], 'Nº Socio');
});

test('filas vacías se ignoran', () => {
  const filas = leerExcel(xlsxEn([CAB, ['1', 'A', 'B', 'c'], [], ['', '', '', ''], ['2', 'D', 'E', 'f']]));
  assert.strictEqual(filas.length, 3);
});

test('archivo ilegible o sin filas: error en español', () => {
  assert.throws(() => leerExcel(new ArrayBuffer(0)), /No se ha podido leer|vacío|filas/);
  assert.throws(() => leerExcel(null), /No se ha podido leer/);
  assert.throws(() => leerExcel(xlsxEn([[]])), /filas|vacío/);
});

test('encontrarCabecera salta una línea de título', () => {
  const filas = leerExcel(xlsxEn([['Listado de socios CNP 2026'], [], CAB, ['1', 'A', 'B', 'c']]));
  const r = encontrarCabecera(filas);
  assert.strictEqual(r.indice, 1);
  assert.strictEqual(typeof r.cols.nombre, 'number');
});

test('encontrarCabecera: primera fila, y null si no hay cabecera en las 10 primeras', () => {
  assert.strictEqual(encontrarCabecera([CAB]).indice, 0);
  const basura = Array.from({ length: 12 }, () => ['x', 'y']);
  basura.push(CAB);
  assert.strictEqual(encontrarCabecera(basura), null);
  assert.strictEqual(encontrarCabecera([]), null);
  assert.strictEqual(encontrarCabecera(null), null);
});

test('CSV conserva los ceros a la izquierda del número de socio', () => {
  const filas = leerExcel(ab(Buffer.from('Nº Socio;NOMBRE;APELLIDOS\r\n00123;Ana;X\r\n', 'utf8')));
  assert.strictEqual(filas[1][0], '00123');
});

// Forma exacta de la exportación de Nubapp («Informes»), con nombres inventados: una hoja «Sheet1»,
// fila 0 con el título (saltos de línea y espacios) y una celda vacía, fila 1 con los títulos y, después,
// el nombre completo EN MAYÚSCULAS («NOMBRE APELLIDO1 APELLIDO2») y el número de socio como NÚMERO.
function nubapp(filasSocios) {
  const ws = XLSX.utils.aoa_to_sheet([
    ['\n                                    Informes\n                        ', ''],
    ['Nombre completo', 'Número de socio'],
    ...filasSocios,
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  return ab(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

test('Nubapp: se carga sola, sin elegir columnas, y los nombres quedan bien escritos', () => {
  const filas = leerExcel(nubapp([
    ['IKER ZUBIRI ARANA', 13001],
    ['AMAIA OCHOA DE ALDA', 207],
    // Nombre compuesto: se parte por el primer espacio, así que queda nombre «Maria» y apellidos
    // «Jose Lasa Etxeberria». Es lo esperado: el operador corrige el nombre público al inscribir.
    ['MARIA JOSE LASA ETXEBERRIA', 9],
  ]));
  const cab = encontrarCabecera(filas);
  assert.deepStrictEqual(cab, { indice: 1, cols: { completo: 0, numero: 1 } });
  const socios = S.filasASocios(filas.slice(cab.indice + 1), cab.cols);
  assert.deepStrictEqual(socios, [
    { nombre: 'Iker', apellidos: 'Zubiri Arana', numSocio: '13001' },
    { nombre: 'Amaia', apellidos: 'Ochoa de Alda', numSocio: '207' },
    { nombre: 'Maria', apellidos: 'Jose Lasa Etxeberria', numSocio: '9' },
  ]);
  assert.deepStrictEqual(socios.map(S.nombrePublico), ['Iker Zubiri', 'Amaia Ochoa', 'Maria Jose']);
  assert.deepStrictEqual(S.buscar(socios, '0207').map((s) => s.nombre), ['Amaia']);
  assert.deepStrictEqual(S.buscar(socios, 'zubiri').map((s) => s.numSocio), ['13001']);
});
