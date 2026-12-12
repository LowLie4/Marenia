// Estado de la partida: crearlo, copiarlo, serializarlo y validarlo. Lógica pura.
import { generarMapa } from './mapgen.js';
import { actualizarExplorado } from './fog.js';
import { vecinos } from './hex.js';
import { CASILLAS, COLORES, UNIDADES, IDS_CASILLAS, IDS_ESPECIALES, IDS_RECURSOS } from './data.js';

/** Versión del formato de instantánea. Solo crece; los formatos antiguos se migran al cargar. */
export const FORMATO_ESTADO = 1;

export const RECURSOS_INICIALES = { comida: 40, madera: 30, piedra: 10, oro: 20 };

export const OPCIONES_POR_DEFECTO = {
  temporizador: 120, // segundos; 0 = sin límite
  pequeno: false,
  victoria: { prestigio: 300, maravilla: true, conquista: true, limiteTurnos: 60 },
};

/**
 * Crea una partida nueva.
 * @param {{semilla:number, jugadores:Array<{nombre:string, color?:string, clave?:string, bot?:object|null}>, opciones?:object}} p
 */
export function crearPartida({ semilla, jugadores, opciones = {} }) {
  const op = {
    ...OPCIONES_POR_DEFECTO,
    ...opciones,
    victoria: { ...OPCIONES_POR_DEFECTO.victoria, ...(opciones.victoria || {}) },
  };
  const mapa = generarMapa({ semilla, jugadores: jugadores.length, pequeno: op.pequeno });
  const estado = {
    formato: FORMATO_ESTADO,
    semilla: semilla >>> 0,
    turno: 1,
    fase: 'ordenes',
    opciones: op,
    mapa: {
      ancho: mapa.ancho,
      alto: mapa.alto,
      casillas: mapa.casillas,
      recursos: mapa.recursos,
      isla: mapa.isla,
      islas: mapa.islas.map((i) => ({ id: i.id, nombre: i.nombre, casillas: i.casillas, inicio: i.inicio, central: i.central })),
      lugares: mapa.lugares,
    },
    jugadores: jugadores.map((j, k) => ({
      id: `j${k}`,
      nombre: j.nombre || `Jugador ${k + 1}`,
      color: j.color || COLORES[k].id,
      clave: j.clave || null,
      bot: j.bot || null,
      vivo: true,
      recursos: { ...RECURSOS_INICIALES },
      tecnologias: [],
      investigando: null,
      prestigio: 0,
      prestigioExtra: 0,
      batallas: 0,
      capitalFundada: false,
      terminado: false,
      inicio: mapa.inicios[k],
    })),
    ciudades: {},
    unidades: {},
    diplomacia: {},
    pactos: {},
    tratos: [],
    explorado: {},
    siguienteId: 1,
    historial: [],
    sucesos: [],
    ganador: null,
    motivoVictoria: null,
  };
  // Todas las parejas empiezan en paz.
  for (let a = 0; a < jugadores.length; a++) {
    for (let b = a + 1; b < jugadores.length; b++) estado.diplomacia[`j${a}|j${b}`] = 'paz';
  }
  // Unidades iniciales: un colono en la salida y un explorador y un lancero al lado.
  for (const j of estado.jugadores) {
    const libres = vecinos(j.inicio, mapa.ancho, mapa.alto)
      .filter((v) => CASILLAS[mapa.casillas[v]].mov !== Infinity);
    crearUnidad(estado, j.id, 'colono', j.inicio);
    crearUnidad(estado, j.id, 'explorador', libres[0] ?? j.inicio);
    crearUnidad(estado, j.id, 'lancero', libres[1] ?? j.inicio);
  }
  actualizarExplorado(estado);
  return estado;
}

/** Id nuevo y estable dentro de la partida (u1, c2, ...). */
export function nuevoId(estado, prefijo) {
  return `${prefijo}${estado.siguienteId++}`;
}

export function crearUnidad(estado, dueno, tipo, casilla) {
  const def = UNIDADES[tipo];
  const id = nuevoId(estado, 'u');
  estado.unidades[id] = {
    id, dueno, tipo, casilla, vida: def.vida, vidaMax: def.vida, mov: def.mov,
    aBordo: null, carga: [], destino: null, objetivo: null, combatio: false,
  };
  return estado.unidades[id];
}

/** Copia profunda (el estado es JSON puro). */
export function clonar(estado) {
  return structuredClone(estado);
}

export function serializar(estado) {
  return JSON.stringify(estado);
}

/** Lee un estado en texto y lo valida. Lanza un Error con el motivo si no es válido. */
export function deserializar(texto) {
  let estado;
  try {
    estado = JSON.parse(texto);
  } catch {
    throw new Error('El estado no es JSON válido');
  }
  const errores = validarEstado(estado);
  if (errores.length) throw new Error(`Estado no válido: ${errores.join('; ')}`);
  return estado;
}

/** Comprobaciones de forma y coherencia. Devuelve la lista de errores (vacía si todo va bien). */
export function validarEstado(e) {
  const err = [];
  const esObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (!esObj(e)) return ['no es un objeto'];
  if (!Number.isInteger(e.formato) || e.formato < 1 || e.formato > FORMATO_ESTADO) err.push('formato desconocido');
  if (!Number.isInteger(e.turno) || e.turno < 1) err.push('turno no válido');
  const m = e.mapa;
  if (!esObj(m) || !Number.isInteger(m.ancho) || !Number.isInteger(m.alto) || m.ancho < 8 || m.alto < 8 || m.ancho > 80 || m.alto > 80) {
    err.push('mapa no válido');
    return err;
  }
  const total = m.ancho * m.alto;
  if (!Array.isArray(m.casillas) || m.casillas.length !== total || !m.casillas.every((c) => IDS_CASILLAS.includes(c))) err.push('casillas no válidas');
  if (!Array.isArray(m.isla) || m.isla.length !== total) err.push('islas no válidas');
  if (!esObj(m.recursos) || !Object.entries(m.recursos).every(([k, v]) => Number(k) >= 0 && Number(k) < total && IDS_ESPECIALES.includes(v))) err.push('recursos de casilla no válidos');
  if (!Array.isArray(e.jugadores) || e.jugadores.length < 2 || e.jugadores.length > 6) err.push('número de jugadores no válido');
  else {
    const ids = new Set();
    for (const j of e.jugadores) {
      if (!esObj(j) || typeof j.id !== 'string' || ids.has(j.id)) { err.push('jugador no válido'); continue; }
      ids.add(j.id);
      if (!esObj(j.recursos) || !IDS_RECURSOS.every((r) => Number.isFinite(j.recursos[r]))) err.push(`recursos de ${j.id} no válidos`);
    }
    for (const u of Object.values(e.unidades || {})) {
      if (!esObj(u) || !ids.has(u.dueno) || !UNIDADES[u.tipo] || !Number.isInteger(u.casilla) || u.casilla < 0 || u.casilla >= total) {
        err.push(`unidad ${u?.id} no válida`);
      }
    }
    for (const c of Object.values(e.ciudades || {})) {
      if (!esObj(c) || !ids.has(c.dueno) || !Number.isInteger(c.casilla) || c.casilla < 0 || c.casilla >= total) err.push(`ciudad ${c?.id} no válida`);
    }
  }
  return err;
}
