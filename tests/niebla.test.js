import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partida } from './ayuda.js';
import { vistaJugador, visibles } from '../js/rules/fog.js';

test('lo que se envía a un jugador no contiene unidades ni ciudades que no ve', () => {
  const e = partida(3, 4);
  for (const j of e.jugadores) {
    const v = vistaJugador(e, j.id);
    const ve = visibles(e, j.id);
    for (const u of Object.values(v.unidades)) assert.ok(u.dueno === j.id || ve.has(u.casilla));
    for (const c of Object.values(v.ciudades)) assert.ok(c.dueno === j.id || ve.has(c.casilla));
    // Al principio nadie ve a nadie: solo sus propias unidades.
    assert.ok(Object.values(v.unidades).every((u) => u.dueno === j.id));
    // Sin recursos ni claves de los demás.
    for (const o of v.jugadores) if (o.id !== j.id) { assert.equal(o.recursos, null); assert.equal(o.clave, null); }
    assert.deepEqual(Object.keys(v.explorado), [j.id]);
  }
});

test('lo explorado incluye lo que se ve', () => {
  const e = partida(3, 2);
  for (const j of e.jugadores) for (const t of visibles(e, j.id)) assert.equal(e.explorado[j.id][t], '1');
});
