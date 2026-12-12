// Pasos del tutorial. Módulo puro (sin DOM): cada paso dice qué enseñar, cómo se comprueba
// que el jugador lo ha hecho y, si hace falta, qué casilla mostrarle.
//
// comprobar(ctx) recibe:
//   ctx.estado  estado de la partida
//   ctx.yo      id del jugador
//   ctx.sel     casilla seleccionada (-1 si ninguna)
//   ctx.cam     { movido, zoomRel, giro } respecto al principio del paso
//   ctx.hechos  Set con acciones hechas en este paso: 'centrar', 'inicio', 'minimapa', 'rejilla'
import { distancia } from '../rules/hex.js';

/** Semilla del mapa del tutorial: siempre el mismo archipiélago. */
export const SEMILLA_TUTORIAL = 20261212;

const unidadesEn = (estado, t) => Object.values(estado.unidades).filter((u) => u.casilla === t);
const lugarEn = (estado, t) => Object.values(estado.mapa.lugares).find((l) => l.casilla === t);

/** Casilla más cercana a la salida del jugador que cumpla `cumple`, o -1. */
export function masCercana(estado, yo, cumple) {
  const inicio = estado.jugadores.find((j) => j.id === yo).inicio;
  const { ancho } = estado.mapa;
  let mejor = -1, mejorD = Infinity;
  for (let t = 0; t < estado.mapa.casillas.length; t++) {
    if (!cumple(t)) continue;
    const d = distancia(inicio, t, ancho);
    if (d < mejorD) { mejorD = d; mejor = t; }
  }
  return mejor;
}

const esColono = (estado, yo) => (t) => unidadesEn(estado, t).some((u) => u.dueno === yo && u.tipo === 'colono');
const esTerreno = (estado) => (t) => ['bosque', 'colina'].includes(estado.mapa.casillas[t]);
const esEspecial = (estado) => (t) => Boolean(estado.mapa.recursos[t]);
const esLugar = (estado) => (t) => Boolean(lugarEn(estado, t));

export const PASOS = [
  {
    id: 'bienvenida',
    titulo: '¡Bienvenido a Marenia!',
    texto: 'Marenia es un juego de estrategia por turnos en un archipiélago. Cada jugador empieza en su propia isla y debe <b>explorar</b>, <b>expandirse</b>, <b>explotar</b> sus recursos y, si hace falta, <b>conquistar</b>.<br><br>Este tutorial te enseña a moverte por el mapa y a leer lo que ves. Dura unos 3 minutos.',
  },
  {
    id: 'mover',
    titulo: 'Mueve la cámara',
    texto: 'Usa <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> o las <kbd>flechas</kbd>. También puedes <b>arrastrar con el botón derecho</b> (o el central) del ratón.',
    objetivo: 'Desplaza la cámara por el mapa',
    comprobar: (c) => c.cam.movido >= 4,
  },
  {
    id: 'zoom',
    titulo: 'Acércate y aléjate',
    texto: 'Gira la <b>rueda del ratón</b> para hacer zoom. De lejos ves el archipiélago entero; de cerca, los detalles de cada isla. También tienes los botones <kbd>＋</kbd> y <kbd>−</kbd> junto al minimapa.',
    objetivo: 'Cambia el zoom',
    comprobar: (c) => Math.abs(Math.log(c.cam.zoomRel)) >= 0.35,
    resaltar: '#controles-camara',
  },
  {
    id: 'girar',
    titulo: 'Gira la vista',
    texto: 'Pulsa <kbd>Q</kbd> o <kbd>E</kbd> para girar la cámara alrededor del punto que miras. El botón <kbd>⟲</kbd> vuelve a dejar el norte arriba.',
    objetivo: 'Gira la cámara',
    comprobar: (c) => Math.abs(c.cam.giro) >= 0.6,
  },
  {
    id: 'centrar',
    titulo: 'Céntrate en lo importante',
    texto: 'Haz <b>doble clic</b> en cualquier casilla para centrar la cámara en ella. Si te pierdes, pulsa <kbd>H</kbd> (o el botón <kbd>🏠</kbd>) para volver a tu isla.',
    objetivo: 'Haz doble clic en una casilla o pulsa H',
    comprobar: (c) => c.hechos.has('centrar') || c.hechos.has('inicio'),
  },
  {
    id: 'seleccionar',
    titulo: 'Selecciona una casilla',
    texto: 'Al pasar el ratón por encima de una casilla verás qué hay en ella. Con un <b>clic izquierdo</b> la seleccionas y su información queda fija en el panel de abajo a la izquierda.',
    objetivo: 'Haz clic en cualquier casilla',
    comprobar: (c) => c.sel >= 0,
    resaltar: '#panel-sel',
  },
  {
    id: 'unidades',
    titulo: 'Tus unidades',
    texto: 'Las figuritas con peana de tu color son tus unidades. Empiezas con un <b>colono</b> (funda ciudades), un <b>explorador</b> (rápido, no lucha) y un <b>lancero</b> (defiende).<br><small>En partida: elige una unidad y haz <b>clic derecho</b> para moverla; con el colono, <kbd>F</kbd> funda una ciudad.</small>',
    objetivo: 'Selecciona la casilla de tu colono',
    comprobar: (c) => c.sel >= 0 && esColono(c.estado, c.yo)(c.sel),
    mostrar: (estado, yo) => masCercana(estado, yo, esColono(estado, yo)),
  },
  {
    id: 'terreno',
    titulo: 'El terreno importa',
    texto: 'Cada casilla <b>rinde</b> recursos a la ciudad que la trabaja. Los <b>bosques</b> dan madera y las <b>colinas</b>, piedra; además, ambos <b>cuestan más movimiento</b> y dan <b>bonus de defensa</b>. Las montañas no se pueden pisar y los arrecifes no se pueden navegar.',
    objetivo: 'Selecciona un bosque o una colina',
    comprobar: (c) => c.sel >= 0 && esTerreno(c.estado)(c.sel),
    mostrar: (estado, yo) => masCercana(estado, yo, esTerreno(estado)),
  },
  {
    id: 'especiales',
    titulo: 'Recursos especiales',
    texto: 'Algunas casillas tienen un recurso especial que rinde de más: <b>peces</b>, <b>frutales</b>, <b>cantera</b>, <b>filón de oro</b> y <b>madera noble</b>. Se ven como pequeños iconos que flotan. Las islas pequeñas del centro son las más ricas: ¡merece la pena pelear por ellas!',
    objetivo: 'Selecciona una casilla con un recurso especial',
    comprobar: (c) => c.sel >= 0 && esEspecial(c.estado)(c.sel),
    mostrar: (estado, yo) => masCercana(estado, yo, esEspecial(estado)),
  },
  {
    id: 'lugares',
    titulo: 'Ruinas y pecios',
    texto: 'Por el mapa hay <b>ruinas</b> (en tierra) y <b>pecios</b> (barcos hundidos, en el mar). La primera unidad que los explore conseguirá un premio: recursos, una unidad o un mapa de la zona.',
    objetivo: 'Selecciona unas ruinas o un pecio',
    comprobar: (c) => c.sel >= 0 && esLugar(c.estado)(c.sel),
    mostrar: (estado, yo) => masCercana(estado, yo, esLugar(estado)),
  },
  {
    id: 'minimapa',
    titulo: 'El minimapa',
    texto: 'Abajo a la derecha tienes el <b>minimapa</b> con todo el archipiélago. Haz clic (o arrastra) en él para mover la cámara al instante. El recuadro blanco es la zona que estás mirando.',
    objetivo: 'Haz clic en el minimapa',
    comprobar: (c) => c.hechos.has('minimapa'),
    resaltar: '#panel-mini',
  },
  {
    id: 'recursos',
    titulo: 'Tus recursos',
    texto: 'Arriba ves tus cuatro recursos y cuánto ganas por turno:<br>🍖 <b>Comida</b>: hace crecer las ciudades y mantiene a las unidades.<br>🪵 <b>Madera</b>: barcos y edificios.<br>🪨 <b>Piedra</b>: edificios y defensas.<br>🪙 <b>Oro</b>: tecnologías, comercio y mercenarios.',
    resaltar: '#recursos',
  },
  {
    id: 'turnos',
    titulo: 'Turnos simultáneos',
    texto: 'En Marenia <b>todos juegan a la vez</b>. En la <b>fase de órdenes</b> cada jugador planea: mover, atacar, fundar, construir, investigar… Cuando todos pulsan «Terminar turno» (o se acaba el tiempo), llega la <b>fase de resolución</b> y las órdenes se cumplen a la vez y en un orden fijo. Si dos unidades enemigas quieren la misma casilla, ¡combaten!<br><small>En partida: <kbd>Intro</kbd> termina tu turno y <kbd>Espacio</kbd> salta a la siguiente unidad sin órdenes.</small>',
  },
  {
    id: 'victoria',
    titulo: 'Cómo se gana',
    texto: 'Quien crea la partida elige cómo se gana (se pueden combinar):<br>🏆 <b>Prestigio</b>: el primero en llegar a la meta de puntos.<br>🗼 <b>Gran maravilla</b>: terminar el Gran Faro de Marenia y conservarlo 3 turnos.<br>⚔️ <b>Conquista</b>: ser el último con ciudades.<br>⏳ <b>Límite de turnos</b>: gana quien tenga más prestigio al final.',
  },
  {
    id: 'fin',
    titulo: '¡Listo para zarpar!',
    texto: 'Ya sabes moverte por Marenia. Si olvidas algo, pulsa <kbd>?</kbd> para ver los controles o abre <b>«Cómo se juega»</b> (📖) para consultar las reglas, las unidades y los edificios.',
  },
];
