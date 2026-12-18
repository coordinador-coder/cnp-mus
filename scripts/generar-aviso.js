// Genera assets/aviso.wav: dos tonos suaves (ding-dong) repetidos, WAV PCM 16 bits mono.
// Uso: node scripts/generar-aviso.js   (sin descargas; el archivo se guarda en el repositorio)
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const FREC = 22050;
// [hercios, inicio en s, duración en s]
const NOTAS = [[880, 0, 0.22], [1318.5, 0.2, 0.32], [880, 0.5, 0.22], [1318.5, 0.7, 0.32]];
const DURACION = 1.05;
const n = Math.round(FREC * DURACION);
const muestras = new Float64Array(n);

for (const [hz, ini, dur] of NOTAS) {
  const a = Math.round(ini * FREC);
  const largo = Math.round(dur * FREC);
  for (let i = 0; i < largo && a + i < n; i++) {
    const t = i / FREC;
    const ataque = Math.min(1, t / 0.008);             // sin chasquido al empezar
    const caida = Math.exp(-t * 7);                    // como una campanita
    const final = Math.min(1, (largo - i) / (0.01 * FREC)); // sin chasquido al acabar
    const onda = Math.sin(2 * Math.PI * hz * t) + 0.25 * Math.sin(2 * Math.PI * hz * 2 * t);
    muestras[a + i] += 0.55 * ataque * caida * final * onda;
  }
}

const datos = Buffer.alloc(n * 2);
for (let i = 0; i < n; i++) {
  const v = Math.max(-1, Math.min(1, muestras[i]));
  datos.writeInt16LE(Math.round(v * 32767), i * 2);
}
const cab = Buffer.alloc(44);
cab.write('RIFF', 0); cab.writeUInt32LE(36 + datos.length, 4); cab.write('WAVE', 8);
cab.write('fmt ', 12); cab.writeUInt32LE(16, 16); cab.writeUInt16LE(1, 20); cab.writeUInt16LE(1, 22);
cab.writeUInt32LE(FREC, 24); cab.writeUInt32LE(FREC * 2, 28); cab.writeUInt16LE(2, 32); cab.writeUInt16LE(16, 34);
cab.write('data', 36); cab.writeUInt32LE(datos.length, 40);

const destino = path.join(__dirname, '..', 'assets', 'aviso.wav');
fs.writeFileSync(destino, Buffer.concat([cab, datos]));
console.log('Escrito ' + destino + ' (' + (44 + datos.length) + ' bytes)');
