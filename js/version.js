// Versión del juego y registro de cambios (lo más reciente primero).
export const VERSION = '0.1.0';

export const CHANGELOG = [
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
