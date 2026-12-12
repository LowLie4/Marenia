# Marenia · Islas en guerra

Juego de estrategia por turnos simultáneos para el navegador: un 4X pequeño (explorar, expandirse,
explotar y exterminar) en un archipiélago generado al azar, para jugar con amigos, de 2 a 6 jugadores,
en partidas de 45 a 90 minutos.

Todo es original: nombres, arte (low-poly generado con código), reglas y textos.

## Estado actual (v0.5.0): se puede jugar contra bots

- **Partida rápida**: tú contra 1 bot en un mapa pequeño (22×16), 40 turnos. La primera vez se ofrece el tutorial.
- **Nueva partida**: tu nombre y color, de 2 a 6 jugadores (nivel de cada bot: Tranquilo, Normal o
  Ambicioso), mapa normal o pequeño (solo para 2), duración (corta 40 turnos, normal 60, larga 90) y
  semilla, con vista previa. La misma semilla da siempre el mismo mapa.
- **Continuar partida**: la partida se guarda sola cada turno en el navegador.
- **Exportar / importar**: desde la pausa se copia un código (`MAR1:…`, comprimido) o se descarga un
  archivo `.json`; desde el menú se carga. Si la partida tenía otras personas, sus huecos los llevan bots.
- **Tutorial** de 15 pasos, **manual** con pestañas generado desde el catálogo del juego y **ajustes**
  (gráficos, cámara, sonido y velocidad de la repetición).

En partida:

- Turnos simultáneos: das tus órdenes, pulsas **Terminar turno** (o `Intro`) y se resuelve todo a la vez.
  Antes avisa si quedan unidades sin órdenes, ciudades sin obra o no investigas nada.
- Clic izquierdo elige unidad o ciudad (repetir el clic recorre la pila); clic derecho manda **mover** o
  **atacar**. Al pasar el ratón se ve la ruta con el número de turno en que llega cada tramo.
- Antes de atacar sale la **previsión del combate** (probabilidad de ganar, daños esperados).
- Ciudades (`B`): qué construir, producción, crecimiento y edificios. Tecnologías (`T`): 3 ramas de 5.
  Diplomacia (`D`): guerra, paz, alianza y tratos de recursos.
- Después de resolver se ve una **repetición animada** (acelerar o saltar con `Esc`) y el **registro de
  sucesos** (`L`).
- **Niebla de guerra**: nubes sobre lo que nunca has visto y sombra sobre lo que no ves ahora.
- La barra de arriba muestra recursos y **saldo previsto** del próximo turno, prestigio, tecnología en
  curso y turno. Al acabar, **pantalla final** con clasificación y gráficas de prestigio, territorio y
  ejército por turno.
- **Bots** con tres niveles y tres personalidades (explorador, mercader, conquistador). Solo ven lo que
  su niebla les deja (más la memoria de las ciudades que han visto): exploran, fundan, cruzan el mar en
  barco, comercian y hacen la guerra.

### Multijugador

- **🌐 Multijugador → Crear sala**: eliges jugadores (2 a 6), nivel de los bots, duración, tiempo por
  turno (1, 2 o 3 minutos, o sin límite) y tamaño del mapa. Sale un **código de 5 letras** y un enlace
  `index.html?sala=CÓDIGO` para pasar a tus amigos. Los huecos que nadie ocupe los llevan bots.
- **Unirse**: con el código o abriendo el enlace. Cada navegador tiene su **clave de jugador** en
  `localStorage`: con ella se vuelve a la misma plaza si se recarga la página o se corta la conexión.
- **Anfitrión con autoridad**: quien crea la sala guarda el estado completo, valida las órdenes y
  resuelve los turnos. A cada jugador solo le manda su vista con niebla y la repetición filtrada.
- **Turnos simultáneos**: el botón muestra a quién se espera y el reloj; al acabarse el tiempo se juegan
  las órdenes dadas hasta entonces (se envían al anfitrión según se dan). Se puede deshacer el «listo».
- **Relevo del anfitrión**: el primer jugador conectado que no es el anfitrión recibe cada turno una copia
  de respaldo del estado; si el anfitrión se va, pasa a ser el anfitrión y los demás siguen jugando.
  *Contrapartida consciente*: ese jugador tiene en su navegador el estado completo (la interfaz no lo
  enseña, pero un jugador con conocimientos podría mirarlo).
- **Continuar**: el anfitrión guarda la partida cada turno; con «Continuar partida» vuelve a abrir la sala
  con el mismo código.
- **Chat** público o privado (`C`).
- **Probar sin red**: abre `index.html?red=local` en varias pestañas del mismo navegador (usa
  BroadcastChannel en vez de WebRTC). Para tener jugadores distintos en el mismo navegador, usa una
  ventana privada u otro perfil (la clave de jugador va en `localStorage`).

La conexión usa [Trystero](https://github.com/dmotz/trystero) con señalización por relés públicos de
Nostr; los datos de la partida viajan directamente entre navegadores por WebRTC. Algunas redes muy
cerradas (NAT simétrica) pueden impedir la conexión, porque no hay servidor TURN.

#### Mensajes de red

Lista fija (`js/net/protocolo.js`, solo crece al final): `unirse`, `sala`, `rechazo`, `vista`,
`ordenes`, `listo`, `turno`, `estado`, `chat`, `respaldo`, `anfitrion`. La vista que recibe cada
cliente tiene el mismo formato que el estado, filtrado por la niebla.

## Controles

| Acción | Control |
| --- | --- |
| Seleccionar casilla | clic izquierdo |
| Orden por defecto (mover o atacar) | clic derecho |
| Desplazar la cámara | arrastrar con el botón derecho o el central, `W A S D` o flechas |
| Zoom | rueda del ratón |
| Girar la cámara | `Q` / `E` |
| Centrar en una casilla | doble clic |
| Volver a tu isla | `H` o 🏠 |
| Mostrar u ocultar la rejilla | `G` o ▦ |
| Ayuda de controles | `?` |
| Cancelar, cerrar o abrir el menú de pausa | `Esc` |
| Siguiente unidad sin órdenes | `Espacio` |
| Terminar el turno | `Intro` |
| Fundar ciudad (colono) | `F` |
| Panel de la ciudad | `B` |
| Tecnologías | `T` |
| Diplomacia | `D` (toque corto; mantenida mueve la cámara) |
| Registro de sucesos | `L` |
| Chat (en red) | `C` |

## Cómo jugar en local

No hay paso de compilación: basta con servir la carpeta con cualquier servidor estático (los módulos
ES no funcionan abriendo el archivo directamente).

```bash
python3 -m http.server 8080
```

Y abre `http://localhost:8080/`. Se publica tal cual en GitHub Pages.

## Tests

Toda la lógica pura tiene tests con el ejecutor de Node, sin dependencias (Node 20 o más reciente):

```bash
npm test
```

Cubren el aleatorio con semilla, las utilidades hexagonales, la generación del mapa (determinismo,
una isla para cada jugador, reparto equilibrado, mar conectado), el movimiento (A* que respeta terreno
y movimiento, sin cruzar agua sin barco, embarcar y desembarcar), la resolución (determinista e
independiente del orden de llegada de las órdenes), el combate (la previsión coincide con la fórmula;
terreno y murallas cuentan), las órdenes tramposas rechazadas (mover demasiado lejos, construir sin
recursos, mandar unidades ajenas), la niebla (lo que se manda a un jugador no tiene unidades ni ciudades
que no ve), guardar y cargar (estado idéntico, la partida sigue igual, códigos de exportación), los bots
(4 bots acaban una partida con ganador dentro del límite; misma semilla, mismo resultado), la red
(sala, inicio, niebla en lo que se manda, órdenes ajenas rechazadas, turno simultáneo y chat privado,
con el transporte local) y el tutorial.

Para simular partidas entre bots y mirar el equilibrio se puede usar el mismo motor desde Node
(`js/rules/bot.js` → `jugarBot`, `js/rules/resolve.js` → `resolverTurno`).

### Equilibrio del mapa (diferencias pactadas)

- Todas las islas de inicio tienen el **mismo tamaño, los mismos cupos de terreno y el mismo lote de
  recursos especiales** (2 peces, 1 madera noble, 1 cantera, 1 frutales). Diferencia de riqueza
  total de la isla entre jugadores: **≤ 5 %** (en la práctica, 0 %).
- El entorno de la casilla de salida (radio 2) se elige para que sea parecido entre todos:
  diferencia **≤ 12 %**.
- Las islas pequeñas del centro tienen más recursos especiales por casilla.

## Estructura

```
index.html          página con importmap; si algo falla muestra el error (nunca se queda en blanco)
css/style.css
js/main.js          arranque, menús y bucle de la interfaz
js/rng.js           aleatorio determinista (mulberry32 + mixSeed)
js/storage.js       claves de localStorage (¡no se renombran!)
js/version.js       VERSION y CHANGELOG
js/rules/           LÓGICA PURA, sin DOM ni Three.js
  data.js           catálogo con ids estables: casillas, recursos, unidades, edificios, tecnologías
  hex.js            hexágonos "odd-r": vecinos, distancias, radios, A*, conversión a coordenadas del plano
  mapgen.js         generación del archipiélago a partir de la semilla
  state.js          crear, serializar y validar el estado de la partida
  consultas.js      consultas comunes (relaciones, unidades en casilla, ataque y defensa…)
  orders.js         tipos de orden y validación (rechaza órdenes imposibles o tramposas)
  movimiento.js     rutas y turnos de marcha, embarcar y desembarcar
  combat.js         fórmula del combate y previsión exacta
  economy.js        territorio, producción, mantenimiento y saldo previsto
  fog.js            niebla: exploración, visión y vista filtrada por jugador
  diplomacy.js      guerra, paz, alianzas y tratos
  victory.js        prestigio, eliminación, victoria e historial para las gráficas
  resolve.js        resolución del turno en 7 pasos fijos
  bot.js            inteligencia de los bots (solo con su vista)
js/game/            anfitrión local (estado completo + bots) y exportar/importar
js/net/             multijugador: protocolo, transporte (Trystero o BroadcastChannel) y anfitrión/cliente
js/view/            Three.js: mapa 3D, figuras, cámara, niebla, rutas y efectos
js/ui/              interfaz DOM: partida (juego.js), paneles, gráficas, sonido, información, minimapa,
                    manual, ajustes, nueva partida y tutorial
tests/              tests de node --test
vendor/three/       Three.js 0.160 (licencia MIT incluida)
vendor/trystero/    Trystero 0.21.8 empaquetado en un archivo (licencias MIT incluidas)
```

### Estado de la partida

JSON puro y serializable. Las casillas se identifican por su índice (`fila * ancho + col`):

```js
{
  formato: 1, semilla, turno, fase: 'ordenes' | 'resolucion' | 'fin',
  opciones: { temporizador, pequeno, victoria: { prestigio, maravilla, conquista, limiteTurnos } },
  mapa: { ancho, alto, casillas: [...], recursos: { indice: id }, isla: [...], islas: [...], lugares: {...} },
  jugadores: [{ id: 'j0', nombre, color, clave, bot, vivo, recursos, tecnologias, investigando, prestigio, inicio }],
  ciudades: { c1: {...} }, unidades: { u1: { id, dueno, tipo, casilla, vida, mov, aBordo, carga } },
  diplomacia: { 'j0|j1': 'paz' }, tratos: [], explorado: {}, siguienteId, historial: []
}
```

### Órdenes

Cada jugador manda una lista de órdenes por turno (la última por unidad, ciudad o investigación gana).
Los tipos son fijos y la lista solo crece al final:

```js
[ { tipo: 'mover', unidad: 'u3', destino: 443 },       // la ruta se calcula con A*; sigue en turnos siguientes
  { tipo: 'atacar', unidad: 'u5', objetivo: 444 },
  { tipo: 'fundar', unidad: 'u2', nombre: 'Puerto Sal' },
  { tipo: 'detener', unidad: 'u3' },
  { tipo: 'construir', ciudad: 'c1', obra: 'puerto' },
  { tipo: 'investigar', tecnologia: 'navegacion' },
  { tipo: 'guerra', con: 'j2' },
  { tipo: 'proponer', con: 'j1', trato: 'recursos', da: { madera: 20 }, pide: { oro: 10 }, turnos: 0 },
  { tipo: 'responder', trato: 't4', aceptar: true } ]
```

La resolución sigue siempre el mismo orden: 1) diplomacia, 2) movimientos por pasos y a la vez,
3) ataques a distancia, 4) combates cuerpo a cuerpo, 5) conquistas y fundaciones, 6) producción,
crecimiento, construcción e investigación, 7) ruinas, curación, prestigio y victoria. Todo el azar sale
de la semilla de la partida y del turno, así que el mismo estado y las mismas órdenes dan siempre lo mismo.

## Plan de desarrollo

1. ✅ **Base**: estructura, aleatorio, mapa hexagonal generado y visto en 3D, cámara y selección.
2. ✅ Partida local en solitario: ciudades, recursos, construir, unidades de tierra, movimiento y turnos.
3. ✅ Mar: puertos, barcos, embarcar y desembarcar, exploración y niebla.
4. ✅ Combate y conquista, con previsión, registro de sucesos y repetición animada.
5. ✅ Bots (Tranquilo, Normal y Ambicioso).
6. ✅ Multijugador P2P (Trystero) con anfitrión con autoridad, reloj, reconexión y relevo del anfitrión.
7. ✅ Diplomacia, comercio y chat.
8. ✅ Tecnologías, maravilla, condiciones de victoria y pantalla final con gráficas.
9. ✅ Guardar y cargar, exportar e importar.
10. Pulido: ✅ tutorial, sonidos y ajustes; falta afinar el equilibrio con más simulaciones.

## Licencias

- Código del juego: propio.
- [Three.js](https://threejs.org/) 0.160 en `vendor/three/` con licencia MIT (ver `vendor/three/LICENSE`).
- [Trystero](https://github.com/dmotz/trystero) 0.21.8 y [@noble/secp256k1](https://github.com/paulmillr/noble-secp256k1) en `vendor/trystero/`, con licencia MIT (ver `vendor/trystero/LICENSE`).
