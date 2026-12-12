import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PASOS, SEMILLA_TUTORIAL } from '../js/ui/pasos-tutorial.js';
import { crearPartida } from '../js/rules/state.js';

const estado = crearPartida({ semilla: SEMILLA_TUTORIAL, jugadores: [{ nombre: 'Tú' }, { nombre: 'Bot' }], opciones: { pequeno: true } });
const ctxBase = { estado, yo: 'j0', sel: -1, cam: { movido: 0, zoomRel: 1, giro: 0 }, hechos: new Set() };

test('los pasos tienen id único, título y texto', () => {
  const ids = new Set();
  for (const p of PASOS) {
    assert.ok(p.id && !ids.has(p.id), `id repetido: ${p.id}`);
    ids.add(p.id);
    assert.ok(p.titulo && p.texto);
    if (p.objetivo) assert.equal(typeof p.comprobar, 'function');
  }
});

test('ningún paso con objetivo está hecho antes de empezar', () => {
  for (const p of PASOS.filter((x) => x.comprobar)) assert.equal(p.comprobar(ctxBase), false, p.id);
});

test('en el mapa del tutorial, cada paso con «muéstramelo» se puede completar', () => {
  for (const p of PASOS.filter((x) => x.mostrar)) {
    const t = p.mostrar(estado, 'j0');
    assert.ok(t >= 0, `${p.id}: no hay casilla que mostrar`);
    assert.equal(p.comprobar({ ...ctxBase, sel: t }), true, p.id);
  }
});

test('los pasos de cámara y de acciones se completan con lo esperado', () => {
  const por = Object.fromEntries(PASOS.map((p) => [p.id, p]));
  assert.ok(por.mover.comprobar({ ...ctxBase, cam: { movido: 5, zoomRel: 1, giro: 0 } }));
  assert.ok(por.zoom.comprobar({ ...ctxBase, cam: { movido: 0, zoomRel: 0.6, giro: 0 } }));
  assert.ok(por.zoom.comprobar({ ...ctxBase, cam: { movido: 0, zoomRel: 1.6, giro: 0 } }));
  assert.ok(por.girar.comprobar({ ...ctxBase, cam: { movido: 0, zoomRel: 1, giro: -0.8 } }));
  assert.ok(por.centrar.comprobar({ ...ctxBase, hechos: new Set(['inicio']) }));
  assert.ok(por.minimapa.comprobar({ ...ctxBase, hechos: new Set(['minimapa']) }));
  assert.ok(por.seleccionar.comprobar({ ...ctxBase, sel: 0 }));
});
