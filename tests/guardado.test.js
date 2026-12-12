// Guardar y cargar: el estado sale idéntico y la partida sigue igual que si no se hubiera guardado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPartida, serializar, deserializar } from '../js/rules/state.js';
import { resolverTurno } from '../js/rules/resolve.js';
import { jugarBot } from '../js/rules/bot.js';
import { exportarCodigo, importarTexto } from '../js/game/archivo.js';

function avanzar(e, turnos) {
  for (let k = 0; k < turnos && e.fase !== 'fin'; k++) {
    const paq = {};
    for (const j of e.jugadores) if (j.vivo) paq[j.id] = jugarBot(e, j.id);
    e = resolverTurno(e, paq).estado;
  }
  return e;
}

const bots = (n) => Array.from({ length: n }, (_, k) => ({ nombre: `B${k}`, bot: { nivel: 'normal' } }));

test('guardar y cargar da un estado idéntico', () => {
  const e = avanzar(crearPartida({ semilla: 77, jugadores: bots(3) }), 8);
  const cargado = deserializar(serializar(e));
  assert.deepEqual(cargado, e);
  assert.equal(serializar(cargado), serializar(e));
});

test('una partida cargada sigue exactamente igual', () => {
  const e = avanzar(crearPartida({ semilla: 78, jugadores: bots(2), opciones: { pequeno: true } }), 6);
  const seguida = avanzar(structuredClone(e), 6);
  const recargada = avanzar(deserializar(serializar(e)), 6);
  assert.equal(serializar(recargada), serializar(seguida));
});

test('exportar e importar como código', async () => {
  const e = avanzar(crearPartida({ semilla: 79, jugadores: bots(2), opciones: { pequeno: true } }), 4);
  const codigo = await exportarCodigo(e);
  assert.match(codigo, /^MAR[01]:[A-Za-z0-9_-]+$/);
  assert.ok(codigo.length < serializar(e).length, 'el código va comprimido');
  assert.deepEqual(await importarTexto(codigo), e);
  assert.deepEqual(await importarTexto(serializar(e)), e); // también el archivo .json
});

test('importar rechaza códigos dañados o que no son partidas', async () => {
  await assert.rejects(importarTexto('hola'), /no parece/i);
  await assert.rejects(importarTexto('MAR1:abcd'), /dañado|incompleto/i);
  await assert.rejects(importarTexto('{"formato":1}'), /no válido/i);
  const e = crearPartida({ semilla: 80, jugadores: bots(2), opciones: { pequeno: true } });
  const mal = JSON.parse(serializar(e));
  mal.mapa.casillas[0] = 'lava';
  await assert.rejects(importarTexto(JSON.stringify(mal)), /casillas/);
});
