// Tipos de orden y su validación. Nunca se confía en lo que llega: todo se comprueba contra el estado.
import { UNIDADES, EDIFICIOS, TECNOLOGIAS, IDS_RECURSOS, CASILLAS } from './data.js';
import { distancia } from './hex.js';
import {
  jugador, relacion, ciudadEn, tieneTec, esBarco, puedeLuchar, esCostera, numId,
} from './consultas.js';
import { ruta } from './movimiento.js';
import { puedePagar } from './economy.js';
import { alcanza } from './combat.js';

/** Tipos de orden (ids estables: solo se añaden al final). */
export const TIPOS_ORDEN = [
  'mover', 'atacar', 'fundar', 'detener', 'construir', 'investigar', 'guerra', 'proponer', 'responder',
];

export const MAX_ORDENES = 300;
export const MAX_NOMBRE = 24;
export const DISTANCIA_CIUDADES = 3;

const esEntero = (x) => Number.isInteger(x);
const enMapa = (e, t) => esEntero(t) && t >= 0 && t < e.mapa.ancho * e.mapa.alto;

function unidadPropia(e, pid, id) {
  const u = typeof id === 'string' ? e.unidades[id] : null;
  return u && u.dueno === pid ? u : null;
}

/** ¿Se puede fundar una ciudad en t? Devuelve el motivo si no. */
export function motivoNoFundar(e, t) {
  const def = CASILLAS[e.mapa.casillas[t]];
  if (def.agua || def.mov === Infinity) return 'Solo se puede fundar en tierra pisable';
  for (const c of Object.values(e.ciudades)) {
    if (distancia(c.casilla, t, e.mapa.ancho) < DISTANCIA_CIUDADES) return `Demasiado cerca de ${c.nombre} (mínimo ${DISTANCIA_CIUDADES} casillas)`;
  }
  return null;
}

/** ¿Puede la ciudad construir esta obra ahora? Devuelve el motivo si no (sin mirar el coste). */
export function motivoNoObra(e, c, obra) {
  const u = UNIDADES[obra], b = EDIFICIOS[obra];
  if (!u && !b) return 'Obra desconocida';
  const def = u || b;
  if (!tieneTec(e, c.dueno, def.requiere)) return `Necesita ${TECNOLOGIAS[def.requiere].nombre}`;
  if (u && u.medio === 'mar' && !c.edificios.includes('puerto')) return 'Necesita un puerto';
  if (b) {
    if (c.edificios.includes(obra)) return 'Ya está construido';
    if (b.costa && !esCostera(e, c.casilla)) return 'La ciudad no está en la costa';
    if (b.unica && Object.values(e.ciudades).some((x) => x.edificios.includes(obra) || (x.obra?.id === obra && x.id !== c.id))) {
      return 'Solo puede haber una en todo el mundo y ya hay otra en marcha';
    }
  }
  return null;
}

/** Coste de una obra (unidad o edificio). */
export function costeObra(obra) {
  return (UNIDADES[obra] || EDIFICIOS[obra]).coste;
}

function recursosValidos(r) {
  if (!r || typeof r !== 'object') return false;
  return Object.entries(r).every(([k, v]) => IDS_RECURSOS.includes(k) && esEntero(v) && v >= 0 && v <= 999);
}

/**
 * Valida una orden de un jugador. Devuelve null si es válida o el motivo del rechazo.
 */
export function validarOrden(e, pid, o) {
  if (!o || typeof o !== 'object' || !TIPOS_ORDEN.includes(o.tipo)) return 'Tipo de orden desconocido';
  const j = jugador(e, pid);
  if (!j || !j.vivo) return 'Jugador no válido';
  switch (o.tipo) {
    case 'mover': {
      const u = unidadPropia(e, pid, o.unidad);
      if (!u) return 'Esa unidad no es tuya';
      if (!enMapa(e, o.destino)) return 'Destino fuera del mapa';
      if (o.destino === u.casilla) return 'Ya está ahí';
      if (!ruta(e, u, o.destino)) return 'No hay camino hasta ese destino';
      return null;
    }
    case 'atacar': {
      const u = unidadPropia(e, pid, o.unidad);
      if (!u) return 'Esa unidad no es tuya';
      if (!puedeLuchar(u) || u.aBordo) return 'Esta unidad no puede atacar';
      if (!enMapa(e, o.objetivo)) return 'Objetivo fuera del mapa';
      const ciudad = ciudadEn(e, o.objetivo);
      const enemigos = Object.values(e.unidades).filter((x) => x.casilla === o.objetivo && x.dueno !== pid && !x.aBordo);
      const duenos = new Set([...enemigos.map((x) => x.dueno), ...(ciudad && ciudad.dueno !== pid ? [ciudad.dueno] : [])]);
      if (!duenos.size) return 'No hay enemigos en esa casilla';
      for (const d of duenos) if (relacion(e, pid, d) === 'alianza') return 'No puedes atacar a un aliado';
      const objAgua = CASILLAS[e.mapa.casillas[o.objetivo]].agua && !ciudad;
      if (esBarco(u) !== objAgua && !alcanza(e, u, o.objetivo, distancia(u.casilla, o.objetivo, e.mapa.ancho))) {
        return esBarco(u) ? 'Los barcos solo atacan en el mar' : 'Las unidades de tierra no atacan en el mar';
      }
      const d = distancia(u.casilla, o.objetivo, e.mapa.ancho);
      if (d > 1 && !alcanza(e, u, o.objetivo, d) && !ruta(e, u, o.objetivo, o.objetivo)) return 'No hay camino hasta el objetivo';
      return null;
    }
    case 'fundar': {
      const u = unidadPropia(e, pid, o.unidad);
      if (!u || u.tipo !== 'colono') return 'Solo un colono propio puede fundar';
      if (o.nombre !== undefined && (typeof o.nombre !== 'string' || o.nombre.length > MAX_NOMBRE)) return 'Nombre no válido';
      return null; // el sitio se comprueba al resolver, tras moverse
    }
    case 'detener': {
      return unidadPropia(e, pid, o.unidad) ? null : 'Esa unidad no es tuya';
    }
    case 'construir': {
      const c = e.ciudades[o.ciudad];
      if (!c || c.dueno !== pid) return 'Esa ciudad no es tuya';
      const m = motivoNoObra(e, c, o.obra);
      if (m) return m;
      if (!puedePagar(j.recursos, costeObra(o.obra))) return 'No tienes recursos suficientes';
      return null;
    }
    case 'investigar': {
      const t = TECNOLOGIAS[o.tecnologia];
      if (!t) return 'Tecnología desconocida';
      if (j.tecnologias.includes(o.tecnologia)) return 'Ya la conoces';
      if (!t.previas.every((p) => j.tecnologias.includes(p))) return 'Te faltan tecnologías previas';
      return null;
    }
    case 'guerra': {
      const otro = jugador(e, o.con);
      if (!otro || otro.id === pid || !otro.vivo) return 'Jugador no válido';
      if (relacion(e, pid, o.con) === 'guerra') return 'Ya estáis en guerra';
      return null;
    }
    case 'proponer': {
      const otro = jugador(e, o.con);
      if (!otro || otro.id === pid || !otro.vivo) return 'Jugador no válido';
      if (!['recursos', 'paz', 'alianza'].includes(o.trato)) return 'Tipo de trato desconocido';
      const rel = relacion(e, pid, o.con);
      if (o.trato === 'paz' && rel !== 'guerra') return 'Solo se firma la paz estando en guerra';
      if (o.trato === 'alianza' && rel !== 'paz') return 'Para aliaros tenéis que estar en paz';
      if (o.trato === 'recursos') {
        if (!recursosValidos(o.da) || !recursosValidos(o.pide)) return 'Cantidades no válidas';
        if (!esEntero(o.turnos) || o.turnos < 0 || o.turnos > 20) return 'Duración no válida';
        const total = Object.values(o.da).reduce((a, b) => a + b, 0) + Object.values(o.pide).reduce((a, b) => a + b, 0);
        if (total === 0) return 'El trato está vacío';
        if (rel === 'guerra') return 'No se comercia en guerra';
      }
      return null;
    }
    case 'responder': {
      const t = e.tratos.find((x) => x.id === o.trato);
      if (!t || t.para !== pid || t.estado !== 'propuesto') return 'Ese trato no está pendiente para ti';
      if (typeof o.aceptar !== 'boolean') return 'Respuesta no válida';
      return null;
    }
    default:
      return 'Tipo de orden desconocido';
  }
}

/**
 * Limpia el paquete de órdenes de un jugador: descarta las inválidas y deja una por unidad,
 * una por ciudad y una investigación (gana la última). Devuelve { validas, rechazadas }.
 */
export function normalizarOrdenes(e, pid, ordenes) {
  const validas = [], rechazadas = [];
  if (!Array.isArray(ordenes)) return { validas, rechazadas: [{ orden: ordenes, motivo: 'Paquete no válido' }] };
  const porClave = new Map();
  for (const o of ordenes.slice(0, MAX_ORDENES)) {
    const motivo = validarOrden(e, pid, o);
    if (motivo) { rechazadas.push({ orden: o, motivo }); continue; }
    const clave = o.unidad ? `u:${o.unidad}` : o.ciudad ? `c:${o.ciudad}` : o.tipo === 'investigar' ? 'inv'
      : o.tipo === 'responder' ? `r:${o.trato}` : `${o.tipo}:${o.con}:${porClave.size}`;
    porClave.set(clave, o);
  }
  for (const o of porClave.values()) validas.push(o);
  return { validas, rechazadas };
}

export { numId };
