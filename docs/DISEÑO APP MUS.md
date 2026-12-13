# Diseño: App del Campeonato Relámpago de Mus del Jamón (CNP)

Fecha: 13/12/2026 · Evento: **sábado 2/01/2027, 16:00** (se empieza a jugar hacia las 16:15), Salón Social / bar. Solo socios y socias.

## 1. Para qué y por qué

Hasta ahora el campeonato se llevaba en **Challonge** (una web de cuadros de torneo). No funcionó mal, pero Jon quiere una herramienta del club, **en el móvil y en directo**. Con ella quiere:
- comprobar **al momento** que quien se apunta es socio,
- inscribir rápido a las parejas, que se apuntan allí mismo,
- que cada pareja sepa en todo momento **dónde juega, contra quién y cuándo descansa**, sin preguntar ni mirar una hoja,
- dar más vida al torneo con una **consolación**, porque con eliminación directa muchas parejas juegan una sola partida y se van.

**Éxito:** el 2/01 se inscriben unas 28 parejas en menos de 15 minutos. El torneo acaba hacia las 20:50 sin que se pierda ni se líe ningún resultado. Las parejas se enteran de su mesa por el móvil o por la pantalla del bar. Al final queda registrado quién ganó cada partida.

## 2. Objetivos, no objetivos y antiobjetivos

**Objetivos**
- Buscador de socios a partir del Excel de Nubapp, solo en el aparato de Jon.
- Inscripción de parejas en el momento, con aviso si alguien no es socio o ya está inscrito.
- Sorteo automático del cuadro, con fase previa si el número de parejas no cuadra.
- Cuadro principal y cuadro de consolación (sin premio).
- Asignación automática de mesas numeradas.
- Entrada de resultados por Jon. La app crea sola los cruces siguientes.
- Página pública por QR con «Mi pareja», que suena y vibra cuando os toca, y el cuadro.
- Pantalla grande para el bar.
- Guardado continuo, recuperación y funcionamiento sin internet en el control.

**No objetivos**
- Las parejas **no** se inscriben desde el móvil: el móvil del público solo mira.
- No hay notificaciones del sistema (las que llegan con el móvil bloqueado). Ver 4.
- No hay cobro ni control de pagos.
- No hay marcador juego a juego: solo se apunta el resultado final de cada partida en juegos.
- No hay varios operadores: **solo Jon introduce datos, desde un único aparato**.

**Antiobjetivos (sería un fracaso aunque funcione)**
- Que la lista de socios, o un número de socio, llegue a cualquier sitio público o a la nube.
- Que un clic suelto borre el torneo, rehaga el sorteo o deshaga medio cuadro.
- Que el torneo dependa de internet en el control.
- Que tenga cualquier coste.

## 3. Restricciones

- **Coste cero.** GitHub Pages y Supabase gratuitos (proyecto `cnp-navidad`, ref `sqwqmnwjjfzzqeqnlaoi`). El proyecto se pausa tras 7 días sin uso: hay que **despertarlo antes del 2/01**.
- **Protección de datos:** el Excel de socios se carga solo en el aparato de Jon y se queda en local. La página pública muestra únicamente **número de pareja + nombre y primer apellido** de cada miembro. Nunca muestra números de socio, segundos apellidos ni la marca de «no socio».
- Wifi del club o móvil de Jon como punto de acceso. El control funciona siempre sin red. Los móviles se ponen al día cuando vuelve la conexión.
- Todo en español. Lo maneja Jon en directo, con ruido y prisa.
- Hay **mesas y tapetes para todas las partidas a la vez** (Jon numera los tapetes).
- Desarrollo en `C:\Users\coordinador\cnp-mus` (git). Git no funciona en S:. Al terminar se copia a `S:\JON\03_EVENTOS_Y_ACTIVIDADES\NAVIDAD 2026\06 ACTIVIDADES\MUS\app`.
- Antes de crear algo en las cuentas de Jon (repositorio de GitHub, tablas de Supabase) se le pide confirmación. Jon inicia sesión en GitHub cuando haga falta.

## 4. Enfoques considerados

| | Enfoque | A favor | En contra |
|---|---|---|---|
| **1** ✅ | **App nueva `cnp-mus`** (repositorio y dirección propios), copiando la base del bingo: control local + espejo público en Supabase + páginas de móvil y del bar | Reutiliza lo que ya funciona y está probado; no toca el bingo, que se juega antes (26/12) | Un repositorio más que mantener |
| 2 | Dentro de la app del bingo | Una sola dirección y piezas compartidas | Un cambio del mus puede romper el bingo la semana en que se juega |
| 3 | Todo local: el portátil hace de servidor en la wifi del club | No depende de internet | Solo verían algo los móviles conectados a la wifi del club; es lo más frágil de montar |

**Elegido por Jon: 1.**

**Avisos al móvil.** Se estudiaron tres opciones, todas gratuitas:
- página «Mi pareja» abierta, que suena y vibra;
- notificaciones del sistema (en iPhone exigen instalar antes la página en la pantalla de inicio y montar un servicio de envío);
- pantalla grande en el bar.

**Elegido por Jon: «Mi pareja» + pantalla del bar.** Las notificaciones del sistema se descartan: mucho trabajo y poco alcance.

## 5. Cómo funciona (lo decidido)

### 5.1 Lista de socios
- Jon exporta de **Nubapp** un **Excel** con los socios del día y lo carga en el control.
- La app busca las columnas de **apellidos, nombre y n.º de socio** por su encabezado, **descarta el resto de columnas** y, si no reconoce alguna, pregunta a Jon cuál es. Jon mandará un Excel de muestra con los encabezados reales (filas inventadas).
- La lista se guarda **solo en ese aparato** (para no tener que recargarla si se cierra el navegador). Al terminar el torneo hay un botón para **borrarla**.
- Búsqueda al escribir un nombre o un apellido, sin distinguir mayúsculas ni tildes («goni» encuentra «Goñi»). Cada coincidencia se muestra así: *APELLIDOS, Nombre · n.º*.

### 5.2 Inscripción (solo Jon, un aparato)
- Se busca y se toca al primer miembro, luego al segundo, y la pareja queda inscrita. Calculado: 20-30 s por pareja.
- Si alguien no aparece, se puede apuntar **a mano**. Queda marcado como **«no socio»** con un aviso visible, y Jon decide.
- No se puede inscribir dos veces a la misma persona.
- Cada pareja recibe un **número** (Pareja 1, 2, 3…), que Jon les dice o les apunta.
- Nombre público: **nombre y primer apellido** de cada miembro, sacados de la lista. Jon puede corregirlo al inscribir (por ejemplo, con apellidos compuestos).
- Se puede editar o quitar una pareja **mientras la inscripción esté abierta**.

### 5.3 Sorteo y cuadro principal
- Jon pulsa «Cerrar inscripción». La app propone el sorteo, Jon lo **revisa y lo confirma**, y solo entonces se publica. El sorteo se puede repetir antes de confirmar, nunca después. (Esto vale para el cuadro principal; la consolación se sortea sola, ver 5.12.)
- **Eliminatoria directa.** Con N parejas, el cuadro es la mayor potencia de 2 que no supera N (P). Si N no es potencia de 2, hay **fase previa**: N − P partidas, y las 2P − N parejas restantes pasan **directas por sorteo**. Ejemplo con 28: cuadro de 16, 12 partidas de previa (24 parejas) y 4 directas.
- Al final hay **campeones** (un jamón por persona) y **subcampeones** (lote de queso y chorizo).

### 5.4 Consolación (sin premio)
- La juegan **las parejas que pierden en la fase previa** (con 28, son 12). Se sortea y **empieza en cuanto termina la previa**, en paralelo con los octavos.
- Las directas que pierdan su primera partida **no** entran: es la contrapartida de haberse saltado una ronda.
- Si no hay previa (16 o 32 parejas justas), la consolación es para quienes pierdan la primera ronda.
- La consolación es otra eliminatoria con la misma regla de previa. Con 12 parejas: previa de 4 partidas y cuadro de 8.

### 5.5 Puntuación
- Cada partida se juega **al mejor de X juegos**. Por defecto:
  - cuadro principal: **al mejor de 3** hasta cuartos, y **al mejor de 5 en semifinales y final**;
  - consolación: **siempre al mejor de 3**.
- Jon puede cambiar el número de juegos de una ronda **antes de que empiece su primera partida**.
- Tiempo calculado: unos 45 min por ronda al mejor de 3 y unos 70 al mejor de 5. Con 28 parejas, el torneo acaba hacia las **20:50**.

### 5.6 Mesas
- Cada partida nueva recibe la **mesa libre con el número más bajo**. La mesa queda libre al apuntar el resultado.
- Hay tapetes para todas las partidas a la vez, así que normalmente no hay esperas.

### 5.7 Durante el torneo (control)
- Lista de **partidas en juego**: *Mesa 5 · Pareja 14 – Pareja 9 · al mejor de 3*.
- Al tocar una partida, Jon elige la **ganadora** y el **resultado en juegos** (2-0, 2-1, 3-1…). Solo se ofrecen resultados posibles para ese «mejor de».
- **Sin esperar a que acabe la ronda:** en cuanto las dos parejas de un cruce están decididas, la app crea la partida, le asigna mesa y avisa a los móviles.
- **Corregir un resultado:** se puede mientras la partida siguiente de esas parejas no haya empezado. Si ya ha empezado, la app lo explica y no lo cambia.
- **Retirada o ausencia:** Jon marca a la pareja y su rival pasa.

### 5.8 Móvil del público («Mi pareja»), por QR
- Al abrir la página, la persona elige su pareja (la app la recuerda) y pulsa «Activar avisos».
- Ve en grande:
  - **«OS TOCA · MESA 5 · contra Pareja 9 (nombres) · al mejor de 3»**;
  - o **«Descansáis: esperáis al ganador de la mesa 3»**;
  - o **«Eliminados del cuadro: jugáis la consolación»**;
  - o **«Eliminados»** / **«¡Campeones!»**.
- Cuando cambia a «Os toca», el móvil **suena y vibra**. En iPhone no vibra.
- Solo avisa con la página abierta. Si el móvil está bloqueado, se ve al desbloquearlo.
- Pestañas: **cuadro principal** y **consolación**, con sus resultados.
- Si pierde la conexión, lo dice («sin conexión, datos de las 17:42») en vez de mostrar datos viejos sin avisar.

### 5.9 Pantalla del bar
- **Decidido por Jon: el control va en el portátil, y la pantalla del bar es una segunda ventana de ese mismo portátil, conectada a la tele por HDMI** (como el proyector del bingo). Se sincroniza en local, así que **funciona sin internet**. El control se diseña sobre todo para portátil (teclado al inscribir), pero también se puede usar en el móvil.
- Ventana de solo lectura a pantalla completa: partidas en juego con su mesa, próximas partidas y quién descansa, y el cuadro, que se va rellenando. Se lee a distancia. Lleva el QR.

### 5.10 A prueba de errores
- **Guardado tras cada acción** en el aparato, con instantáneas y archivo, como en el bingo. También se puede **descargar un respaldo** y restaurarlo.
- Al abrir, si hay un torneo en curso, **la app lo recupera sola**.
- Las acciones peligrosas (confirmar el sorteo, empezar un torneo nuevo con otro a medias, borrar la lista de socios) piden **confirmación escrita o mantener pulsado**. Nunca basta un clic suelto.
- Nada se borra de verdad: un torneo terminado se archiva.
- **Modo ensayo**, con socios y parejas inventados, separado del torneo real.

### 5.11 Al terminar
- Resumen exportable (CSV o imprimible) para la memoria: campeones, subcampeones, ganadores de la consolación y todos los resultados.

## 5.12 Decisiones tomadas por Claude (revisables)
- **Base técnica copiada del bingo:** HTML/CSS/JS sin compilación (scripts clásicos que funcionan también con doble clic), un reductor puro `aplicar(torneo, accion)` con pruebas en `node --test`, localStorage con instantáneas, la PWA que funciona sin conexión con huella de versión, el logo y la paleta de `css/comun.css`, y el espejo en Supabase con vista pública filtrada.
- **Espejo:** una tabla nueva `public.mus_espejo` con el mismo patrón que `bingo_espejo`: una fila, lectura pública, escritura solo para los uid de `operadores` (que ya existe, con el usuario de Jon) y Realtime. La vista pública se construye con una función pura probada que solo deja pasar número de pareja, nombres públicos, mesas, rondas y resultados. Al terminar se revisan los avisos de seguridad de Supabase.
- **Excel:** se lee en el navegador con una librería gratuita guardada dentro de la app (sin descargas en directo), para que funcione sin internet.
- **Pantalla encendida en el móvil:** «Activar avisos» intenta además que la pantalla no se apague mientras la página está abierta, si el móvil lo permite.
- **No se aceptan parejas nuevas después del sorteo.** Si llega alguien tarde, se queda fuera (con eso se evita rehacer el cuadro).
- **Retirada en mitad de una partida:** se apunta como victoria de la rival, sin resultado en juegos.
- **Consolación con muy pocas parejas:** si la previa deja menos de 2 perdedores, no hay consolación.
- **Si alguna vez faltan mesas** (no debería pasar): la partida queda «esperando mesa» y se le asigna la primera que se libere.
- **No hay paso de «empezar partida»** (sería un toque más por partida). Por eso, donde el diseño dice «empezada» se entiende **«con resultado apuntado»**:
  - un resultado se puede corregir mientras la partida siguiente de esas parejas **no tenga resultado**. Al corregirlo, la partida siguiente cambia de pareja (conserva la mesa) y los móviles afectados reciben un aviso nuevo;
  - el número de juegos de una ronda se puede cambiar mientras **ninguna** partida de esa ronda tenga resultado.
- **La consolación se sortea sola**, sin confirmación, en cuanto termina la previa, para que no haya espera. Si después se corrige un resultado de la previa, la pareja que pasa a ser perdedora **ocupa el hueco** de la que ahora es ganadora en la consolación, siempre que esa partida de consolación no tenga resultado. Si ya lo tiene, la app no deja corregir.

## 6. Lo que se deja al constructor
- Diseño visual detallado (imagen del club y aire navideño, legible a distancia).
- Formato exacto del respaldo y de la exportación.
- Colocación de las parejas en el cuadro tras el sorteo, siempre que sea al azar y aplique la regla de previa y directas.
- Sonido del aviso y forma concreta de la vibración.
- Detección de las columnas del Excel (a partir de la muestra de Jon).

## 7. Pendiente
- Excel de muestra de Nubapp con los encabezados reales (Jon).
- Confirmar con Jon la creación del repositorio `cnp-mus` en GitHub y de la tabla `mus_espejo` en Supabase.
- Despertar Supabase antes del 2/01.
- Ensayo completo antes del 2/01 con el portátil, varios móviles (Android e iPhone), la pantalla del bar y parejas de prueba. La lista de ensayo se entregará con la app.
