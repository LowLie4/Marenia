import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partida } from './ayuda.js';
import { validarOrden, normalizarOrdenes } from '../js/rules/orders.js';
import { resolverTurno } from '../js/rules/resolve.js';

const unidad = (e, pid, tipo) => Object.values(e.unidades).find((u) => u.dueno === pid && u.tipo === tipo);

test('se rechazan órdenes tramposas o inválidas', () => {
  const e = partida(42);
  const mia = unidad(e, 'j0', 'lancero');
  const ajena = unidad(e, 'j1', 'lancero');
  assert.match(validarOrden(e, 'j0', { tipo: 'mover', unidad: ajena.id, destino: 0 }), /no es tuya/);
  assert.match(validarOrden(e, 'j0', { tipo: 'mover', unidad: mia.id, destino: e.jugadores[1].inicio }), /camino/);
  assert.match(validarOrden(e, 'j0', { tipo: 'mover', unidad: mia.id, destino: -5 }), /fuera/);
  assert.match(validarOrden(e, 'j0', { tipo: 'volar', unidad: mia.id }), /desconocido/);
  assert.match(validarOrden(e, 'j0', { tipo: 'investigar', tecnologia: 'gran_obra' }), /previas/);
  assert.match(validarOrden(e, 'j0', { tipo: 'fundar', unidad: mia.id }), /colono/);
  assert.match(validarOrden(e, 'j0', { tipo: 'construir', ciudad: 'c999', obra: 'granja' }), /no es tuya/);
  assert.match(validarOrden(e, 'j0', { tipo: 'atacar', unidad: mia.id, objetivo: ajena.casilla }), /fuera|mar|enemigos|tierra|camino/i);
  assert.match(validarOrden(e, 'j0', { tipo: 'proponer', con: 'j1', trato: 'recursos', da: { oro: -5 }, pide: {}, turnos: 0 }), /no válidas/);
  assert.equal(validarOrden(null, 'j0', null), 'Tipo de orden desconocido');
});

test('construir sin recursos se rechaza', () => {
  let e = partida(42);
  const col = unidad(e, 'j0', 'colono');
  e = resolverTurno(e, { j0: [{ tipo: 'fundar', unidad: col.id }] }).estado;
  const c = Object.values(e.ciudades).find((x) => x.dueno === 'j0');
  e.jugadores[0].recursos = { comida: 0, madera: 0, piedra: 0, oro: 0 };
  assert.match(validarOrden(e, 'j0', { tipo: 'construir', ciudad: c.id, obra: 'aserradero' }), /recursos/);
  assert.match(validarOrden(e, 'j0', { tipo: 'construir', ciudad: c.id, obra: 'galera' }), /Necesita/);
  assert.match(validarOrden(e, 'j0', { tipo: 'construir', ciudad: c.id, obra: 'balsa' }), /puerto/);
});

test('una orden por unidad: gana la última', () => {
  const e = partida(42);
  const u = unidad(e, 'j0', 'explorador');
  const { validas } = normalizarOrdenes(e, 'j0', [
    { tipo: 'detener', unidad: u.id },
    { tipo: 'detener', unidad: u.id },
  ]);
  assert.equal(validas.length, 1);
});
