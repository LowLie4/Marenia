// Generación del archipiélago a partir de la semilla. Lógica pura y determinista.
import { crearRng, mixSeed } from '../rng.js';
import { vecinos, enRadio, distancia, colFila, aPlano, dePlano, indice } from './hex.js';
import { CASILLAS, NOMBRES_ISLAS, tamanoMapa, rendimientoCasilla } from './data.js';

/** Lote fijo de recursos especiales de cada isla de inicio (igual para todos). */
export const ESPECIALES_INICIO = { peces: 2, madera_noble: 1, cantera: 1, frutales: 1 };

/** Proporciones de terreno de las islas de inicio (cupos exactos, iguales para todos). */
const CUPOS_INICIO = { playa: 0.15, montana: 0.08, colina: 0.15, bosque: 0.27 };

/** Tamaño (casillas de tierra) de cada isla de inicio según el ancho del mapa. */
function tamanoIslaInicio(ancho) {
  if (ancho <= 22) return 18;
  if (ancho <= 30) return 26;
  if (ancho <= 37) return 28;
  return 30;
}

/**
 * Genera el mapa. Si un intento no cabe, prueba con otra semilla derivada (sigue siendo determinista).
 * @param {{semilla:number, jugadores:number, pequeno?:boolean}} op
 */
export function generarMapa({ semilla, jugadores, pequeno = false }) {
  if (!Number.isInteger(jugadores) || jugadores < 2 || jugadores > 6) {
    throw new Error('El número de jugadores debe estar entre 2 y 6');
  }
  for (let intento = 0; intento < 60; intento++) {
    const mapa = intentoMapa(mixSeed(semilla, `mapa:${intento}`), jugadores, pequeno);
    if (mapa) return mapa;
  }
  throw new Error('No se pudo generar el mapa con esta semilla');
}

function intentoMapa(semilla, numJug, pequeno) {
  const rng = crearRng(semilla);
  const { ancho, alto } = tamanoMapa(numJug, pequeno);
  const total = ancho * alto;
  const isla = new Array(total).fill(-1);
  const islas = [];
  const margen = 2; // agua alrededor del borde

  // ¿Puede la casilla t unirse a la isla id? (lejos del borde y a >= 3 de otras islas)
  const libre = (t, id) => {
    const [c, f] = colFila(t, ancho);
    if (c < margen || f < margen || c >= ancho - margen || f >= alto - margen) return false;
    for (const v of enRadio(t, 2, ancho, alto)) {
      if (isla[v] !== -1 && isla[v] !== id) return false;
    }
    return isla[t] === -1;
  };

  // Hace crecer una isla desde `semillaCas` hasta `objetivo` casillas, compacta y algo irregular.
  const crecer = (id, semillaCas, objetivo) => {
    if (!libre(semillaCas, id)) return [];
    const centro = semillaCas;
    const casillas = [semillaCas];
    isla[semillaCas] = id;
    const frontera = new Set(vecinos(semillaCas, ancho, alto));
    while (casillas.length < objetivo && frontera.size > 0) {
      // Puntuación: cerca del centro y con muchos vecinos de la isla, más un poco de azar.
      let mejor = -1, mejorP = -Infinity;
      for (const t of [...frontera].sort((a, b) => a - b)) {
        if (!libre(t, id)) continue;
        const propios = vecinos(t, ancho, alto).filter((v) => isla[v] === id).length;
        const p = propios * 1.4 - distancia(t, centro, ancho) * 1.1 + rng.real(0, 2);
        if (p > mejorP) { mejorP = p; mejor = t; }
      }
      if (mejor < 0) break;
      frontera.delete(mejor);
      isla[mejor] = id;
      casillas.push(mejor);
      for (const v of vecinos(mejor, ancho, alto)) if (isla[v] === -1) frontera.add(v);
    }
    return casillas;
  };

  // 1) Islas de inicio repartidas en una elipse alrededor del centro.
  const tamInicio = tamanoIslaInicio(ancho);
  const [anchoPlano, altoPlano] = aPlano(ancho - 1, alto - 1);
  const cx = anchoPlano / 2, cz = altoPlano / 2;
  const angulo0 = rng.real(0, Math.PI * 2);
  for (let j = 0; j < numJug; j++) {
    const a = angulo0 + (j * Math.PI * 2) / numJug;
    const [c, f] = dePlano(cx + Math.cos(a) * anchoPlano * 0.33, cz + Math.sin(a) * altoPlano * 0.3);
    const id = islas.length;
    const cas = crecer(id, indice(c, f, ancho), tamInicio);
    if (cas.length !== tamInicio) return null;
    islas.push({ id, casillas: cas, inicio: `j${j}`, central: false });
  }

  // 2) Islas pequeñas: primero las centrales (más ricas) y después el resto.
  const numIslas = rng.entero(Math.max(8, numJug + 5), 14);
  const numCentrales = Math.max(2, Math.round((numIslas - numJug) / 3));
  let fallos = 0;
  while (islas.length < numIslas && fallos < 400) {
    const central = islas.length < numJug + numCentrales;
    let c, f;
    if (central) {
      [c, f] = dePlano(cx + rng.real(-0.2, 0.2) * anchoPlano, cz + rng.real(-0.2, 0.2) * altoPlano);
    } else {
      c = rng.entero(margen, ancho - margen - 1);
      f = rng.entero(margen, alto - margen - 1);
    }
    const t = indice(c, f, ancho);
    const id = islas.length;
    if (!enRadio(t, 3, ancho, alto).every((v) => isla[v] === -1)) { fallos++; continue; }
    const objetivo = central ? rng.entero(4, 9) : rng.entero(5, 14);
    const cas = crecer(id, t, objetivo);
    if (cas.length < 3) {
      for (const v of cas) isla[v] = -1;
      fallos++;
      continue;
    }
    islas.push({ id, casillas: cas, inicio: null, central });
  }
  if (islas.length < 8) return null;

  // 3) Terreno.
  const casillas = new Array(total).fill('profunda');
  for (let t = 0; t < total; t++) {
    if (isla[t] === -1 && vecinos(t, ancho, alto).some((v) => isla[v] !== -1)) casillas[t] = 'costera';
  }
  for (const is of islas) {
    for (const t of is.casillas) casillas[t] = 'llanura';
    const cupos = is.inicio
      ? CUPOS_INICIO
      : {
          playa: rng.real(0.1, 0.3),
          montana: is.casillas.length >= 8 ? rng.real(0, 0.12) : 0,
          colina: rng.real(0.1, 0.25),
          bosque: rng.real(0.15, 0.35),
        };
    if (!pintarIsla(is, cupos, casillas, ancho, alto, rng)) return null;
  }

  // 4) Arrecifes: en agua, sin cortar nunca el mar navegable.
  const numArrecifes = Math.round(total / 110);
  const candidatosArrecife = rng.barajar(
    [...Array(total).keys()].filter((t) => {
      if (isla[t] !== -1) return false;
      const cerca = enRadio(t, 2, ancho, alto).map((v) => isla[v]).filter((v) => v !== -1);
      return !cerca.some((id) => islas[id].inicio); // lejos de las islas de inicio
    }),
  );
  let puestos = 0;
  for (const t of candidatosArrecife) {
    if (puestos >= numArrecifes) break;
    const previo = casillas[t];
    casillas[t] = 'arrecife';
    if (marConectado(casillas, ancho, alto)) puestos++;
    else casillas[t] = previo;
  }

  // 5) Posiciones de salida equilibradas.
  const inicios = elegirInicios(islas.filter((i) => i.inicio), casillas, ancho, alto);
  if (!inicios) return null;

  // 6) Recursos especiales.
  const recursos = {};
  const islaInicioDe = {};
  islas.forEach((is) => { if (is.inicio) islaInicioDe[is.inicio] = is; });
  for (let j = 0; j < numJug; j++) {
    const is = islaInicioDe[`j${j}`];
    if (!ponerEspecialesInicio(is, inicios[j], casillas, recursos, ancho, alto, rng)) return null;
  }
  for (const is of islas) {
    if (is.inicio) continue;
    const num = is.central ? rng.entero(2, 3) : rng.entero(0, 2);
    const tipos = is.central ? ['filon', 'frutales', 'madera_noble', 'peces', 'filon', 'cantera'] : ['peces', 'frutales', 'cantera', 'madera_noble', 'filon'];
    for (let k = 0; k < num; k++) ponerEspecial(rng.elegir(tipos), is, casillas, recursos, isla, ancho, alto, rng);
  }

  // 7) Ruinas en tierra de islas sin dueño y pecios en el mar.
  const lugares = {};
  let numLugar = 1;
  for (const is of islas) {
    if (is.inicio || !rng.prob(is.central ? 0.9 : 0.6)) continue;
    const ops = is.casillas.filter((t) => CASILLAS[casillas[t]].mov !== Infinity && !recursos[t]);
    if (ops.length === 0) continue;
    const t = rng.elegir(ops.sort((a, b) => a - b));
    const id = `l${numLugar++}`;
    lugares[id] = { id, tipo: 'ruina', casilla: t, explorado: false };
  }
  const aguaLibre = rng.barajar([...Array(total).keys()].filter((t) => CASILLAS[casillas[t]].nav && !recursos[t] && inicios.every((s) => distancia(s, t, ancho) > 4)));
  const numPecios = numJug + 2;
  for (let k = 0; k < numPecios && k < aguaLibre.length; k++) {
    const id = `l${numLugar++}`;
    lugares[id] = { id, tipo: 'pecio', casilla: aguaLibre[k], explorado: false };
  }

  // 8) Nombres de las islas.
  const nombres = rng.barajar(NOMBRES_ISLAS);
  islas.forEach((is, k) => { is.nombre = nombres[k % nombres.length]; is.casillas.sort((a, b) => a - b); });

  return { ancho, alto, casillas, recursos, isla, islas, lugares, inicios };
}

/** Pinta el terreno de una isla según cupos (fracciones del tamaño). Devuelve false si falla. */
function pintarIsla(is, cupos, casillas, ancho, alto, rng) {
  const tam = is.casillas.length;
  const propias = new Set(is.casillas);
  const costa = (t) => vecinos(t, ancho, alto).some((v) => !propias.has(v)) || vecinos(t, ancho, alto).length < 6;
  const interiorDe = (t) => vecinos(t, ancho, alto).filter((v) => propias.has(v)).length;
  const cuenta = (frac, min = 0) => Math.max(min, Math.round(tam * frac));

  const pintar = (tipo, cantidad, ok, puntua) => {
    for (let n = 0; n < cantidad; n++) {
      let mejor = -1, mejorP = -Infinity;
      for (const t of is.casillas) {
        if (casillas[t] !== 'llanura' || !ok(t)) continue;
        const juntos = vecinos(t, ancho, alto).filter((v) => casillas[v] === tipo).length;
        const p = puntua(t) + juntos * 0.8 + rng.real(0, 2);
        if (p > mejorP) { mejorP = p; mejor = t; }
      }
      if (mejor < 0) return false;
      casillas[mejor] = tipo;
    }
    return true;
  };

  if (!pintar('playa', cuenta(cupos.playa), costa, () => 0)) return false;
  // Montañas en el interior, sin partir la isla en trozos incomunicados por tierra.
  const nMont = cuenta(cupos.montana, is.inicio ? 1 : 0);
  for (let n = 0; n < nMont; n++) {
    const ops = is.casillas
      .filter((t) => casillas[t] === 'llanura' && !costa(t))
      .map((t) => ({ t, p: interiorDe(t) + rng.real(0, 2) }))
      .sort((a, b) => b.p - a.p || a.t - b.t);
    let puesta = false;
    for (const { t } of ops) {
      casillas[t] = 'montana';
      if (tierraConectada(is.casillas, casillas, ancho, alto)) { puesta = true; break; }
      casillas[t] = 'llanura';
    }
    if (!puesta) {
      if (is.inicio) return false;
      break;
    }
  }
  if (!pintar('colina', cuenta(cupos.colina, is.inicio ? 1 : 0), () => true, (t) => interiorDe(t) * 0.3)) return false;
  if (!pintar('bosque', cuenta(cupos.bosque, is.inicio ? 1 : 0), () => true, () => 0)) return false;
  return true;
}

/** ¿Las casillas pisables de la isla forman un solo bloque? */
function tierraConectada(lista, casillas, ancho, alto) {
  const pisables = lista.filter((t) => CASILLAS[casillas[t]].mov !== Infinity);
  if (pisables.length === 0) return false;
  const set = new Set(pisables);
  const vistos = new Set([pisables[0]]);
  const cola = [pisables[0]];
  while (cola.length) {
    const t = cola.pop();
    for (const v of vecinos(t, ancho, alto)) if (set.has(v) && !vistos.has(v)) { vistos.add(v); cola.push(v); }
  }
  return vistos.size === set.size;
}

/** ¿Todo el mar navegable está conectado? */
export function marConectado(casillas, ancho, alto) {
  let primero = -1, num = 0;
  for (let t = 0; t < casillas.length; t++) if (CASILLAS[casillas[t]].nav) { num++; if (primero < 0) primero = t; }
  if (primero < 0) return false;
  const vistos = new Uint8Array(casillas.length);
  vistos[primero] = 1;
  const cola = [primero];
  let n = 1;
  while (cola.length) {
    const t = cola.pop();
    for (const v of vecinos(t, ancho, alto)) {
      if (!vistos[v] && CASILLAS[casillas[v]].nav) { vistos[v] = 1; n++; cola.push(v); }
    }
  }
  return n === num;
}

/** Valor sencillo de un rendimiento (para medir el equilibrio). */
export function valorRendimiento(r) {
  return r.comida * 1 + r.madera * 1 + r.piedra * 1 + r.oro * 1.5;
}

/** Riqueza del entorno (radio 2) de una casilla de salida. */
export function riquezaEntorno(t, casillas, recursos, ancho, alto) {
  let v = 0;
  for (const c of enRadio(t, 2, ancho, alto)) v += valorRendimiento(rendimientoCasilla(casillas[c], recursos[c]));
  return v;
}

/** Elige una casilla de salida por isla de inicio, buscando entornos parecidos entre todos. */
function elegirInicios(islasInicio, casillas, ancho, alto) {
  const candidatos = [];
  for (const is of islasInicio) {
    const ops = is.casillas.filter((t) => {
      if (!['llanura', 'playa'].includes(casillas[t])) return false;
      const vs = vecinos(t, ancho, alto);
      const costera = vs.some((v) => casillas[v] === 'costera');
      const tierra = vs.filter((v) => !CASILLAS[casillas[v]].agua).length;
      // En el entorno (radio 2) debe caber el lote de especiales: bosque y colina o montaña.
      const entorno = enRadio(t, 2, ancho, alto).filter((c) => c !== t).map((c) => casillas[c]);
      const cabe = entorno.includes('bosque') && (entorno.includes('colina') || entorno.includes('montana'));
      return costera && tierra >= 3 && cabe;
    }).map((t) => ({ t, v: riquezaEntorno(t, casillas, {}, ancho, alto) }));
    if (ops.length === 0) return null;
    candidatos.push({ is, ops });
  }
  // Prueba cada valor posible como objetivo: cada jugador toma su candidato más cercano y nos
  // quedamos con el objetivo que deja menos diferencia entre el más rico y el más pobre.
  const valores = [...new Set(candidatos.flatMap(({ ops }) => ops.map((o) => o.v)))].sort((a, b) => b - a);
  let mejor = null, mejorDif = Infinity;
  for (const objetivo of valores) {
    const elegidos = candidatos.map(({ ops }) =>
      ops.reduce((m, o) => (Math.abs(o.v - objetivo) < Math.abs(m.v - objetivo) || (Math.abs(o.v - objetivo) === Math.abs(m.v - objetivo) && o.t < m.t) ? o : m)),
    );
    const vs = elegidos.map((o) => o.v);
    const dif = Math.max(...vs) - Math.min(...vs);
    if (dif < mejorDif) { mejorDif = dif; mejor = elegidos; }
  }
  const res = new Array(islasInicio.length);
  candidatos.forEach(({ is }, k) => { res[Number(is.inicio.slice(1))] = mejor[k].t; });
  return res;
}

/** Coloca el lote fijo de especiales de una isla de inicio, cerca de la salida si se puede. */
function ponerEspecialesInicio(is, salida, casillas, recursos, ancho, alto, rng) {
  const propias = new Set(is.casillas);
  const aguaIsla = [...new Set(is.casillas.flatMap((t) => vecinos(t, ancho, alto)))]
    .filter((t) => casillas[t] === 'costera' && !recursos[t])
    .sort((a, b) => a - b);
  for (const [tipo, num] of Object.entries(ESPECIALES_INICIO)) {
    for (let k = 0; k < num; k++) {
      const validas = tipo === 'peces'
        ? aguaIsla.filter((t) => !recursos[t])
        : is.casillas.filter((t) => propias.has(t) && !recursos[t] && t !== salida && especialCabe(tipo, casillas[t]));
      if (validas.length === 0) return false;
      // El primer pez y el resto de especiales, en el entorno de la salida (radio 3) si es posible.
      let lista = validas;
      if (tipo === 'peces' && k > 0) {
        // El segundo pez, fuera del entorno de la salida, para no descompensar el reparto.
        const lejos = validas.filter((t) => distancia(t, salida, ancho) > 2);
        if (lejos.length) lista = lejos;
      } else {
        for (const radio of [2, 3]) {
          const cerca = validas.filter((t) => distancia(t, salida, ancho) <= radio);
          if (cerca.length) { lista = cerca; break; }
        }
      }
      lista = lista.slice().sort((a, b) => a - b);
      recursos[lista[rng.entero(0, lista.length - 1)]] = tipo;
    }
  }
  return true;
}

function especialCabe(tipo, casilla) {
  return {
    peces: ['costera', 'profunda'],
    frutales: ['llanura', 'bosque'],
    cantera: ['colina', 'montana'],
    filon: ['colina', 'montana'],
    madera_noble: ['bosque'],
  }[tipo].includes(casilla);
}

function ponerEspecial(tipo, is, casillas, recursos, isla, ancho, alto, rng) {
  let ops;
  if (tipo === 'peces') {
    ops = [...new Set(is.casillas.flatMap((t) => vecinos(t, ancho, alto)))].filter((t) => casillas[t] === 'costera');
  } else {
    ops = is.casillas.filter((t) => especialCabe(tipo, casillas[t]));
  }
  ops = ops.filter((t) => !recursos[t]).sort((a, b) => a - b);
  if (ops.length) recursos[rng.elegir(ops)] = tipo;
}
