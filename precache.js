// Lista ÚNICA de archivos que se guardan para usar sin internet (la leen sw.js y tests/pwa.test.js).
// Si añades un archivo a css/, js/, vendor/ o assets/ (o una página), añádelo aquí: el test avisa si falta.
// Al cambiar cualquier archivo publicado, ejecuta `npm run version` (recalcula HUELLA y sube VERSION);
// el test falla si se te olvida, y sin subir la versión los ordenadores seguirían con la copia vieja.
(function (g) {
  'use strict';
  g.CNP_PRECACHE = {
    VERSION: 27,
    HUELLA: '9c92f5a54db5',
    ARCHIVOS: [
      'assets/aviso.wav',
      'assets/icono-192.png',
      'assets/icono-512.png',
      'assets/logo.png',
      'bar.html',
      'config.js',
      'css/bar.css',
      'css/comun.css',
      'css/control.css',
      'css/movil.css',
      'index.html',
      'js/almacen-socios.js',
      'js/almacen.js',
      'js/bar.js',
      'js/canal.js',
      'js/control.js',
      'js/control/cuadro.js',
      'js/control/inscripcion.js',
      'js/control/mas.js',
      'js/control/partidas.js',
      'js/control/socios.js',
      'js/control/sorteo.js',
      'js/espejo.js',
      'js/excel.js',
      'js/movil.js',
      'js/nucleo/avance.js',
      'js/nucleo/cuadro.js',
      'js/nucleo/deshacer.js',
      'js/nucleo/exportar.js',
      'js/nucleo/pantalla.js',
      'js/nucleo/publica.js',
      'js/nucleo/socios.js',
      'js/nucleo/torneo.js',
      'js/qr.js',
      'js/registro-sw.js',
      'manifest.webmanifest',
      'movil.html',
      'precache.js',
      'qr.html',
      'vendor/LICENCIAS.txt',
      'vendor/qrcode.js',
      'vendor/supabase.js',
      'vendor/xlsx.full.min.js'
    ],
  };
  g.CNP_PRECACHE.CACHE = 'cnp-mus-v' + g.CNP_PRECACHE.VERSION;
})(typeof self !== 'undefined' ? self : this);
