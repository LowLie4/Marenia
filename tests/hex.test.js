import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vecinos, distancia, enRadio, aEstrella, aPlano, dePlano, indice, colFila } from '../js/rules/hex.js';

const W = 10, H = 8;

test('cada casilla interior tiene 6 vecinos a distancia 1 y la relación es simétrica', () => {
  for (let i = 0; i < W * H; i++) {
    for (const v of vecinos(i, W, H)) {
      assert.equal(distancia(i, v, W), 1);
      assert.ok(vecinos(v, W, H).includes(i));
    }
  }
  assert.equal(vecinos(indice(4, 4, W), W, H).length, 6);
  assert.equal(vecinos(indice(5, 3, W), W, H).length, 6);
});

test('enRadio devuelve 1, 7 y 19 casillas en el interior', () => {
  const c = indice(5, 4, W);
  assert.equal(enRadio(c, 0, W, H).length, 1);
  assert.equal(enRadio(c, 1, W, H).length, 7);
  assert.equal(enRadio(c, 2, W, H).length, 19);
});

test('aPlano y dePlano son inversas', () => {
  for (let i = 0; i < W * H; i++) {
    const [c, f] = colFila(i, W);
    const [x, z] = aPlano(c, f, 1.3);
    assert.deepEqual(dePlano(x + 0.2, z - 0.2, 1.3), [c, f]);
  }
});

test('A* encuentra el camino más corto y rodea lo impasable', () => {
  const muro = new Set([indice(4, 1, W), indice(4, 2, W), indice(4, 3, W), indice(4, 4, W), indice(4, 5, W)]);
  const camino = aEstrella({ ancho: W, alto: H, desde: indice(2, 3, W), hasta: indice(7, 3, W), coste: (_, b) => (muro.has(b) ? Infinity : 1) });
  assert.ok(camino);
  assert.ok(camino.every((t) => !muro.has(t)));
  assert.equal(camino.at(-1), indice(7, 3, W));
  for (let k = 1; k < camino.length; k++) assert.equal(distancia(camino[k - 1], camino[k], W), 1);
});

test('A* devuelve null si no hay camino y respeta los costes', () => {
  const sinCamino = aEstrella({ ancho: W, alto: H, desde: 0, hasta: W * H - 1, coste: (_, b) => (colFila(b, W)[0] === 5 ? Infinity : 1) });
  assert.equal(sinCamino, null);
  // Con un pasillo caro en línea recta, prefiere rodear si es más barato.
  const caro = new Set([indice(3, 3, W), indice(4, 3, W), indice(5, 3, W)]);
  const c = aEstrella({ ancho: W, alto: H, desde: indice(1, 3, W), hasta: indice(7, 3, W), coste: (_, b) => (caro.has(b) ? 10 : 1) });
  assert.ok(c.every((t) => !caro.has(t)));
});
