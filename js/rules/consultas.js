// Consultas comunes sobre el estado. Lógica pura.
import { UNIDADES, CASILLAS } from './data.js';
import { vecinos } from './hex.js';

/** Número de un id ('u12' → 12) para ordenar de forma estable. */
export const numId = (id) => Number(String(id).replace(/^\D+/, '')) || 0;
export const porId = (a, b) => numId(a.id) - numId(b.id);

/** Valores de un objeto ordenados por id (orden determinista). */
export function ordenadas(obj) {
  return Object.values(obj).sort(porId);
}

export function jugador(e, id) {
  return e.jugadores.find((j) => j.id === id);
}

export function clavePareja(a, b) {
  return numId(a) < numId(b) ? `${a}|${b}` : `${b}|${a}`;
}

/** 'propio' | 'guerra' | 'paz' | 'alianza' */
export function relacion(e, a, b) {
  if (a === b) return 'propio';
  return e.diplomacia[clavePareja(a, b)] || 'paz';
}
export const enGuerra = (e, a, b) => relacion(e, a, b) === 'guerra';
export const sonAliados = (e, a, b) => a === b || relacion(e, a, b) === 'alianza';

export function unidadesEn(e, t) {
  return ordenadas(e.unidades).filter((u) => u.casilla === t);
}

/** Unidades en la casilla que no van a bordo de un barco. */
export function unidadesSueltasEn(e, t) {
  return unidadesEn(e, t).filter((u) => !u.aBordo);
}

export function ciudadEn(e, t) {
  for (const c of Object.values(e.ciudades)) if (c.casilla === t) return c;
  return null;
}

export function tieneTec(e, pid, tec) {
  return !tec || jugador(e, pid).tecnologias.includes(tec);
}

export const esBarco = (u) => UNIDADES[u.tipo].medio === 'mar';
export const puedeLuchar = (u) => !UNIDADES[u.tipo].noLucha && UNIDADES[u.tipo].ataque > 0;

/** Movimiento máximo por turno de una unidad (con mejoras de tecnología). */
export function movMax(e, u) {
  const base = UNIDADES[u.tipo].mov;
  return esBarco(u) && tieneTec(e, u.dueno, 'velas') ? base + 1 : base;
}

/** Ataque y defensa con mejoras de tecnología. */
export function ataqueDe(e, u) {
  const d = UNIDADES[u.tipo];
  return d.ataque + (u.tipo === 'lancero' && tieneTec(e, u.dueno, 'bronce') ? 1 : 0);
}
export function defensaDe(e, u) {
  const d = UNIDADES[u.tipo];
  return d.defensa + (u.tipo === 'lancero' && tieneTec(e, u.dueno, 'bronce') ? 1 : 0);
}

/** ¿La ciudad está en la costa (junto a agua navegable)? */
export function esCostera(e, t) {
  const { ancho, alto, casillas } = e.mapa;
  return vecinos(t, ancho, alto).some((v) => CASILLAS[casillas[v]].nav);
}

/** Plazas libres de un barco. */
export function plazasLibres(u) {
  return (UNIDADES[u.tipo].carga || 0) - u.carga.length;
}

/** Jugadores que siguen en la partida. */
export function jugadoresVivos(e) {
  return e.jugadores.filter((j) => j.vivo);
}

/** Máximo de unidades propias por casilla. */
export const MAX_PILA = 3;
