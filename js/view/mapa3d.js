// Mapa en 3D low-poly: relieve, agua animada y decorado. Solo vista: nunca cambia el estado.
import * as THREE from 'three';
import { aPlano, dePlano, colFila, indice, dentro } from '../rules/hex.js';
import { crearRng, mixSeed } from '../rng.js';

export const TAM = 1; // radio del hexágono en unidades del mundo

const ALTURA = {
  profunda: -0.95, costera: -0.38, arrecife: -0.1, playa: 0.12,
  llanura: 0.3, bosque: 0.36, colina: 0.78, montana: 1.65,
};
const COLOR = {
  profunda: '#1e4f78', costera: '#d8c88e', arrecife: '#e8846f', playa: '#f1dd9b',
  llanura: '#8fca5c', bosque: '#5a9e47', colina: '#b2a86a', montana: '#8f8a84',
};

/** Esquina k (0..5) de un hexágono con vértice arriba. */
function esquina(cx, cz, k) {
  const a = (Math.PI / 180) * (60 * k - 30);
  return [cx + TAM * Math.cos(a), cz + TAM * Math.sin(a)];
}

export class Mapa3D {
  /**
   * @param {object} mapa  estado.mapa
   * @param {{densidad:number}} ajustes
   */
  constructor(mapa, ajustes = { densidad: 1 }) {
    this.mapa = mapa;
    this.ajustes = ajustes;
    this.grupo = new THREE.Group();
    this.semillaVista = mixSeed(mapa.ancho * 1000 + mapa.alto, 'vista');
    this.calcularRelieve();
    this.crearTerreno();
    this.crearAgua();
    this.crearRejilla();
    this.crearDecorado();
    const [maxX, maxZ] = aPlano(mapa.ancho - 1, mapa.alto - 1, TAM);
    this.limites = { minX: 0, maxX: maxX + TAM, minZ: 0, maxZ: maxZ };
  }

  centro(t) {
    const [c, f] = colFila(t, this.mapa.ancho);
    return aPlano(c, f, TAM);
  }

  /** Casilla bajo el punto (x, z) del mundo, o -1 si está fuera del mapa. */
  casillaEn(x, z) {
    const [c, f] = dePlano(x, z, TAM);
    if (!dentro(c, f, this.mapa.ancho, this.mapa.alto)) return -1;
    return indice(c, f, this.mapa.ancho);
  }

  calcularRelieve() {
    const { ancho, alto, casillas } = this.mapa;
    const rng = crearRng(this.semillaVista);
    this.alturas = casillas.map((tipo) => ALTURA[tipo] + rng.real(-0.05, 0.05) * (tipo === 'montana' ? 4 : 1));
    // Cada esquina es la media de las casillas que la comparten: así el relieve es continuo.
    const acum = new Map();
    const clave = (x, z) => `${Math.round(x * 100)},${Math.round(z * 100)}`;
    this.esquinas = new Array(ancho * alto);
    for (let t = 0; t < ancho * alto; t++) {
      const [cx, cz] = this.centro(t);
      const ks = [];
      for (let k = 0; k < 6; k++) {
        const [x, z] = esquina(cx, cz, k);
        const c = clave(x, z);
        if (!acum.has(c)) acum.set(c, { suma: 0, n: 0 });
        const a = acum.get(c);
        // Las montañas no suben tanto las esquinas: picos más marcados.
        a.suma += casillas[t] === 'montana' ? this.alturas[t] * 0.45 : this.alturas[t];
        a.n++;
        ks.push(c);
      }
      this.esquinas[t] = ks;
    }
    this.alturaEsquina = (t, k) => {
      const a = acum.get(this.esquinas[t][k]);
      const media = a.suma / a.n;
      // En el borde del mapa (menos de 3 casillas), hundimos para que el mar siga.
      return a.n < 3 ? Math.min(media, -0.9) : media;
    };
  }

  /** Altura del terreno en un punto del mundo (interpolando el triángulo del hexágono). */
  alturaEn(x, z) {
    const t = this.casillaEn(x, z);
    if (t < 0) return -1;
    const [cx, cz] = this.centro(t);
    const ang = Math.atan2(z - cz, x - cx);
    let k = Math.floor(((ang * 180) / Math.PI + 30 + 360) / 60) % 6;
    const [ax, az] = esquina(cx, cz, k);
    const [bx, bz] = esquina(cx, cz, (k + 1) % 6);
    // Coordenadas baricéntricas en el triángulo (centro, a, b).
    const det = (ax - cx) * (bz - cz) - (bx - cx) * (az - cz);
    const wa = ((x - cx) * (bz - cz) - (bx - cx) * (z - cz)) / det;
    const wb = ((ax - cx) * (z - cz) - (x - cx) * (az - cz)) / det;
    const wc = 1 - wa - wb;
    return wc * this.alturas[t] + wa * this.alturaEsquina(t, k) + wb * this.alturaEsquina(t, (k + 1) % 6);
  }

  /** Altura donde apoyar una figura: el terreno o la superficie del agua. */
  alturaSuperficie(t) {
    const [x, z] = this.centro(t);
    return Math.max(this.alturaEn(x, z), 0.02);
  }

  crearTerreno() {
    const { ancho, alto, casillas } = this.mapa;
    const pos = [], col = [];
    const c = new THREE.Color(), blanco = new THREE.Color('#f4f6f8'), roca = new THREE.Color('#7d7872');
    const rng = crearRng(mixSeed(this.semillaVista, 'color'));
    for (let t = 0; t < ancho * alto; t++) {
      const [cx, cz] = this.centro(t);
      const h = this.alturas[t];
      const base = new THREE.Color(COLOR[casillas[t]]);
      base.offsetHSL(rng.real(-0.01, 0.01), rng.real(-0.04, 0.04), rng.real(-0.035, 0.035));
      for (let k = 0; k < 6; k++) {
        const k2 = (k + 1) % 6;
        const [ax, az] = esquina(cx, cz, k);
        const [bx, bz] = esquina(cx, cz, k2);
        const ha = this.alturaEsquina(t, k), hb = this.alturaEsquina(t, k2);
        // Orden (centro, b, a) para que la cara mire hacia arriba.
        pos.push(cx, h, cz, bx, hb, bz, ax, ha, az);
        c.copy(base);
        const media = (h + ha + hb) / 3;
        if (casillas[t] === 'montana') c.lerp(media > 1.05 ? blanco : roca, media > 1.05 ? 0.85 : 0.3);
        // Las caras más hundidas (bajo el agua) se oscurecen un poco con la profundidad.
        if (media < 0) c.multiplyScalar(THREE.MathUtils.clamp(1 + media * 0.45, 0.55, 1));
        for (let v = 0; v < 3; v++) col.push(c.r, c.g, c.b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
    this.terreno = new THREE.Mesh(geo, mat);
    this.terreno.receiveShadow = true;
    this.terreno.name = 'terreno';
    this.grupo.add(this.terreno);

    // Mar lejano: un plano opaco con el color del agua sobre fondo profundo, hasta el horizonte.
    const fondo = new THREE.Mesh(
      new THREE.PlaneGeometry(800, 800),
      new THREE.MeshStandardMaterial({ color: '#2477a4', roughness: 0.6 }),
    );
    fondo.rotation.x = -Math.PI / 2;
    fondo.position.set(ancho * 0.87, -1.0, alto * 0.75);
    this.grupo.add(fondo);
  }

  crearAgua() {
    const { ancho, alto } = this.mapa;
    const w = ancho * 1.75 + 60, h = alto * 1.5 + 60;
    const seg = Math.round(w / 1.1), segH = Math.round(h / 1.1);
    const geo = new THREE.PlaneGeometry(w, h, seg, segH);
    geo.rotateX(-Math.PI / 2);
    geo.translate(ancho * 0.87, 0, alto * 0.75);
    // Romper la cuadrícula para que parezca low-poly orgánico.
    const p = geo.attributes.position;
    const rng = crearRng(mixSeed(this.semillaVista, 'agua'));
    for (let i = 0; i < p.count; i++) {
      p.setX(i, p.getX(i) + rng.real(-0.3, 0.3));
      p.setZ(i, p.getZ(i) + rng.real(-0.3, 0.3));
    }
    this.aguaBase = Float32Array.from(p.array);
    const mat = new THREE.MeshStandardMaterial({
      color: '#2b93c9', transparent: true, opacity: 0.72, roughness: 0.25, metalness: 0.05, flatShading: true,
    });
    this.agua = new THREE.Mesh(geo, mat);
    this.agua.name = 'agua';
    this.agua.receiveShadow = true;
    this.grupo.add(this.agua);
  }

  crearRejilla() {
    // Dos rejillas: más marcada en tierra y la costa, y muy suave en el mar abierto.
    const { ancho, alto } = this.mapa;
    const tierra = [], mar = [];
    const vistas = new Set();
    for (let t = 0; t < ancho * alto; t++) {
      const [cx, cz] = this.centro(t);
      for (let k = 0; k < 6; k++) {
        const k2 = (k + 1) % 6;
        const clave = [this.esquinas[t][k], this.esquinas[t][k2]].sort().join('|');
        if (vistas.has(clave)) continue;
        vistas.add(clave);
        const [ax, az] = esquina(cx, cz, k);
        const [bx, bz] = esquina(cx, cz, k2);
        const ha = this.alturaEsquina(t, k), hb = this.alturaEsquina(t, k2);
        const destino = ha < -0.5 && hb < -0.5 ? mar : tierra;
        destino.push(ax, Math.max(ha, 0) + 0.03, az, bx, Math.max(hb, 0) + 0.03, bz);
      }
    }
    this.rejilla = new THREE.Group();
    for (const [pos, color, opacidad] of [[tierra, '#0b2233', 0.2], [mar, '#d8f0ff', 0.12]]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      this.rejilla.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false })));
    }
    this.grupo.add(this.rejilla);
  }

  crearDecorado() {
    const { ancho, alto, casillas, recursos, lugares } = this.mapa;
    const rng = crearRng(mixSeed(this.semillaVista, 'decorado'));
    const dens = this.ajustes.densidad ?? 1;
    const instancias = { copa: [], copaOscura: [], tronco: [], roca: [], palmera: [], hojaPalmera: [] };
    const punto = (t, radio) => {
      const [cx, cz] = this.centro(t);
      const a = rng.real(0, Math.PI * 2), r = Math.sqrt(rng.num()) * radio;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      return [x, this.alturaEn(x, z), z];
    };
    for (let t = 0; t < ancho * alto; t++) {
      const tipo = casillas[t];
      if (tipo === 'bosque' || recursos[t] === 'madera_noble') {
        const n = Math.round((3 + rng.entero(0, 2)) * dens);
        for (let i = 0; i < n; i++) {
          const [x, y, z] = punto(t, 0.62);
          const s = rng.real(0.75, 1.25);
          (rng.prob(0.5) ? instancias.copa : instancias.copaOscura).push({ x, y: y + 0.18 * s, z, s, r: rng.real(0, 6) });
          instancias.tronco.push({ x, y: y + 0.05 * s, z, s, r: 0 });
        }
      } else if (tipo === 'llanura' && rng.prob(0.22 * dens)) {
        const [x, y, z] = punto(t, 0.6);
        const s = rng.real(0.6, 0.9);
        instancias.copa.push({ x, y: y + 0.18 * s, z, s, r: 0 });
        instancias.tronco.push({ x, y: y + 0.05 * s, z, s, r: 0 });
      } else if (tipo === 'playa' && rng.prob(0.35 * dens)) {
        const [x, y, z] = punto(t, 0.4);
        const s = rng.real(0.8, 1.1);
        instancias.palmera.push({ x, y: y + 0.2 * s, z, s, r: rng.real(0, 6) });
        instancias.hojaPalmera.push({ x, y: y + 0.42 * s, z, s, r: rng.real(0, 6) });
      }
      if (tipo === 'colina' || tipo === 'montana') {
        const n = Math.round((tipo === 'colina' ? 2 : 3) * dens);
        for (let i = 0; i < n; i++) {
          const [x, y, z] = punto(t, 0.65);
          instancias.roca.push({ x, y: y + 0.03, z, s: rng.real(0.6, 1.3), r: rng.real(0, 6) });
        }
      }
      if (tipo === 'arrecife') {
        for (let i = 0; i < 3; i++) {
          const [x, , z] = punto(t, 0.5);
          instancias.roca.push({ x, y: 0.0, z, s: rng.real(0.8, 1.4), r: rng.real(0, 6) });
        }
      }
    }
    const geos = {
      copa: new THREE.ConeGeometry(0.17, 0.42, 6),
      copaOscura: new THREE.ConeGeometry(0.15, 0.5, 5),
      tronco: new THREE.CylinderGeometry(0.035, 0.045, 0.14, 5),
      roca: new THREE.DodecahedronGeometry(0.09, 0),
      palmera: new THREE.CylinderGeometry(0.025, 0.04, 0.42, 5),
      hojaPalmera: new THREE.ConeGeometry(0.22, 0.09, 6),
    };
    const mats = {
      copa: '#3f8f3a', copaOscura: '#2f6f35', tronco: '#7a5534', roca: '#9c958c', palmera: '#9b7346', hojaPalmera: '#4fae3e',
    };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    for (const [nombre, lista] of Object.entries(instancias)) {
      if (!lista.length) continue;
      const mesh = new THREE.InstancedMesh(geos[nombre], new THREE.MeshStandardMaterial({ color: mats[nombre], flatShading: true, roughness: 0.9 }), lista.length);
      lista.forEach((d, i) => {
        e.set(nombre === 'roca' ? d.r : 0, d.r, 0);
        q.setFromEuler(e);
        m4.compose(v.set(d.x, d.y, d.z), q, s.set(d.s, d.s, d.s));
        mesh.setMatrixAt(i, m4);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.grupo.add(mesh);
    }

    // Marcadores de recursos especiales.
    this.marcadores = [];
    for (const [k, tipo] of Object.entries(recursos)) {
      const t = Number(k);
      const g = marcadorRecurso(tipo);
      const [cx, cz] = this.centro(t);
      g.position.set(cx + 0.38, Math.max(this.alturaEn(cx + 0.38, cz - 0.2), 0) + 0.05, cz - 0.2);
      g.userData.base = g.position.y;
      g.userData.fase = rng.real(0, 6);
      this.marcadores.push(g);
      this.grupo.add(g);
    }
    // Ruinas y pecios.
    for (const l of Object.values(lugares)) {
      const g = l.tipo === 'ruina' ? modeloRuina() : modeloPecio();
      const [cx, cz] = this.centro(l.casilla);
      g.position.set(cx, l.tipo === 'ruina' ? this.alturaEn(cx, cz) : 0, cz);
      g.rotation.y = rng.real(0, 6);
      g.userData.lugar = l.id;
      this.grupo.add(g);
    }
  }

  /** Animación del agua y de los marcadores. */
  animar(tiempo) {
    const p = this.agua.geometry.attributes.position;
    const base = this.aguaBase;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      p.array[i * 3 + 1] = Math.sin(x * 0.9 + tiempo * 1.3) * 0.04 + Math.cos(z * 1.1 + tiempo * 0.9) * 0.04;
    }
    p.needsUpdate = true;
    for (const g of this.marcadores) g.position.y = g.userData.base + Math.sin(tiempo * 2 + g.userData.fase) * 0.04;
  }
}

function malla(geo, color, opciones = {}) {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7, ...opciones }));
  m.castShadow = true;
  return m;
}

/** Pequeño icono 3D para cada recurso especial. */
function marcadorRecurso(tipo) {
  const g = new THREE.Group();
  if (tipo === 'peces') {
    const cuerpo = malla(new THREE.ConeGeometry(0.07, 0.2, 4), '#ff8a3d');
    cuerpo.rotation.z = Math.PI / 2;
    const cola = malla(new THREE.ConeGeometry(0.05, 0.08, 3), '#ff6a1d');
    cola.rotation.z = -Math.PI / 2;
    cola.position.x = -0.13;
    g.add(cuerpo, cola);
    g.rotation.y = 0.6;
  } else if (tipo === 'frutales') {
    g.add(malla(new THREE.IcosahedronGeometry(0.11, 0), '#3f9a3a'));
    for (let i = 0; i < 3; i++) {
      const f = malla(new THREE.SphereGeometry(0.035, 6, 4), '#e2382f');
      f.position.set(Math.cos(i * 2.1) * 0.09, 0.03, Math.sin(i * 2.1) * 0.09);
      g.add(f);
    }
  } else if (tipo === 'cantera') {
    for (let i = 0; i < 3; i++) {
      const b = malla(new THREE.BoxGeometry(0.1, 0.07, 0.08), '#d8d4cc');
      b.position.set(i * 0.06 - 0.06, i === 1 ? 0.07 : 0, 0);
      g.add(b);
    }
  } else if (tipo === 'filon') {
    const o = malla(new THREE.OctahedronGeometry(0.1, 0), '#ffd23f', { metalness: 0.6, roughness: 0.3, emissive: '#5a4300' });
    o.position.y = 0.08;
    g.add(o);
  } else if (tipo === 'madera_noble') {
    const tronco = malla(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6), '#8a3b22');
    tronco.rotation.z = Math.PI / 2;
    const tronco2 = tronco.clone();
    tronco2.position.set(0, 0.08, 0.02);
    g.add(tronco, tronco2);
  }
  g.userData.recurso = tipo;
  return g;
}

function modeloRuina() {
  const g = new THREE.Group();
  const piedra = '#c9c2b4';
  for (let i = 0; i < 4; i++) {
    const alto = [0.32, 0.18, 0.26, 0.1][i];
    const col = malla(new THREE.CylinderGeometry(0.045, 0.05, alto, 6), piedra);
    const a = (i / 4) * Math.PI * 2;
    col.position.set(Math.cos(a) * 0.22, alto / 2, Math.sin(a) * 0.22);
    g.add(col);
  }
  const losa = malla(new THREE.BoxGeometry(0.4, 0.04, 0.1), piedra);
  losa.position.set(0.05, 0.34, 0.11);
  losa.rotation.z = 0.15;
  g.add(losa);
  return g;
}

function modeloPecio() {
  const g = new THREE.Group();
  const casco = malla(new THREE.BoxGeometry(0.5, 0.14, 0.2), '#6b4a2b');
  casco.rotation.z = 0.35;
  casco.position.y = 0.02;
  const mastil = malla(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 5), '#5a3d22');
  mastil.position.set(0.05, 0.12, 0);
  mastil.rotation.z = 0.9;
  g.add(casco, mastil);
  return g;
}
