// Exportar e importar partidas: como código de texto (para pegar) o como archivo .json.
// El código es «MAR1:» + base64url del JSON comprimido con gzip (o sin comprimir, «MAR0:», si no hay CompressionStream).
import { serializar, deserializar } from '../rules/state.js';

const PREFIJO_GZIP = 'MAR1:';
const PREFIJO_PLANO = 'MAR0:';

function aBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deBase64(texto) {
  const b = texto.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function transformar(bytes, flujo) {
  const s = new Blob([bytes]).stream().pipeThrough(flujo);
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Código de texto con la partida completa. */
export async function exportarCodigo(estado) {
  const bytes = new TextEncoder().encode(serializar(estado));
  if (typeof CompressionStream === 'function') return PREFIJO_GZIP + aBase64(await transformar(bytes, new CompressionStream('gzip')));
  return PREFIJO_PLANO + aBase64(bytes);
}

/** Lee un código o el contenido de un archivo exportado. Lanza un Error con un mensaje claro si no vale. */
export async function importarTexto(texto) {
  const t = String(texto || '').trim();
  let json;
  try {
    if (t.startsWith(PREFIJO_GZIP)) {
      if (typeof DecompressionStream !== 'function') throw new Error('Tu navegador no puede descomprimir este código');
      json = new TextDecoder().decode(await transformar(deBase64(t.slice(PREFIJO_GZIP.length)), new DecompressionStream('gzip')));
    } else if (t.startsWith(PREFIJO_PLANO)) {
      json = new TextDecoder().decode(deBase64(t.slice(PREFIJO_PLANO.length)));
    } else if (t.startsWith('{')) {
      json = t;
    } else {
      throw new Error('No parece una partida de Marenia');
    }
  } catch (err) {
    throw new Error(err.message?.startsWith('No') || err.message?.startsWith('Tu') ? err.message : 'El código está incompleto o dañado');
  }
  return deserializar(json); // valida el formato
}

/** Nombre de archivo para descargar. */
export function nombreArchivo(estado) {
  return `marenia-${estado.semilla}-turno${estado.turno}.json`;
}
