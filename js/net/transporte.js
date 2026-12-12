// Transporte de mensajes entre navegadores.
// - Trystero (WebRTC, señalización por Nostr) para jugar por internet.
// - BroadcastChannel (?red=local) para probar con varias pestañas del mismo navegador, sin red.
// Interfaz común: yo, enviar(tipo, datos, para?), alMensaje(fn), alUnirse(fn), alSalir(fn), pares(), cerrar().
import { EVENTOS_RED } from './protocolo.js';

const APP_ID = 'marenia-islas-en-guerra';

class Base {
  constructor() {
    this.oyentes = { mensaje: [], unirse: [], salir: [] };
  }
  alMensaje(fn) { this.oyentes.mensaje.push(fn); }
  alUnirse(fn) { this.oyentes.unirse.push(fn); }
  alSalir(fn) { this.oyentes.salir.push(fn); }
  emitir(tipo, ...args) { for (const fn of this.oyentes[tipo]) fn(...args); }
  recibir(m, de) {
    // Solo se aceptan eventos conocidos con datos de objeto.
    if (!m || typeof m !== 'object' || !EVENTOS_RED.includes(m.t) || typeof m.d !== 'object' || m.d === null) return;
    this.emitir('mensaje', m.t, m.d, de);
  }
}

/** Varias pestañas del mismo navegador. */
class TransporteLocal extends Base {
  constructor(sala) {
    super();
    this.yo = `p${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    this.canal = new BroadcastChannel(`marenia-sala-${sala}`);
    this.vistos = new Map(); // par → último latido
    this.canal.onmessage = (ev) => {
      const m = ev.data;
      if (!m || m.de === this.yo || (m.para && m.para !== this.yo)) return;
      if (m.t === '_hola' || m.t === '_latido') {
        const nuevo = !this.vistos.has(m.de);
        this.vistos.set(m.de, Date.now());
        if (nuevo) {
          this.canal.postMessage({ t: '_latido', de: this.yo, para: m.de });
          this.emitir('unirse', m.de);
        }
        return;
      }
      if (m.t === '_adios') { this.quitar(m.de); return; }
      if (!this.vistos.has(m.de)) { this.vistos.set(m.de, Date.now()); this.emitir('unirse', m.de); }
      this.vistos.set(m.de, Date.now());
      this.recibir(m, m.de);
    };
    this.canal.postMessage({ t: '_hola', de: this.yo });
    this.latido = setInterval(() => {
      this.canal.postMessage({ t: '_latido', de: this.yo });
      const ahora = Date.now();
      for (const [p, t] of this.vistos) if (ahora - t > 4000) this.quitar(p);
    }, 1000);
    this._adios = () => this.canal.postMessage({ t: '_adios', de: this.yo });
    globalThis.addEventListener?.('pagehide', this._adios);
  }
  quitar(p) {
    if (!this.vistos.delete(p)) return;
    this.emitir('salir', p);
  }
  enviar(t, d, para = null) {
    this.canal.postMessage({ t, d, de: this.yo, para });
  }
  pares() { return [...this.vistos.keys()]; }
  cerrar() {
    clearInterval(this.latido);
    this._adios();
    globalThis.removeEventListener?.('pagehide', this._adios);
    this.canal.close();
  }
}

/** Por internet con Trystero (se carga solo cuando hace falta). */
class TransporteTrystero extends Base {
  async iniciar(sala) {
    const { joinRoom, selfId } = await import('../../vendor/trystero/trystero.min.js');
    this.yo = selfId;
    this.sala = joinRoom({ appId: APP_ID }, `sala-${sala}`);
    const [enviar, recibir] = this.sala.makeAction('m');
    this._enviar = enviar;
    recibir((m, de) => this.recibir(m, de));
    this.sala.onPeerJoin((p) => this.emitir('unirse', p));
    this.sala.onPeerLeave((p) => this.emitir('salir', p));
    return this;
  }
  enviar(t, d, para = null) {
    this._enviar({ t, d }, para || null).catch(() => {});
  }
  pares() { return Object.keys(this.sala.getPeers()); }
  cerrar() { this.sala.leave(); }
}

/** Crea el transporte adecuado. */
export async function crearTransporte(sala, { local = false } = {}) {
  if (local) return new TransporteLocal(sala);
  return new TransporteTrystero().iniciar(sala);
}
