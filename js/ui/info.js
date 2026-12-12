// Textos de información de casillas, unidades y ciudades (DOM-agnóstico: devuelve HTML).
import { CASILLAS, ESPECIALES, UNIDADES, RECURSOS, LUGARES, rendimientoCasilla } from '../rules/data.js';

export function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function textoRendimiento(r) {
  const partes = Object.entries(r).filter(([, v]) => v > 0).map(([k, v]) => `${RECURSOS[k].icono} ${v}`);
  return partes.length ? partes.join('  ') : '—';
}

export function nombreJugador(estado, id) {
  return estado.jugadores.find((j) => j.id === id)?.nombre ?? id;
}

/** HTML con la información de una casilla. */
export function infoCasilla(estado, t) {
  const m = estado.mapa;
  const tipo = m.casillas[t];
  const def = CASILLAS[tipo];
  const esp = m.recursos[t];
  const lineas = [`<b>${def.nombre}</b>${esp ? ` · <span class="especial">${ESPECIALES[esp].nombre}</span>` : ''}`];
  const idIsla = m.isla[t];
  if (idIsla >= 0) {
    const isla = m.islas[idIsla];
    lineas.push(`${escapar(isla.nombre)}${isla.inicio ? ` <small>(isla de ${escapar(nombreJugador(estado, isla.inicio))})</small>` : ''}`);
  }
  lineas.push(`Rinde: ${textoRendimiento(rendimientoCasilla(tipo, esp))}`);
  const detalles = [];
  if (!def.agua) detalles.push(def.mov === Infinity ? 'No se puede pisar' : `Movimiento: ${def.mov}`);
  else detalles.push(def.nav ? 'Navegable' : 'No navegable');
  if (def.defensa) detalles.push(`Defensa +${Math.round(def.defensa * 100)} %`);
  lineas.push(`<small>${detalles.join(' · ')}</small>`);
  const lugar = Object.values(m.lugares).find((l) => l.casilla === t);
  if (lugar) lineas.push(`<span class="especial">${LUGARES[lugar.tipo].nombre}${lugar.explorado ? ' (exploradas)' : ' sin explorar'}</span>`);
  const ciudad = Object.values(estado.ciudades).find((c) => c.casilla === t);
  if (ciudad) lineas.push(`🏠 <b>${escapar(ciudad.nombre)}</b> de ${escapar(nombreJugador(estado, ciudad.dueno))}`);
  for (const u of Object.values(estado.unidades)) {
    if (u.casilla !== t) continue;
    const d = UNIDADES[u.tipo];
    lineas.push(`• ${d.nombre} de ${escapar(nombreJugador(estado, u.dueno))} <small>❤ ${u.vida}/${d.vida} · 👣 ${u.mov}/${d.mov}</small>`);
  }
  return lineas.join('<br>');
}
