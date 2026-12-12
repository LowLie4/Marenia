# Marenia · Islas en guerra

Juego de estrategia por turnos simultáneos para el navegador: un 4X pequeño (explorar, expandirse,
explotar y exterminar) en un archipiélago generado al azar, para jugar con amigos, de 2 a 6 jugadores,
en partidas de 45 a 90 minutos.

Todo es original: nombres, arte (low-poly generado con código), reglas y textos.

## Estado actual: fase 1 (la base) + tutorial y menús (v0.2.0)

Por ahora se puede generar un archipiélago, verlo en 3D y explorarlo con la cámara:

- **Partida rápida**: tú y 1 bot en un mapa pequeño (22×16). La primera vez se ofrece el tutorial.
- **Nueva partida**: tu nombre y color, de 2 a 6 jugadores (nivel de cada bot), mapa normal o pequeño
  (solo para 2) y semilla, con vista previa del archipiélago. La misma semilla da siempre el mismo mapa.
- **Tutorial**: 15 pasos interactivos en un mapa fijo que enseñan los controles y a leer el mapa. Cada
  objetivo se comprueba solo; «Muéstramelo» centra la cámara en lo que buscas.
- **Cómo se juega**: manual con pestañas generado desde el catálogo del juego (siempre al día). Marca
  lo que todavía no se puede jugar.
- **Ajustes**: sombras, calidad, decorado, rejilla y velocidad de cámara.
- En partida: información al pasar el ratón, panel de selección, minimapa con botones de cámara y menú
  de pausa con `Esc`.

Aún no hay turnos, ciudades ni combate: llegan en las fases siguientes.

## Controles

| Acción | Control |
| --- | --- |
| Seleccionar casilla | clic izquierdo |
| Orden por defecto (mover o atacar) | clic derecho *(fase 2)* |
| Desplazar la cámara | arrastrar con el botón derecho o el central, `W A S D` o flechas |
| Zoom | rueda del ratón |
| Girar la cámara | `Q` / `E` |
| Centrar en una casilla | doble clic |
| Volver a tu isla | `H` o 🏠 |
| Mostrar u ocultar la rejilla | `G` o ▦ |
| Ayuda de controles | `?` |
| Cancelar, cerrar o abrir el menú de pausa | `Esc` |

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

Cubren el aleatorio con semilla, las utilidades hexagonales y el A*, la generación del mapa
(determinismo, una isla para cada jugador, reparto equilibrado, mar conectado, ruinas y pecios) y la
creación, serialización y validación del estado, y que cada paso del tutorial se pueda completar en su
mapa fijo.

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
js/view/            Three.js: mapa 3D, figuras y cámara
js/ui/              interfaz DOM: información, minimapa, manual, ajustes, nueva partida y tutorial
  pasos-tutorial.js pasos del tutorial (lógica pura, con tests)
tests/              tests de node --test
vendor/three/       Three.js 0.160 (licencia MIT incluida)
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

### Órdenes (a partir de la fase 2)

Cada jugador manda un paquete por turno, que puede reemplazar hasta pulsar «Terminar turno»:

```js
{ jugador: 'j0', turno: 7, ordenes: [
  { tipo: 'mover', unidad: 'u3', ruta: [412, 413, 443] },
  { tipo: 'fundar', unidad: 'u2', nombre: 'Puerto Sal' },
  { tipo: 'construir', ciudad: 'c1', obra: 'puerto' },
  { tipo: 'investigar', tecnologia: 'navegacion' } ] }
```

## Plan de desarrollo

1. ✅ **Base**: estructura, aleatorio, mapa hexagonal generado y visto en 3D, cámara y selección.
2. Partida local en solitario: ciudades, recursos, construir, unidades de tierra, movimiento y turnos.
3. Mar: puertos, barcos, embarcar y desembarcar, exploración y niebla.
4. Combate y conquista, con previsión, registro de sucesos y repetición animada.
5. Bots en nivel Normal.
6. Multijugador P2P (Trystero) con anfitrión con autoridad.
7. Diplomacia, comercio y chat.
8. Tecnologías, maravilla y condiciones de victoria.
9. Guardar y cargar, exportar e importar.
10. Pulido: tutorial, sonidos, ajustes y equilibrio.

## Licencias

- Código del juego: propio.
- [Three.js](https://threejs.org/) 0.160 en `vendor/three/` con licencia MIT (ver `vendor/three/LICENSE`).
