// Utilidades para los tests: partidas pequeñas preparadas a mano.
import { crearPartida, crearUnidad } from '../js/rules/state.js';
import { vecinos } from '../js/rules/hex.js';
import { CASILLAS } from '../js/rules/data.js';

export function partida(semilla = 42, n = 2, opciones = { pequeno: true }) {
  const jugadores = Array.from({ length: n }, (_, k) => ({ nombre: `J${k}` }));
  return crearPartida({ semilla, jugadores, opciones: n > 2 ? {} : opciones });
}

/** Casilla de tierra pisable con un vecino de tierra pisable (lejos de todo). */
export function parTierra(e, excluir = new Set()) {
  const { ancho, alto, casillas } = e.mapa;
  const pisable = (t) => !CASILLAS[casillas[t]].agua && CASILLAS[casillas[t]].mov !== Infinity && !excluir.has(t);
  for (let t = 0; t < casillas.length; t++) {
    if (!pisable(t)) continue;
    const v = vecinos(t, ancho, alto).find(pisable);
    if (v !== undefined) return [t, v];
  }
  throw new Error('sin par de tierra');
}

/** Deja el estado sin unidades ni ciudades y pone a dos jugadores en guerra. */
export function vaciar(e, guerra = true) {
  e.unidades = {};
  e.ciudades = {};
  if (guerra) e.diplomacia['j0|j1'] = 'guerra';
  return e;
}

export { crearUnidad };
