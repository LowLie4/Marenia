// Combate: fórmula sencilla con terreno, murallas y apoyo de vecinos, y previsión exacta.
// Lógica pura. El azar sale de un rng con semilla que recibe la función de resolver.
import { UNIDADES, CASILLAS } from './data.js';
import { vecinos } from './hex.js';
import { ciudadEn, unidadesSueltasEn, puedeLuchar, ataqueDe, defensaDe, esBarco, ordenadas } from './consultas.js';

export const RONDAS_CUERPO = 5;
export const RONDAS_DISTANCIA = 3;
export const DANIO = 2;

const salud = (u) => 0.5 + 0.5 * (u.vida / u.vidaMax);

/** Apoyo: +10 % por cada unidad de combate propia vecina (o en la misma casilla), hasta +30 %. */
export function apoyo(e, u) {
  const { ancho, alto } = e.mapa;
  let n = 0;
  for (const t of [u.casilla, ...vecinos(u.casilla, ancho, alto)]) {
    for (const x of unidadesSueltasEn(e, t)) {
      if (x.id !== u.id && x.dueno === u.dueno && puedeLuchar(x) && esBarco(x) === esBarco(u)) n++;
    }
  }
  return Math.min(0.3, n * 0.1);
}

/** Bono de defensa de la casilla del defensor: terreno, ciudad y muralla. */
export function bonoDefensa(e, defensor, atacante) {
  const t = defensor.casilla;
  let bono = esBarco(defensor) ? 0 : CASILLAS[e.mapa.casillas[t]].defensa;
  const ciudad = ciudadEn(e, t);
  if (ciudad && !esBarco(defensor)) {
    bono += 0.25;
    // Las catapultas ignoran la muralla.
    if (ciudad.edificios.includes('muralla') && !UNIDADES[atacante.tipo].asedio) bono += 1;
  }
  return bono;
}

/** Fuerzas de ataque y defensa. */
export function fuerzas(e, atacante, defensor) {
  const da = UNIDADES[atacante.tipo], dd = UNIDADES[defensor.tipo];
  let fa = ataqueDe(e, atacante) * salud(atacante) * (1 + apoyo(e, atacante));
  let fd = Math.max(0.5, defensaDe(e, defensor)) * salud(defensor) * (1 + bonoDefensa(e, defensor, atacante)) * (1 + apoyo(e, defensor));
  if (dd.contraCaballeria && da.caballeria) fd *= 1.5;
  if (da.asedio && ciudadEn(e, defensor.casilla)) fa *= 1.5;
  return { fa, fd, p: fa / (fa + fd) };
}

/** Mejor defensor de una casilla frente a un atacante (o null). */
export function mejorDefensor(e, t, atacante) {
  const candidatos = unidadesSueltasEn(e, t).filter((u) => u.dueno !== atacante.dueno);
  if (!candidatos.length) return null;
  let mejor = null, mejorF = -1;
  for (const u of candidatos) {
    const f = fuerzas(e, atacante, u).fd * (puedeLuchar(u) ? 1 : 0.2);
    if (f > mejorF) { mejorF = f; mejor = u; }
  }
  return mejor;
}

/**
 * Previsión exacta del combate (misma fórmula que la resolución).
 * Devuelve { gana, muereDefensor, muereAtacante, danioAtacante, danioDefensor, p }.
 * «Gana» el atacante si el defensor muere, o si ambos siguen vivos y el defensor ha perdido más vida.
 */
export function prever(e, atacante, defensor, distancia = false) {
  const { p } = fuerzas(e, atacante, defensor);
  const rondas = distancia ? RONDAS_DISTANCIA : RONDAS_CUERPO;
  // Distribución sobre (vida atacante, vida defensor).
  let estados = new Map([[`${atacante.vida},${defensor.vida}`, 1]]);
  for (let r = 0; r < rondas; r++) {
    const sig = new Map();
    const sumar = (k, v) => sig.set(k, (sig.get(k) || 0) + v);
    for (const [k, prob] of estados) {
      const [va, vd] = k.split(',').map(Number);
      if (va <= 0 || vd <= 0) { sumar(k, prob); continue; }
      sumar(`${va},${Math.max(0, vd - DANIO)}`, prob * p);
      sumar(distancia ? k : `${Math.max(0, va - DANIO)},${vd}`, prob * (1 - p));
    }
    estados = sig;
  }
  const res = { gana: 0, muereDefensor: 0, muereAtacante: 0, danioAtacante: 0, danioDefensor: 0, p };
  for (const [k, prob] of estados) {
    const [va, vd] = k.split(',').map(Number);
    const perdA = atacante.vida - va, perdD = defensor.vida - vd;
    if (vd <= 0) res.muereDefensor += prob;
    if (va <= 0) res.muereAtacante += prob;
    if (vd <= 0 || (va > 0 && perdD > perdA)) res.gana += prob;
    res.danioAtacante += prob * perdA;
    res.danioDefensor += prob * perdD;
  }
  return res;
}

/**
 * Resuelve un combate y aplica el daño a las unidades. rng: generador con semilla.
 * Devuelve { danioAtacante, danioDefensor, muereAtacante, muereDefensor }.
 */
export function combatir(e, atacante, defensor, rng, distancia = false) {
  const { p } = fuerzas(e, atacante, defensor);
  const rondas = distancia ? RONDAS_DISTANCIA : RONDAS_CUERPO;
  const va0 = atacante.vida, vd0 = defensor.vida;
  for (let r = 0; r < rondas; r++) {
    if (atacante.vida <= 0 || defensor.vida <= 0) break;
    if (rng.num() < p) defensor.vida = Math.max(0, defensor.vida - DANIO);
    else if (!distancia) atacante.vida = Math.max(0, atacante.vida - DANIO);
  }
  atacante.combatio = true;
  defensor.combatio = true;
  return {
    danioAtacante: va0 - atacante.vida,
    danioDefensor: vd0 - defensor.vida,
    muereAtacante: atacante.vida <= 0,
    muereDefensor: defensor.vida <= 0,
  };
}

/** ¿Puede `u` atacar a distancia la casilla t? */
export function alcanza(e, u, t, distanciaHex) {
  const alc = UNIDADES[u.tipo].alcance || 0;
  return alc > 0 && distanciaHex <= alc && distanciaHex >= 1;
}

export { ordenadas };
