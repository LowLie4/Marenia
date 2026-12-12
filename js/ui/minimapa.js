// Minimapa en 2D: casillas, ciudades, unidades y la zona que mira la cámara.
import { colFila } from '../rules/hex.js';
import { COLORES } from '../rules/data.js';

export const COLOR_CASILLA = {
  profunda: '#1f5683', costera: '#3f9cc2', arrecife: '#d9826f', playa: '#ecd894',
  llanura: '#86c25a', bosque: '#4f9440', colina: '#b0a466', montana: '#9a958f',
};

const COLOR = COLOR_CASILLA;

/** Pinta el mapa en un lienzo 2D con celdas de `celda` píxeles (para minimapa y vistas previas). */
export function pintarMapa(lienzo, mapa, celda) {
  const { ancho, alto, casillas } = mapa;
  lienzo.width = Math.ceil((ancho + 0.5) * celda);
  lienzo.height = alto * celda;
  const c = lienzo.getContext('2d');
  c.fillStyle = COLOR.profunda;
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  for (let t = 0; t < ancho * alto; t++) {
    const [col, fila] = colFila(t, ancho);
    c.fillStyle = COLOR[casillas[t]];
    c.fillRect((col + (fila & 1) * 0.5) * celda, fila * celda, celda + 0.5, celda + 0.5);
  }
  return c;
}

/** Centro en píxeles de una casilla en un lienzo pintado con pintarMapa. */
export function centroPixel(t, ancho, celda) {
  const [col, fila] = colFila(t, ancho);
  return [(col + (fila & 1) * 0.5 + 0.5) * celda, (fila + 0.5) * celda];
}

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
      if (e.type === 'pointerdown' && e.button !== 0) return;
      if (e.type === 'pointermove' && e.buttons !== 1) return;
      const r = lienzo.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * lienzo.width;
      const y = ((e.clientY - r.top) / r.height) * lienzo.height;
      const fila = Math.max(0, Math.min(alto - 1, Math.floor(y / this.celda)));
      const col = Math.max(0, Math.min(ancho - 1, Math.floor(x / this.celda - (fila & 1) * 0.5)));
      this.alPulsar?.(fila * ancho + col);
    };
    lienzo.addEventListener('pointerdown', pulsar);
    lienzo.addEventListener('pointermove', pulsar);
    this.pulsar = pulsar;
    this.dibujarFondo();
  }

  destruir() {
    this.lienzo.removeEventListener('pointerdown', this.pulsar);
    this.lienzo.removeEventListener('pointermove', this.pulsar);
  }

  dibujarFondo() {
    const fondo = document.createElement('canvas');
    pintarMapa(fondo, this.estado.mapa, this.celda);
    this.fondo = fondo;
  }

  colorDe(id) {
    const j = this.estado.jugadores.find((x) => x.id === id);
    return (COLORES.find((c) => c.id === j?.color) || COLORES[0]).hex;
  }

  /** Redibuja; `vista` = casilla central de la cámara. */
  dibujar(estado, vista, explorada = null) {
    this.estado = estado;
    const { ancho } = estado.mapa;
    const c = this.ctx, s = this.celda;
    c.drawImage(this.fondo, 0, 0);
    const pos = (t) => centroPixel(t, ancho, s);
    if (explorada) {
      // Niebla: lo no explorado se tapa.
      c.fillStyle = '#c3cfd8';
      const n = estado.mapa.casillas.length;
      for (let t = 0; t < n; t++) {
        if (explorada(t)) continue;
        const [x, y] = pos(t);
        c.fillRect(Math.floor(x - s / 2), Math.floor(y - s / 2), s + 1, s + 1);
      }
    }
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
