// Prestigio, eliminación de jugadores y condiciones de victoria. Lógica pura.
import { CASILLAS } from './data.js';
import { territorio } from './economy.js';
import { ordenadas, puedeLuchar } from './consultas.js';

export const PRESTIGIO = {
  ciudad: 10, poblacion: 2, tecnologia: 5, islaCompleta: 15, capital: 10, batalla: 3, maravilla: 40,
  temploPorTurno: 3, romperPaz: 20,
};
export const TURNOS_MARAVILLA = 3;

/** Islas cuyas casillas pisables son todas territorio del jugador. */
export function islasCompletas(e, pid, terr = territorio(e)) {
  let n = 0;
  for (const isla of e.mapa.islas) {
    const tierra = isla.casillas.filter((t) => CASILLAS[e.mapa.casillas[t]].mov !== Infinity);
    if (tierra.length && tierra.every((t) => terr.has(t) && e.ciudades[terr.get(t)].dueno === pid)) n++;
  }
  return n;
}

/** Desglose del prestigio de un jugador. */
export function desglosePrestigio(e, pid, terr = territorio(e)) {
  const j = e.jugadores.find((x) => x.id === pid);
  const ciudades = Object.values(e.ciudades).filter((c) => c.dueno === pid);
  const d = {
    ciudades: ciudades.length * PRESTIGIO.ciudad,
    poblacion: ciudades.reduce((a, c) => a + c.poblacion, 0) * PRESTIGIO.poblacion,
    tecnologias: j.tecnologias.length * PRESTIGIO.tecnologia,
    islas: islasCompletas(e, pid, terr) * PRESTIGIO.islaCompleta,
    capital: ciudades.some((c) => c.capital && c.fundador === pid) ? PRESTIGIO.capital : 0,
    batallas: (j.batallas || 0) * PRESTIGIO.batalla,
    maravilla: ciudades.some((c) => c.edificios.includes('maravilla')) ? PRESTIGIO.maravilla : 0,
    extra: j.prestigioExtra || 0, // templos acumulados y penalizaciones
  };
  d.total = Math.max(0, Object.values(d).reduce((a, b) => a + b, 0));
  return d;
}

export function calcularPrestigio(e) {
  const terr = territorio(e);
  for (const j of e.jugadores) j.prestigio = desglosePrestigio(e, j.id, terr).total;
}

/** Marca como eliminados a quienes ya no tienen ciudades ni colonos (desde el turno 2). */
export function comprobarEliminados(e, sucesos) {
  if (e.turno < 2) return;
  for (const j of e.jugadores) {
    if (!j.vivo) continue;
    const ciudades = Object.values(e.ciudades).some((c) => c.dueno === j.id);
    const colonos = Object.values(e.unidades).some((u) => u.dueno === j.id && u.tipo === 'colono');
    if (!ciudades && !colonos) {
      j.vivo = false;
      for (const u of ordenadas(e.unidades)) if (u.dueno === j.id) delete e.unidades[u.id];
      sucesos.push({ tipo: 'eliminado', publico: true, jugadores: [j.id], texto: `${j.nombre} ha sido eliminado de Marenia.` });
    }
  }
}

/** Comprueba la victoria. Si alguien gana, pone fase 'fin', ganador y motivo. */
export function comprobarVictoria(e, sucesos) {
  const v = e.opciones.victoria;
  const vivos = e.jugadores.filter((j) => j.vivo);
  const mejor = () => [...vivos].sort((a, b) => b.prestigio - a.prestigio || a.id.localeCompare(b.id))[0];
  let ganador = null, motivo = null;

  // Gran maravilla conservada los turnos necesarios.
  if (v.maravilla) {
    for (const c of ordenadas(e.ciudades)) {
      if (c.edificios.includes('maravilla') && c.maravillaDesde !== undefined && c.dueno === c.maravillaDueno
        && e.turno - c.maravillaDesde >= TURNOS_MARAVILLA) {
        ganador = e.jugadores.find((j) => j.id === c.dueno);
        motivo = 'maravilla';
        break;
      }
    }
  }
  if (!ganador && v.conquista && vivos.length === 1 && e.jugadores.length > 1) { ganador = vivos[0]; motivo = 'conquista'; }
  if (!ganador && v.prestigio) {
    const m = mejor();
    if (m && m.prestigio >= v.prestigio) { ganador = m; motivo = 'prestigio'; }
  }
  if (!ganador && v.limiteTurnos && e.turno >= v.limiteTurnos) { ganador = mejor(); motivo = 'turnos'; }
  if (!ganador && vivos.length === 0) { ganador = [...e.jugadores].sort((a, b) => b.prestigio - a.prestigio)[0]; motivo = 'turnos'; }
  if (ganador) {
    e.fase = 'fin';
    e.ganador = ganador.id;
    e.motivoVictoria = motivo;
    const textos = {
      maravilla: 'ha conservado el Gran Faro de Marenia y gana la partida',
      conquista: 'es el último con ciudades y gana por conquista',
      prestigio: `alcanza ${ganador.prestigio} de prestigio y gana la partida`,
      turnos: `gana al llegar al límite de turnos con ${ganador.prestigio} de prestigio`,
    };
    sucesos.push({ tipo: 'victoria', publico: true, jugadores: [ganador.id], texto: `🏆 ${ganador.nombre} ${textos[motivo]}.` });
  }
  return ganador;
}

/** Datos del turno para las gráficas de la pantalla final. */
export function registrarHistorial(e) {
  const terr = territorio(e);
  const fila = { turno: e.turno, prestigio: {}, territorio: {}, ejercito: {} };
  for (const j of e.jugadores) {
    fila.prestigio[j.id] = j.prestigio;
    fila.territorio[j.id] = [...terr.values()].filter((id) => e.ciudades[id].dueno === j.id).length;
    fila.ejercito[j.id] = Object.values(e.unidades).filter((u) => u.dueno === j.id && puedeLuchar(u)).length;
  }
  e.historial.push(fila);
}
