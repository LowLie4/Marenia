// IA de los bots. Solo genera órdenes, como un jugador más, a partir de lo que ve (su vista con niebla).
// Niveles: tranquilo, normal, ambicioso. Personalidades: explorador, mercader, conquistador.
import { crearRng, mixSeed } from '../rng.js';
import { UNIDADES, EDIFICIOS, TECNOLOGIAS, CASILLAS, rendimientoCasilla } from './data.js';
import { distancia, vecinos, enRadio } from './hex.js';
import {
  ordenadas, jugador, relacion, ciudadEn, unidadesSueltasEn, esBarco, puedeLuchar, esCostera, plazasLibres, numId,
} from './consultas.js';
import { validarOrden, motivoNoFundar, motivoNoObra, costeObra } from './orders.js';
import { planRuta } from './movimiento.js';
import { prever, mejorDefensor } from './combat.js';
import { prevision, puedePagar } from './economy.js';
import { explorada, vistaJugador } from './fog.js';

export const PERSONALIDADES = ['explorador', 'mercader', 'conquistador'];

const PRIORIDAD_TEC = {
  explorador: ['navegacion', 'agricultura', 'cartografia', 'pesca', 'mineria', 'velas', 'bronce', 'comercio', 'arquitectura', 'mamposteria', 'gran_obra', 'arqueria', 'astilleros', 'equitacion', 'asedio'],
  mercader: ['agricultura', 'mineria', 'pesca', 'comercio', 'navegacion', 'arquitectura', 'gran_obra', 'bronce', 'cartografia', 'mamposteria', 'velas', 'arqueria', 'astilleros', 'equitacion', 'asedio'],
  conquistador: ['bronce', 'agricultura', 'arqueria', 'navegacion', 'equitacion', 'mamposteria', 'mineria', 'astilleros', 'asedio', 'pesca', 'comercio', 'velas', 'cartografia', 'arquitectura', 'gran_obra'],
};

const NIVEL = {
  tranquilo: { prob: 0.65, ejercito: 1, guerraTurno: Infinity, colonos: 3 },
  normal: { prob: 0.5, ejercito: 1.5, guerraTurno: 22, colonos: 4 },
  ambicioso: { prob: 0.42, ejercito: 2.2, guerraTurno: 14, colonos: 6 },
};

/** Personalidad del bot: la que tenga, o una sacada de la semilla. */
export function personalidadDe(e, pid) {
  const j = jugador(e, pid);
  if (j.bot?.personalidad && PERSONALIDADES.includes(j.bot.personalidad)) return j.bot.personalidad;
  return PERSONALIDADES[mixSeed(e.semilla, `personalidad:${pid}`) % PERSONALIDADES.length];
}

/**
 * Órdenes del bot para este turno.
 * @param {object} v  vista del jugador (vistaJugador): solo lo que puede saber
 * @param {string} pid
 */
export function ordenesBot(v, pid, memoria = null) {
  const j = jugador(v, pid);
  if (!j || !j.vivo || v.fase === 'fin') return [];
  const ctx = {
    v, pid, j, memoria,
    rng: crearRng(mixSeed(v.semilla, `bot:${pid}:${v.turno}`)),
    pers: personalidadDe(v, pid),
    nivel: NIVEL[j.bot?.nivel] || NIVEL.normal,
    ordenes: [],
    ocupadas: new Set(), // destinos ya reservados por otras unidades del bot
    misUnidades: ordenadas(v.unidades).filter((u) => u.dueno === pid),
    misCiudades: ordenadas(v.ciudades).filter((c) => c.dueno === pid),
  };
  const dar = (o) => {
    if (!validarOrden(v, pid, o)) { ctx.ordenes.push(o); return true; }
    return false;
  };
  ctx.dar = dar;
  diplomacia(ctx);
  investigar(ctx);
  ciudades(ctx);
  unidades(ctx);
  return ctx.ordenes;
}

// ---------- Diplomacia ----------

function diplomacia(ctx) {
  const { v, pid, j, pers, nivel, rng } = ctx;
  const misFuerzas = ctx.misUnidades.filter((u) => puedeLuchar(u)).length;
  // Responder a propuestas
  for (const t of v.tratos.filter((x) => x.para === pid && x.estado === 'propuesto')) {
    let aceptar = false;
    if (t.trato === 'paz') aceptar = pers !== 'conquistador' || misFuerzas < 3 || rng.prob(0.3);
    else if (t.trato === 'alianza') aceptar = pers !== 'conquistador' && rng.prob(0.6);
    else {
      const valor = (r) => (r.comida || 0) + (r.madera || 0) + (r.piedra || 0) * 1.2 + (r.oro || 0) * 1.5;
      aceptar = valor(t.da) >= valor(t.pide) * 1.1 && puedePagar(j.recursos, t.pide);
    }
    ctx.dar({ tipo: 'responder', trato: t.id, aceptar });
  }
  for (const o of v.jugadores) {
    if (o.id === pid || !o.vivo) continue;
    const rel = relacion(v, pid, o.id);
    // Pedir la paz si la guerra va mal o si es tranquilo.
    if (rel === 'guerra' && v.turno % 5 === 0 && (misFuerzas < 2 || pers !== 'conquistador')) {
      ctx.dar({ tipo: 'proponer', con: o.id, trato: 'paz' });
    }
    // Los mercaderes ofrecen intercambios: lo que les sobra por lo que les falta.
    if (rel !== 'guerra' && pers === 'mercader' && v.turno % 6 === 3) {
      const r = j.recursos;
      const [sobra] = Object.entries(r).sort((a, b) => b[1] - a[1]);
      const [falta] = Object.entries(r).sort((a, b) => a[1] - b[1]);
      if (sobra[0] !== falta[0] && sobra[1] > 60) {
        ctx.dar({ tipo: 'proponer', con: o.id, trato: 'recursos', da: { [sobra[0]]: 20 }, pide: { [falta[0]]: 15 }, turnos: 0 });
      }
    }
  }
  // Declarar la guerra (los conquistadores y los ambiciosos), si hay un objetivo conocido.
  const guerrero = pers === 'conquistador' || nivel === NIVEL.ambicioso;
  if (guerrero && v.turno >= nivel.guerraTurno && misFuerzas >= 4 && !v.jugadores.some((o) => o.id !== pid && relacion(v, pid, o.id) === 'guerra')) {
    const objetivo = ciudadObjetivo(ctx);
    if (objetivo && relacion(v, pid, objetivo.dueno) === 'paz') ctx.dar({ tipo: 'guerra', con: objetivo.dueno });
  }
}

/**
 * Turno completo de un bot en el anfitrión: le da su vista con niebla y su memoria
 * (ciudades ajenas que ha visto alguna vez, guardada en jugador.bot.memoria) y devuelve sus órdenes.
 */
export function jugarBot(e, pid) {
  const j = jugador(e, pid);
  if (!j?.bot || !j.vivo) return [];
  const v = vistaJugador(e, pid);
  const mem = { ciudades: { ...(j.bot.memoria?.ciudades || {}) } };
  // Olvida las ciudades que ya no están donde las recordaba (si ve la casilla) y apunta las que ve.
  const ve = new Set(ordenadas(v.unidades).filter((u) => u.dueno === pid).map((u) => u.casilla));
  for (const [t, d] of Object.entries(mem.ciudades)) {
    const c = ciudadEn(v, Number(t));
    if (c) mem.ciudades[t] = c.dueno;
    else if (ve.has(Number(t))) delete mem.ciudades[t];
  }
  for (const c of ordenadas(v.ciudades)) if (c.dueno !== pid) mem.ciudades[c.casilla] = c.dueno;
  for (const c of ordenadas(v.ciudades)) if (c.dueno === pid) delete mem.ciudades[c.casilla];
  j.bot.memoria = mem;
  return ordenesBot(v, pid, mem);
}

/** Ciudad enemiga conocida (vista ahora o recordada) más cercana a las nuestras. */
function ciudadObjetivo(ctx) {
  const { v, pid } = ctx;
  const vistas = ordenadas(v.ciudades);
  const recordadas = Object.entries(ctx.memoria?.ciudades || {})
    .filter(([t]) => !vistas.some((c) => c.casilla === Number(t)))
    .map(([t, dueno]) => ({ id: `m${t}`, casilla: Number(t), dueno }));
  const ajenas = [...vistas, ...recordadas].filter((c) => c.dueno !== pid && relacion(v, pid, c.dueno) !== 'alianza');
  if (!ajenas.length || !ctx.misCiudades.length) return null;
  const d = (c) => Math.min(...ctx.misCiudades.map((m) => distancia(m.casilla, c.casilla, v.mapa.ancho)));
  return ajenas.sort((a, b) => d(a) - d(b) || numId(a.id) - numId(b.id))[0];
}

// ---------- Investigación ----------

function investigar(ctx) {
  const { v, j, pers } = ctx;
  if (j.investigando) return;
  const pago = (id) => Math.ceil(TECNOLOGIAS[id].coste / TECNOLOGIAS[id].turnos);
  for (const id of PRIORIDAD_TEC[pers]) {
    if (j.tecnologias.includes(id)) continue;
    if (!TECNOLOGIAS[id].previas.every((p) => j.tecnologias.includes(p))) continue;
    if (j.recursos.oro < pago(id)) return;
    if (ctx.dar({ tipo: 'investigar', tecnologia: id })) return;
  }
}

// ---------- Ciudades ----------

function ciudades(ctx) {
  const { v, pid, j, pers, nivel } = ctx;
  const unidadesDe = (tipo) => ctx.misUnidades.filter((u) => u.tipo === tipo).length + ctx.misCiudades.filter((c) => c.obra?.id === tipo).length;
  const fuerzas = ctx.misUnidades.filter((u) => puedeLuchar(u) && !esBarco(u)).length;
  const objetivoEjercito = Math.ceil(ctx.misCiudades.length * nivel.ejercito + (pers === 'conquistador' ? 2 : 0));
  const prev = prevision(v, pid);
  const hayHueco = !!mejorSitio(ctx, null);
  for (const c of ctx.misCiudades) {
    if (c.obra) continue;
    const opciones = [];
    const defendida = unidadesSueltasEn(v, c.casilla).some((u) => u.dueno === pid && puedeLuchar(u) && !esBarco(u));
    const mejorTropa = ['jinete', 'arquero', 'lancero'].find((t) => !motivoNoObra(v, c, t)) || 'lancero';
    if (!defendida) opciones.push(UNIDADES.arquero.requiere && j.tecnologias.includes('arqueria') ? 'arquero' : 'lancero');
    if (unidadesDe('explorador') === 0 && v.turno < 12) opciones.push('explorador');
    if (prev.saldo.comida < 0) opciones.push('granja');
    if (unidadesDe('colono') < 1 && ctx.misCiudades.length < nivel.colonos + (pers === 'explorador' ? 1 : 0) && (c.poblacion >= 2 || ctx.misCiudades.length === 1)) {
      opciones.push('colono');
    }
    // Para salir de la isla hacen falta puerto y barcos.
    const atascado = ctx.misUnidades.some((u) => u.tipo === 'colono' && !mejorSitio(ctx, u)) || (!hayHueco && unidadesDe('colono') > 0);
    if ((atascado || pers === 'explorador' || v.turno > 18) && esCostera(v, c.casilla)) {
      opciones.push('puerto');
      if (unidadesDe('balsa') + unidadesDe('carabela') < Math.min(2, ctx.misCiudades.length)) opciones.push(j.tecnologias.includes('navegacion') ? 'carabela' : 'balsa');
    }
    if (fuerzas < objetivoEjercito) opciones.push(mejorTropa);
    opciones.push('aserradero', 'cantera', 'granja', 'mina', 'mercado', 'templo');
    if (pers === 'mercader' || pers === 'explorador') opciones.push('maravilla');
    if (pers === 'conquistador' && j.tecnologias.includes('asedio') && unidadesDe('catapulta') < 2) opciones.push('catapulta');
    if (j.tecnologias.includes('astilleros') && unidadesDe('galera') < 1 && pers === 'conquistador') opciones.push('galera');
    opciones.push('muralla', 'torre', 'cuartel', 'maravilla');
    for (const obra of opciones) {
      if (motivoNoObra(v, c, obra)) continue;
      // No gastar lo justo para mantener la economía: guarda un pequeño colchón.
      const coste = costeObra(obra);
      if (!puedePagar(j.recursos, coste)) continue;
      if (ctx.dar({ tipo: 'construir', ciudad: c.id, obra })) {
        for (const k in coste) j.recursos[k] -= coste[k];
        break;
      }
    }
  }
}

// ---------- Unidades ----------

/** Valor de una casilla para fundar una ciudad. */
function valorSitio(v, t) {
  const { ancho, alto, casillas, recursos } = v.mapa;
  let s = 0;
  for (const c of enRadio(t, 2, ancho, alto)) {
    const r = rendimientoCasilla(casillas[c], recursos[c]);
    const val = r.comida * 1.3 + r.madera + r.piedra * 1.1 + r.oro * 1.3;
    s += distancia(t, c, ancho) <= 1 ? val : val * 0.4;
  }
  if (esCostera(v, t)) s += 3;
  return s;
}

/**
 * Mejor sitio conocido para fundar. Si se da una unidad, solo los alcanzables por tierra desde ella;
 * si no, cualquiera explorado.
 */
function mejorSitio(ctx, u, desde = null) {
  const { v, pid } = ctx;
  const { ancho, casillas } = v.mapa;
  const ops = [];
  for (let t = 0; t < casillas.length; t++) {
    if (!explorada(v, pid, t) || ctx.ocupadas.has(t)) continue;
    const def = CASILLAS[casillas[t]];
    if (def.agua || def.mov === Infinity || motivoNoFundar(v, t)) continue;
    if (unidadesSueltasEn(v, t).some((x) => x.dueno !== pid)) continue;
    const ref = u ? u.casilla : desde;
    const d = ref !== null ? distancia(ref, t, ancho) : 0;
    ops.push({ t, s: valorSitio(v, t) - d * 1.2 });
  }
  ops.sort((a, b) => b.s - a.s || a.t - b.t);
  for (const o of ops.slice(0, 12)) {
    if (!u) return o.t;
    if (u.casilla === o.t) return o.t;
    const plan = planRuta(v, u, o.t);
    if (plan && plan.total <= 8) return o.t;
  }
  return null;
}

/** Casilla accesible más cercana que tenga casillas sin explorar alrededor. */
function fronteraCercana(ctx, u) {
  const { v, pid } = ctx;
  const { ancho, alto, casillas } = v.mapa;
  const ops = [];
  for (let t = 0; t < casillas.length; t++) {
    if (!explorada(v, pid, t) || ctx.ocupadas.has(t) || t === u.casilla) continue;
    const def = CASILLAS[casillas[t]];
    if (esBarco(u) ? !def.nav : def.agua || def.mov === Infinity) continue;
    const nuevas = vecinos(t, ancho, alto).filter((x) => !explorada(v, pid, x)).length;
    if (!nuevas) continue;
    const lugar = Object.values(v.mapa.lugares).some((l) => l.casilla === t && !l.explorado) ? 6 : 0;
    ops.push({ t, s: nuevas + lugar - distancia(u.casilla, t, ancho) * 0.6 });
  }
  // Lugares sin explorar ya vistos también atraen.
  for (const l of Object.values(v.mapa.lugares)) {
    if (l.explorado || ctx.ocupadas.has(l.casilla)) continue;
    const def = CASILLAS[casillas[l.casilla]];
    if ((l.tipo === 'pecio') !== esBarco(u) || (!esBarco(u) && (def.agua || def.mov === Infinity))) continue;
    ops.push({ t: l.casilla, s: 8 - distancia(u.casilla, l.casilla, ancho) * 0.6 });
  }
  ops.sort((a, b) => b.s - a.s || a.t - b.t);
  for (const o of ops.slice(0, 10)) if (planRuta(v, u, o.t)) return o.t;
  return null;
}

function unidades(ctx) {
  const { v, pid } = ctx;
  const barcos = ctx.misUnidades.filter((u) => esBarco(u));
  const pasajeros = []; // unidades de tierra que necesitan barco
  // Defensores: una unidad de combate por ciudad se queda quieta.
  const defensores = new Set();
  for (const c of ctx.misCiudades) {
    const d = ctx.misUnidades.find((u) => u.casilla === c.casilla && puedeLuchar(u) && !esBarco(u) && !defensores.has(u.id));
    if (d) defensores.add(d.id);
  }
  const sinDefensa = ctx.misCiudades.filter((c) => !ctx.misUnidades.some((u) => defensores.has(u.id) && u.casilla === c.casilla));

  for (const u of ctx.misUnidades) {
    if (esBarco(u)) continue;
    if (u.aBordo) continue; // desembarca cuando su barco llega (ver navegar)
    if (u.tipo === 'colono') {
      const sitio = mejorSitio(ctx, u);
      if (sitio === u.casilla) ctx.dar({ tipo: 'fundar', unidad: u.id });
      else if (sitio !== null) { ctx.ocupadas.add(sitio); ctx.dar({ tipo: 'mover', unidad: u.id, destino: sitio }); }
      else pasajeros.push(u);
      continue;
    }
    if (u.tipo === 'explorador') {
      const t = fronteraCercana(ctx, u);
      if (t !== null) { ctx.ocupadas.add(t); ctx.dar({ tipo: 'mover', unidad: u.id, destino: t }); }
      continue;
    }
    if (!puedeLuchar(u)) continue;
    // Atacar a enemigos que estén al alcance con buenas opciones.
    if (atacarCerca(ctx, u)) continue;
    if (defensores.has(u.id)) continue;
    // Ir a defender una ciudad sin defensa.
    const c = sinDefensa.find((x) => planRuta(v, u, x.casilla));
    if (c) {
      sinDefensa.splice(sinDefensa.indexOf(c), 1);
      ctx.dar({ tipo: 'mover', unidad: u.id, destino: c.casilla });
      continue;
    }
    // En guerra: marchar contra la ciudad enemiga conocida más cercana.
    const objetivo = ciudadObjetivo(ctx);
    if (objetivo && relacion(v, pid, objetivo.dueno) === 'guerra') {
      if (planRuta(v, u, objetivo.casilla, objetivo.casilla)) ctx.dar({ tipo: 'atacar', unidad: u.id, objetivo: objetivo.casilla });
      else pasajeros.push(u);
    }
  }
  // Barcos: llevar pasajeros a otra isla o explorar.
  for (const b of barcos) navegar(ctx, b, pasajeros);
}

/** Ataca a un enemigo vecino (o a distancia) si la previsión es buena. */
function atacarCerca(ctx, u) {
  const { v, pid, nivel } = ctx;
  const { ancho, alto } = v.mapa;
  const alc = UNIDADES[u.tipo].alcance || 1;
  let mejor = null;
  for (const t of enRadio(u.casilla, alc, ancho, alto)) {
    if (t === u.casilla) continue;
    const def = mejorDefensor(v, t, u);
    const ciudad = ciudadEn(v, t);
    const dueno = def?.dueno ?? (ciudad && ciudad.dueno !== pid ? ciudad.dueno : null);
    if (!dueno || relacion(v, pid, dueno) !== 'guerra') continue;
    if (esBarco(u) !== (CASILLAS[v.mapa.casillas[t]].agua && !ciudad) && alc === 1) continue;
    const p = def ? prever(v, u, def, alc > 1).gana : 1;
    if (p >= nivel.prob && (!mejor || p > mejor.p)) mejor = { t, p };
  }
  if (!mejor) return false;
  return ctx.dar({ tipo: 'atacar', unidad: u.id, objetivo: mejor.t });
}

/** Unidad a bordo: baja a tierra en la casilla vecina más interesante. */
function desembarcar(ctx, u) {
  const { v, pid } = ctx;
  const { ancho, alto, casillas } = v.mapa;
  const tierra = vecinos(u.casilla, ancho, alto).filter((t) => {
    const d = CASILLAS[casillas[t]];
    return !d.agua && d.mov !== Infinity && !unidadesSueltasEn(v, t).some((x) => x.dueno !== pid);
  });
  if (!tierra.length) return;
  const destino = u.tipo === 'colono' ? (mejorSitio(ctx, null, u.casilla) ?? tierra[0]) : (ciudadObjetivo(ctx)?.casilla ?? tierra[0]);
  const t = tierra.sort((a, b) => distancia(a, destino, ancho) - distancia(b, destino, ancho) || a - b)[0];
  ctx.dar({ tipo: 'mover', unidad: u.id, destino: t });
}

/** Barcos: recoger pasajeros, llevarlos junto a su destino o explorar. */
function navegar(ctx, b, pasajeros) {
  const { v, pid } = ctx;
  const { ancho, alto, casillas } = v.mapa;
  const agua = (t) => CASILLAS[casillas[t]].nav && !unidadesSueltasEn(v, t).some((x) => x.dueno !== pid);
  if (puedeLuchar(b) && atacarCerca(ctx, b)) return;
  if (b.carga.length) {
    // Llevarlos al agua junto al destino del primer pasajero.
    const p = v.unidades[b.carga[0]];
    const destino = p?.tipo === 'colono' ? mejorSitio(ctx, null, b.casilla) : ciudadObjetivo(ctx)?.casilla;
    if (destino === null || destino === undefined) return;
    const costa = enRadio(destino, 2, ancho, alto).filter(agua).sort((x, y) => distancia(x, destino, ancho) - distancia(y, destino, ancho) || x - y);
    for (const t of costa.slice(0, 6)) {
      if (t === b.casilla) { // ya ha llegado: bajan los pasajeros
        for (const id of b.carga) if (v.unidades[id]) desembarcar(ctx, v.unidades[id]);
        return;
      }
      if (planRuta(v, b, t)) { ctx.ocupadas.add(t); ctx.dar({ tipo: 'mover', unidad: b.id, destino: t }); return; }
    }
    // Sin destino alcanzable: que bajen donde puedan.
    for (const id of b.carga) if (v.unidades[id]) desembarcar(ctx, v.unidades[id]);
    return;
  }
  if (plazasLibres(b) > 0 && pasajeros.length) {
    // Ir junto al pasajero más cercano; si ya está al lado, que suba.
    pasajeros.sort((x, y) => distancia(x.casilla, b.casilla, ancho) - distancia(y.casilla, b.casilla, ancho));
    const p = pasajeros[0];
    if (!CASILLAS[casillas[b.casilla]].agua) {
      // Está en puerto: sale a una casilla de agua vecina del pasajero.
    } else if (distancia(p.casilla, b.casilla, ancho) === 1) {
      pasajeros.shift();
      ctx.dar({ tipo: 'mover', unidad: p.id, destino: b.casilla });
      return;
    }
    const junto = vecinos(p.casilla, ancho, alto).filter(agua).sort((x, y) => x - y);
    for (const t of junto) {
      if (t === b.casilla) return;
      if (planRuta(v, b, t)) { ctx.ocupadas.add(t); ctx.dar({ tipo: 'mover', unidad: b.id, destino: t }); return; }
    }
  }
  const t = fronteraCercana(ctx, b);
  if (t !== null) { ctx.ocupadas.add(t); ctx.dar({ tipo: 'mover', unidad: b.id, destino: t }); }
}
