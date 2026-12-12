// Escena 3D: renderer, luces, mapa, figuras, selección con el ratón y bucle de dibujo.
import * as THREE from 'three';
import { Mapa3D, TAM } from './mapa3d.js';
import { ControlCamara } from './camara.js';
import { figuraUnidad, figuraCiudad } from './figuras.js';
import { COLORES } from '../rules/data.js';
import { Niebla, Rutas, Efectos } from './capas3d.js';

export class Escena {
  /**
   * @param {HTMLElement} contenedor
   * @param {object} estado  estado de la partida (solo se lee)
   * @param {{sombras:boolean, densidad:number}} ajustes
   * @param {{alPasar?:Function, alSeleccionar?:Function, alOrdenar?:Function}} eventos
   */
  constructor(contenedor, estado, ajustes, eventos = {}) {
    this.contenedor = contenedor;
    this.estado = estado;
    this.ajustes = ajustes;
    this.eventos = eventos;
    this.reloj = new THREE.Clock();
    this.figuras = new Map();
    this.casillaHover = -1;
    this.casillaSel = -1;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, ajustes.calidad === 'baja' ? 1 : 2));
    r.setSize(contenedor.clientWidth, contenedor.clientHeight);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = !!ajustes.sombras;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = 'lienzo3d';
    contenedor.appendChild(r.domElement);

    const escena = (this.escena = new THREE.Scene());
    escena.background = new THREE.Color('#9fd4ee');
    escena.fog = new THREE.Fog('#9fd4ee', 45, 110);

    this.camara = new THREE.PerspectiveCamera(42, contenedor.clientWidth / contenedor.clientHeight, 0.1, 400);

    // Luces: cielo/suelo suave y un sol con sombras.
    escena.add(new THREE.HemisphereLight('#dff3ff', '#3b5a3a', 1.1));
    const sol = (this.sol = new THREE.DirectionalLight('#fff1d6', 2.2));
    sol.castShadow = !!ajustes.sombras;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.camera.left = -22;
    sol.shadow.camera.right = 22;
    sol.shadow.camera.top = 22;
    sol.shadow.camera.bottom = -22;
    sol.shadow.camera.near = 1;
    sol.shadow.camera.far = 80;
    sol.shadow.bias = -0.0008;
    escena.add(sol, sol.target);

    this.mapa3d = new Mapa3D(estado.mapa, { densidad: ajustes.densidad ?? 1 });
    escena.add(this.mapa3d.grupo);
    this.mapa3d.rejilla.visible = ajustes.rejilla !== false;

    this.control = new ControlCamara(this.camara, r.domElement, this.mapa3d.limites);
    this.control.velocidad = ajustes.velocidadCamara ?? 1;
    // Modo vitrina: fondo animado del menú, sin ratón ni teclado.
    this.vitrina = !!ajustes.vitrina;
    if (this.vitrina) {
      this.control.activa = false;
      this.control.distancia = 30;
    }

    // Anillos de casilla: uno para el ratón y otro para la selección.
    this.anilloHover = crearAnillo('#ffffff', 0.55);
    this.anilloSel = crearAnillo('#ffd84a', 0.95);
    this.anilloGuia = crearAnillo('#4ad8ff', 0.9);
    escena.add(this.anilloHover, this.anilloSel, this.anilloGuia);

    this.grupoFiguras = new THREE.Group();
    escena.add(this.grupoFiguras);
    this.actualizarFiguras(estado);

    // Niebla de guerra (solo en partida), rutas planificadas y efectos de la repetición.
    if (ajustes.niebla) {
      this.niebla = new Niebla(this.mapa3d);
      escena.add(this.niebla.grupo);
    }
    this.rutas = new Rutas(this.mapa3d);
    this.efectos = new Efectos(this);
    escena.add(this.rutas.grupo, this.efectos.grupo);
    this.tweens = [];

    this.raycaster = new THREE.Raycaster();
    this.raton = new THREE.Vector2();
    this.ratonDentro = false;
    if (!this.vitrina) this.instalarRaton();

    this._redimensionar = () => this.redimensionar();
    window.addEventListener('resize', this._redimensionar);
    this.activa = true;
    this.bucle = this.bucle.bind(this);
    requestAnimationFrame(this.bucle);
  }

  colorDe(jugadorId) {
    const j = this.estado.jugadores.find((x) => x.id === jugadorId);
    return (COLORES.find((c) => c.id === j?.color) || COLORES[0]).hex;
  }

  /** Recrea las figuras de unidades y ciudades a partir del estado. */
  actualizarFiguras(estado) {
    this.estado = estado;
    this.grupoFiguras.clear();
    this.figuras.clear();
    const porCasilla = new Map();
    for (const c of Object.values(estado.ciudades)) {
      const f = figuraCiudad(this.colorDe(c.dueno), c.poblacion);
      const [x, z] = this.mapa3d.centro(c.casilla);
      f.position.set(x, this.mapa3d.alturaSuperficie(c.casilla), z);
      this.grupoFiguras.add(f);
    }
    for (const u of Object.values(estado.unidades)) {
      if (u.aBordo) continue;
      const lista = porCasilla.get(u.casilla) || [];
      lista.push(u);
      porCasilla.set(u.casilla, lista);
    }
    for (const [t, lista] of porCasilla) {
      const [x, z] = this.mapa3d.centro(t);
      const y = this.mapa3d.alturaSuperficie(t);
      lista.forEach((u, i) => {
        const f = figuraUnidad(u.tipo, this.colorDe(u.dueno));
        // Varias unidades en la misma casilla se reparten en corro.
        const desp = lista.length > 1 ? 0.3 : 0;
        const a = (i / lista.length) * Math.PI * 2 + 0.5;
        f.position.set(x + Math.cos(a) * desp, y, z + Math.sin(a) * desp);
        f.rotation.y = -0.6;
        f.userData.unidad = u.id;
        this.figuras.set(u.id, f);
        this.grupoFiguras.add(f);
      });
    }
  }

  /** Actualiza la niebla de guerra. */
  ponerNiebla(explorada, visibles) {
    this.niebla?.actualizar(explorada, visibles);
  }

  /** Posición 3D del centro de una casilla, a ras de superficie. */
  punto(t, alto = 0) {
    const [x, z] = this.mapa3d.centro(t);
    return new THREE.Vector3(x, this.mapa3d.alturaSuperficie(t) + alto, z);
  }

  /** Mueve suavemente un objeto hasta una posición. Devuelve una promesa. */
  deslizar(obj, hasta, ms, { salto = 0, vuelta = false } = {}) {
    return new Promise((fin) => {
      this.tweens.push({ obj, desde: obj.position.clone(), hasta: hasta.clone(), ms: Math.max(1, ms), t: 0, salto, vuelta, fin });
    });
  }

  /** Desvanece y quita una figura. */
  desvanecer(obj, ms) {
    obj.traverse((h) => { if (h.material) { h.material = h.material.clone(); h.material.transparent = true; } });
    return new Promise((fin) => this.tweens.push({ obj, ms: Math.max(1, ms), t: 0, desvanecer: true, fin }));
  }

  /** Termina al instante todas las animaciones en curso. */
  acabarAnimaciones() {
    for (const tw of this.tweens) tw.t = tw.ms;
    this.actualizarTweens(0);
  }

  actualizarTweens(dt) {
    for (const tw of this.tweens) {
      tw.t += dt * 1000;
      const f = Math.min(1, tw.t / tw.ms);
      if (tw.desvanecer) {
        tw.obj.traverse((h) => { if (h.material) h.material.opacity = 1 - f; });
        if (f >= 1) tw.obj.parent?.remove(tw.obj);
        continue;
      }
      // Ida (y vuelta en los ataques cuerpo a cuerpo), con una curva suave.
      const g = tw.vuelta ? Math.sin(f * Math.PI) * 0.45 : f * f * (3 - 2 * f);
      tw.obj.position.lerpVectors(tw.desde, tw.hasta, g);
      if (tw.salto) tw.obj.position.y += Math.sin(f * Math.PI) * tw.salto;
      if (tw.vuelta && f >= 1) tw.obj.position.copy(tw.desde);
    }
    const acabados = this.tweens.filter((tw) => tw.t >= tw.ms);
    this.tweens = this.tweens.filter((tw) => tw.t < tw.ms);
    for (const tw of acabados) tw.fin();
  }

  instalarRaton() {
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      this.raton.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this.ratonDentro = true;
      this.ratonPantalla = { x: e.clientX, y: e.clientY };
    });
    el.addEventListener('pointerleave', () => {
      this.ratonDentro = false;
      this.ponerHover(-1);
    });
    el.addEventListener('pointerdown', (e) => {
      this.pulsado = { x: e.clientX, y: e.clientY, boton: e.button };
    });
    el.addEventListener('pointerup', (e) => {
      const p = this.pulsado;
      this.pulsado = null;
      if (!p || p.boton !== e.button) return;
      if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 6) return; // fue un arrastre
      const t = this.casillaBajo(e);
      if (e.button === 0) {
        this.seleccionar(t);
        this.eventos.alSeleccionar?.(t);
      } else if (e.button === 2 && t >= 0) {
        this.eventos.alOrdenar?.(t);
      }
    });
    el.addEventListener('dblclick', (e) => {
      const t = this.casillaBajo(e);
      if (t >= 0) {
        this.centrarEn(t);
        this.eventos.alCentrar?.(t);
      }
    });
  }

  /** Casilla bajo un evento de ratón (rayo contra el terreno y el agua). */
  casillaBajo(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    return this.casillaRayo(v);
  }

  casillaRayo(v) {
    this.raycaster.setFromCamera(v, this.camara);
    const hits = this.raycaster.intersectObjects([this.mapa3d.terreno, this.mapa3d.agua], false);
    if (!hits.length) return -1;
    // El agua tapa el fondo: si el primer impacto es agua, esa es la casilla.
    const p = hits[0].point;
    return this.mapa3d.casillaEn(p.x, p.z);
  }

  ponerHover(t) {
    if (t === this.casillaHover) return;
    this.casillaHover = t;
    colocarAnillo(this.anilloHover, t, this.mapa3d);
    this.eventos.alPasar?.(t, this.ratonPantalla);
  }

  seleccionar(t) {
    this.casillaSel = t;
    colocarAnillo(this.anilloSel, t, this.mapa3d);
  }

  centrarEn(t) {
    const [x, z] = this.mapa3d.centro(t);
    this.control.centrarEn(x, z);
  }

  /** Marca una casilla con el anillo guía (tutorial). -1 la quita. */
  guiar(t) {
    colocarAnillo(this.anilloGuia, t, this.mapa3d);
  }

  /** Posición actual de la cámara (para el tutorial y para conservarla al rehacer la escena). */
  estadoCamara() {
    const c = this.control;
    return { x: c.objetivo.x, z: c.objetivo.z, distancia: c.distancia, giro: c.giro };
  }

  ponerCamara({ x, z, distancia, giro }) {
    const c = this.control;
    c.objetivo.set(x, 0, z);
    c.destino = null;
    c.distancia = distancia;
    c.giro = giro;
  }

  ponerRejilla(visible) {
    this.mapa3d.rejilla.visible = visible;
  }

  redimensionar() {
    const w = this.contenedor.clientWidth, h = this.contenedor.clientHeight;
    this.camara.aspect = w / h;
    this.camara.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  bucle() {
    if (!this.activa) return;
    requestAnimationFrame(this.bucle);
    const dt = Math.min(this.reloj.getDelta(), 0.1);
    const tiempo = this.reloj.elapsedTime;
    if (this.vitrina) this.control.giro += dt * 0.04;
    this.control.actualizar(dt);
    // El sol sigue a la cámara para que la sombra cubra lo que se ve.
    const o = this.control.objetivo;
    this.sol.position.set(o.x + 12, 22, o.z + 8);
    this.sol.target.position.copy(o);
    this.mapa3d.animar(tiempo);
    this.actualizarTweens(dt);
    this.efectos.actualizar(dt);
    if (this.ratonDentro && !this.control.arrastre) this.ponerHover(this.casillaRayo(this.raton));
    const pulso = 0.85 + Math.sin(tiempo * 4) * 0.1;
    this.anilloSel.scale.setScalar(pulso);
    this.anilloGuia.scale.setScalar(0.75 + Math.sin(tiempo * 5) * 0.2);
    this.renderer.render(this.escena, this.camara);
  }

  destruir() {
    this.activa = false;
    window.removeEventListener('resize', this._redimensionar);
    this.control.destruir();
    this.niebla?.destruir();
    this.rutas.limpiar();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function crearAnillo(color, opacidad) {
  const forma = new THREE.Shape();
  const hueco = new THREE.Path();
  for (let k = 0; k <= 6; k++) {
    const a = (Math.PI / 180) * (60 * k - 30);
    const fx = Math.cos(a), fz = Math.sin(a);
    if (k === 0) { forma.moveTo(fx * TAM * 0.98, fz * TAM * 0.98); hueco.moveTo(fx * TAM * 0.8, fz * TAM * 0.8); }
    else { forma.lineTo(fx * TAM * 0.98, fz * TAM * 0.98); hueco.lineTo(fx * TAM * 0.8, fz * TAM * 0.8); }
  }
  forma.holes.push(hueco);
  const geo = new THREE.ShapeGeometry(forma);
  geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
  m.renderOrder = 5;
  m.visible = false;
  return m;
}

function colocarAnillo(anillo, t, mapa3d) {
  if (t < 0) { anillo.visible = false; return; }
  const [x, z] = mapa3d.centro(t);
  anillo.position.set(x, mapa3d.alturaSuperficie(t) + 0.04, z);
  anillo.visible = true;
}
