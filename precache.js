// Lista ÚNICA de archivos que se guardan para usar sin internet (la leen sw.js y tests/pwa.test.js).
// Si añades un archivo a css/, js/, vendor/ o assets/ (o una página), añádelo aquí: el test avisa si falta.
// Al cambiar cualquier archivo publicado, ejecuta `npm run version` (recalcula HUELLA y sube VERSION);
// el test falla si se te olvida, y sin subir la versión los ordenadores seguirían con la copia vieja.
(function (g) {
  'use strict';
  g.CNP_PRECACHE = {
    VERSION: 8,
    HUELLA: '75ad0cd28d67',
    ARCHIVOS: [
      'assets/icono-192.png',
      'assets/icono-512.png',
      'assets/logo.png',
      'css/comun.css',
      'js/almacen.js',
      'js/nucleo/avance.js',
      'js/nucleo/cuadro.js',
      'js/nucleo/publica.js',
      'js/nucleo/socios.js',
      'js/nucleo/torneo.js',
      'js/registro-sw.js',
      'precache.js',
      'vendor/LICENCIAS.txt',
      'vendor/qrcode.js',
      'vendor/supabase.js'
    ],
  };
  g.CNP_PRECACHE.CACHE = 'cnp-mus-v' + g.CNP_PRECACHE.VERSION;
})(typeof self !== 'undefined' ? self : this);
