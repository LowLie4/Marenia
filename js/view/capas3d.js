// Capas 3D sobre el mapa: niebla de guerra, rutas, etiquetas y efectos de la repetición del turno.
import * as THREE from 'three';
import { TAM } from './mapa3d.js';

/** Textura con un texto (se guarda en caché por texto y color). */
const cacheEtiquetas = new Map();
function texturaTexto(texto, color = '#ffffff', fondo = 'rgba(20,32,48,0.85)') {
  const clave = `${texto}|${color}|${fondo}`;
  if (cacheEtiquetas.has(clave)) return cacheEtiquetas.get(clave);
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const fuente = 'bold 44px system-ui, sans-serif';
  ctx.font = fuente;
  const w = Math.ceil(ctx.measureText(texto).width) + 28;
  c.width = Math.max(64, w);
  c.height = 64;
  ctx.font = fuente;
  if (fondo) {
    ctx.fillStyle = fondo;
    const r = 28;
    ctx.beginPath();
    ctx.roundRect(2, 4, c.width - 4, 56, r);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!fondo) { ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(texto, c.width / 2, 34); }
  ctx.fillText(texto, c.width / 2, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const datos = { tex, aspecto: c.width / c.height };
  cacheEtiquetas.set(clave, datos);
  return datos;
}

/** Etiqueta que siempre mira a la cámara. */
export function etiqueta(texto, { color, fondo, alto = 0.32 } = {}) {
  const { tex, aspecto } = texturaTexto(texto, color, fondo);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  s.scale.set(alto * aspecto, alto, 1);
  s.renderOrder = 10;
  return s;
}

/**
 * Niebla de guerra: nubes sobre lo que nunca se ha visto y sombra sobre lo explorado que no se ve ahora.
 */
export class Niebla {
  constructor(mapa3d) {
    this.mapa3d = mapa3d;
    const n = mapa3d.mapa.ancho * mapa3d.mapa.alto;
    this.n = n;
    // Nubes: prismas hexagonales con la parte de arriba algo irregular.
    const geoNube = new THREE.CylinderGeometry(TAM * 1.01, TAM * 1.01, 1, 6);
    geoNube.translate(0, -0.5, 0); // origen arriba: la escala en Y alarga hacia abajo
    const matNube = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1 });
    this.nubes = new THREE.InstancedMesh(geoNube, matNube, n);
    this.nubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.nubes.receiveShadow = true;
    // Sombra: hexágono plano translúcido.
    const geoSombra = new THREE.CircleGeometry(TAM * 1.0, 6);
    geoSombra.rotateX(-Math.PI / 2);
    geoSombra.rotateY(Math.PI / 6);
    const matSombra = new THREE.MeshBasicMaterial({ color: '#0b1622', transparent: true, opacity: 0.4, depthWrite: false });
    this.sombra = new THREE.InstancedMesh(geoSombra, matSombra, n);
    this.sombra.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sombra.renderOrder = 2;
    this.grupo = new THREE.Group();
    this.grupo.add(this.nubes, this.sombra);
    // Alturas de apoyo de la sombra (la esquina más alta de cada casilla).
    this.alturaSombra = new Float32Array(n);
    for (let t = 0; t < n; t++) {
      let h = Math.max(mapa3d.alturas[t], 0.04);
      for (let k = 0; k < 6; k++) h = Math.max(h, mapa3d.alturaEsquina(t, k));
      this.alturaSombra[t] = h + 0.03;
    }
    const color = new THREE.Color();
    for (let t = 0; t < n; t++) {
      // Un poco de variación para que parezcan nubes y no losas.
      const v = 0.86 + ((t * 2654435761) >>> 0) % 1000 / 1000 * 0.1;
      color.setRGB(v * 0.93, v * 0.96, v);
      this.nubes.setColorAt(t, color);
    }
    this.cero = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  /**
   * @param {(t:number)=>boolean} explorada
   * @param {Set<number>} visibles
   */
  actualizar(explorada, visibles) {
    const m = new THREE.Matrix4();
    for (let t = 0; t < this.n; t++) {
      const [x, z] = this.mapa3d.centro(t);
      if (!explorada(t)) {
        const alto = 1.8 + (((t * 40503) >>> 0) % 7) * 0.03;
        m.makeScale(1, alto + 1.2, 1).setPosition(x, alto, z);
        this.nubes.setMatrixAt(t, m);
        this.sombra.setMatrixAt(t, this.cero);
      } else {
        this.nubes.setMatrixAt(t, this.cero);
        if (visibles.has(t)) this.sombra.setMatrixAt(t, this.cero);
        else this.sombra.setMatrixAt(t, m.makeTranslation(x, this.alturaSombra[t], z));
      }
    }
    this.nubes.instanceMatrix.needsUpdate = true;
    this.sombra.instanceMatrix.needsUpdate = true;
  }

  destruir() {
    this.nubes.geometry.dispose();
    this.sombra.geometry.dispose();
  }
}

/** Rutas planificadas: línea por el centro de las casillas con el número de turno al final de cada tramo. */
export class Rutas {
  constructor(mapa3d) {
    this.mapa3d = mapa3d;
    this.grupo = new THREE.Group();
  }

  limpiar() {
    for (const h of [...this.grupo.children]) {
      h.geometry?.dispose();
      if (h.material && !h.isSprite) h.material.dispose();
      if (h.isSprite) h.material.dispose();
    }
    this.grupo.clear();
  }

  /**
   * Añade una ruta.
   * @param {number} desde casilla de salida
   * @param {Array<{t:number, turno:number}>} pasos
   * @param {{color?:string, opacidad?:number, etiquetas?:boolean, ataque?:boolean}} op
   */
  añadir(desde, pasos, { color = '#ffffff', opacidad = 0.9, etiquetas = true, ataque = false } = {}) {
    if (!pasos.length) return;
    const alto = (t) => this.mapa3d.alturaSuperficie(t) + 0.12;
    const puntos = [desde, ...pasos.map((p) => p.t)].map((t) => {
      const [x, z] = this.mapa3d.centro(t);
      return new THREE.Vector3(x, alto(t), z);
    });
    const geo = new THREE.BufferGeometry().setFromPoints(puntos);
    const linea = new THREE.Line(geo, new THREE.LineDashedMaterial({ color, transparent: true, opacity: opacidad, dashSize: 0.18, gapSize: 0.1, depthTest: false }));
    linea.computeLineDistances();
    linea.renderOrder = 6;
    this.grupo.add(linea);
    // Punto final.
    const fin = puntos[puntos.length - 1];
    const marca = new THREE.Mesh(new THREE.SphereGeometry(ataque ? 0.12 : 0.08, 10, 8), new THREE.MeshBasicMaterial({ color: ataque ? '#ff5a4a' : color, transparent: true, opacity: opacidad, depthTest: false }));
    marca.position.copy(fin);
    marca.renderOrder = 7;
    this.grupo.add(marca);
    if (!etiquetas) return;
    // Número de turno donde acaba cada turno de marcha.
    pasos.forEach((p, i) => {
      const sig = pasos[i + 1];
      if (sig && sig.turno === p.turno) return;
      const e = etiqueta(String(p.turno), { color: ataque && !sig ? '#ffb0a8' : '#ffffff', alto: 0.34 });
      e.position.copy(puntos[i + 1]).add(new THREE.Vector3(0, 0.28, 0));
      this.grupo.add(e);
    });
  }
}

/** Efectos de la repetición del turno (números flotantes, destellos, proyectiles). */
export class Efectos {
  constructor(escena) {
    this.escena = escena;
    this.grupo = new THREE.Group();
    this.vivos = [];
  }

  /** Número o texto que sube y se desvanece. */
  texto(pos, texto, color = '#ff6b5a', ms = 1100) {
    const e = etiqueta(texto, { color, fondo: null, alto: 0.38 });
    e.position.copy(pos);
    this.grupo.add(e);
    this.vivos.push({ obj: e, t: 0, ms, tipo: 'texto', y0: pos.y });
  }

  /** Anillo que se expande en una casilla. */
  destello(pos, color = '#ffd84a', ms = 900) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 6), new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos).add(new THREE.Vector3(0, 0.08, 0));
    m.renderOrder = 8;
    this.grupo.add(m);
    this.vivos.push({ obj: m, t: 0, ms, tipo: 'destello' });
  }

  /** Proyectil en arco de a a b. */
  proyectil(a, b, ms = 450) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#2a2a2a' }));
    this.grupo.add(m);
    this.vivos.push({ obj: m, t: 0, ms, tipo: 'proyectil', a: a.clone(), b: b.clone() });
  }

  actualizar(dt) {
    for (const v of this.vivos) {
      v.t += dt * 1000;
      const f = Math.min(1, v.t / v.ms);
      if (v.tipo === 'texto') {
        v.obj.position.y = v.y0 + f * 0.8;
        v.obj.material.opacity = f < 0.6 ? 1 : 1 - (f - 0.6) / 0.4;
      } else if (v.tipo === 'destello') {
        v.obj.scale.setScalar(1 + f * 1.6);
        v.obj.material.opacity = 1 - f;
      } else if (v.tipo === 'proyectil') {
        v.obj.position.lerpVectors(v.a, v.b, f);
        v.obj.position.y += Math.sin(f * Math.PI) * 1.2;
      }
    }
    for (const v of this.vivos.filter((x) => x.t >= x.ms)) {
      this.grupo.remove(v.obj);
      v.obj.geometry?.dispose();
      v.obj.material.dispose();
    }
    this.vivos = this.vivos.filter((x) => x.t < x.ms);
  }
}
