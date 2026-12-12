import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPartida, serializar, deserializar, validarEstado } from '../js/rules/state.js';

const jugadores = [{ nombre: 'Ana' }, { nombre: 'Bot', bot: { nivel: 'normal', personalidad: 'mercader' } }];

test('crear partida: determinista, válida y con unidades iniciales', () => {
  const a = crearPartida({ semilla: 10, jugadores });
  const b = crearPartida({ semilla: 10, jugadores });
  assert.deepEqual(a, b);
  assert.deepEqual(validarEstado(a), []);
  assert.equal(Object.values(a.unidades).filter((u) => u.dueno === 'j0').length, 3);
  assert.equal(a.diplomacia['j0|j1'], 'paz');
});

test('serializar y deserializar devuelve un estado idéntico', () => {
  const e = crearPartida({ semilla: 77, jugadores });
  assert.deepEqual(deserializar(serializar(e)), e);
});

test('deserializar rechaza estados manipulados', () => {
  const e = crearPartida({ semilla: 77, jugadores });
  assert.throws(() => deserializar('{no json'));
  const malo = structuredClone(e);
  malo.mapa.casillas[0] = 'lava';
  assert.throws(() => deserializar(JSON.stringify(malo)));
  const ajena = structuredClone(e);
  Object.values(ajena.unidades)[0].dueno = 'j9';
  assert.throws(() => deserializar(JSON.stringify(ajena)));
});
