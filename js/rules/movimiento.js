// Movimiento: coste de cada paso, rutas con A* y reparto de la ruta en turnos. Lógica pura.
import { CASILLAS } from './data.js';
import { aEstrella } from './hex.js';
import {
  ciudadEn, unidadesSueltasEn, esBarco, sonAliados, esCostera, plazasLibres, movMax, MAX_PILA,
} from './consultas.js';

/** Tipos de paso especiales. */
export const PASO = { normal: 'normal', embarcar: 'embarcar', desembarcar: 'desembarcar' };

/**
 * Coste de que la unidad `u` pase de `desde` a `hacia` (vecinas).
 * Devuelve { coste, tipo } o null si no se puede.
 * objetivo: casilla que se quiere atacar (se permite como último paso aunque esté ocupada).
 */
export function paso(e, u, desde, hacia, objetivo = -1) {
  const { casillas } = e.mapa;
  const def = CASILLAS[casillas[hacia]];
  const ciudad = ciudadEn(e, hacia);
  const ajenas = unidadesSueltasEn(e, hacia).filter((x) => x.dueno !== u.dueno);
  const ocupada = ajenas.length > 0 || (ciudad && ciudad.dueno !== u.dueno);
  if (ocupada) {
    const todoAliado = ajenas.every((x) => sonAliados(e, x.dueno, u.dueno)) && (!ciudad || sonAliados(e, ciudad.dueno, u.dueno));
    if (hacia === objetivo) return { coste: 1, tipo: PASO.normal };
    if (!todoAliado) return null;
  }
  if (esBarco(u)) {
    if (def.nav) return { coste: 1, tipo: PASO.normal };
    if (ciudad && sonAliados(e, ciudad.dueno, u.dueno) && esCostera(e, hacia)) return { coste: 1, tipo: PASO.normal };
    return null;
  }
  // Unidad de tierra
  const defDesde = CASILLAS[casillas[desde]];
  const desdeAgua = defDesde.agua && !ciudadEn(e, desde);
  if (desdeAgua) {
    // Solo puede bajar a tierra si va a bordo y sale de donde está ahora.
    if (!(u.aBordo && desde === u.casilla)) return null;
    if (def.agua || def.mov === Infinity) return null;
    return { coste: 1, tipo: PASO.desembarcar };
  }
  if (def.agua) {
    const barco = barcoParaEmbarcar(e, u, hacia);
    return barco ? { coste: 1, tipo: PASO.embarcar } : null;
  }
  if (ciudad) return { coste: 1, tipo: PASO.normal };
  if (def.mov === Infinity) return null;
  return { coste: def.mov, tipo: PASO.normal };
}

/** Barco propio con sitio en la casilla de agua `t`, o null. */
export function barcoParaEmbarcar(e, u, t) {
  return unidadesSueltasEn(e, t).find((b) => b.dueno === u.dueno && esBarco(b) && plazasLibres(b) > 0) || null;
}

/** ¿Cabe otra unidad propia en la casilla? */
export function cabeEn(e, dueno, t) {
  return unidadesSueltasEn(e, t).filter((x) => x.dueno === dueno).length < MAX_PILA;
}

/** Ruta (sin la casilla de salida) de la unidad hasta `destino`, o null. */
export function ruta(e, u, destino, objetivo = -1) {
  const { ancho, alto } = e.mapa;
  return aEstrella({
    ancho, alto, desde: u.casilla, hasta: destino,
    coste: (a, b) => {
      const p = paso(e, u, a, b, objetivo);
      if (!p) return Infinity;
      // Tras embarcar no se sigue andando por el agua.
      if (p.tipo === PASO.embarcar && b !== destino) return Infinity;
      return p.coste;
    },
  });
}

/**
 * Reparte una ruta en turnos según los puntos de movimiento.
 * Devuelve { ruta, turnos: [turno de cada paso, empezando en 1], total } (total = 0 si la ruta está vacía).
 */
export function turnosRuta(e, u, camino, objetivo = -1) {
  const max = movMax(e, u);
  let mov = u.mov, turno = 1, desde = u.casilla;
  const turnos = [];
  const virtual = { ...u };
  for (const t of camino) {
    const p = paso(e, virtual, desde, t, objetivo);
    if (!p) break;
    const especial = p.tipo !== PASO.normal;
    // Se puede entrar si quedan puntos suficientes o si la unidad aún no se ha movido este turno.
    if (mov <= 0 || (mov < p.coste && mov < max)) {
      turno++;
      mov = max;
    }
    turnos.push(turno);
    mov = especial ? 0 : Math.max(0, mov - p.coste);
    virtual.casilla = t;
    virtual.aBordo = p.tipo === PASO.embarcar ? 'virtual' : p.tipo === PASO.desembarcar ? null : virtual.aBordo;
    desde = t;
  }
  return { ruta: camino.slice(0, turnos.length), turnos, total: turnos.length ? turnos.at(-1) : 0 };
}

/** Ruta con turnos hasta el destino, o null si no hay camino. */
export function planRuta(e, u, destino, objetivo = -1) {
  const c = ruta(e, u, destino, objetivo);
  if (!c) return null;
  return turnosRuta(e, u, c, objetivo);
}
