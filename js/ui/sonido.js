// Sonidos sintetizados con WebAudio (sin archivos). Se activan tras la primera interacción del usuario.
import { CLAVES, leer } from '../storage.js';

let ctx = null;

function contexto() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Nota simple con envolvente. */
function nota(c, { frec, dur = 0.12, tipo = 'sine', vol = 0.15, cuando = 0, desliza = 0 }) {
  const t0 = c.currentTime + cuando;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(frec, t0);
  if (desliza) o.frequency.exponentialRampToValueAtTime(Math.max(30, frec + desliza), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

/** Golpe de ruido (combates). */
function ruido(c, { dur = 0.18, vol = 0.2, cuando = 0, filtro = 900 }) {
  const t0 = c.currentTime + cuando;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  // Ruido pseudoaleatorio fijo (no afecta a la lógica del juego).
  let x = 12345;
  for (let i = 0; i < d.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; d[i] = (x / 0x3fffffff - 1) * (1 - i / d.length); }
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filtro;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(c.destination);
  s.start(t0);
}

const SONIDOS = {
  orden: (c) => nota(c, { frec: 660, dur: 0.07, tipo: 'triangle', vol: 0.08 }),
  error: (c) => nota(c, { frec: 220, dur: 0.16, tipo: 'square', vol: 0.05, desliza: -60 }),
  turno: (c) => { nota(c, { frec: 392, dur: 0.18, tipo: 'triangle', vol: 0.1 }); nota(c, { frec: 523, dur: 0.25, tipo: 'triangle', vol: 0.1, cuando: 0.12 }); },
  disparo: (c) => nota(c, { frec: 900, dur: 0.12, tipo: 'sawtooth', vol: 0.04, desliza: -500 }),
  combate: (c) => { ruido(c, { dur: 0.2, vol: 0.25 }); nota(c, { frec: 140, dur: 0.15, tipo: 'square', vol: 0.05, desliza: -50 }); },
  conquista: (c) => [262, 330, 392].forEach((f, i) => nota(c, { frec: f, dur: 0.3, tipo: 'sawtooth', vol: 0.05, cuando: i * 0.1 })),
  funda: (c) => [523, 659, 784].forEach((f, i) => nota(c, { frec: f, dur: 0.22, tipo: 'sine', vol: 0.1, cuando: i * 0.08 })),
  victoria: (c) => [523, 659, 784, 1047].forEach((f, i) => nota(c, { frec: f, dur: 0.4, tipo: 'triangle', vol: 0.12, cuando: i * 0.15 })),
  derrota: (c) => [392, 330, 262, 196].forEach((f, i) => nota(c, { frec: f, dur: 0.45, tipo: 'sine', vol: 0.1, cuando: i * 0.18 })),
};

export function sonar(nombre) {
  try {
    const aj = leer(CLAVES.ajustes, {});
    if (aj.sonido === false) return;
    const c = contexto();
    if (!c) return;
    const vol = typeof aj.volumen === 'number' ? aj.volumen : 1;
    if (vol <= 0) return;
    SONIDOS[nombre]?.(c);
  } catch {
    // El sonido nunca debe romper el juego.
  }
}
