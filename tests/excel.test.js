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
