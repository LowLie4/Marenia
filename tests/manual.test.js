import { test } from 'node:test';
import assert from 'node:assert/strict';

// El manual importa módulos de la interfaz que solo usan el DOM al montarse, así que se puede cargar en Node.
const { SECCIONES } = await import('../js/ui/manual.js');

test('el manual tiene secciones con id único', () => {
  const ids = SECCIONES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('controles'));
});
