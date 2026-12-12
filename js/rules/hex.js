// Utilidades de casillas hexagonales.
// Hexágonos con vértice arriba ("pointy-top") en coordenadas "odd-r": las filas impares se
// desplazan media casilla a la derecha. Cada casilla se identifica por su índice:
//   indice = fila * ancho + col
// Todo aquí es puro: sin DOM ni Three.js.

const VECINOS_PAR = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const VECINOS_IMPAR = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];

export function indice(col, fila, ancho) {
  return fila * ancho + col;
}

export function colFila(i, ancho) {
  return [i % ancho, Math.floor(i / ancho)];
}

export function dentro(col, fila, ancho, alto) {
  return col >= 0 && fila >= 0 && col < ancho && fila < alto;
}

/** Coordenadas cúbicas [x, y, z] de una casilla offset. */
export function aCubo(col, fila) {
  const x = col - (fila - (fila & 1)) / 2;
  const z = fila;
  return [x, -x - z, z];
}

export function deCubo(x, z) {
  return [(x + (z - (z & 1)) / 2) | 0, z | 0];
}

/** Índices de los vecinos (hasta 6) que existen dentro del mapa, en orden fijo. */
export function vecinos(i, ancho, alto) {
  const [c, f] = colFila(i, ancho);
  const dirs = f & 1 ? VECINOS_IMPAR : VECINOS_PAR;
  const res = [];
  for (const [dc, df] of dirs) {
    const nc = c + dc, nf = f + df;
    if (dentro(nc, nf, ancho, alto)) res.push(nf * ancho + nc);
  }
  return res;
}

/** Distancia en pasos entre dos casillas. */
export function distancia(a, b, ancho) {
  const [ac, af] = colFila(a, ancho);
  const [bc, bf] = colFila(b, ancho);
  const [ax, ay, az] = aCubo(ac, af);
  const [bx, by, bz] = aCubo(bc, bf);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by), Math.abs(az - bz));
}

/** Todas las casillas a distancia <= radio (incluida la central), en orden de índice. */
export function enRadio(i, radio, ancho, alto) {
  const [c, f] = colFila(i, ancho);
  const res = [];
  for (let df = -radio; df <= radio; df++) {
    for (let dc = -radio - 1; dc <= radio + 1; dc++) {
      const nc = c + dc, nf = f + df;
      if (!dentro(nc, nf, ancho, alto)) continue;
      const j = nf * ancho + nc;
      if (distancia(i, j, ancho) <= radio) res.push(j);
    }
  }
  return res.sort((a, b) => a - b);
}

/**
 * Camino más barato con A*.
 * coste(desde, hacia) devuelve el coste de entrar en `hacia` o Infinity si no se puede.
 * costeMin es el menor coste posible de un paso (para que la heurística sea admisible).
 * Devuelve la lista de casillas SIN la de salida, o null si no hay camino.
 * Es determinista: los empates se deshacen por índice de casilla.
 */
export function aEstrella({ ancho, alto, desde, hasta, coste, costeMin = 1, limite = 100000 }) {
  if (desde === hasta) return [];
  const g = new Map([[desde, 0]]);
  const padre = new Map();
  const abiertos = new MonticuloMin();
  abiertos.meter(distancia(desde, hasta, ancho) * costeMin, desde);
  const cerrados = new Set();
  let pasos = 0;
  while (abiertos.tamano > 0 && pasos++ < limite) {
    const actual = abiertos.sacar();
    if (actual === hasta) {
      const camino = [];
      let n = hasta;
      while (n !== desde) {
        camino.push(n);
        n = padre.get(n);
      }
      return camino.reverse();
    }
    if (cerrados.has(actual)) continue;
    cerrados.add(actual);
    const gActual = g.get(actual);
    for (const v of vecinos(actual, ancho, alto)) {
      if (cerrados.has(v)) continue;
      const c = coste(actual, v);
      if (!Number.isFinite(c)) continue;
      const ng = gActual + c;
      if (!g.has(v) || ng < g.get(v)) {
        g.set(v, ng);
        padre.set(v, actual);
        abiertos.meter(ng + distancia(v, hasta, ancho) * costeMin, v);
      }
    }
  }
  return null;
}

/** Montículo de mínimos con desempate por valor (índice de casilla) para ser determinista. */
class MonticuloMin {
  constructor() {
    this.p = [];
    this.v = [];
  }
  get tamano() {
    return this.p.length;
  }
  menor(a, b) {
    return this.p[a] < this.p[b] || (this.p[a] === this.p[b] && this.v[a] < this.v[b]);
  }
  cambiar(a, b) {
    [this.p[a], this.p[b]] = [this.p[b], this.p[a]];
    [this.v[a], this.v[b]] = [this.v[b], this.v[a]];
  }
  meter(prioridad, valor) {
    this.p.push(prioridad);
    this.v.push(valor);
    let i = this.p.length - 1;
    while (i > 0) {
      const padre = (i - 1) >> 1;
      if (!this.menor(i, padre)) break;
      this.cambiar(i, padre);
      i = padre;
    }
  }
  sacar() {
    const top = this.v[0];
    const ultP = this.p.pop(), ultV = this.v.pop();
    if (this.p.length > 0) {
      this.p[0] = ultP;
      this.v[0] = ultV;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.p.length && this.menor(l, m)) m = l;
        if (r < this.p.length && this.menor(r, m)) m = r;
        if (m === i) break;
        this.cambiar(i, m);
        i = m;
      }
    }
    return top;
  }
}

// ---- Geometría para la vista (pura: solo números) ----

export const RAIZ3 = Math.sqrt(3);

/** Centro [x, z] en el plano de una casilla, con hexágonos de radio `tam`. */
export function aPlano(col, fila, tam = 1) {
  return [tam * RAIZ3 * (col + 0.5 * (fila & 1)), tam * 1.5 * fila];
}

/** Casilla [col, fila] que contiene el punto (x, z) del plano. */
export function dePlano(x, z, tam = 1) {
  // A coordenadas axiales fraccionarias y redondeo cúbico.
  const q = ((RAIZ3 / 3) * x - (1 / 3) * z) / tam;
  const r = ((2 / 3) * z) / tam;
  let cx = q, cz = r, cy = -cx - cz;
  let rx = Math.round(cx), ry = Math.round(cy), rz = Math.round(cz);
  const dx = Math.abs(rx - cx), dy = Math.abs(ry - cy), dz = Math.abs(rz - cz);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy <= dz) rz = -rx - ry;
  return deCubo(rx, rz);
}
