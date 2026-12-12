// Aleatorio determinista con semilla. Nada de Math.random() en la lógica del juego.
// Cada uso tiene su propia corriente: crearRng(mixSeed(semilla, 'etiqueta')).

/** Hash de 32 bits (FNV-1a + mezcla final) de una cadena. */
export function hashTexto(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return mezclar32(h);
}

/** Mezcla final tipo murmur3 para repartir bien los bits. */
function mezclar32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Combina una semilla con una etiqueta para obtener una semilla nueva e independiente. */
export function mixSeed(semilla, etiqueta) {
  return mezclar32((semilla >>> 0) ^ hashTexto(String(etiqueta)));
}

/** Generador mulberry32: devuelve un objeto con utilidades. */
export function crearRng(semilla) {
  let a = semilla >>> 0;
  const siguiente = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    /** Número en [0, 1). */
    num: siguiente,
    /** Entero en [min, max] (ambos incluidos). */
    entero(min, max) {
      return min + Math.floor(siguiente() * (max - min + 1));
    },
    /** Real en [min, max). */
    real(min, max) {
      return min + siguiente() * (max - min);
    },
    /** Verdadero con probabilidad p. */
    prob(p) {
      return siguiente() < p;
    },
    /** Un elemento al azar de una lista. */
    elegir(lista) {
      return lista[Math.floor(siguiente() * lista.length)];
    },
    /** Baraja una copia de la lista (Fisher-Yates). */
    barajar(lista) {
      const copia = lista.slice();
      for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(siguiente() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
      }
      return copia;
    },
  };
  return rng;
}

/** Semilla nueva para una partida (esto sí puede usar el reloj: está fuera de la lógica). */
export function semillaNueva() {
  return hashTexto(`${Date.now()}-${performance.now()}`) || 1;
}
