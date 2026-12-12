// Economía: territorio, casillas trabajadas, producción, mantenimiento y previsión. Lógica pura.
import { CASILLAS, UNIDADES, EDIFICIOS, TECNOLOGIAS, rendimientoCasilla, IDS_RECURSOS } from './data.js';
import { enRadio, distancia } from './hex.js';
import { ordenadas, tieneTec, jugador } from './consultas.js';

export const BONO_CENTRO = { comida: 1, madera: 1, piedra: 0, oro: 1 };
export const POBLACION_MAX = 12;

export const cero = () => ({ comida: 0, madera: 0, piedra: 0, oro: 0 });
export function sumar(a, b, f = 1) {
  for (const k of IDS_RECURSOS) a[k] += (b[k] || 0) * f;
  return a;
}

/** Radio de trabajo de una ciudad: 1 y, desde 3 de población, 2. */
export const radioCiudad = (c) => (c.poblacion >= 3 ? 2 : 1);

/** Comida que hace falta para crecer. */
export const umbralCrecimiento = (poblacion) => 8 + 6 * poblacion;

/**
 * Territorio: a qué ciudad pertenece cada casilla cercana a alguna ciudad.
 * La casilla es de la ciudad más cercana (empate: la más antigua). Devuelve Map casilla → id de ciudad.
 */
export function territorio(e) {
  const { ancho, alto } = e.mapa;
  const mapa = new Map();
  const dist = new Map();
  for (const c of ordenadas(e.ciudades)) {
    for (const t of enRadio(c.casilla, radioCiudad(c), ancho, alto)) {
      const d = distancia(c.casilla, t, ancho);
      if (!dist.has(t) || d < dist.get(t)) { dist.set(t, d); mapa.set(t, c.id); }
    }
  }
  return mapa;
}

/** Valor de una casilla para elegir cuáles trabaja la ciudad (prima la comida). */
function valorTrabajo(r) {
  return r.comida * 1.6 + r.madera * 1.1 + r.piedra * 1 + r.oro * 1.3;
}

function rendimientoTrabajado(e, c, t) {
  const r = rendimientoCasilla(e.mapa.casillas[t], e.mapa.recursos[t]);
  if (CASILLAS[e.mapa.casillas[t]].agua) {
    if (c.edificios.includes('puerto')) r.comida += 1;
    if (tieneTec(e, c.dueno, 'pesca')) r.comida += 1;
  }
  return r;
}

/** Casillas que trabaja la ciudad (sin contar el centro). */
export function casillasTrabajadas(e, c, terr = territorio(e)) {
  const ocupadasEnemigo = new Set(Object.values(e.unidades).filter((u) => u.dueno !== c.dueno).map((u) => u.casilla));
  const ops = [];
  for (const [t, id] of terr) {
    if (id !== c.id || t === c.casilla || ocupadasEnemigo.has(t)) continue;
    ops.push({ t, v: valorTrabajo(rendimientoTrabajado(e, c, t)) });
  }
  ops.sort((a, b) => b.v - a.v || a.t - b.t);
  return ops.slice(0, c.poblacion).map((o) => o.t);
}

/** Producción bruta de una ciudad en un turno. */
export function produccionCiudad(e, c, terr = territorio(e)) {
  const r = cero();
  sumar(r, rendimientoCasilla(e.mapa.casillas[c.casilla], e.mapa.recursos[c.casilla]));
  sumar(r, BONO_CENTRO);
  for (const t of casillasTrabajadas(e, c, terr)) sumar(r, rendimientoTrabajado(e, c, t));
  const b = c.edificios;
  if (b.includes('granja')) r.comida += 2;
  if (b.includes('aserradero')) r.madera += 2;
  if (b.includes('cantera')) r.piedra += 2;
  if (b.includes('mina')) r.oro += 3;
  if (b.includes('mercado')) r.oro += 3;
  // Impuestos: cada dos habitantes aportan una moneda.
  r.oro += Math.floor(c.poblacion / 2);
  return r;
}

/** Mantenimiento total de las unidades de un jugador. */
export function mantenimiento(e, pid) {
  const r = cero();
  for (const u of Object.values(e.unidades)) if (u.dueno === pid) sumar(r, UNIDADES[u.tipo].mant);
  return r;
}

/** Oro que se paga este turno por la investigación en curso. */
export function pagoInvestigacion(e, pid) {
  const inv = jugador(e, pid).investigando;
  if (!inv) return 0;
  const t = TECNOLOGIAS[inv.id];
  return Math.ceil(t.coste / t.turnos);
}

/**
 * Previsión del próximo turno para un jugador.
 * Devuelve { ingresos, gastos, saldo, porCiudad: { id: { produccion, crecimiento, umbral } } }.
 */
export function prevision(e, pid, terr = territorio(e)) {
  const ingresos = cero(), gastos = cero();
  const porCiudad = {};
  for (const c of ordenadas(e.ciudades)) {
    if (c.dueno !== pid) continue;
    const p = produccionCiudad(e, c, terr);
    sumar(ingresos, p);
    gastos.comida += c.poblacion;
    porCiudad[c.id] = { produccion: p, crecimiento: Math.max(0, p.comida - c.poblacion), umbral: umbralCrecimiento(c.poblacion) };
  }
  sumar(gastos, mantenimiento(e, pid));
  gastos.oro += pagoInvestigacion(e, pid);
  const saldo = sumar(sumar(cero(), ingresos), gastos, -1);
  return { ingresos, gastos, saldo, porCiudad };
}

/** ¿Tiene el jugador recursos para pagar `coste`? */
export function puedePagar(recursos, coste) {
  return IDS_RECURSOS.every((k) => (recursos[k] || 0) >= (coste[k] || 0));
}

export function pagar(recursos, coste, f = 1) {
  for (const k of IDS_RECURSOS) recursos[k] -= (coste[k] || 0) * f;
}

export { EDIFICIOS };
