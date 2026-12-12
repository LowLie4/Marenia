// Minimapa en 2D: casillas, ciudades, unidades y la zona que mira la cámara.
import { colFila } from '../rules/hex.js';
import { COLORES } from '../rules/data.js';

const COLOR = {
  profunda: '#1f5683', costera: '#3f9cc2', arrecife: '#d9826f', playa: '#ecd894',
  llanura: '#86c25a', bosque: '#4f9440', colina: '#b0a466', montana: '#9a958f',
};

export class Minimapa {
  constructor(lienzo, estado, alPulsar) {
    this.lienzo = lienzo;
    this.ctx = lienzo.getContext('2d');
    this.estado = estado;
    this.alPulsar = alPulsar;
    const { ancho, alto } = estado.mapa;
    this.celda = Math.floor(Math.min(220 / (ancho + 0.5), 160 / alto));
    lienzo.width = Math.ceil((ancho + 0.5) * this.celda);
    lienzo.height = alto * this.celda;
    const pulsar = (e) => {
      if (e.buttons !== 1 && e.type !== 'pointerdown') return;
      const r = lienzo.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * lienzo.width;
      const y = ((e.clientY - r.top) / r.height) * lienzo.height;
      const fila = Math.max(0, Math.min(alto - 1, Math.floor(y / this.celda)));
      const col = Math.max(0, Math.min(ancho - 1, Math.floor(x / this.celda - (fila & 1) * 0.5)));
      this.alPulsar?.(fila * ancho + col);
    };
    lienzo.addEventListener('pointerdown', pulsar);
    lienzo.addEventListener('pointermove', pulsar);
    this.dibujarFondo();
  }

  dibujarFondo() {
    const { ancho, alto, casillas } = this.estado.mapa;
    const fondo = document.createElement('canvas');
    fondo.width = this.lienzo.width;
    fondo.height = this.lienzo.height;
    const c = fondo.getContext('2d');
    c.fillStyle = COLOR.profunda;
    c.fillRect(0, 0, fondo.width, fondo.height);
    for (let t = 0; t < ancho * alto; t++) {
      const [col, fila] = colFila(t, ancho);
      c.fillStyle = COLOR[casillas[t]];
      c.fillRect((col + (fila & 1) * 0.5) * this.celda, fila * this.celda, this.celda + 0.5, this.celda + 0.5);
    }
    this.fondo = fondo;
  }

  colorDe(id) {
    const j = this.estado.jugadores.find((x) => x.id === id);
    return (COLORES.find((c) => c.id === j?.color) || COLORES[0]).hex;
  }

  /** Redibuja; `vista` = casilla central de la cámara. */
  dibujar(estado, vista) {
    this.estado = estado;
    const { ancho } = estado.mapa;
    const c = this.ctx, s = this.celda;
    c.drawImage(this.fondo, 0, 0);
    const pos = (t) => {
      const [col, fila] = colFila(t, ancho);
      return [(col + (fila & 1) * 0.5 + 0.5) * s, (fila + 0.5) * s];
    };
    for (const ci of Object.values(estado.ciudades)) {
      const [x, y] = pos(ci.casilla);
      c.fillStyle = this.colorDe(ci.dueno);
      c.fillRect(x - s, y - s, s * 2, s * 2);
      c.strokeStyle = '#fff';
      c.strokeRect(x - s, y - s, s * 2, s * 2);
    }
    for (const u of Object.values(estado.unidades)) {
      const [x, y] = pos(u.casilla);
      c.fillStyle = this.colorDe(u.dueno);
      c.beginPath();
      c.arc(x, y, Math.max(1.5, s * 0.55), 0, Math.PI * 2);
      c.fill();
    }
    if (vista >= 0) {
      const [x, y] = pos(vista);
      c.strokeStyle = 'rgba(255,255,255,0.9)';
      c.lineWidth = 1.5;
      c.strokeRect(x - s * 7, y - s * 4.5, s * 14, s * 9);
    }
  }
}
