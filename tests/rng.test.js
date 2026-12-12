import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearRng, mixSeed, hashTexto } from '../js/rng.js';

test('el mismo rng con la misma semilla da la misma secuencia', () => {
  const a = crearRng(1234), b = crearRng(1234);
  for (let i = 0; i < 100; i++) assert.equal(a.num(), b.num());
});

test('mixSeed separa corrientes por etiqueta y es estable', () => {
  assert.notEqual(mixSeed(1, 'mapa'), mixSeed(1, 'combate'));
  assert.equal(mixSeed(99, 'turno:3'), mixSeed(99, 'turno:3'));
  assert.equal(hashTexto('marenia'), hashTexto('marenia'));
});

test('entero y barajar respetan los límites y no pierden elementos', () => {
  const r = crearRng(7);
  for (let i = 0; i < 1000; i++) {
    const n = r.entero(3, 6);
    assert.ok(n >= 3 && n <= 6 && Number.isInteger(n));
  }
  const lista = [1, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(r.barajar(lista).sort(), lista);
});
