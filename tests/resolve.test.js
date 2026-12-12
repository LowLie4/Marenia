import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partida } from './ayuda.js';
import { resolverTurno } from '../js/rules/resolve.js';
import { crearRng } from '../js/rng.js';
import { CASILLAS } from '../js/rules/data.js';

/** Órdenes variadas para varios turnos. */
function ordenesDe(e) {
  const paq = {};
  for (const j of e.jugadores) {
    const lista = [];
    for (const u of Object.values(e.unidades).filter((x) => x.dueno === j.id)) {
      if (u.tipo === 'colono') lista.push({ tipo: 'fundar', unidad: u.id });
      else {
        const isla = e.mapa.islas[e.mapa.isla[u.casilla]];
        const destino = isla?.casillas.find((t) => CASILLAS[e.mapa.casillas[t]].mov !== Infinity && t !== u.casilla);
        if (destino !== undefined) lista.push({ tipo: 'mover', unidad: u.id, destino });
      }
    }
    for (const c of Object.values(e.ciudades).filter((x) => x.dueno === j.id)) lista.push({ tipo: 'construir', ciudad: c.id, obra: 'lancero' });
    lista.push({ tipo: 'investigar', tecnologia: 'bronce' });
    paq[j.id] = lista;
  }
  return paq;
}

test('mismo estado y mismas órdenes dan el mismo resultado', () => {
  let a = partida(7, 3), b = partida(7, 3);
  for (let t = 0; t < 6; t++) {
    const ra = resolverTurno(a, ordenesDe(a));
    const rb = resolverTurno(b, ordenesDe(b));
    assert.deepEqual(ra, rb);
    a = ra.estado; b = rb.estado;
  }
});

test('da igual el orden en que lleguen las órdenes', () => {
  let e = partida(11, 3);
  for (let t = 0; t < 5; t++) {
    const paq = ordenesDe(e);
    const rng = crearRng(t + 1);
    // Mismas órdenes, con los jugadores y las órdenes de cada uno barajados.
    const barajado = {};
    for (const pid of rng.barajar(Object.keys(paq))) barajado[pid] = rng.barajar(paq[pid]);
    const r1 = resolverTurno(e, paq);
    const r2 = resolverTurno(e, barajado);
    assert.deepEqual(r1.estado, r2.estado);
    e = r1.estado;
  }
});

test('resolver no modifica el estado de entrada', () => {
  const e = partida(5);
  const copia = structuredClone(e);
  resolverTurno(e, ordenesDe(e));
  assert.deepEqual(e, copia);
});
