// Textos de información de casillas, unidades y ciudades (devuelve HTML; no toca el DOM).
import { CASILLAS, ESPECIALES, UNIDADES, RECURSOS, LUGARES, COLORES, rendimientoCasilla } from '../rules/data.js';
import { COLOR_CASILLA } from './minimapa.js';

export function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function textoRendimiento(r) {
  const partes = Object.entries(r).filter(([, v]) => v > 0).map(([k, v]) => `${RECURSOS[k].icono} ${v}`);
  return partes.length ? partes.join('  ') : '—';
}

function chipsRendimiento(r) {
  const partes = Object.entries(r).filter(([, v]) => v > 0)
    .map(([k, v]) => `<span class="chip" title="${RECURSOS[k].nombre}">${RECURSOS[k].icono} ${v}</span>`);
  return partes.length ? partes.join('') : '<span class="chip vacio">No rinde nada</span>';
}

export function nombreJugador(estado, id) {
  return estado.jugadores.find((j) => j.id === id)?.nombre ?? id;
}

export function colorJugador(estado, id) {
  const j = estado.jugadores.find((x) => x.id === id);
  return (COLORES.find((c) => c.id === j?.color) || COLORES[0]).hex;
}

/**
 * HTML con la información de una casilla.
 * @param {{compacto?: boolean}} op  compacto para la información al pasar el ratón
 */
export function infoCasilla(estado, t, { compacto = false } = {}) {
  const m = estado.mapa;
  const tipo = m.casillas[t];
  const def = CASILLAS[tipo];
  const esp = m.recursos[t];
  const partes = [];

  const idIsla = m.isla[t];
  let lugarIsla = def.agua ? 'Mar' : '';
  if (idIsla >= 0) {
    const isla = m.islas[idIsla];
    lugarIsla = escapar(isla.nombre) + (isla.inicio ? ` · isla de ${escapar(nombreJugador(estado, isla.inicio))}` : isla.central ? ' · isla central' : '');
  }
  partes.push(`<div class="cab-casilla"><span class="muestra" style="background:${COLOR_CASILLA[tipo]}"></span>
    <div><b>${def.nombre}</b><br><small>${lugarIsla}</small></div></div>`);
  if (esp) partes.push(`<div class="especial">✦ ${ESPECIALES[esp].nombre}</div>`);
  partes.push(`<div class="chips">${chipsRendimiento(rendimientoCasilla(tipo, esp))}</div>`);

  if (!compacto) {
    const detalles = [];
    if (!def.agua) detalles.push(def.mov === Infinity ? '⛔ No se puede pisar' : `👣 Movimiento ${def.mov}`);
    else detalles.push(def.nav ? '⛵ Navegable' : '⛔ No navegable');
    if (def.defensa) detalles.push(`🛡 Defensa +${Math.round(def.defensa * 100)} %`);
    partes.push(`<div class="detalles">${detalles.join(' · ')}</div>`);
  }

  const lugar = Object.values(m.lugares).find((l) => l.casilla === t);
  if (lugar) partes.push(`<div class="especial">${lugar.tipo === 'ruina' ? '🏛' : '⚓'} ${LUGARES[lugar.tipo].nombre} ${lugar.explorado ? '(ya exploradas)' : '— sin explorar'}</div>`);

  const ciudad = Object.values(estado.ciudades).find((c) => c.casilla === t);
  if (ciudad) partes.push(`<div class="fila-unidad"><span class="punto" style="background:${colorJugador(estado, ciudad.dueno)}"></span>🏠 <b>${escapar(ciudad.nombre)}</b> <small>de ${escapar(nombreJugador(estado, ciudad.dueno))}</small></div>`);

  const unidades = Object.values(estado.unidades).filter((u) => u.casilla === t);
  for (const u of unidades) {
    const d = UNIDADES[u.tipo];
    partes.push(`<div class="fila-unidad"><span class="punto" style="background:${colorJugador(estado, u.dueno)}"></span>
      <b>${d.nombre}</b> <small>de ${escapar(nombreJugador(estado, u.dueno))}</small>
      ${compacto ? '' : `<span class="stats">❤ ${u.vida}/${d.vida} · ⚔ ${d.ataque} · 🛡 ${d.defensa} · 👣 ${u.mov}/${d.mov}</span>`}</div>`);
  }
  return partes.join('');
}
