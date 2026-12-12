import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarMapa, riquezaEntorno, valorRendimiento, marConectado, ESPECIALES_INICIO } from '../js/rules/mapgen.js';
import { CASILLAS, rendimientoCasilla } from '../js/rules/data.js';
import { vecinos, distancia } from '../js/rules/hex.js';

// Diferencias máximas pactadas entre jugadores (en proporción del más rico).
const DIF_MAX_ISLA = 0.05;     // riqueza total de la isla de inicio
const DIF_MAX_ENTORNO = 0.12;  // riqueza del entorno (radio 2) de la casilla de salida

const SEMILLAS = [1, 2, 3, 42, 777, 2024, 31337, 99991];

test('la generación es determinista', () => {
  for (const n of [2, 4, 6]) {
    const a = generarMapa({ semilla: 4242, jugadores: n });
    const b = generarMapa({ semilla: 4242, jugadores: n });
    assert.deepEqual(a, b);
  }
  assert.notDeepEqual(generarMapa({ semilla: 1, jugadores: 2 }).casillas, generarMapa({ semilla: 2, jugadores: 2 }).casillas);
});

test('tamaño del mapa y número de islas según jugadores', () => {
  for (const s of SEMILLAS) {
    for (const n of [2, 3, 4, 5, 6]) {
      const m = generarMapa({ semilla: s, jugadores: n });
      if (n <= 3) assert.deepEqual([m.ancho, m.alto], [30, 22]);
      if (n >= 5) assert.deepEqual([m.ancho, m.alto], [44, 32]);
      assert.ok(m.islas.length >= 8 && m.islas.length <= 14, `islas: ${m.islas.length}`);
    }
  }
  const p = generarMapa({ semilla: 5, jugadores: 2, pequeno: true });
  assert.deepEqual([p.ancho, p.alto], [22, 16]);
});

test('cada jugador tiene su propia isla y su salida está en ella', () => {
  for (const s of SEMILLAS) {
    for (const n of [2, 3, 4, 5, 6]) {
      const m = generarMapa({ semilla: s, jugadores: n });
      const deInicio = m.islas.filter((i) => i.inicio);
      assert.equal(deInicio.length, n);
      assert.equal(new Set(deInicio.map((i) => i.inicio)).size, n);
      m.inicios.forEach((t, j) => {
        const is = m.islas[m.isla[t]];
        assert.equal(is.inicio, `j${j}`, 'la salida está en la isla del jugador');
        assert.ok(['llanura', 'playa'].includes(m.casillas[t]));
        assert.ok(vecinos(t, m.ancho, m.alto).some((v) => m.casillas[v] === 'costera'), 'salida en la costa');
      });
      // Las islas están separadas por al menos dos casillas de agua.
      for (let t = 0; t < m.casillas.length; t++) {
        if (m.isla[t] === -1) continue;
        for (const v of vecinos(t, m.ancho, m.alto)) assert.ok(m.isla[v] === -1 || m.isla[v] === m.isla[t]);
      }
    }
  }
});

test('el reparto de recursos entre jugadores está equilibrado', () => {
  for (const s of SEMILLAS) {
    for (const n of [2, 3, 4, 5, 6]) {
      const m = generarMapa({ semilla: s, jugadores: n });
      const islas = n === 0 ? [] : m.inicios.map((t) => m.islas[m.isla[t]]);
      // Mismos especiales en todas las islas de inicio.
      for (const is of islas) {
        const propias = new Set(is.casillas);
        const agua = new Set(is.casillas.flatMap((t) => vecinos(t, m.ancho, m.alto)).filter((t) => !propias.has(t)));
        const cuenta = {};
        for (const [t, r] of Object.entries(m.recursos)) if (propias.has(+t) || agua.has(+t)) cuenta[r] = (cuenta[r] || 0) + 1;
        assert.deepEqual(cuenta, ESPECIALES_INICIO);
      }
      const riquezaIsla = islas.map((is) => is.casillas.reduce((a, t) => a + valorRendimiento(rendimientoCasilla(m.casillas[t], m.recursos[t])), 0));
      const difIsla = (Math.max(...riquezaIsla) - Math.min(...riquezaIsla)) / Math.max(...riquezaIsla);
      assert.ok(difIsla <= DIF_MAX_ISLA, `isla: ${difIsla}`);
      const entorno = m.inicios.map((t) => riquezaEntorno(t, m.casillas, m.recursos, m.ancho, m.alto));
      const difEntorno = (Math.max(...entorno) - Math.min(...entorno)) / Math.max(...entorno);
      assert.ok(difEntorno <= DIF_MAX_ENTORNO, `entorno: ${difEntorno} (semilla ${s}, ${n} jugadores)`);
    }
  }
});

test('las islas centrales son más ricas por casilla que las de inicio', () => {
  let central = 0, cCas = 0, inicio = 0, iCas = 0;
  for (const s of SEMILLAS) {
    const m = generarMapa({ semilla: s, jugadores: 4 });
    for (const is of m.islas) {
      const v = is.casillas.filter((t) => m.recursos[t]).length;
      if (is.central) { central += v; cCas += is.casillas.length; }
      if (is.inicio) { inicio += v; iCas += is.casillas.length; }
    }
  }
  assert.ok(central / cCas > inicio / iCas, `${central / cCas} vs ${inicio / iCas}`);
});

test('el mar navegable está conectado y las islas de inicio son transitables por tierra', () => {
  for (const s of SEMILLAS) {
    const m = generarMapa({ semilla: s, jugadores: 6 });
    assert.ok(marConectado(m.casillas, m.ancho, m.alto));
    for (const t of m.inicios) {
      const is = m.islas[m.isla[t]];
      const pisables = is.casillas.filter((c) => CASILLAS[m.casillas[c]].mov !== Infinity);
      const vistos = new Set([t]);
      const cola = [t];
      while (cola.length) {
        const c = cola.pop();
        for (const v of vecinos(c, m.ancho, m.alto)) if (pisables.includes(v) && !vistos.has(v)) { vistos.add(v); cola.push(v); }
      }
      assert.equal(vistos.size, pisables.length);
    }
  }
});

test('ruinas en tierra libre y pecios en agua navegable, lejos de las salidas', () => {
  for (const s of SEMILLAS) {
    const m = generarMapa({ semilla: s, jugadores: 3 });
    const lugares = Object.values(m.lugares);
    assert.ok(lugares.some((l) => l.tipo === 'pecio'));
    for (const l of lugares) {
      const c = CASILLAS[m.casillas[l.casilla]];
      if (l.tipo === 'ruina') {
        assert.ok(!c.agua && c.mov !== Infinity);
        assert.equal(m.islas[m.isla[l.casilla]].inicio, null);
      } else {
        assert.ok(c.nav);
        assert.ok(m.inicios.every((t) => distancia(t, l.casilla, m.ancho) > 4));
      }
    }
  }
});
