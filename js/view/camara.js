// Cámara de estrategia: arrastrar con botón derecho/central, rueda para zoom,
// WASD/flechas para moverse, Q/E para girar y doble clic para centrar.
import * as THREE from 'three';

export class ControlCamara {
  constructor(camara, elemento, limites) {
    this.camara = camara;
    this.el = elemento;
    this.limites = limites; // { minX, maxX, minZ, maxZ }
    this.objetivo = new THREE.Vector3((limites.minX + limites.maxX) / 2, 0, (limites.minZ + limites.maxZ) / 2);
    this.destino = null; // centrado suave
    this.distancia = 22;
    this.giro = 0; // radianes alrededor del eje Y
    this.teclas = new Set();
    this.arrastre = null;
    this.activa = true;
    this.velocidad = 1; // multiplicador elegido en los ajustes
    this.giroDestino = null;

    this._alPulsar = (e) => {
      if (e.button === 1 || e.button === 2) {
        this.arrastre = { x: e.clientX, y: e.clientY, movido: 0, boton: e.button };
        e.preventDefault();
      }
    };
    this._alMover = (e) => {
      if (!this.arrastre) return;
      const dx = e.clientX - this.arrastre.x, dy = e.clientY - this.arrastre.y;
      this.arrastre.x = e.clientX;
      this.arrastre.y = e.clientY;
      this.arrastre.movido += Math.abs(dx) + Math.abs(dy);
      const escala = (this.distancia / this.el.clientHeight) * 1.6;
      this.desplazar(-dx * escala, -dy * escala);
    };
    this._alSoltar = () => {
      // Guardamos cuánto se arrastró para que el clic derecho no dé una orden tras arrastrar.
      if (this.arrastre) this.ultimoArrastre = this.arrastre.movido;
      this.arrastre = null;
    };
    this._alRueda = (e) => {
      e.preventDefault();
      const f = Math.exp(Math.sign(e.deltaY) * 0.12);
      this.distancia = THREE.MathUtils.clamp(this.distancia * f, 6, 70);
      this.zoomDestino = null;
    };
    this._tecla = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') this.teclas.add(k);
      else this.teclas.delete(k);
    };
    this._perderFoco = () => this.teclas.clear();
    this._menu = (e) => e.preventDefault();

    elemento.addEventListener('pointerdown', this._alPulsar);
    window.addEventListener('pointermove', this._alMover);
    window.addEventListener('pointerup', this._alSoltar);
    elemento.addEventListener('wheel', this._alRueda, { passive: false });
    elemento.addEventListener('contextmenu', this._menu);
    window.addEventListener('keydown', this._tecla);
    window.addEventListener('keyup', this._tecla);
    window.addEventListener('blur', this._perderFoco);
  }

  /** Mueve el objetivo en ejes de pantalla (derecha, abajo), teniendo en cuenta el giro. */
  desplazar(derecha, abajo) {
    const c = Math.cos(this.giro), s = Math.sin(this.giro);
    this.objetivo.x += derecha * c + abajo * s;
    this.objetivo.z += -derecha * s + abajo * c;
    this.destino = null;
    this.limitar();
  }

  limitar() {
    const l = this.limites;
    this.objetivo.x = THREE.MathUtils.clamp(this.objetivo.x, l.minX, l.maxX);
    this.objetivo.z = THREE.MathUtils.clamp(this.objetivo.z, l.minZ, l.maxZ);
  }

  /** Zoom suave por un factor (>1 aleja). */
  zoom(factor) {
    this.zoomDestino = THREE.MathUtils.clamp((this.zoomDestino || this.distancia) * factor, 6, 70);
  }

  /** Vuelve a dejar el norte arriba por el camino más corto. */
  norte() {
    const vueltas = Math.round(this.giro / (Math.PI * 2));
    this.giroDestino = vueltas * Math.PI * 2;
  }

  centrarEn(x, z) {
    this.destino = new THREE.Vector3(x, 0, z);
  }

  actualizar(dt) {
    if (this.activa) {
      const vel = this.distancia * 1.1 * dt * this.velocidad;
      const t = this.teclas;
      let dx = 0, dz = 0;
      if (t.has('a') || t.has('arrowleft')) dx -= vel;
      if (t.has('d') || t.has('arrowright')) dx += vel;
      if (t.has('w') || t.has('arrowup')) dz -= vel;
      if (t.has('s') || t.has('arrowdown')) dz += vel;
      if (dx || dz) this.desplazar(dx, dz);
      if (t.has('q')) { this.giro += 1.6 * dt * this.velocidad; this.giroDestino = null; }
      if (t.has('e')) { this.giro -= 1.6 * dt * this.velocidad; this.giroDestino = null; }
    }
    if (this.giroDestino !== null) {
      this.giro += (this.giroDestino - this.giro) * Math.min(1, dt * 8);
      if (Math.abs(this.giroDestino - this.giro) < 0.002) { this.giro = this.giroDestino; this.giroDestino = null; }
    }
    if (this.zoomDestino) {
      this.distancia += (this.zoomDestino - this.distancia) * Math.min(1, dt * 10);
      if (Math.abs(this.zoomDestino - this.distancia) < 0.01) this.zoomDestino = null;
    }
    if (this.destino) {
      this.objetivo.lerp(this.destino, Math.min(1, dt * 8));
      if (this.objetivo.distanceTo(this.destino) < 0.01) this.destino = null;
      this.limitar();
    }
    // La inclinación depende del zoom: de cerca se ve más de lado; de lejos, más desde arriba.
    const inclinacion = THREE.MathUtils.lerp(0.75, 1.15, (this.distancia - 6) / 64);
    const horiz = Math.cos(inclinacion) * this.distancia;
    const cam = this.camara;
    cam.position.set(
      this.objetivo.x + Math.sin(this.giro) * horiz,
      this.objetivo.y + Math.sin(inclinacion) * this.distancia,
      this.objetivo.z + Math.cos(this.giro) * horiz,
    );
    cam.lookAt(this.objetivo);
  }

  destruir() {
    this.el.removeEventListener('pointerdown', this._alPulsar);
    window.removeEventListener('pointermove', this._alMover);
    window.removeEventListener('pointerup', this._alSoltar);
    this.el.removeEventListener('wheel', this._alRueda);
    this.el.removeEventListener('contextmenu', this._menu);
    window.removeEventListener('keydown', this._tecla);
    window.removeEventListener('keyup', this._tecla);
    window.removeEventListener('blur', this._perderFoco);
  }
}
