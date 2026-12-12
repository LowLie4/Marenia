// Anfitrión local: guarda el estado completo, juega por los bots y resuelve los turnos.
// La interfaz solo recibe vistas con niebla (como un cliente en red).
import { vistaJugador } from '../rules/fog.js';
import { resolverTurno } from '../rules/resolve.js';
import { jugarBot } from '../rules/bot.js';

export class AnfitrionLocal {
  constructor(estado) {
    this.estado = estado;
  }

  vista(pid) {
    return vistaJugador(this.estado, pid);
  }

  /**
   * Resuelve el turno con las órdenes de los humanos; los bots deciden aquí.
   * @param {Record<string, object[]>} paquetes órdenes de los jugadores humanos
   */
  terminarTurno(paquetes) {
    const todos = { ...paquetes };
    for (const j of this.estado.jugadores) if (j.bot && j.vivo) todos[j.id] = jugarBot(this.estado, j.id);
    const r = resolverTurno(this.estado, todos);
    this.estado = r.estado;
    return r;
  }
}
