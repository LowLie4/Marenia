// Versión del juego y registro de cambios (lo más reciente primero).
export const VERSION = '0.4.0';

export const CHANGELOG = [
  {
    version: '0.4.0',
    fecha: '2026-12-12',
    titulo: 'Rivales con cabeza',
    cambios: [
      'Bots con tres niveles (Tranquilo, Normal, Ambicioso) y tres personalidades (explorador, mercader, conquistador).',
      'Los bots solo ven lo que su niebla les deja y recuerdan las ciudades ajenas que han visto.',
      'Exploran, fundan ciudades, llevan colonos y tropas en barco a otras islas, investigan, comercian y declaran guerras.',
      'Impuestos: cada dos habitantes de una ciudad aportan una moneda de oro por turno.',
    ],
  },
  {
    version: '0.3.0',
    fecha: '2026-12-12',
    titulo: '¡Ya se puede jugar!',
    cambios: [
      'Motor de reglas: órdenes validadas, turnos simultáneos y resolución en orden fijo y determinista.',
      'Movimiento con A* por pasos y a la vez, embarcar y desembarcar, y choques entre enemigos.',
      'Ciudades: fundar, territorio, casillas trabajadas, crecimiento, edificios y unidades.',
      'Economía con producción, mantenimiento, hambre y previsión del saldo.',
      'Combate con terreno, murallas y apoyo de vecinos, y previsión exacta; conquista de ciudades.',
      'Niebla de guerra con lo explorado y vista filtrada por jugador.',
      'Diplomacia: guerra, paz, alianzas y tratos de recursos.',
      'Ruinas y pecios con premios, prestigio y condiciones de victoria.',
    ],
  },
  {
    version: '0.2.0',
    fecha: '2026-12-12',
    titulo: 'Tutorial, manual y menús nuevos',
    cambios: [
      'Tutorial interactivo de 15 pasos en un mapa fijo: cámara, selección, unidades, terreno, recursos, ruinas, minimapa, turnos y victoria. Cada objetivo se comprueba solo y hay un botón «Muéstramelo».',
      'La primera partida rápida ofrece hacer el tutorial.',
      'Manual «Cómo se juega» con pestañas, generado a partir del catálogo del juego: mapa, recursos, ciudades, unidades, tecnologías, turnos y victoria.',
      'Portada nueva con el archipiélago en 3D girando de fondo.',
      'Pantalla de nueva partida con tu nombre y color, huecos de jugadores con nivel de los bots, tamaño de mapa, semilla con dado y vista previa del archipiélago.',
      'Ajustes: sombras, calidad, densidad del decorado, rejilla y velocidad de la cámara (se guardan en el navegador).',
      'Menú de pausa (Esc), diálogo de confirmación y avisos emergentes.',
      'Panel de casilla más claro, con color del terreno, rendimiento en fichas y estadísticas de las unidades.',
      'Botones de cámara junto al minimapa (zoom, norte, volver a tu isla y rejilla) y tecla H para volver a tu isla.',
    ],
  },
  {
    version: '0.1.0',
    fecha: '2026-12-12',
    titulo: 'Fase 1: la base',
    cambios: [
      'Estructura del proyecto sin paso de compilación: HTML, CSS y módulos ES con importmap.',
      'Aleatorio determinista con semilla (mulberry32 + mixSeed).',
      'Utilidades hexagonales: vecinos, distancias, radios y caminos A* deterministas.',
      'Catálogo del juego con ids estables: casillas, recursos, unidades, edificios y 15 tecnologías.',
      'Generación del archipiélago: de 8 a 14 islas, una isla de inicio por jugador con reparto equilibrado, islas centrales más ricas, arrecifes, ruinas y pecios.',
      'Estado de la partida: creación, serialización y validación.',
      'Mapa 3D low-poly con relieve suave, agua animada, árboles, palmeras, rocas, recursos, ruinas y pecios.',
      'Cámara de estrategia (arrastrar, zoom, WASD/flechas, Q/E, doble clic) y selección de casillas.',
      'Información al pasar el ratón, panel de selección y minimapa.',
    ],
  },
];
