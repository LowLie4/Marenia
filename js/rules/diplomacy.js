// Diplomacia: declaraciones de guerra, tratos de paz, alianza y comercio. Lógica pura.
import { IDS_RECURSOS } from './data.js';
import { jugador, clavePareja, relacion } from './consultas.js';
import { puedePagar, pagar } from './economy.js';
import { PRESTIGIO } from './victory.js';

const textoRecursos = (r) => {
  const n = { comida: 'comida', madera: 'madera', piedra: 'piedra', oro: 'oro' };
  const partes = IDS_RECURSOS.filter((k) => r[k] > 0).map((k) => `${r[k]} de ${n[k]}`);
  return partes.length ? partes.join(', ') : 'nada';
};

export function describirTrato(e, t) {
  const de = jugador(e, t.de).nombre, para = jugador(e, t.para).nombre;
  if (t.trato === 'paz') return `${de} propone la paz a ${para}`;
  if (t.trato === 'alianza') return `${de} propone una alianza a ${para}`;
  const plazo = t.turnos > 0 ? ` cada turno durante ${t.turnos} turnos` : '';
  return `${de} ofrece ${textoRecursos(t.da)} a cambio de ${textoRecursos(t.pide)}${plazo}`;
}

/** Declara la guerra. Si rompe una paz pactada o una alianza, cuesta prestigio y se avisa a todos. */
export function declararGuerra(e, de, con, sucesos) {
  const clave = clavePareja(de, con);
  const antes = relacion(e, de, con);
  if (antes === 'guerra') return;
  e.diplomacia[clave] = 'guerra';
  const jd = jugador(e, de), jc = jugador(e, con);
  const rompe = antes === 'alianza' || e.pactos?.[clave];
  if (rompe) {
    jd.prestigioExtra = (jd.prestigioExtra || 0) - PRESTIGIO.romperPaz;
    sucesos.push({ tipo: 'guerra', publico: true, jugadores: [de, con], texto: `⚔️ ${jd.nombre} rompe ${antes === 'alianza' ? 'su alianza' : 'la paz'} con ${jc.nombre} y le declara la guerra (−${PRESTIGIO.romperPaz} de prestigio).` });
  } else {
    sucesos.push({ tipo: 'guerra', publico: true, jugadores: [de, con], texto: `⚔️ ${jd.nombre} declara la guerra a ${jc.nombre}.` });
  }
  if (e.pactos) delete e.pactos[clave];
  for (const t of e.tratos) {
    if (t.estado === 'activo' && clavePareja(t.de, t.para) === clave) t.estado = 'terminado';
  }
}

/** Crea una propuesta de trato (la recibe el otro jugador el turno siguiente). */
export function proponer(e, de, o, sucesos) {
  const id = `t${e.siguienteId++}`;
  const t = {
    id, de, para: o.con, trato: o.trato, da: { ...(o.da || {}) }, pide: { ...(o.pide || {}) },
    turnos: o.turnos || 0, restantes: o.turnos || 0, turno: e.turno, estado: 'propuesto',
  };
  e.tratos.push(t);
  sucesos.push({ tipo: 'trato', jugadores: [de, o.con], texto: `📜 ${describirTrato(e, t)}.` });
}

/** Aplica la respuesta a un trato. */
export function responder(e, pid, o, sucesos) {
  const t = e.tratos.find((x) => x.id === o.trato);
  if (!t || t.estado !== 'propuesto' || t.para !== pid) return;
  const nombre = jugador(e, pid).nombre;
  if (!o.aceptar) {
    t.estado = 'rechazado';
    sucesos.push({ tipo: 'trato', jugadores: [t.de, t.para], texto: `✋ ${nombre} rechaza: ${describirTrato(e, t)}.` });
    return;
  }
  const clave = clavePareja(t.de, t.para);
  if (t.trato === 'paz') {
    if (relacion(e, t.de, t.para) !== 'guerra') { t.estado = 'terminado'; return; }
    e.diplomacia[clave] = 'paz';
    e.pactos = e.pactos || {};
    e.pactos[clave] = true;
    t.estado = 'terminado';
    sucesos.push({ tipo: 'paz', publico: true, jugadores: [t.de, t.para], texto: `🕊️ ${jugador(e, t.de).nombre} y ${nombre} firman la paz.` });
    return;
  }
  if (t.trato === 'alianza') {
    if (relacion(e, t.de, t.para) !== 'paz') { t.estado = 'terminado'; return; }
    e.diplomacia[clave] = 'alianza';
    t.estado = 'terminado';
    sucesos.push({ tipo: 'alianza', publico: true, jugadores: [t.de, t.para], texto: `🤝 ${jugador(e, t.de).nombre} y ${nombre} sellan una alianza.` });
    return;
  }
  // Recursos
  if (relacion(e, t.de, t.para) === 'guerra') { t.estado = 'terminado'; return; }
  if (t.turnos > 0) {
    t.estado = 'activo';
    sucesos.push({ tipo: 'trato', jugadores: [t.de, t.para], texto: `🤝 ${nombre} acepta: ${describirTrato(e, t)}.` });
  } else if (intercambiar(e, t)) {
    t.estado = 'terminado';
    sucesos.push({ tipo: 'trato', jugadores: [t.de, t.para], texto: `🤝 ${nombre} acepta: ${describirTrato(e, t)}.` });
  } else {
    t.estado = 'terminado';
    sucesos.push({ tipo: 'trato', jugadores: [t.de, t.para], texto: `❌ El trato no se cumple: alguien no tiene los recursos.` });
  }
}

/** Intercambia los recursos de un trato si ambos pueden pagar. */
function intercambiar(e, t) {
  const a = jugador(e, t.de), b = jugador(e, t.para);
  if (!puedePagar(a.recursos, t.da) || !puedePagar(b.recursos, t.pide)) return false;
  pagar(a.recursos, t.da);
  pagar(b.recursos, t.pide);
  pagar(b.recursos, t.da, -1);
  pagar(a.recursos, t.pide, -1);
  return true;
}

/** Pagos de los tratos «por turno» activos. */
export function pagosPorTurno(e, sucesos) {
  for (const t of e.tratos) {
    if (t.estado !== 'activo') continue;
    if (!intercambiar(e, t)) {
      t.estado = 'terminado';
      sucesos.push({ tipo: 'trato', jugadores: [t.de, t.para], texto: `❌ Se rompe un trato: ${describirTrato(e, t)} (faltan recursos).` });
      continue;
    }
    t.restantes--;
    if (t.restantes <= 0) t.estado = 'terminado';
  }
}

/** Las propuestas sin respuesta caducan al turno siguiente y los tratos viejos se limpian. */
export function caducarTratos(e) {
  for (const t of e.tratos) if (t.estado === 'propuesto' && e.turno > t.turno + 1) t.estado = 'caducado';
  e.tratos = e.tratos.filter((t) => t.estado === 'propuesto' || t.estado === 'activo' || e.turno - t.turno < 6);
}
