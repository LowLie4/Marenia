// Niebla de guerra: qué ve cada jugador y qué se le puede enviar. Lógica pura.
import { UNIDADES } from './data.js';
import { enRadio } from './hex.js';
import { sonAliados, ordenadas } from './consultas.js';

export const VISION_CIUDAD = 2;

/** Conjunto de casillas que ve ahora mismo el jugador (con la visión de sus aliados). */
export function visibles(e, pid) {
  const { ancho, alto } = e.mapa;
  const ve = new Set();
  const marcar = (t, r) => { for (const v of enRadio(t, r, ancho, alto)) ve.add(v); };
  for (const u of Object.values(e.unidades)) {
    if (!sonAliados(e, u.dueno, pid)) continue;
    marcar(u.casilla, UNIDADES[u.tipo].vision);
  }
  for (const c of Object.values(e.ciudades)) {
    if (!sonAliados(e, c.dueno, pid)) continue;
    marcar(c.casilla, VISION_CIUDAD + (c.edificios.includes('torre') ? 2 : 0));
  }
  return ve;
}

/** ¿Ha explorado el jugador la casilla t? */
export function explorada(e, pid, t) {
  const s = e.explorado[pid];
  return !!s && s[t] === '1';
}

/** Marca como exploradas las casillas dadas. */
export function marcarExploradas(e, pid, casillas) {
  const total = e.mapa.ancho * e.mapa.alto;
  const arr = (e.explorado[pid] || '0'.repeat(total)).split('');
  for (const t of casillas) arr[t] = '1';
  e.explorado[pid] = arr.join('');
}

/** Actualiza lo explorado de todos los jugadores con lo que ven ahora. */
export function actualizarExplorado(e) {
  for (const j of e.jugadores) marcarExploradas(e, j.id, visibles(e, j.id));
}

/**
 * Copia del estado con solo lo que puede saber el jugador:
 * - sus unidades y ciudades, las de sus aliados y las ajenas que ve ahora;
 * - los lugares (ruinas y pecios) de casillas exploradas;
 * - sin recursos, tecnologías ni investigación de los demás (sí su prestigio, que es público);
 * - sin lo explorado por los demás ni sus claves.
 * El terreno se envía entero: la vista lo tapa con la niebla donde no se ha explorado.
 */
export function vistaJugador(e, pid) {
  const ve = visibles(e, pid);
  const v = structuredClone(e);
  v.vistaDe = pid;
  v.unidades = {};
  for (const u of ordenadas(e.unidades)) {
    if (sonAliados(e, u.dueno, pid) || ve.has(u.casilla)) v.unidades[u.id] = structuredClone(u);
  }
  for (const u of Object.values(v.unidades)) {
    // Las órdenes y la carga de los barcos ajenos no se ven.
    if (u.dueno !== pid) {
      delete u.destino;
      delete u.objetivo;
      u.carga = u.carga.filter((id) => v.unidades[id]);
    }
  }
  v.ciudades = {};
  for (const c of ordenadas(e.ciudades)) {
    if (sonAliados(e, c.dueno, pid) || ve.has(c.casilla)) {
      const copia = structuredClone(c);
      if (c.dueno !== pid) copia.obra = null;
      v.ciudades[c.id] = copia;
    }
  }
  v.mapa.lugares = {};
  for (const l of Object.values(e.mapa.lugares)) if (explorada(e, pid, l.casilla)) v.mapa.lugares[l.id] = { ...l };
  v.jugadores = e.jugadores.map((j) => (j.id === pid ? structuredClone(j) : {
    id: j.id, nombre: j.nombre, color: j.color, bot: j.bot ? { nivel: j.bot.nivel } : null, vivo: j.vivo, prestigio: j.prestigio,
    recursos: null, tecnologias: sonAliados(e, j.id, pid) ? [...j.tecnologias] : [], investigando: null,
    inicio: null, clave: null, batallas: j.batallas, terminado: j.terminado,
  }));
  v.explorado = { [pid]: e.explorado[pid] };
  v.tratos = e.tratos.filter((t) => t.de === pid || t.para === pid);
  v.sucesos = (e.sucesos || []).filter((s) => sucesoVisible(e, s, pid, ve));
  return v;
}

/** Un suceso es visible si afecta al jugador, si es público o si ocurre en una casilla que ve. */
export function sucesoVisible(e, s, pid, ve = visibles(e, pid)) {
  if (s.publico) return true;
  if (s.jugadores?.includes(pid)) return true;
  return s.casilla !== undefined && ve.has(s.casilla);
}

/**
 * Deja solo los pasos de la repetición que el jugador pudo ver (antes o después del turno),
 * para no revelar movimientos ocultos por la niebla.
 */
export function filtrarAnimacion(animacion, veAntes, veDespues) {
  const ve = (t) => veAntes.has(t) || veDespues.has(t);
  return animacion.filter((a) => {
    if (a.tipo === 'mover' || a.tipo === 'disparo' || a.tipo === 'combate') return ve(a.de) || ve(a.a);
    return ve(a.casilla);
  });
}
