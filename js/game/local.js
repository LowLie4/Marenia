// Anfitrión local: guarda el estado completo, juega por los bots y resuelve los turnos.
// La interfaz solo recibe vistas con niebla (como un cliente en red) a través de `oyente.alTurno`.
import { vistaJugador, visibles, filtrarAnimacion } from '../rules/fog.js';
import { resolverTurno } from '../rules/resolve.js';
import { jugarBot } from '../rules/bot.js';

/**
 * Resuelve un turno: los bots deciden aquí. Devuelve el resultado completo y, por jugador,
 * lo que se le puede mandar (vista, repetición filtrada por su niebla y sus órdenes rechazadas).
 */
export function resolverConBots(estado, paquetes) {
  const todos = { ...paquetes };
  for (const j of estado.jugadores) if (j.bot && j.vivo) todos[j.id] = jugarBot(estado, j.id);
  const veAntes = Object.fromEntries(estado.jugadores.map((j) => [j.id, visibles(estado, j.id)]));
  const r = resolverTurno(estado, todos);
  const paraJugador = (pid) => ({
    vista: vistaJugador(r.estado, pid),
    animacion: filtrarAnimacion(r.animacion, veAntes[pid], visibles(r.estado, pid)),
    rechazadas: r.rechazadas[pid] || [],
    final: r.estado.fase === 'fin' ? r.estado : null, // al acabar ya no hay secretos
  });
  return { estado: r.estado, paraJugador };
}

export class AnfitrionLocal {
  constructor(estado) {
    this.estado = estado;
    this.oyente = null; // la interfaz (Juego)
    this.alResolver = null; // gancho tras cada turno (autoguardado)
  }

  vista(pid) {
    return vistaJugador(this.estado, pid);
  }

  /** El jugador local termina su turno: se resuelve en el acto. */
  listo(paquete) {
    const pid = this.oyente?.yo;
    const { estado, paraJugador } = resolverConBots(this.estado, { [pid]: paquete });
    this.estado = estado;
    this.alResolver?.();
    this.oyente?.alTurno(paraJugador(pid));
  }
}
