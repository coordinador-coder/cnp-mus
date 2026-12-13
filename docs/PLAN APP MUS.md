# App del Mus CNP: plan de construcción

> **Para quien ejecute el plan:** SUB-SKILL OBLIGATORIA: superpowers:subagent-driven-development (Jon pidió construcción por encargos con revisión). Los pasos llevan casillas (`- [ ]`).

**Objetivo:** una app gratuita que inscribe a las parejas del Campeonato Relámpago de Mus (2/01/2027) comprobando que son socias, sortea el cuadro principal (con fase previa) y el de consolación, asigna mesas, recoge resultados y lo publica en directo en el móvil («Mi pareja») y en la tele del bar.

**Arquitectura:** es el mismo patrón que la app del bingo (`C:\Users\coordinador\cnp-bingo`):
- Un núcleo puro (`js/nucleo/*.js`, scripts clásicos que también se cargan con `require`), probado con `node --test`.
- Un reductor `aplicar(torneo, accion)`. El estado se guarda en localStorage con instantáneas.
- La pantalla del bar es una segunda ventana del portátil, unida por `postMessage`.
- Un espejo público en Supabase (`mus_espejo`), que leen los móviles.
- Una PWA que funciona sin conexión.

**Tecnología:** HTML/CSS/JS sin compilación, Node 24 (`node --test`), supabase-js y qrcode.js (copiados del bingo), SheetJS `xlsx.full.min.js` (en `vendor/`) y GitHub Pages.

**Diseño:** `S:\JON\03_EVENTOS_Y_ACTIVIDADES\NAVIDAD 2026\06 ACTIVIDADES\MUS\APP MUS\DISEÑO APP MUS.md`. Se copia al repositorio como `docs/DISEÑO APP MUS.md`, junto a este plan (`docs/PLAN APP MUS.md`).

## Restricciones globales

- Coste 0 €: solo GitHub Pages y Supabase gratuitos (proyecto `cnp-navidad`, ref `sqwqmnwjjfzzqeqnlaoi`).
- La lista de socios y los números de socio **nunca** salen del portátil. La vista pública solo lleva número de pareja, «Nombre PrimerApellido» de cada miembro, mesas, rondas, «mejor de» y resultados. Nunca lleva `numSocio`, el segundo apellido ni la marca de «no socio».
- Todo el texto, en español. La pantalla de control está pensada para portátil y también se puede usar en el móvil.
- Funciona con doble clic en `index.html` (`file://`) y publicada. El control y la pantalla del bar funcionan sin internet.
- Las acciones peligrosas piden confirmación escrita (confirmar el sorteo: `SORTEO`; torneo nuevo con otro a medias: `NUEVO`; borrar la lista de socios: `BORRAR`). Nunca basta un clic suelto. Nada se borra: los torneos se archivan.
- Puntuación por defecto: principal al mejor de 3, salvo `semifinal` y `final`, al mejor de 5. La consolación, siempre al mejor de 3.
- Mesas: la libre de número más bajo, de 1 a `config.mesas` (por defecto 16). Si no hay mesa libre, la partida queda «esperando mesa».
- Desarrollo en `C:\Users\coordinador\cnp-mus` (git, rama `main`). Al terminar se copia a `S:\...\06 ACTIVIDADES\MUS\app`.
- **Antes de crear el repositorio de GitHub o la tabla de Supabase, hay que pedir confirmación a Jon.** No se envía ningún correo ni mensaje.

## Puntos de atención en la revisión

1. **Corregir un resultado del que ya depende otra partida con resultado.** Se bloquea con una explicación y el estado no cambia (prueba en la tarea 5).
2. **Una pareja retirada que aparece en una partida posterior.** La partida se resuelve sola a favor de la rival, sin ocupar mesa (prueba en la tarea 5).
3. **Números de parejas raros:** 2, 3, 5, 16, 17, 28, 33. Cada pareja aparece una sola vez. El cuadro principal tiene N−1 partidas. La consolación existe solo si hay 2 o más perdedores de la previa (o de la primera ronda) (prueba en la tarea 3).
4. **Excel con encabezados en mayúsculas o con tildes, columnas de más, apellidos en una o en dos columnas, y filas vacías.** Las columnas se detectan bien y las filas vacías se ignoran (prueba en la tarea 2).
5. **Móvil sin conexión, o con datos de hace más de 60 s.** Muestra «Sin conexión · datos de las HH:MM» y no vuelve a sonar por datos viejos (prueba en la tarea 9).

---

## Modelo de datos (lo comparten todas las tareas)

```js
torneo = {
  version: 1, id, modo: 'real'|'ensayo', creado: t,
  fase: 'inscripcion'|'juego'|'terminado',
  config: { mesas: 16 },
  parejas: [{ num: 1, miembros: [Miembro, Miembro], retirada: false }],
  propuesta: null | { partidas: Partida[] },        // sorteo propuesto, aún sin confirmar
  partidas: Partida[],                                // vacío hasta CONFIRMAR_SORTEO
  mejorDe: { 'principal:previa': 3, ..., 'consolacion:*': 3 },
  registro: [{ t, tipo, datos }],
}
Miembro = { nombre, apellidos, numSocio: string|null, socio: boolean, publico: 'Mikel Goñi' }
Partida = {
  id: 'P-previa-1' | 'P-octavos-3' | 'C-cuartos-2' ...,
  cuadro: 'principal'|'consolacion', ronda: 'previa'|'dieciseisavos'|'octavos'|'cuartos'|'semifinal'|'final',
  a: Hueco, b: Hueco, mesa: number|null,
  resultado: null | { ganadora: numPareja, juegos: [ganados, perdidos] | null, retirada: boolean, t },
}
Hueco = { pareja: num } | { de: idPartida, toma: 'ganadora'|'perdedora' }
```

**Decisión del constructor (cumple el diseño 5.4):** la consolación se sortea **a la vez** que el cuadro principal, pero sus huecos apuntan a «perdedora de P-previa-k». Así, una partida de consolación se puede jugar en cuanto se conocen sus dos perdedoras, que es antes que «al acabar toda la previa». Además, una corrección de la previa se propaga sola. Los huecos de las directas apuntan a `{pareja}`.

## Archivos

```
index.html  bar.html  movil.html  qr.html  manifest.webmanifest  sw.js  precache.js  config.js  LEEME.txt  package.json
css/comun.css (del bingo)  css/control.css  css/bar.css  css/movil.css
js/nucleo/socios.js    detectar columnas, normalizar, buscar, nombre público, socios de ensayo
js/nucleo/cuadro.js    planCuadro, nombreRonda, generarSorteo (principal + consolación)
js/nucleo/torneo.js    crearTorneo, aplicar, manejadores de inscripción y sorteo, resolverHueco
js/nucleo/avance.js    resultados, propagación, mesas, retiradas, correcciones, fin
js/nucleo/publica.js   vistaPublica, estadoPareja
js/nucleo/exportar.js  respaldo JSON y CSV del resumen
js/almacen.js  js/almacen-socios.js  js/excel.js  js/canal.js  js/espejo.js  js/registro-sw.js
js/control.js  js/bar.js  js/movil.js  js/qr.js
vendor/qrcode.js  vendor/supabase.js  vendor/xlsx.full.min.js  vendor/LICENCIAS.txt
assets/logo.png  assets/icono-192.png  assets/icono-512.png  assets/aviso.wav
supabase/esquema.sql   scripts/huella.js  scripts/actualizar-version.js  scripts/comprobar-publicacion.js
tests/*.test.js
```

---

### Task 1 (Tarea 1): Esqueleto copiado del bingo

**Archivos:**
- Crear: `C:\Users\coordinador\cnp-mus\` con `package.json`, `.gitignore`, `css/comun.css`, `assets/` (logo e iconos), `vendor/qrcode.js`, `vendor/supabase.js`, `vendor/LICENCIAS.txt`, `js/registro-sw.js`, `sw.js`, `precache.js`, `scripts/*.js` y `tests/pwa.test.js`. Todo se copia del bingo y se adapta.
- Crear: `js/almacen.js` y `tests/almacen.test.js`, adaptados del bingo.

**Interfaces:**
- Produce: `crearAlmacen(storage) -> { guardar(torneo) -> {ok, error?}, cargar() -> torneo|null, instantaneas() -> [{t, torneo}], archivar(torneo) -> {ok}, leerArchivo() -> [{t, torneo}] }`, con las claves `cnp-mus-actual`, `cnp-mus-hist` y `cnp-mus-archivo`. Un torneo es válido si `parejas`, `partidas` y `registro` son arrays.
- Produce: `window.CNP_PRECACHE = { VERSION, HUELLA, ARCHIVOS }` y una caché con el prefijo `cnp-mus-`.

- [ ] **Paso 1:** `git init -b main` en `C:\Users\coordinador\cnp-mus`. Copiar los archivos citados y cambiar `bingo` por `mus` en claves, nombres de caché, textos y `package.json` (`"name": "cnp-mus"`). Quitar de `sw.js` la lista `NO_FATALES` del audio y de tesseract.
- [ ] **Paso 2:** Adaptar `tests/almacen.test.js` al torneo: guardar, cargar, recuperar tras un JSON corrupto, descartar instantáneas antiguas cuando no cabe y archivar.
- [ ] **Paso 3:** `npm test`. Debe dar FAIL en almacen hasta adaptar `js/almacen.js`, y después PASS.
- [ ] **Paso 4:** `npm run version`, luego `npm test`. Resultado: todo PASS (también `pwa.test.js`: cada archivo publicado está en `ARCHIVOS`).
- [ ] **Paso 5:** Commit «Esqueleto del mus a partir del bingo».

### Task 2 (Tarea 2): Socios (núcleo)

**Archivos:** crear `js/nucleo/socios.js` y `tests/socios.test.js`.

**Interfaces:**
- Produce:
  - `normalizar(texto) -> string`: minúsculas, sin tildes ni diéresis; `ñ`→`n`; espacios juntados.
  - `detectarColumnas(cabecera: string[]) -> { ok: true, cols: { nombre, apellidos?, apellido1?, apellido2?, numero } } | { ok: false, faltan: string[] }`.
  - `filasASocios(filas: any[][], cols) -> Socio[]`.
  - `buscar(socios, consulta, max = 12) -> Socio[]`.
  - `nombrePublico(socio) -> string`.
  - `sociosDeEnsayo(n) -> Socio[]`.
- `Socio = { nombre, apellidos, numSocio: string }`.

- [ ] **Paso 1: pruebas**
  - `detectarColumnas`:
    - `['Nº Socio','NOMBRE','APELLIDOS','Teléfono']` → `cols {numero:0, nombre:1, apellidos:2}`;
    - `['Socio','Nombre','Primer apellido','Segundo apellido','Email']` → `apellido1:2, apellido2:3`;
    - `['Nombre','Email']` → `{ok:false, faltan:['apellidos','numero']}`.
    - Sinónimos de número: `nº socio`, `n socio`, `numero`, `num socio`, `socio`, `codigo`.
  - `filasASocios` ignora filas sin nombre ni número y deja `numSocio` como texto sin espacios.
  - `buscar(socios,'goni')` encuentra «GOÑI ARRAIZA, Mikel». `buscar(socios,'mikel goñi')` exige que **todas** las palabras aparezcan en el nombre o en los apellidos. `buscar(socios,'1234')` busca por número exacto. Con 1 carácter devuelve `[]`.
  - `nombrePublico({nombre:'MIKEL', apellidos:'GOÑI ARRAIZA'})` = `'Mikel Goñi'`. Con `'DE LA FUENTE RUIZ'` = `'De la Fuente'` (las partículas `de`, `del`, `la`, `las`, `los`, `y`, `san` se unen al primer apellido real). Con `apellido1` separado, usa `apellido1`.
- [ ] **Paso 2:** `node --test tests/socios.test.js`. Resultado: FAIL.
- [ ] **Paso 3:** Implementar en `js/nucleo/socios.js`, que exporta a `module.exports` y a `window.Mus`.
- [ ] **Paso 4:** `node --test tests/socios.test.js`. Resultado: PASS.
- [ ] **Paso 5:** Commit.

### Task 3 (Tarea 3): Cuadro y sorteo (núcleo)

**Archivos:** crear `js/nucleo/cuadro.js` y `tests/cuadro.test.js`.

**Interfaces:**
- Produce:
  - `planCuadro(n) -> { tam, previa, directas }`, donde `tam` es la mayor potencia de 2 ≤ n, `previa = n − tam` y `directas = tam − previa`. Con n < 2 da error.
  - `nombreRonda(numParejas) -> 'final'|'semifinal'|'cuartos'|'octavos'|'dieciseisavos'`, para 2, 4, 8, 16 y 32.
  - `generarSorteo(nums: number[], rng) -> Partida[]` (principal + consolación, con `mesa:null` y `resultado:null`).
  - `mejorDePorDefecto(cuadro, ronda) -> 3|5`.

- [ ] **Paso 1: pruebas**
  - `planCuadro(28)` → `{tam:16, previa:12, directas:4}`; `planCuadro(16)` → `{16,0,16}`; `planCuadro(17)` → `{16,1,15}`.
  - Con n en `[2,3,5,16,17,28,33]` y un `rng` fijo:
    - las partidas principales son n−1;
    - cada número aparece exactamente una vez en un hueco `{pareja}`, entre las partidas de previa y las de la primera ronda;
    - todo hueco `{de}` apunta a una partida existente de la ronda anterior;
    - la final es única.
  - Consolación con 28: sus «semillas» son las 12 perdedoras de `P-previa-*`, con 12 → previa de consolación de 4 partidas y cuadro de 8.
  - Con 16: la consolación toma las 8 perdedoras de `P-octavos-*`.
  - Con 17: 1 perdedora, así que no hay partidas `C-*`.
  - Con 2: solo `P-final-1`, sin consolación.
  - `mejorDePorDefecto('principal','semifinal')` = 5; `('principal','cuartos')` = 3; `('consolacion','final')` = 3.
- [ ] **Paso 2:** ejecutar las pruebas. Resultado: FAIL.
- [ ] **Paso 3:** Implementar. Algoritmo de colocación:
  1. Barajar `nums` con `rng` (Fisher-Yates).
  2. Las primeras `2·previa` parejas forman la previa, en pares.
  3. La primera ronda tiene `tam/2` partidas. Se reparten las fuentes («ganadora de cada previa» y las directas): primero un hueco `a` por partida con las directas, luego los `b`, y lo que sobre se rellena con las ganadoras de la previa.
  4. Las rondas siguientes encadenan `{de, toma:'ganadora'}`.
  5. Consolación: las semillas son `{de: idPrevia, toma:'perdedora'}`, o las de la primera ronda si `previa === 0`. Se barajan y se aplica el mismo esquema con `cuadro:'consolacion'` y prefijo `C-`.
- [ ] **Paso 4:** ejecutar las pruebas. Resultado: PASS.
- [ ] **Paso 5:** Commit.

### Task 4 (Tarea 4): Torneo, inscripción y sorteo (reductor)

**Archivos:** crear `js/nucleo/torneo.js` y `tests/torneo.test.js`.

**Interfaces:**
- Consume: `socios.nombrePublico` y `cuadro.generarSorteo`/`mejorDePorDefecto`.
- Produce:
  - `crearTorneo({modo, ahora}) -> torneo`.
  - `aplicar(torneo, accion) -> { torneo, error: string|null, aviso: object|null }`, con el mismo contrato que el bingo (copia profunda y entrada en el registro).
  - `resolverHueco(torneo, hueco) -> numPareja|null`.
  - `manejadores` (objeto ampliable desde `avance.js`).
- Acciones:
  - `INSCRIBIR_PAREJA {miembros:[{nombre, apellidos, numSocio|null, publico?}×2], t}`;
  - `EDITAR_PAREJA {num, miembros, t}`;
  - `QUITAR_PAREJA {num, t}`;
  - `PROPONER_SORTEO {rng, t}`;
  - `CONFIRMAR_SORTEO {t}`;
  - `CAMBIAR_MEJOR_DE {cuadro, ronda, n, t}`.

- [ ] **Paso 1: pruebas**
  - Inscribir asigna `num` 1, 2, 3… (sin reutilizar números quitados), `socio = numSocio !== null` y `publico` por defecto.
  - Error `'Ya está inscrito: …'` si un `numSocio` se repite entre parejas o dentro de la misma pareja.
  - Error si no son 2 miembros o si `fase !== 'inscripcion'`.
  - `PROPONER_SORTEO` con menos de 2 parejas da error. Con 28 rellena `propuesta`, sigue en `inscripcion` y se puede repetir.
  - `CONFIRMAR_SORTEO` sin propuesta da error. Con propuesta, copia las partidas, rellena `mejorDe` con los valores por defecto y pasa a `fase:'juego'`. Después, `INSCRIBIR_PAREJA` y `PROPONER_SORTEO` dan error.
  - `CAMBIAR_MEJOR_DE` con `n` distinto de 3, 5 o 7 da error.
  - Una acción desconocida devuelve error y el torneo intacto.
- [ ] **Paso 2:** ejecutar las pruebas. Resultado: FAIL.
- [ ] **Paso 3:** Implementar. `CONFIRMAR_SORTEO` termina llamando a `asignarMesas` si `avance.js` está cargado (en Node, con `require`, igual que `premios.js` en el bingo).
- [ ] **Paso 4:** ejecutar las pruebas. Resultado: PASS.
- [ ] **Paso 5:** Commit.

### Task 5 (Tarea 5): Resultados, mesas, retiradas y correcciones

**Archivos:** crear `js/nucleo/avance.js` y `tests/avance.test.js`.

**Interfaces:**
- Consume: `torneo.manejadores`, `resolverHueco` y `aplicar`.
- Produce:
  - `jugable(torneo, partida) -> boolean`: los dos huecos resueltos y sin resultado.
  - `asignarMesas(torneo)`, que muta la copia.
  - `resultadosPosibles(mejorDe) -> [[g,p], …]`: para 3 → `[[2,0],[2,1]]`; para 5 → `[[3,0],[3,1],[3,2]]`.
  - `dependientes(torneo, idPartida) -> Partida[]`.
  - `campeones(torneo, cuadro) -> {campeona, subcampeona}|null`.
- Acciones:
  - `APUNTAR_RESULTADO {partida, ganadora, juegos, t}`, que también sirve para corregir;
  - `RETIRAR_PAREJA {num, t}`;
  - `CAMBIAR_MESAS {n, t}`.
- Avisos (para el espejo y la pantalla del bar): `{tipo:'nuevas', partidas:[id]}` cuando hay partidas recién jugables con mesa.

- [ ] **Paso 1: pruebas** (torneo de 28 con `rng` fijo y sorteo confirmado)
  - Al confirmar, las 12 previas tienen mesas 1-12 y las partidas no jugables tienen `mesa:null`.
  - Un resultado con `juegos` fuera de `resultadosPosibles(mejorDe)` o con una ganadora que no juega esa partida da error.
  - Al apuntar `P-previa-1`, la mesa queda libre. Si su partida siguiente ya es jugable, recibe **la mesa libre más baja** y el aviso `nuevas`.
  - Una partida de consolación es jugable en cuanto sus dos previas de origen tienen resultado.
  - Con `config.mesas = 2` y 3 partidas jugables, una queda con `mesa:null` y la recibe cuando se libera otra.
  - **Corrección:** apuntar otra vez `P-previa-1` con la otra ganadora es válido si ninguna dependiente tiene resultado. La partida siguiente conserva su mesa y la nueva pareja sale en `resolverHueco`, también en la consolación. Si una dependiente ya tiene resultado, da el error `'No se puede corregir: la partida X ya tiene resultado'` y el torneo queda igual.
  - **Retirada:** `RETIRAR_PAREJA` sobre una pareja que está jugando apunta `{ganadora: rival, juegos:null, retirada:true}` y libera la mesa. Si la partida aún no es jugable, se resuelve sola en cuanto aparece la rival, sin asignarle mesa. Si es la final del principal, `fase` pasa a `'terminado'`.
  - **Fin:** con resultado en la final del principal, `fase` pasa a `'terminado'` y `campeones` lo refleja. La final de consolación puede acabar antes o después.
  - `CAMBIAR_MEJOR_DE` sobre una ronda con algún resultado da error (esta prueba va aquí porque ya hay resultados).
- [ ] **Paso 2:** ejecutar las pruebas. Resultado: FAIL.
- [ ] **Paso 3:** Implementar. Después de cada acción de este archivo: resolver retiradas pendientes en bucle hasta que no cambie nada, luego `asignarMesas` recorriendo las partidas en el orden del array.
- [ ] **Paso 4:** `npm test`. Resultado: PASS.
- [ ] **Paso 5:** Commit.

### Task 6 (Tarea 6): Vista pública y estado de cada pareja

**Archivos:** crear `js/nucleo/publica.js` y `tests/publica.test.js`.

**Interfaces:**
- Produce `vistaPublica(torneo) -> Vista`, con esta forma:
  ```js
  Vista = { fase, parejas:[{num, nombres:[s,s], retirada}],
            partidas:[{id, cuadro, ronda, a:num|null, b:num|null, origenA?, origenB?, mesa, mejorDe, resultado:{ganadora, juegos, retirada}|null}],
            campeones:{principal, consolacion} }
  ```
- Produce `estadoPareja(vista, num) -> { tipo: 'juega'|'esperando-mesa'|'descansa'|'eliminada'|'campeona'|'subcampeona', cuadro, mesa?, rival?, mejorDe?, espera?: 'ganadora de la mesa N'|'ganadora de P-…' }`.
  - `origenA`/`origenB` son textos del tipo «Ganadora de la mesa 3» para huecos sin resolver.
  - Una pareja eliminada del principal que tiene partida de consolación pendiente da `descansa` o `juega` con `cuadro:'consolacion'`.

- [ ] **Paso 1: pruebas**
  - `JSON.stringify(vistaPublica(t))` no contiene ningún `numSocio`, ni `apellidos`, ni `"socio"`, ni el segundo apellido de un miembro de prueba («ARRAIZA»).
  - Una pareja con partida jugable da `juega` con mesa y rival. Una pareja que espera da `descansa` con `espera`. Una perdedora de la previa con consolación pendiente da `cuadro:'consolacion'`. Una perdedora en la consolación (o directa que pierde) da `eliminada`. Tras la final: `campeona` y `subcampeona`.
- [ ] **Paso 2:** ejecutar las pruebas. Resultado: FAIL. **Paso 3:** implementar. **Paso 4:** PASS. **Paso 5:** commit.

### Task 7 (Tarea 7): Excel, lista de socios local, respaldo y resumen

**Archivos:**
- Crear: `vendor/xlsx.full.min.js` (SheetJS CE desde `https://cdn.sheetjs.com/`, con la versión y la licencia Apache-2.0 en `LICENCIAS.txt`).
- Crear: `js/excel.js`, `js/almacen-socios.js` y `js/nucleo/exportar.js`.
- Pruebas: `tests/excel.test.js` y `tests/exportar.test.js`.

**Interfaces:**
- Produce:
  - `leerExcel(arrayBuffer) -> any[][]`: primera hoja, filas como arrays; acepta `.xlsx`, `.xls` y `.csv`.
  - `crearAlmacenSocios(storage) -> { guardar(socios) -> {ok}, cargar() -> Socio[]|null, borrar() }`, con la clave `cnp-mus-socios`. **Nunca forma parte del respaldo.**
  - `nombreRespaldo(torneo, t) -> 'mus-AAAA-MM-DD-HHMM.json'`.
  - `aCSV(torneo) -> string`, con `;`, protección contra fórmulas como en el bingo, columnas `Cuadro;Ronda;Mesa;Pareja A;Pareja B;Ganadora;Juegos;Retirada;Hora` y una cabecera de resumen con campeones y subcampeones de cada cuadro.

- [ ] **Paso 1: pruebas**
  - `tests/excel.test.js` crea un xlsx en memoria con `XLSX.utils` (encabezados `Nº Socio, NOMBRE, APELLIDOS, Email` y una fila con «GOÑI»). `leerExcel` + `detectarColumnas` + `filasASocios` devuelve el socio con `ñ` intacta.
  - `exportar.test`: el CSV de un torneo terminado tiene la cabecera, una fila por partida con resultado y un `'` delante de un nombre que empieza por `=`.
- [ ] **Paso 2:** ejecutar las pruebas. Resultado: FAIL. **Paso 3:** implementar. **Paso 4:** PASS. **Paso 5:** commit.
- **Cuando Jon mande el Excel de muestra de Nubapp:** añadir sus encabezados a la prueba de `detectarColumnas`, ajustar los sinónimos si hace falta y hacer commit.

### Task 8 (Tarea 8): Pantalla de control

**Archivos:** crear `index.html`, `css/control.css`, `js/control.js` y `js/canal.js` (copiado del bingo, con `NOMBRE_VENTANA = 'cnp-mus-bar'` y `abrirBar()` que abre `bar.html`).

**Interfaces:**
- Consume: todo el núcleo, más `crearAlmacen`, `crearAlmacenSocios`, `leerExcel` y `canal`.
- Pestañas: **Socios**, **Inscripción**, **Sorteo**, **Partidas**, **Cuadro** y **Más**.

- [ ] **Paso 1: Socios.**
  - Botón «Cargar Excel de socios»: lee el fichero, detecta las columnas (si falta alguna, muestra desplegables para elegirla) y guarda en `almacen-socios`.
  - Muestra «N socios cargados · hora».
  - Botón «Borrar lista de socios» con confirmación escrita `BORRAR`.
- [ ] **Paso 2: Inscripción.**
  - Buscador con el foco siempre puesto; Flecha abajo/arriba e Intro eligen.
  - Pareja en curso: «Miembro 1 / Miembro 2». El nombre público se puede editar.
  - Botón «Añadir sin estar en la lista» → miembro `numSocio:null` con la etiqueta roja «NO SOCIO».
  - «Inscribir pareja» muestra «Pareja 14» en grande.
  - Lista de inscritas con editar y quitar.
  - Contador y aviso si faltan socios cargados.
- [ ] **Paso 3: Sorteo.**
  - «Cerrar inscripción y sortear» → vista previa: cuántas en previa y cuántas directas, cruces, consolación, «mejor de» por ronda.
  - «Repetir sorteo».
  - «Confirmar» con la palabra `SORTEO`.
- [ ] **Paso 4: Partidas.**
  - Tarjetas de las jugables por orden de mesa: *Mesa 5 · Pareja 14 – Pareja 9 · al mejor de 3*.
  - Al tocar: elegir la ganadora y luego uno de los botones de `resultadosPosibles`.
  - Las partidas con resultado de hoy se pueden **corregir**, con el error del núcleo visible si no se puede.
  - «Retirar pareja» (mantener pulsado 1,5 s).
  - «Esperando mesa» visible si ocurre.
- [ ] **Paso 5: Cuadro.** Árbol del principal y de la consolación con resultados (solo lectura). Desde aquí se puede cambiar el «mejor de» de cada ronda.
- [ ] **Paso 6: Más.**
  - Abrir la pantalla del bar.
  - Descargar respaldo y restaurar respaldo (confirmación `NUEVO` si hay torneo en curso).
  - Descargar resumen CSV.
  - Torneo nuevo, que archiva el actual (`NUEVO`).
  - Modo ensayo: torneo y socios `sociosDeEnsayo(60)`, con una franja «ENSAYO» siempre visible.
  - Entrar al espejo (correo y contraseña de operador, como en el bingo).
  - Versión.
- [ ] **Paso 7:** Guardar después de cada `aplicar` sin error, enviar el estado por `canal` y recuperar al abrir. Un error de guardado se muestra en rojo y no se pierde la acción en pantalla.
- [ ] **Paso 8: Verificación en el navegador.**
  - Modo ensayo: 28 parejas, sortear, confirmar, apuntar todas las partidas hasta la final, corregir una previa, retirar una pareja y recargar a mitad.
  - Resultado: el estado se conserva, no hay errores en la consola y se hace una captura.
- [ ] **Paso 9:** `npm run version`, `npm test` PASS y commit.

### Task 9 (Tarea 9): Pantalla del bar y página «Mi pareja»

**Archivos:** crear `bar.html`, `css/bar.css`, `js/bar.js`, `movil.html`, `css/movil.css`, `js/movil.js` y `assets/aviso.wav`. Pruebas en `tests/movil.test.js`.

**Interfaces:**
- Consume: `vistaPublica`, `estadoPareja` y `canal.pedirEstado`. El móvil lee la fila `actual` de `mus_espejo` (`{estado: Vista, latido}`).
- Produce `debeAvisar(antes: EstadoPareja|null, ahora: EstadoPareja, datosFrescos: boolean) -> boolean`, una función pura exportada desde `js/movil.js` para Node. Devuelve true solo si `ahora.tipo === 'juega'` y (la mesa o el rival son distintos de `antes`), y además `datosFrescos`.

- [ ] **Paso 1: prueba `movil.test.js`**
  - `debeAvisar(null, juega mesa 5, true)` → true.
  - Mismo estado otra vez → false.
  - Cambio de rival por una corrección → true.
  - `datosFrescos = false` → false.
- [ ] **Paso 2:** FAIL → implementar `debeAvisar` → PASS.
- [ ] **Paso 3: Bar** (ventana de solo lectura que recibe el estado por `canal`).
  - Arriba: «EN JUEGO», con la mesa en grande y «Pareja 14 · Mikel Goñi y Ana Etxeberria – Pareja 9 …».
  - Al lado: «ESPERAN», con las que descansan y su `espera`.
  - Abajo: el cuadro principal y la consolación, compactos.
  - El QR de la página del móvil.
  - Debe leerse a 5 m: mesas de 64 px como mínimo.
- [ ] **Paso 4: Mi pareja.**
  - Elegir número de pareja (se guarda en localStorage) y botón «Activar avisos». Ese botón desbloquea el audio y pide `navigator.wakeLock.request('screen')` si existe.
  - Tarjeta grande según `estadoPareja`, con los textos del diseño 5.8.
  - Pestañas Cuadro y Consolación.
  - Realtime + consulta cada 15 s, como en el bingo.
  - Si pasan más de 60 s sin latido: franja «Sin conexión · datos de las HH:MM».
  - Si `debeAvisar` da true: sonido, `navigator.vibrate([400,200,400])` y tarjeta parpadeando 5 s.
- [ ] **Paso 5: Verificación en el navegador** (pantalla del bar en ensayo; móvil con el espejo de prueba de la tarea 10) y captura.
- [ ] **Paso 6:** `npm run version`, `npm test` y commit.

### Task 10 (Tarea 10): Espejo en Supabase

**Archivos:** crear `js/espejo.js` (adaptado del bingo, sin anuncios), `config.js` y `supabase/esquema.sql`. Pruebas en `tests/espejo.test.js`.

**Interfaces:**
- Produce `espejo.iniciar(config)`, `espejo.publicar(torneo)` (envía `vistaPublica(torneo)` con agrupación de 300 ms, latido cada 20 s y reintento cada 10 s) y `espejo.entrar(email, contrasena)` / `salir()`.

- [ ] **Paso 1:** Adaptar `tests/espejo.test.js` del bingo: lo publicado es exactamente `vistaPublica(torneo)`, un fallo de red no lanza y se reintenta, y el envío no bloquea `aplicar`.
- [ ] **Paso 2:** FAIL → adaptar → PASS.
- [ ] **Paso 3:** Escribir `supabase/esquema.sql`: `public.mus_espejo (id text pk, estado jsonb not null, latido timestamptz default now())`, RLS, lectura `anon, authenticated`, insert y update solo para uid en `public.operadores` (que ya existe; no se vuelve a crear), sin políticas de borrado, y `alter publication supabase_realtime add table public.mus_espejo`.
- [ ] **Paso 4: PEDIR CONFIRMACIÓN A JON** antes de aplicar la migración en `cnp-navidad`. Con su sí: `apply_migration` y después `get_advisors` (seguridad y rendimiento). Corregir los avisos que sean del mus.
- [ ] **Paso 5:** Probar de extremo a extremo: control en ensayo con sesión de operador → la fila `actual` cambia → `movil.html` local se actualiza. Comprobar con `execute_sql` que el JSON de la fila no contiene `numSocio`.
- [ ] **Paso 6:** `npm run version`, `npm test` y commit.

### Task 11 (Tarea 11): QR, publicación, copia a S: y lista de ensayo

**Archivos:** crear `qr.html`, `js/qr.js` (del bingo; QR imprimible a A4 «Sigue el mus en tu móvil») y `LEEME.txt`. Crear `docs/LISTA DE ENSAYO.md` y copiar el diseño y el plan a `docs/`.

- [ ] **Paso 1:** `qr.html` genera el QR de `CNP_CONFIG.URL_MOVIL` (`https://coordinador-coder.github.io/cnp-mus/movil.html`) para imprimir.
- [ ] **Paso 2:** Escribir `LEEME.txt` (5 líneas, como el del bingo): cómo abrir, instalar, usar sin internet, copia en USB y respaldos.
- [ ] **Paso 3: PEDIR CONFIRMACIÓN A JON** para crear el repositorio `coordinador-coder/cnp-mus` y activar GitHub Pages (él inicia sesión si hace falta). Subir `main` y ejecutar `node scripts/comprobar-publicacion.js`. Resultado: la versión publicada coincide con `precache.js`.
- [ ] **Paso 4:** Escribir `docs/LISTA DE ENSAYO.md`, con casillas:
  - despertar Supabase (antes del 26/12 y otra vez el 1/01);
  - abrir la app en el portátil con internet dos veces;
  - cargar el Excel real de Nubapp;
  - modo ensayo con 6-8 parejas de prueba en móviles Android e iPhone (QR, «Activar avisos», sonido y vibración);
  - conectar la tele por HDMI y comprobar que se lee desde el fondo;
  - cortar la wifi a mitad: el control sigue y los móviles muestran «Sin conexión» y se recuperan;
  - corregir un resultado, retirar una pareja;
  - cerrar el navegador y comprobar que lo recupera;
  - descargar respaldo y CSV;
  - borrar la lista de socios de ensayo;
  - imprimir el QR y numerar los tapetes;
  - el mismo día: cargar el Excel del día, comprobar «N socios cargados» y la sesión de operador.
- [ ] **Paso 5:** Copiar la app (sin `.git` ni `node_modules`) a `S:\JON\03_EVENTOS_Y_ACTIVIDADES\NAVIDAD 2026\06 ACTIVIDADES\MUS\app` y comprobar que `index.html` abre con doble clic.
- [ ] **Paso 6:** Commit y subida.
