// Catálogo del juego. ¡Los ids (las claves) son estables y NO se renombran nunca!
// Se pueden añadir entradas nuevas y ajustar números, pero no cambiar las claves.

/** Recursos básicos que acumula cada jugador. */
export const RECURSOS = {
  comida: { nombre: 'Comida', icono: '🍖' },
  madera: { nombre: 'Madera', icono: '🪵' },
  piedra: { nombre: 'Piedra', icono: '🪨' },
  oro: { nombre: 'Oro', icono: '🪙' },
};
export const IDS_RECURSOS = Object.keys(RECURSOS);

/**
 * Tipos de casilla.
 * rinde: lo que da la casilla trabajada por una ciudad.
 * mov: coste de entrar por tierra (Infinity = no se puede pisar).
 * nav: se puede navegar. defensa: bono de defensa (0,5 = +50 %).
 */
export const CASILLAS = {
  profunda: { nombre: 'Agua profunda', agua: true, nav: true, mov: Infinity, defensa: 0, rinde: { comida: 1 } },
  costera: { nombre: 'Agua costera', agua: true, nav: true, mov: Infinity, defensa: 0, rinde: { comida: 2 } },
  arrecife: { nombre: 'Arrecife', agua: true, nav: false, mov: Infinity, defensa: 0, rinde: { comida: 1, oro: 1 } },
  playa: { nombre: 'Playa', agua: false, nav: false, mov: 1, defensa: 0, rinde: { comida: 1, oro: 1 } },
  llanura: { nombre: 'Llanura', agua: false, nav: false, mov: 1, defensa: 0, rinde: { comida: 2, madera: 0, piedra: 0 } },
  bosque: { nombre: 'Bosque', agua: false, nav: false, mov: 2, defensa: 0.25, rinde: { comida: 1, madera: 2 } },
  colina: { nombre: 'Colina', agua: false, nav: false, mov: 2, defensa: 0.5, rinde: { piedra: 2 } },
  montana: { nombre: 'Montaña', agua: false, nav: false, mov: Infinity, defensa: 0, rinde: { piedra: 1 } },
};
export const IDS_CASILLAS = Object.keys(CASILLAS);

/** Recursos especiales de casilla: se suman al rendimiento del terreno. */
export const ESPECIALES = {
  peces: { nombre: 'Peces', en: ['costera', 'profunda'], rinde: { comida: 2 } },
  frutales: { nombre: 'Frutales', en: ['llanura', 'bosque'], rinde: { comida: 2 } },
  cantera: { nombre: 'Cantera', en: ['colina', 'montana'], rinde: { piedra: 2 } },
  filon: { nombre: 'Filón de oro', en: ['colina', 'montana'], rinde: { oro: 3 } },
  madera_noble: { nombre: 'Madera noble', en: ['bosque'], rinde: { madera: 2, oro: 1 } },
};
export const IDS_ESPECIALES = Object.keys(ESPECIALES);

/** Lugares que se exploran una vez y dan un premio. */
export const LUGARES = {
  ruina: { nombre: 'Ruinas', en: 'tierra' },
  pecio: { nombre: 'Pecio', en: 'agua' },
};

/**
 * Unidades. medio: 'tierra' | 'mar'. mant: mantenimiento por turno.
 * coste: lo que cuesta construirla; turnos: turnos de construcción.
 * requiere: tecnología necesaria (null = desde el principio).
 */
export const UNIDADES = {
  explorador: { nombre: 'Explorador', medio: 'tierra', vida: 6, ataque: 0, defensa: 1, mov: 3, vision: 3, alcance: 0, mant: { comida: 1 }, coste: { comida: 10, oro: 5 }, turnos: 1, requiere: null, noLucha: true },
  colono: { nombre: 'Colono', medio: 'tierra', vida: 6, ataque: 0, defensa: 1, mov: 2, vision: 2, alcance: 0, mant: { comida: 1 }, coste: { comida: 30, madera: 10 }, turnos: 3, requiere: null, noLucha: true },
  lancero: { nombre: 'Lancero', medio: 'tierra', vida: 10, ataque: 3, defensa: 4, mov: 2, vision: 2, alcance: 0, mant: { comida: 1 }, coste: { comida: 10, madera: 10 }, turnos: 2, requiere: null, contraCaballeria: true },
  arquero: { nombre: 'Arquero', medio: 'tierra', vida: 8, ataque: 4, defensa: 2, mov: 2, vision: 2, alcance: 2, mant: { comida: 1 }, coste: { comida: 10, madera: 15 }, turnos: 2, requiere: 'arqueria' },
  jinete: { nombre: 'Jinete', medio: 'tierra', vida: 10, ataque: 5, defensa: 2, mov: 4, vision: 3, alcance: 0, mant: { comida: 1, oro: 1 }, coste: { comida: 20, oro: 15 }, turnos: 3, requiere: 'equitacion', caballeria: true },
  catapulta: { nombre: 'Catapulta', medio: 'tierra', vida: 8, ataque: 6, defensa: 1, mov: 1, vision: 1, alcance: 2, mant: { oro: 1 }, coste: { madera: 30, piedra: 20 }, turnos: 4, requiere: 'asedio', asedio: true },
  balsa: { nombre: 'Balsa de transporte', medio: 'mar', vida: 6, ataque: 0, defensa: 1, mov: 3, vision: 2, alcance: 0, mant: { madera: 0, oro: 0 }, coste: { madera: 20 }, turnos: 2, requiere: null, carga: 2, noLucha: true },
  carabela: { nombre: 'Carabela', medio: 'mar', vida: 10, ataque: 1, defensa: 2, mov: 5, vision: 4, alcance: 0, mant: { oro: 1 }, coste: { madera: 35, oro: 10 }, turnos: 3, requiere: 'navegacion', carga: 4 },
  galera: { nombre: 'Galera de guerra', medio: 'mar', vida: 14, ataque: 5, defensa: 4, mov: 4, vision: 3, alcance: 0, mant: { oro: 2 }, coste: { madera: 40, piedra: 10, oro: 15 }, turnos: 4, requiere: 'astilleros' },
};
export const IDS_UNIDADES = Object.keys(UNIDADES);

/** Edificios: uno a la vez en cada ciudad. */
export const EDIFICIOS = {
  granja: { nombre: 'Granja', coste: { madera: 20 }, turnos: 2, requiere: 'agricultura', efecto: '+2 comida por turno' },
  aserradero: { nombre: 'Aserradero', coste: { madera: 15, piedra: 5 }, turnos: 2, requiere: null, efecto: '+2 madera por turno' },
  cantera: { nombre: 'Cantera', coste: { madera: 20 }, turnos: 2, requiere: null, efecto: '+2 piedra por turno' },
  mina: { nombre: 'Mina', coste: { madera: 20, piedra: 20 }, turnos: 3, requiere: 'mineria', efecto: '+3 oro por turno' },
  puerto: { nombre: 'Puerto', coste: { madera: 30 }, turnos: 3, requiere: null, costa: true, efecto: 'Permite construir barcos; +1 comida en el agua' },
  cuartel: { nombre: 'Cuartel', coste: { madera: 20, piedra: 15 }, turnos: 3, requiere: null, efecto: 'Unidades de tierra nuevas con +2 de vida' },
  muralla: { nombre: 'Muralla', coste: { piedra: 40 }, turnos: 4, requiere: 'mamposteria', efecto: '+100 % de defensa en la ciudad' },
  torre: { nombre: 'Torre vigía', coste: { madera: 15, piedra: 20 }, turnos: 2, requiere: 'cartografia', efecto: '+2 de visión de la ciudad' },
  mercado: { nombre: 'Mercado', coste: { madera: 30, piedra: 20 }, turnos: 3, requiere: 'comercio', efecto: '+3 oro por turno y mejores cambios' },
  templo: { nombre: 'Templo', coste: { piedra: 40, oro: 20 }, turnos: 4, requiere: 'arquitectura', efecto: '+3 de prestigio por turno' },
  maravilla: { nombre: 'Gran Faro de Marenia', coste: { madera: 150, piedra: 200, oro: 150 }, turnos: 10, requiere: 'gran_obra', unica: true, efecto: 'Terminarla y conservarla 3 turnos da la victoria' },
};
export const IDS_EDIFICIOS = Object.keys(EDIFICIOS);

/** Tecnologías: 3 ramas de 5. coste en oro repartido en `turnos` turnos. */
export const TECNOLOGIAS = {
  // Rama del Mar
  navegacion: { nombre: 'Navegación', rama: 'mar', coste: 30, turnos: 3, previas: [], da: 'Carabela' },
  cartografia: { nombre: 'Cartografía', rama: 'mar', coste: 40, turnos: 3, previas: [], da: 'Torre vigía' },
  pesca: { nombre: 'Redes de pesca', rama: 'mar', coste: 40, turnos: 3, previas: [], da: '+1 comida en cada casilla de agua trabajada' },
  astilleros: { nombre: 'Astilleros', rama: 'mar', coste: 70, turnos: 4, previas: ['navegacion'], da: 'Galera de guerra' },
  velas: { nombre: 'Velas latinas', rama: 'mar', coste: 80, turnos: 4, previas: ['navegacion'], da: '+1 de movimiento a todos los barcos' },
  // Rama de la Guerra
  bronce: { nombre: 'Bronce', rama: 'guerra', coste: 30, turnos: 3, previas: [], da: '+1 de ataque y defensa a los lanceros' },
  arqueria: { nombre: 'Arquería', rama: 'guerra', coste: 40, turnos: 3, previas: [], da: 'Arquero' },
  equitacion: { nombre: 'Equitación', rama: 'guerra', coste: 50, turnos: 4, previas: ['bronce'], da: 'Jinete' },
  mamposteria: { nombre: 'Mampostería', rama: 'guerra', coste: 50, turnos: 4, previas: [], da: 'Muralla' },
  asedio: { nombre: 'Asedio', rama: 'guerra', coste: 90, turnos: 5, previas: ['mamposteria', 'arqueria'], da: 'Catapulta' },
  // Rama de la Prosperidad
  agricultura: { nombre: 'Agricultura', rama: 'prosperidad', coste: 30, turnos: 3, previas: [], da: 'Granja' },
  mineria: { nombre: 'Minería', rama: 'prosperidad', coste: 40, turnos: 3, previas: [], da: 'Mina' },
  comercio: { nombre: 'Comercio', rama: 'prosperidad', coste: 60, turnos: 4, previas: ['agricultura'], da: 'Mercado' },
  arquitectura: { nombre: 'Arquitectura', rama: 'prosperidad', coste: 70, turnos: 4, previas: ['mineria'], da: 'Templo' },
  gran_obra: { nombre: 'Gran obra', rama: 'prosperidad', coste: 150, turnos: 6, previas: ['arquitectura', 'comercio'], da: 'Gran Faro de Marenia (maravilla)' },
};
export const IDS_TECNOLOGIAS = Object.keys(TECNOLOGIAS);

/** Colores de los jugadores, en orden de hueco. */
export const COLORES = [
  { id: 'rojo', nombre: 'Coral', hex: '#e2483d' },
  { id: 'azul', nombre: 'Añil', hex: '#3a6fd8' },
  { id: 'amarillo', nombre: 'Azafrán', hex: '#f2b822' },
  { id: 'verde', nombre: 'Jade', hex: '#2fa35b' },
  { id: 'morado', nombre: 'Amatista', hex: '#9351c9' },
  { id: 'naranja', nombre: 'Ámbar', hex: '#ef7d21' },
];

/** Nombres de islas (se asignan con la semilla). */
export const NOMBRES_ISLAS = [
  'Isla Tortuga', 'Peñasal', 'Cayo Brisa', 'Isla Garza', 'Los Farallones', 'Isla Candela',
  'Roca Albatros', 'Isla Marea', 'Cayo Coral', 'Isla Bruma', 'Punta Gaviota', 'Isla Ámbar',
  'Los Arrecifes Rotos', 'Isla Caracola', 'Cayo Delfín', 'Isla Salitre', 'Isla Vela', 'Peña Negra',
];

/** Nombres de ciudades para quien no elija uno. */
export const NOMBRES_CIUDADES = [
  'Puerto Sal', 'Villabrisa', 'Calacorvo', 'Faroalto', 'Ensenada Verde', 'Rocamar', 'Bahía Lenta',
  'Puntaluz', 'Arenaria', 'Costaloba', 'Marjal', 'Altozano', 'Mirador', 'Cala Serena', 'Pinarejo',
  'Fondeadero', 'Atalaya', 'Robledal', 'Cabo Fino', 'Salinas',
];

/** Tamaño del mapa según el número de jugadores. */
export function tamanoMapa(numJugadores, pequeno = false) {
  if (pequeno) return { ancho: 22, alto: 16 }; // partida rápida en mapa pequeño
  if (numJugadores <= 3) return { ancho: 30, alto: 22 };
  if (numJugadores === 4) return { ancho: 37, alto: 27 };
  return { ancho: 44, alto: 32 };
}

/** Suma el rendimiento de una casilla (terreno + especial). */
export function rendimientoCasilla(tipo, especial) {
  const r = { comida: 0, madera: 0, piedra: 0, oro: 0 };
  const base = CASILLAS[tipo]?.rinde || {};
  for (const k in base) r[k] += base[k];
  const extra = especial ? ESPECIALES[especial]?.rinde || {} : {};
  for (const k in extra) r[k] += extra[k];
  return r;
}

/** Niveles de los bots (ids estables). La IA llega en la fase 5. */
export const NIVELES_BOT = {
  tranquilo: { nombre: 'Tranquilo' },
  normal: { nombre: 'Normal' },
  ambicioso: { nombre: 'Ambicioso' },
};

/** Nombres para los bots. */
export const NOMBRES_BOTS = [
  'Almirante Brisa', 'Capitana Coral', 'Don Salitre', 'Doña Marea', 'Gobernador Ancla',
  'La Gaviota', 'Maese Timón', 'Reina Caracola', 'Señor de las Rocas', 'Vieja Bruma',
];
