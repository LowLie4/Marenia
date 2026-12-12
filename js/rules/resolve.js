// Resolución del turno. Orden fijo y determinista:
//   1. Diplomacia  2. Movimientos (por pasos, a la vez)  3. Ataques a distancia  4. Cuerpo a cuerpo
//   5. Conquistas y fundaciones  6. Producción, crecimiento, construcción e investigación
//   7. Ruinas y pecios, curación, niebla, prestigio y victoria
// Mismo estado + mismas órdenes = mismo resultado, lleguen las órdenes en el orden que lleguen.
import { crearRng, mixSeed } from '../rng.js';
import { UNIDADES, EDIFICIOS, TECNOLOGIAS, NOMBRES_CIUDADES } from './data.js';
import { distancia, vecinos, enRadio } from './hex.js';
import { clonar, crearUnidad, nuevoId } from './state.js';
import {
  ordenadas, jugador, relacion, enGuerra, ciudadEn, unidadesSueltasEn, esBarco, puedeLuchar, movMax, numId,
} from './consultas.js';
import { normalizarOrdenes, motivoNoFundar, costeObra, motivoNoObra } from './orders.js';
import { planRuta, paso, PASO, barcoParaEmbarcar, cabeEn } from './movimiento.js';
import { combatir, mejorDefensor } from './combat.js';
import {
  territorio, produccionCiudad, mantenimiento, umbralCrecimiento, POBLACION_MAX, puedePagar, pagar, pagoInvestigacion,
} from './economy.js';
import { actualizarExplorado, marcarExploradas } from './fog.js';
import { calcularPrestigio, comprobarEliminados, comprobarVictoria, registrarHistorial } from './victory.js';
import { declararGuerra, proponer, responder, pagosPorTurno, caducarTratos } from './diplomacy.js';

/** Dónde está una casilla, en palabras: «en Isla Tortuga», «junto a Isla Tortuga» o «en alta mar». */
export function lugarDe(e, t) {
  const { ancho, alto, isla, islas } = e.mapa;
  if (isla[t] >= 0) return `en ${islas[isla[t]].nombre}`;
  for (const r of [1, 2, 3]) {
    for (const v of enRadio(t, r, ancho, alto)) if (isla[v] >= 0) return `junto a ${islas[isla[v]].nombre}`;
  }
  return 'en alta mar';
}

const nombreU = (u) => UNIDADES[u.tipo].nombre.toLowerCase();
const art = (u) => (['balsa', 'carabela', 'galera', 'catapulta'].includes(u.tipo) ? 'la' : 'el');
const deJ = (e, pid) => jugador(e, pid).nombre;

/**
 * Resuelve un turno.
 * @param {object} estadoEntrada  estado al principio del turno (no se modifica)
 * @param {Record<string, object[]>} paquetes  órdenes de cada jugador
 * @returns {{ estado: object, sucesos: object[], animacion: object[], rechazadas: Record<string, object[]> }}
 */
export function resolverTurno(estadoEntrada, paquetes = {}) {
  const e = clonar(estadoEntrada);
  const sucesos = [];
  const anim = [];
  const rechazadas = {};
  if (e.fase === 'fin') return { estado: e, sucesos, animacion: anim, rechazadas };
  e.pactos = e.pactos || {};
  const rng = (etiqueta) => crearRng(mixSeed(e.semilla, `turno:${e.turno}:${etiqueta}`));
  const suceso = (s) => sucesos.push({ turno: e.turno, ...s });

  // 0. Órdenes válidas de cada jugador, en orden de jugador (da igual cómo llegaran).
  const ordenes = {};
  for (const j of e.jugadores) {
    if (!j.vivo) { ordenes[j.id] = []; continue; }
    const { validas, rechazadas: r } = normalizarOrdenes(e, j.id, paquetes[j.id] || []);
    ordenes[j.id] = validas;
    if (r.length) rechazadas[j.id] = r;
  }
  const todas = (tipo) => e.jugadores.flatMap((j) => ordenes[j.id].filter((o) => o.tipo === tipo).map((o) => ({ pid: j.id, o })));

  // 1. Diplomacia
  for (const { pid, o } of todas('responder')) responder(e, pid, o, sucesos);
  for (const { pid, o } of todas('guerra')) declararGuerra(e, pid, o.con, sucesos);
  for (const { pid, o } of todas('atacar')) {
    // Atacar a alguien con quien hay paz es declararle la guerra.
    const duenos = new Set();
    for (const x of unidadesSueltasEn(e, o.objetivo)) if (x.dueno !== pid) duenos.add(x.dueno);
    const c = ciudadEn(e, o.objetivo);
    if (c && c.dueno !== pid) duenos.add(c.dueno);
    for (const d of [...duenos].sort()) if (relacion(e, pid, d) === 'paz') declararGuerra(e, pid, d, sucesos);
  }
  for (const { pid, o } of todas('proponer')) proponer(e, pid, o, sucesos);

  // Órdenes de unidades
  const fundaciones = [];
  for (const { pid, o } of [...todas('mover'), ...todas('atacar'), ...todas('detener'), ...todas('fundar')]) {
    const u = e.unidades[o.unidad];
    if (!u || u.dueno !== pid) continue;
    if (o.tipo === 'mover') { u.destino = o.destino; u.objetivo = null; }
    else if (o.tipo === 'atacar') { u.objetivo = o.objetivo; u.destino = o.objetivo; }
    else if (o.tipo === 'detener') { u.destino = null; u.objetivo = null; }
    else if (o.tipo === 'fundar') { u.destino = null; u.objetivo = null; fundaciones.push({ u, nombre: o.nombre }); }
  }

  // 2. Movimientos
  const combates = []; // { atacante: id, objetivo: casilla }
  moverUnidades(e, combates, anim, suceso);

  // 3. Ataques a distancia
  const muertas = new Set();
  const matar = (u) => {
    muertas.add(u.id);
    if (u.aBordo && e.unidades[u.aBordo]) e.unidades[u.aBordo].carga = e.unidades[u.aBordo].carga.filter((x) => x !== u.id);
    for (const id of u.carga || []) { muertas.add(id); delete e.unidades[id]; }
    delete e.unidades[u.id];
  };
  let nCombate = 0;
  for (const u of ordenadas(e.unidades)) {
    const alc = UNIDADES[u.tipo].alcance || 0;
    if (!alc || u.objetivo === null || u.objetivo === undefined || muertas.has(u.id)) continue;
    const d = distancia(u.casilla, u.objetivo, e.mapa.ancho);
    if (d > alc || u.aBordo) continue;
    const def = mejorDefensor(e, u.objetivo, u);
    if (def && enGuerra(e, u.dueno, def.dueno)) {
      const r = combatir(e, u, def, rng(`combate:${nCombate++}`), true);
      anim.push({ tipo: 'disparo', unidad: u.id, de: u.casilla, a: u.objetivo, danio: r.danioDefensor, muere: r.muereDefensor });
      suceso({
        tipo: 'combate', casilla: u.objetivo, jugadores: [u.dueno, def.dueno],
        texto: r.muereDefensor
          ? `🏹 ${art(u) === 'la' ? 'La' : 'El'} ${nombreU(u)} de ${deJ(e, u.dueno)} destruye ${art(def)} ${nombreU(def)} de ${deJ(e, def.dueno)} ${lugarDe(e, u.objetivo)}.`
          : `🏹 ${art(u) === 'la' ? 'La' : 'El'} ${nombreU(u)} de ${deJ(e, u.dueno)} hiere ${art(def) === 'la' ? 'a la' : 'al'} ${nombreU(def)} de ${deJ(e, def.dueno)} (−${r.danioDefensor} ❤) ${lugarDe(e, u.objetivo)}.`,
      });
      if (r.muereDefensor) { jugador(e, u.dueno).batallas++; matar(def); }
    }
    u.objetivo = null;
    u.destino = null;
    u.mov = 0;
  }

  // 4. Cuerpo a cuerpo: ataques ordenados y choques del movimiento.
  for (const u of ordenadas(e.unidades)) {
    if (u.objetivo !== null && u.objetivo !== undefined && !(UNIDADES[u.tipo].alcance > 0)) {
      if (distancia(u.casilla, u.objetivo, e.mapa.ancho) === 1) combates.push({ atacante: u.id, objetivo: u.objetivo });
      if (distancia(u.casilla, u.objetivo, e.mapa.ancho) <= 1) { u.objetivo = null; u.destino = null; }
    }
  }
  combates.sort((a, b) => numId(a.atacante) - numId(b.atacante) || a.objetivo - b.objetivo);
  const conquistas = [];
  const yaAtaco = new Set();
  for (const c of combates) {
    const u = e.unidades[c.atacante];
    if (!u || yaAtaco.has(u.id) || !puedeLuchar(u) || u.aBordo) continue;
    if (distancia(u.casilla, c.objetivo, e.mapa.ancho) !== 1) continue;
    yaAtaco.add(u.id);
    const def = mejorDefensor(e, c.objetivo, u);
    const ciudad = ciudadEn(e, c.objetivo);
    if (!def) {
      if (ciudad && ciudad.dueno !== u.dueno && enGuerra(e, u.dueno, ciudad.dueno) && !esBarco(u)) conquistas.push({ u, ciudad });
      continue;
    }
    if (!enGuerra(e, u.dueno, def.dueno)) continue;
    const r = combatir(e, u, def, rng(`combate:${nCombate++}`), false);
    u.mov = 0;
    anim.push({ tipo: 'combate', unidad: u.id, defensor: def.id, de: u.casilla, a: c.objetivo, danioAtacante: r.danioAtacante, danioDefensor: r.danioDefensor, muereAtacante: r.muereAtacante, muereDefensor: r.muereDefensor });
    const A = `${art(u) === 'la' ? 'La' : 'El'} ${nombreU(u)} de ${deJ(e, u.dueno)}`;
    const D = `${art(def) === 'la' ? 'a la' : 'al'} ${nombreU(def)} de ${deJ(e, def.dueno)}`;
    let texto;
    if (r.muereDefensor) texto = `⚔️ ${A} ${esBarco(def) ? 'hunde' : 'derrota'} ${D} ${lugarDe(e, c.objetivo)}.`;
    else if (r.muereAtacante) texto = `⚔️ ${A} cae al atacar ${D} ${lugarDe(e, c.objetivo)}.`;
    else texto = `⚔️ ${A} ataca ${D} ${lugarDe(e, c.objetivo)} (−${r.danioAtacante} ❤ / −${r.danioDefensor} ❤).`;
    suceso({ tipo: 'combate', casilla: c.objetivo, jugadores: [u.dueno, def.dueno], texto });
    if (r.muereDefensor) { jugador(e, u.dueno).batallas++; matar(def); }
    if (r.muereAtacante) { jugador(e, def.dueno).batallas++; matar(u); continue; }
    if (r.muereDefensor && ciudad && ciudad.dueno !== u.dueno && !mejorDefensor(e, c.objetivo, u) && !esBarco(u)) {
      conquistas.push({ u, ciudad });
    }
  }

  // 5. Conquistas y fundaciones
  for (const { u, ciudad } of conquistas) {
    if (!e.unidades[u.id] || ciudad.dueno === u.dueno || mejorDefensor(e, ciudad.casilla, u)) continue;
    const antes = ciudad.dueno;
    ciudad.dueno = u.dueno;
    ciudad.poblacion = Math.max(1, ciudad.poblacion - 1);
    ciudad.comidaAcum = 0;
    ciudad.obra = null;
    if (ciudad.edificios.includes('maravilla')) { ciudad.maravillaDueno = u.dueno; ciudad.maravillaDesde = e.turno; }
    u.casilla = ciudad.casilla;
    u.mov = 0;
    jugador(e, u.dueno).batallas++;
    anim.push({ tipo: 'conquista', unidad: u.id, ciudad: ciudad.id, casilla: ciudad.casilla });
    suceso({ tipo: 'conquista', publico: true, casilla: ciudad.casilla, jugadores: [u.dueno, antes], texto: `🏴 ${deJ(e, u.dueno)} conquista ${ciudad.nombre}, que era de ${deJ(e, antes)}.` });
  }
  for (const { u, nombre } of fundaciones.sort((a, b) => numId(a.u.id) - numId(b.u.id))) {
    if (!e.unidades[u.id] || u.aBordo) continue;
    const motivo = motivoNoFundar(e, u.casilla);
    if (motivo) {
      suceso({ tipo: 'aviso', jugadores: [u.dueno], casilla: u.casilla, texto: `No se pudo fundar: ${motivo}.` });
      continue;
    }
    fundarCiudad(e, u, nombre, suceso, anim);
  }

  // 6. Producción, crecimiento, construcción e investigación
  pagosPorTurno(e, sucesos);
  const terr = territorio(e);
  const obras = new Map(todas('construir').map(({ o }) => [o.ciudad, o.obra]));
  const investigar = new Map(todas('investigar').map(({ pid, o }) => [pid, o.tecnologia]));
  for (const j of e.jugadores) {
    if (!j.vivo) continue;
    const ciudades = ordenadas(e.ciudades).filter((c) => c.dueno === j.id);
    // Nuevas obras: se paga al empezar; cambiar de obra devuelve lo pagado (la mitad si ya había avanzado).
    for (const c of ciudades) {
      const obra = obras.get(c.id);
      if (!obra || c.obra?.id === obra) continue;
      if (motivoNoObra(e, c, obra)) continue;
      const coste = costeObra(obra);
      const devolucion = c.obra ? (c.obra.progreso === 0 ? 1 : 0.5) : 0;
      if (c.obra) pagar(j.recursos, costeObra(c.obra.id), -devolucion);
      if (!puedePagar(j.recursos, coste)) {
        if (c.obra) pagar(j.recursos, costeObra(c.obra.id), devolucion); // se queda como estaba
        suceso({ tipo: 'aviso', jugadores: [j.id], casilla: c.casilla, texto: `${c.nombre} no puede empezar ${nombreObra(obra)}: faltan recursos.` });
        continue;
      }
      pagar(j.recursos, coste);
      c.obra = { id: obra, progreso: 0 };
    }
    // Producción y crecimiento
    let comidaTotal = 0;
    const crecimiento = [];
    for (const c of ciudades) {
      const p = produccionCiudad(e, c, terr);
      for (const k in p) j.recursos[k] += p[k];
      comidaTotal += p.comida;
      j.recursos.comida -= c.poblacion;
      crecimiento.push([c, Math.max(0, p.comida - c.poblacion)]);
      if (c.edificios.includes('templo')) j.prestigioExtra = (j.prestigioExtra || 0) + 3;
    }
    const mant = mantenimiento(e, j.id);
    for (const k in mant) j.recursos[k] -= mant[k];
    const hambre = j.recursos.comida < 0;
    for (const [c, extra] of crecimiento) {
      if (hambre) continue;
      c.comidaAcum += extra;
      if (c.comidaAcum >= umbralCrecimiento(c.poblacion) && c.poblacion < POBLACION_MAX) {
        c.comidaAcum -= umbralCrecimiento(c.poblacion);
        c.poblacion++;
        suceso({ tipo: 'crece', jugadores: [j.id], casilla: c.casilla, texto: `🌱 ${c.nombre} crece hasta ${c.poblacion} de población.` });
      }
    }
    // Investigación
    const nueva = investigar.get(j.id);
    if (nueva && j.investigando?.id !== nueva) j.investigando = { id: nueva, progreso: 0 };
    if (j.investigando) {
      const pago = pagoInvestigacion(e, j.id);
      if (j.recursos.oro >= pago) {
        j.recursos.oro -= pago;
        j.investigando.progreso++;
        const tec = TECNOLOGIAS[j.investigando.id];
        if (j.investigando.progreso >= tec.turnos) {
          j.tecnologias.push(j.investigando.id);
          suceso({ tipo: 'tecnologia', jugadores: [j.id], texto: `💡 ${j.nombre} descubre ${tec.nombre}: ${tec.da}.` });
          j.investigando = null;
        }
      }
    }
    // Penurias: sin comida o sin oro, las unidades que dependen de ello se resienten.
    for (const [rec, texto] of [['comida', 'pasa hambre'], ['oro', 'no cobra su paga']]) {
      if (j.recursos[rec] >= 0) continue;
      j.recursos[rec] = 0;
      const u = ordenadas(e.unidades).filter((x) => x.dueno === j.id && (UNIDADES[x.tipo].mant[rec] || 0) > 0).at(-1);
      if (!u) continue;
      u.vida -= 4;
      if (u.vida <= 0) {
        matar(u);
        suceso({ tipo: 'aviso', jugadores: [j.id], casilla: u.casilla, texto: `☠️ ${art(u) === 'la' ? 'La' : 'El'} ${nombreU(u)} de ${j.nombre} ${texto} y se disuelve.` });
      } else {
        suceso({ tipo: 'aviso', jugadores: [j.id], casilla: u.casilla, texto: `⚠️ ${art(u) === 'la' ? 'La' : 'El'} ${nombreU(u)} de ${j.nombre} ${texto} (−4 ❤). ¡Te falta ${rec}!` });
      }
    }
    // Obras en marcha
    for (const c of ciudades) {
      if (!c.obra) continue;
      c.obra.progreso++;
      const def = UNIDADES[c.obra.id] || EDIFICIOS[c.obra.id];
      if (c.obra.progreso < def.turnos) continue;
      const id = c.obra.id;
      c.obra = null;
      if (UNIDADES[id]) {
        const u = crearUnidad(e, j.id, id, c.casilla);
        if (UNIDADES[id].medio === 'tierra' && c.edificios.includes('cuartel')) { u.vidaMax += 2; u.vida += 2; }
        u.mov = 0;
        anim.push({ tipo: 'nace', unidad: u.id, casilla: c.casilla });
        suceso({ tipo: 'obra', jugadores: [j.id], casilla: c.casilla, texto: `🛠️ ${c.nombre} termina: ${UNIDADES[id].nombre}.` });
      } else {
        c.edificios.push(id);
        if (id === 'maravilla') {
          c.maravillaDesde = e.turno;
          c.maravillaDueno = j.id;
          suceso({ tipo: 'maravilla', publico: true, casilla: c.casilla, jugadores: [j.id], texto: `🗼 ${j.nombre} termina el ${EDIFICIOS.maravilla.nombre} en ${c.nombre}. Si lo conserva 3 turnos, ¡ganará!` });
        } else {
          suceso({ tipo: 'obra', jugadores: [j.id], casilla: c.casilla, texto: `🛠️ ${c.nombre} termina: ${EDIFICIOS[id].nombre}.` });
        }
      }
    }
  }

  // 7. Ruinas y pecios, curación, niebla, prestigio y victoria
  explorarLugares(e, suceso, anim);
  for (const u of Object.values(e.unidades)) {
    if (!u.combatio) {
      const enCiudad = ciudadEn(e, u.casilla)?.dueno === u.dueno;
      u.vida = Math.min(u.vidaMax, u.vida + (enCiudad ? 3 : 1));
    }
    u.combatio = false;
    u.mov = movMax(e, u);
  }
  actualizarExplorado(e);
  caducarTratos(e);
  comprobarEliminados(e, sucesos);
  calcularPrestigio(e);
  registrarHistorial(e);
  comprobarVictoria(e, sucesos);
  for (const s of sucesos) if (s.turno === undefined) s.turno = e.turno;
  for (const j of e.jugadores) j.terminado = false;
  e.sucesos = sucesos;
  if (e.fase !== 'fin') e.turno++;
  return { estado: e, sucesos, animacion: anim, rechazadas };
}

function nombreObra(id) {
  return (UNIDADES[id] || EDIFICIOS[id]).nombre;
}

function fundarCiudad(e, u, nombre, suceso, anim) {
  const j = jugador(e, u.dueno);
  const usados = new Set(Object.values(e.ciudades).map((c) => c.nombre));
  let n = (nombre || '').trim().slice(0, 24);
  if (!n || usados.has(n)) {
    const libres = NOMBRES_CIUDADES.filter((x) => !usados.has(x));
    n = libres.length ? libres[(numId(u.id) * 7 + e.turno) % libres.length] : `Ciudad ${e.siguienteId}`;
  }
  const id = nuevoId(e, 'c');
  const capital = !j.capitalFundada;
  j.capitalFundada = true;
  e.ciudades[id] = {
    id, dueno: u.dueno, fundador: u.dueno, casilla: u.casilla, nombre: n, poblacion: 1, comidaAcum: 0,
    edificios: [], obra: null, capital, fundada: e.turno,
  };
  delete e.unidades[u.id];
  anim.push({ tipo: 'funda', ciudad: id, casilla: u.casilla });
  suceso({ tipo: 'funda', publico: true, casilla: u.casilla, jugadores: [u.dueno], texto: `🏘️ ${j.nombre} funda ${n}${capital ? ', su capital,' : ''} ${lugarDe(e, u.casilla)}.` });
}

/**
 * Movimiento simultáneo por pasos. En cada paso todas las unidades avanzan una casilla.
 * Si una unidad iría a una casilla con enemigos en guerra, o dos enemigos se cruzan o quieren la
 * misma casilla, se paran y se apunta un combate cuerpo a cuerpo.
 */
function moverUnidades(e, combates, anim, suceso) {
  const moviles = [];
  for (const u of ordenadas(e.unidades)) {
    if (u.destino === null || u.destino === undefined) continue;
    if (u.aBordo && u.destino === u.casilla) { u.destino = null; continue; }
    const obj = u.objetivo ?? -1;
    // Las unidades a distancia que ya alcanzan su objetivo no se mueven.
    const alc = UNIDADES[u.tipo].alcance || 0;
    if (obj >= 0 && alc && distancia(u.casilla, obj, e.mapa.ancho) <= alc) continue;
    if (obj >= 0 && distancia(u.casilla, obj, e.mapa.ancho) === 1 && !alc) continue;
    const plan = planRuta(e, u, u.destino, obj);
    if (!plan || !plan.ruta.length) {
      if (!plan) suceso({ tipo: 'aviso', jugadores: [u.dueno], casilla: u.casilla, texto: `${UNIDADES[u.tipo].nombre} no encuentra camino y se detiene.` });
      u.destino = null;
      continue;
    }
    let pasos = plan.ruta.filter((_, i) => plan.turnos[i] === 1);
    // Al atacar, se para al lado del objetivo (o a distancia de tiro).
    if (obj >= 0) {
      const corte = pasos.findIndex((t) => distancia(t, obj, e.mapa.ancho) <= Math.max(1, alc));
      if (corte >= 0) pasos = pasos.slice(0, corte + 1);
      if (pasos.at(-1) === obj) pasos = pasos.slice(0, -1);
    }
    if (pasos.length) moviles.push({ u, pasos, i: 0, parado: false });
  }
  const maxPasos = Math.max(0, ...moviles.map((m) => m.pasos.length));
  const parar = (m) => { m.parado = true; };
  for (let k = 0; k < maxPasos; k++) {
    const props = moviles.filter((m) => !m.parado && m.i < m.pasos.length && e.unidades[m.u.id])
      .map((m) => ({ m, desde: m.u.casilla, hacia: m.pasos[m.i] }));
    // Cruces y casillas disputadas entre enemigos (no depende del orden de proceso).
    for (const p of props) {
      for (const q of props) {
        if (p === q || !enGuerra(e, p.m.u.dueno, q.m.u.dueno)) continue;
        const cruce = p.desde === q.hacia && p.hacia === q.desde;
        const misma = p.hacia === q.hacia;
        if (cruce || misma) {
          parar(p.m);
          parar(q.m);
          const [a, b] = numId(p.m.u.id) < numId(q.m.u.id) ? [p.m.u, q.m.u] : [q.m.u, p.m.u];
          if (puedeLuchar(a) && !a.aBordo && esBarco(a) === esBarco(b)) combates.push({ atacante: a.id, objetivo: b.casilla });
          else if (puedeLuchar(b) && !b.aBordo && esBarco(a) === esBarco(b)) combates.push({ atacante: b.id, objetivo: a.casilla });
        }
      }
    }
    for (const p of props) {
      const { m } = p;
      const u = m.u;
      if (m.parado || !e.unidades[u.id]) continue;
      const enemigos = unidadesSueltasEn(e, p.hacia).filter((x) => x.dueno !== u.dueno);
      const ciudad = ciudadEn(e, p.hacia);
      const hostil = enemigos.some((x) => enGuerra(e, x.dueno, u.dueno)) || (ciudad && enGuerra(e, ciudad.dueno, u.dueno));
      if (hostil) {
        parar(m);
        if (puedeLuchar(u) && !u.aBordo) combates.push({ atacante: u.id, objetivo: p.hacia });
        continue;
      }
      const pa = paso(e, u, u.casilla, p.hacia);
      if (!pa) { parar(m); continue; }
      if (pa.tipo !== PASO.embarcar && !cabeEn(e, u.dueno, p.hacia)) { parar(m); continue; }
      if (u.mov <= 0 || (u.mov < pa.coste && u.mov < movMax(e, u))) { parar(m); continue; }
      const de = u.casilla;
      if (pa.tipo === PASO.embarcar) {
        const barco = barcoParaEmbarcar(e, u, p.hacia);
        if (!barco) { parar(m); continue; }
        u.aBordo = barco.id;
        barco.carga.push(u.id);
        u.casilla = p.hacia;
        u.mov = 0;
        parar(m);
      } else if (pa.tipo === PASO.desembarcar) {
        const barco = e.unidades[u.aBordo];
        if (barco) barco.carga = barco.carga.filter((x) => x !== u.id);
        u.aBordo = null;
        u.casilla = p.hacia;
        u.mov = 0;
        parar(m);
      } else {
        u.casilla = p.hacia;
        u.mov = Math.max(0, u.mov - pa.coste);
        for (const id of u.carga || []) if (e.unidades[id]) e.unidades[id].casilla = p.hacia;
      }
      anim.push({ tipo: 'mover', unidad: u.id, de, a: p.hacia, paso: k });
      m.i++;
      if (u.casilla === u.destino) u.destino = null;
    }
  }
}

/** Ruinas (con unidades de tierra) y pecios (con barcos): premio al azar, sacado de la semilla. */
function explorarLugares(e, suceso, anim) {
  const { ancho, alto } = e.mapa;
  for (const l of Object.values(e.mapa.lugares).sort((a, b) => numId(a.id) - numId(b.id))) {
    if (l.explorado) continue;
    const quien = ordenadas(e.unidades).find((u) => u.casilla === l.casilla && (l.tipo === 'ruina' ? !esBarco(u) && !u.aBordo : esBarco(u)));
    if (!quien) continue;
    l.explorado = true;
    const j = jugador(e, quien.dueno);
    const r = crearRng(mixSeed(e.semilla, `lugar:${l.id}`));
    const tirada = r.entero(0, 3);
    const donde = lugarDe(e, l.casilla);
    let texto;
    if (tirada === 0) {
      const oro = r.entero(25, 50);
      j.recursos.oro += oro;
      texto = `${j.nombre} encuentra ${oro} de oro en ${l.tipo === 'ruina' ? 'unas ruinas' : 'un pecio'} ${donde}.`;
    } else if (tirada === 1) {
      const rec = l.tipo === 'ruina' ? 'comida' : 'madera';
      const n = r.entero(30, 50);
      j.recursos[rec] += n;
      texto = `${j.nombre} rescata ${n} de ${rec} de ${l.tipo === 'ruina' ? 'unas ruinas' : 'un pecio'} ${donde}.`;
    } else if (tirada === 2) {
      const tipo = l.tipo === 'ruina' ? r.elegir(['lancero', 'explorador', 'arquero']) : 'balsa';
      const u = crearUnidad(e, j.id, tipo, l.casilla);
      u.mov = 0;
      anim.push({ tipo: 'nace', unidad: u.id, casilla: l.casilla });
      texto = `${l.tipo === 'ruina' ? 'En unas ruinas' : 'En un pecio'} ${donde}, ${j.nombre} consigue: ${UNIDADES[tipo].nombre}.`;
    } else {
      const centro = r.entero(0, ancho * alto - 1);
      marcarExploradas(e, j.id, [...enRadio(l.casilla, 4, ancho, alto), ...enRadio(centro, 5, ancho, alto)]);
      texto = `${j.nombre} encuentra un viejo mapa ${l.tipo === 'ruina' ? 'en unas ruinas' : 'en un pecio'} ${donde} y descubre nuevas aguas.`;
    }
    suceso({ tipo: 'lugar', jugadores: [j.id], casilla: l.casilla, texto: `🗺️ ${texto}` });
  }
}

export { vecinos };
