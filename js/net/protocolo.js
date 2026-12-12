// Protocolo de red. ¡La lista de eventos NO se renombra ni se reordena: solo crece al final!
export const VERSION_PROTOCOLO = 1;

export const EVENTOS_RED = [
  'unirse', // cliente → anfitrión: { clave, nombre, color, version }
  'sala', // anfitrión → todos: { codigo, opciones, plazas: [{ nombre, color, conectado }], empezada }
  'rechazo', // anfitrión → cliente: { motivo }
  'vista', // anfitrión → cliente: { pid, vista, registro } (al empezar o al reconectar)
  'ordenes', // cliente → anfitrión: { turno, ordenes }
  'listo', // cliente → anfitrión: { turno, listo }
  'turno', // anfitrión → cliente: { vista, animacion, rechazadas, final }
  'estado', // anfitrión → todos: { turno, listos, esperando, conectados, quedan, sucesor }
  'chat', // cliente → anfitrión: { para, texto } · anfitrión → destinatarios: { de, para, texto, turno }
  'respaldo', // anfitrión → sucesor: { estado, plazas, opciones, codigo }
  'anfitrion', // nuevo anfitrión → todos: {}
];

/** Letras sin parecidos (sin I, L, O, 0, 1) para el código de sala. */
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

/** Código de sala de 5 letras (aleatorio de la interfaz, no de la lógica). */
export function nuevoCodigo() {
  const b = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(b, (x) => LETRAS[x % LETRAS.length]).join('');
}

/** Normaliza lo que escribe el usuario: 4 o 5 letras válidas en mayúsculas, o null. */
export function limpiarCodigo(texto) {
  const c = String(texto || '').toUpperCase().replace(/[^A-Z]/g, '');
  return c.length >= 4 && c.length <= 5 ? c : null;
}

export const MAX_CHAT = 280;
