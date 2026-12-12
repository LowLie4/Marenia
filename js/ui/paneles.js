// HTML de los paneles de partida: unidad, ciudad, tecnologías, diplomacia y previsión de combate.
// Solo construye texto; los eventos los conecta juego.js.
import { UNIDADES, EDIFICIOS, TECNOLOGIAS, RECURSOS, IDS_RECURSOS } from '../rules/data.js';
import { escapar, colorJugador, nombreJugador } from './info.js';
import { motivoNoObra, costeObra } from '../rules/orders.js';
import { prevision, puedePagar, umbralCrecimiento, radioCiudad } from '../rules/economy.js';
import { movMax, ataqueDe, defensaDe, relacion, puedeLuchar, esBarco } from '../rules/consultas.js';
import { desglosePrestigio } from '../rules/victory.js';
import { describirTrato } from '../rules/diplomacy.js';

export function textoCoste(coste, recursos = null) {
  return IDS_RECURSOS.filter((k) => coste[k]).map((k) => {
    const falta = recursos && (recursos[k] || 0) < coste[k];
    return `<span class="${falta ? 'falta' : ''}">${RECURSOS[k].icono}${coste[k]}</span>`;
  }).join(' ') || 'gratis';
}

const RELACION = { guerra: '⚔️ En guerra', paz: '🕊️ En paz', alianza: '🤝 Aliados' };
export const textoRelacion = (r) => RELACION[r] || r;

/** Panel de una unidad propia (acciones). */
export function panelUnidad(v, u, orden, { esperando }) {
  const d = UNIDADES[u.tipo];
  let estado = 'Sin órdenes';
  if (orden?.tipo === 'mover' || (!orden && u.destino !== null && u.destino !== undefined)) estado = '🚶 En marcha';
  if (orden?.tipo === 'atacar' || (!orden && u.objetivo !== null && u.objetivo !== undefined)) estado = '⚔️ Va a atacar';
  if (orden?.tipo === 'fundar') estado = '🏘️ Fundará una ciudad';
  if (orden?.tipo === 'detener' || esperando) estado = '⏸️ Espera aquí';
  const stats = [`❤ ${u.vida}/${u.vidaMax}`];
  if (puedeLuchar(u)) stats.push(`⚔ ${ataqueDe(v, u)}`, `🛡 ${defensaDe(v, u)}`);
  stats.push(`👣 ${u.mov}/${movMax(v, u)}`);
  if (d.alcance) stats.push(`🎯 alcance ${d.alcance}`);
  if (d.carga) stats.push(`📦 ${u.carga.length}/${d.carga}`);
  const botones = [];
  if (u.tipo === 'colono') botones.push('<button data-accion="fundar" title="Fundar ciudad aquí (F)">🏘️ Fundar <kbd>F</kbd></button>');
  botones.push('<button data-accion="esperar" title="Quedarse aquí este turno y los siguientes">⏸️ Esperar</button>');
  if (orden || u.destino !== null || u.objetivo !== null) botones.push('<button data-accion="cancelar" title="Quitar la orden (Esc)">✖ Cancelar orden</button>');
  botones.push('<button data-accion="siguiente" title="Siguiente unidad sin órdenes (Espacio)">⏭ Siguiente <kbd>␣</kbd></button>');
  return `<div class="panel-unidad">
    <div class="cab"><span class="punto" style="background:${colorJugador(v, u.dueno)}"></span><b>${d.nombre}</b><small>${estado}</small></div>
    <div class="stats">${stats.join(' · ')}</div>
    ${u.aBordo ? '<p class="nota">A bordo de un barco: elige una casilla de tierra vecina para desembarcar.</p>' : ''}
    ${esBarco(u) && u.carga.length ? `<p class="nota">Lleva: ${u.carga.map((id) => UNIDADES[v.unidades[id]?.tipo]?.nombre || '?').join(', ')}</p>` : ''}
    <p class="ayuda-orden">🖱️ Clic derecho en el mapa para mover o atacar.</p>
    <div class="acciones-unidad">${botones.join('')}</div>
  </div>`;
}

/** Resumen corto de una ciudad propia (en el panel de selección). */
export function resumenCiudad(v, c, obraPendiente) {
  const p = prevision(v, c.dueno).porCiudad[c.id];
  const obraId = obraPendiente || c.obra?.id;
  const obra = obraId ? (UNIDADES[obraId] || EDIFICIOS[obraId]) : null;
  const progreso = c.obra && c.obra.id === obraId ? c.obra.progreso : 0;
  return `<div class="panel-ciudad-corto">
    <div class="cab"><span class="punto" style="background:${colorJugador(v, c.dueno)}"></span><b>🏠 ${escapar(c.nombre)}</b>${c.capital ? '<small>capital</small>' : ''}</div>
    <div class="stats">👥 ${c.poblacion} · 🌱 ${c.comidaAcum}/${p.umbral} (+${p.crecimiento}) · ${IDS_RECURSOS.map((k) => `${RECURSOS[k].icono}${p.produccion[k]}`).join(' ')}</div>
    <div class="obra">${obra ? `🛠️ ${obra.nombre} ${obraPendiente && obraPendiente !== c.obra?.id ? '<small>(empieza al terminar el turno)</small>' : `<small>${progreso}/${obra.turnos} turnos</small>`}` : '<span class="falta">⚠️ No construye nada</span>'}</div>
    <div class="acciones-unidad"><button data-accion="ciudad" class="primario">🛠️ Gestionar <kbd>B</kbd></button></div>
  </div>`;
}

/** Panel grande de ciudad: producción y obras disponibles. */
export function panelCiudad(v, c, obraPendiente) {
  const j = v.jugadores.find((x) => x.id === c.dueno);
  const p = prevision(v, c.dueno).porCiudad[c.id];
  const actual = obraPendiente || c.obra?.id;
  const fila = (id, def, tipo) => {
    const motivo = motivoNoObra(v, c, id);
    const coste = costeObra(id);
    const pagable = puedePagar(j.recursos, coste) || c.obra?.id === id;
    const hecho = tipo === 'edificio' && c.edificios.includes(id);
    if (hecho) return '';
    const desc = tipo === 'unidad'
      ? (def.noLucha ? (def.carga ? `transporta ${def.carga}` : id === 'colono' ? 'funda ciudades' : 'explora') : `⚔${def.ataque} 🛡${def.defensa} 👣${def.mov}${def.alcance ? ` 🎯${def.alcance}` : ''}`)
      : def.efecto;
    return `<button class="obra-op ${actual === id ? 'actual' : ''}" data-obra="${id}" ${motivo || !pagable ? 'disabled' : ''} title="${escapar(motivo || (!pagable ? 'Faltan recursos' : ''))}">
      <b>${def.nombre}</b><small>${escapar(desc)}</small>
      <span class="coste">${textoCoste(coste, j.recursos)} · ⏳${def.turnos}</span>
      ${motivo ? `<span class="motivo">${escapar(motivo)}</span>` : ''}
    </button>`;
  };
  const unidades = Object.entries(UNIDADES).map(([id, d]) => fila(id, d, 'unidad')).join('');
  const edificios = Object.entries(EDIFICIOS).map(([id, d]) => fila(id, d, 'edificio')).join('');
  const progreso = c.obra ? `${(UNIDADES[c.obra.id] || EDIFICIOS[c.obra.id]).nombre}: ${c.obra.progreso}/${(UNIDADES[c.obra.id] || EDIFICIOS[c.obra.id]).turnos} turnos` : 'nada';
  return `<div class="cab-ciudad">
      <div><b>👥 Población ${c.poblacion}</b> · radio ${radioCiudad(c)} · 🌱 ${c.comidaAcum}/${umbralCrecimiento(c.poblacion)} (+${p.crecimiento}/turno)</div>
      <div>Produce por turno: ${IDS_RECURSOS.map((k) => `${RECURSOS[k].icono} ${p.produccion[k]}`).join(' · ')}</div>
      <div>Edificios: ${c.edificios.length ? c.edificios.map((b) => EDIFICIOS[b].nombre).join(', ') : 'ninguno'}</div>
      <div>En obras: ${progreso}${obraPendiente && obraPendiente !== c.obra?.id ? ` → <b>${(UNIDADES[obraPendiente] || EDIFICIOS[obraPendiente]).nombre}</b> (al terminar el turno)` : ''}</div>
      <p class="nota">Se paga al empezar. Cambiar de obra devuelve todo si aún no había avanzado y la mitad si ya sí.</p>
    </div>
    <h3>Unidades</h3><div class="obras">${unidades}</div>
    <h3>Edificios</h3><div class="obras">${edificios}</div>`;
}

const RAMAS = { mar: '🌊 Mar', guerra: '⚔️ Guerra', prosperidad: '🌾 Prosperidad' };

/** Árbol de tecnologías. */
export function panelTecnologias(v, pid, pendiente) {
  const j = v.jugadores.find((x) => x.id === pid);
  const inv = pendiente || j.investigando?.id;
  const cols = Object.entries(RAMAS).map(([rama, titulo]) => {
    const tecs = Object.entries(TECNOLOGIAS).filter(([, t]) => t.rama === rama).map(([id, t]) => {
      const sabe = j.tecnologias.includes(id);
      const puede = t.previas.every((p) => j.tecnologias.includes(p));
      const pago = Math.ceil(t.coste / t.turnos);
      const prog = j.investigando?.id === id ? j.investigando.progreso : 0;
      const clase = sabe ? 'sabida' : inv === id ? 'actual' : puede ? 'disponible' : 'bloqueada';
      const previas = t.previas.length ? `Necesita: ${t.previas.map((p) => TECNOLOGIAS[p].nombre).join(' y ')}` : '';
      return `<button class="tec ${clase}" data-tec="${id}" ${sabe || !puede ? 'disabled' : ''}>
        <b>${sabe ? '✅ ' : ''}${t.nombre}</b>
        <small>${escapar(t.da)}</small>
        <span class="coste">${sabe ? 'Descubierta' : `🪙${pago}/turno · ⏳${t.turnos}${prog ? ` · ${prog}/${t.turnos}` : ''}`}</span>
        ${!sabe && !puede ? `<span class="motivo">${previas}</span>` : ''}
      </button>`;
    }).join('');
    return `<div class="rama"><h3>${titulo}</h3>${tecs}</div>`;
  }).join('');
  const estado = inv ? `Investigando: <b>${TECNOLOGIAS[inv].nombre}</b>${pendiente && pendiente !== j.investigando?.id ? (j.investigando ? ' (empieza al terminar el turno; lo avanzado en la anterior se pierde)' : ' (empieza al terminar el turno)') : ''}` : '⚠️ No estás investigando nada';
  return `<p>${estado}. Cada tecnología cuesta oro durante varios turnos y da <b>+5 de prestigio</b>.</p><div class="ramas">${cols}</div>`;
}

/** Panel de diplomacia. */
export function panelDiplomacia(v, pid, diplo) {
  const yo = v.jugadores.find((x) => x.id === pid);
  const filas = v.jugadores.filter((o) => o.id !== pid).map((o) => {
    if (!o.vivo) return `<tr class="eliminado"><td><span class="punto" style="background:${colorJugador(v, o.id)}"></span>${escapar(o.nombre)}</td><td colspan="3">Eliminado</td></tr>`;
    const rel = relacion(v, pid, o.id);
    const pendiente = diplo.filter((d) => d.con === o.id);
    const acciones = [];
    if (rel === 'guerra') acciones.push(`<button data-diplo="paz" data-con="${o.id}">🕊️ Proponer paz</button>`);
    if (rel === 'paz') acciones.push(`<button data-diplo="alianza" data-con="${o.id}">🤝 Proponer alianza</button>`);
    if (rel !== 'guerra') acciones.push(`<button data-diplo="comercio" data-con="${o.id}">⚖️ Comerciar</button>`);
    if (rel !== 'guerra') acciones.push(`<button data-diplo="guerra" data-con="${o.id}" class="peligro">⚔️ Declarar guerra</button>`);
    return `<tr>
      <td><span class="punto" style="background:${colorJugador(v, o.id)}"></span>${escapar(o.nombre)} ${o.bot ? '<small>🤖</small>' : ''}</td>
      <td>${textoRelacion(rel)}</td>
      <td>⭐ ${o.prestigio}</td>
      <td class="acciones-diplo">${pendiente.length ? `<em>${pendiente.map((d) => textoOrdenDiplo(v, d)).join('; ')}</em> <button data-quitar="${o.id}">✖</button>` : acciones.join('')}</td>
    </tr>`;
  }).join('');
  const recibidas = v.tratos.filter((t) => t.para === pid && t.estado === 'propuesto');
  const respuestas = recibidas.map((t) => {
    const r = diplo.find((d) => d.tipo === 'responder' && d.trato === t.id);
    return `<li>${escapar(describirTrato(v, t))} ${r ? `<em>${r.aceptar ? 'Aceptarás' : 'Rechazarás'}</em> <button data-deshacer="${t.id}">✖</button>` : `<button data-responder="${t.id}" data-si="1" class="primario">Aceptar</button> <button data-responder="${t.id}" data-si="0">Rechazar</button>`}</li>`;
  }).join('');
  const activos = v.tratos.filter((t) => t.estado === 'activo').map((t) => `<li>${escapar(describirTrato(v, t))} <small>(${t.restantes} turnos)</small></li>`).join('');
  return `<table class="tabla-diplo"><thead><tr><th>Jugador</th><th>Relación</th><th>Prestigio</th><th></th></tr></thead><tbody>${filas}</tbody></table>
    ${recibidas.length ? `<h3>Propuestas para ti</h3><ul class="tratos">${respuestas}</ul>` : ''}
    ${activos ? `<h3>Tratos en vigor</h3><ul class="tratos">${activos}</ul>` : ''}
    <p class="nota">Las propuestas y respuestas se envían al terminar el turno. Romper una paz o una alianza cuesta 20 de prestigio. Tu prestigio: ⭐ ${yo.prestigio}.</p>`;
}

export function textoOrdenDiplo(v, d) {
  const n = escapar(nombreJugador(v, d.con));
  if (d.tipo === 'guerra') return `Declararás la guerra a ${n}`;
  if (d.trato === 'paz') return `Propondrás la paz a ${n}`;
  if (d.trato === 'alianza') return `Propondrás una alianza a ${n}`;
  if (d.trato === 'recursos') return `Ofrecerás un trato a ${n}`;
  return '';
}

/** Formulario de comercio. */
export function formularioComercio(v, pid, con) {
  const j = v.jugadores.find((x) => x.id === pid);
  const campos = (pref) => IDS_RECURSOS.map((k) => `<label>${RECURSOS[k].icono} <input type="number" min="0" max="999" value="0" name="${pref}-${k}"></label>`).join('');
  return `<p>Trato con <b>${escapar(nombreJugador(v, con))}</b>. Tienes: ${IDS_RECURSOS.map((k) => `${RECURSOS[k].icono}${j.recursos[k]}`).join(' ')}</p>
    <div class="comercio"><fieldset><legend>Das</legend>${campos('da')}</fieldset><fieldset><legend>Pides</legend>${campos('pide')}</fieldset></div>
    <label class="campo">Duración <select name="turnos"><option value="0">Una sola vez</option><option value="5">Cada turno, 5 turnos</option><option value="10">Cada turno, 10 turnos</option></select></label>`;
}

/** Previsión de combate. */
export function textoPrevision(v, atacante, defensor, r, distancia) {
  const pct = (x) => `${Math.round(x * 100)} %`;
  const nombreU = (u) => `${UNIDADES[u.tipo].nombre} <small>de ${escapar(nombreJugador(v, u.dueno))}</small>`;
  return `<div class="prevision">
    <div class="lados"><div>${nombreU(atacante)}<br>❤ ${atacante.vida}/${atacante.vidaMax}</div><div class="vs">⚔️</div><div>${nombreU(defensor)}<br>❤ ${defensor.vida}/${defensor.vidaMax}</div></div>
    <div class="barra-prob"><span style="width:${pct(r.gana)}"></span></div>
    <p class="grande">Probabilidad de ganar: <b>${pct(r.gana)}</b></p>
    <ul>
      <li>Daño esperado que haces: <b>${r.danioDefensor.toFixed(1)}</b> · que recibes: <b>${r.danioAtacante.toFixed(1)}</b></li>
      <li>Probabilidad de destruir al defensor: ${pct(r.muereDefensor)}${distancia ? '' : ` · de perder tu unidad: ${pct(r.muereAtacante)}`}</li>
      <li>Fuerza: ${r.fa.toFixed(2)} contra ${r.fd.toFixed(2)}${distancia ? ' · ataque a distancia: no recibes daño' : ''}</li>
    </ul>
    <p class="nota">Se resuelve al terminar el turno: si el enemigo se mueve, tu unidad lo seguirá o se detendrá.</p>
  </div>`;
}

/** Desglose del prestigio. */
export function textoPrestigio(v, pid) {
  const d = desglosePrestigio(v, pid);
  return Object.entries(d).filter(([k]) => k !== 'total').map(([k, x]) => `${k}: ${x}`).join(' · ');
}
