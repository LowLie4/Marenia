// Claves de localStorage. ¡NO renombrar nunca! Solo se añaden claves nuevas.
export const CLAVES = {
  ajustes: 'marenia.ajustes',         // ajustes de calidad, sonido, etc.
  clave: 'marenia.clave',             // clave de jugador (identidad para reconectar)
  nombre: 'marenia.nombre',           // último nombre usado
  autoguardado: 'marenia.autoguardado', // última partida del anfitrión
  tutorial: 'marenia.tutorial',       // si ya se vio el tutorial
  nuevaPartida: 'marenia.nuevaPartida', // últimas opciones de la pantalla de nueva partida
};

export function leer(clave, porDefecto = null) {
  try {
    const v = localStorage.getItem(clave);
    return v === null ? porDefecto : JSON.parse(v);
  } catch {
    return porDefecto;
  }
}

export function escribir(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
    return true;
  } catch {
    return false; // almacenamiento lleno o bloqueado: el juego sigue igual
  }
}
