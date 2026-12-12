// Los bots juegan partidas completas sin errores y de forma reproducible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPartida, serializar } from '../js/rules/state.js';
import { resolverTurno } from '../js/rules/resolve.js';
import { jugarBot, ordenesBot } from '../js/rules/bot.js';
import { vistaJugador } from '../js/rules/fog.js';
import { validarOrden } from '../js/rules/orders.js';

function jugar(semilla, n, limite) {
  let e = crearPartida({
    semilla,
    jugadores: Array.from({ length: n }, (_, k) => ({ nombre: `Bot ${k}`, bot: { nivel: ['normal', 'ambicioso', 'tranquilo'][k % 3] } })),
    opciones: { victoria: { limiteTurnos: limite } },
  });
  let rechazadas = 0;
  while (e.fase !== 'fin') {
    const paquetes = {};
    for (const j of e.jugadores) if (j.vivo) paquetes[j.id] = jugarBot(e, j.id);
    const r = resolverTurno(e, paquetes);
    rechazadas += Object.values(r.rechazadas).flat().length;
    e = r.estado;
    assert.ok(e.turno <= limite, 'la partida se pasa del límite de turnos');
  }
  return { e, rechazadas };
}

test('cuatro bots terminan una partida corta con ganador dentro del límite', () => {
  const { e } = jugar(11, 4, 25);
  assert.equal(e.fase, 'fin');
  assert.ok(e.ganador, 'hay ganador');
  assert.ok(e.turno <= 25);
  assert.ok(Object.keys(e.ciudades).length >= 4, 'los bots fundan ciudades');
  assert.equal(e.historial.length, e.turno);
});

test('misma semilla, mismo resultado', () => {
  const a = jugar(23, 4, 15).e, b = jugar(23, 4, 15).e;
  assert.equal(serializar(a), serializar(b));
});

test('las órdenes de los bots son válidas y solo usan su vista', () => {
  let e = crearPartida({ semilla: 5, jugadores: [{ nombre: 'A', bot: { nivel: 'normal' } }, { nombre: 'B', bot: { nivel: 'normal' } }], opciones: { pequeno: true } });
  for (let k = 0; k < 12; k++) {
    const paquetes = {};
    for (const j of e.jugadores) {
      const v = vistaJugador(e, j.id);
      const ords = ordenesBot(v, j.id);
      const limpia = vistaJugador(e, j.id); // el bot descuenta lo que gasta en su copia
      for (const o of ords) assert.equal(validarOrden(limpia, j.id, o), null);
      paquetes[j.id] = ords;
    }
    e = resolverTurno(e, paquetes).estado;
  }
  assert.ok(Object.values(e.ciudades).length >= 2);
});

test('la memoria del bot no se filtra a los demás jugadores', () => {
  const { e } = jugar(8, 3, 10);
  const v = vistaJugador(e, 'j0');
  for (const j of v.jugadores) if (j.id !== 'j0') assert.equal(j.bot.memoria, undefined);
});
