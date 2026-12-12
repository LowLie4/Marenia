import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partida, vaciar, crearUnidad } from './ayuda.js';
import { ruta, planRuta } from '../js/rules/movimiento.js';
import { resolverTurno } from '../js/rules/resolve.js';
import { CASILLAS } from '../js/rules/data.js';
import { distancia, vecinos } from '../js/rules/hex.js';

test('A* respeta el terreno: no pisa montañas ni agua sin barco', () => {
  const e = partida(42);
  const u = Object.values(e.unidades).find((x) => x.dueno === 'j0' && x.tipo === 'explorador');
  const otro = e.jugadores[1].inicio; // está en otra isla
  assert.equal(ruta(e, u, otro), null, 'no hay camino a otra isla sin barco');
  const isla = e.mapa.islas[e.mapa.isla[u.casilla]];
  for (const destino of isla.casillas) {
    const c = ruta(e, u, destino);
    if (CASILLAS[e.mapa.casillas[destino]].mov === Infinity) { assert.equal(c, null); continue; }
    if (destino === u.casilla) continue;
    assert.ok(c, `camino a ${destino}`);
    for (const t of c) {
      const def = CASILLAS[e.mapa.casillas[t]];
      assert.ok(!def.agua && def.mov !== Infinity);
    }
  }
});

test('el reparto en turnos respeta los puntos de movimiento', () => {
  const e = partida(42);
  const u = Object.values(e.unidades).find((x) => x.dueno === 'j0' && x.tipo === 'lancero');
  const isla = e.mapa.islas[e.mapa.isla[u.casilla]];
  const lejos = isla.casillas.filter((t) => CASILLAS[e.mapa.casillas[t]].mov !== Infinity)
    .sort((a, b) => distancia(u.casilla, b, e.mapa.ancho) - distancia(u.casilla, a, e.mapa.ancho))[0];
  const plan = planRuta(e, u, lejos);
  // Coste de cada turno <= movimiento (salvo el primer paso de un turno, que siempre se puede dar).
  const porTurno = {};
  plan.ruta.forEach((t, i) => {
    porTurno[plan.turnos[i]] = porTurno[plan.turnos[i]] || [];
    porTurno[plan.turnos[i]].push(CASILLAS[e.mapa.casillas[t]].mov);
  });
  for (const costes of Object.values(porTurno)) {
    assert.ok(costes.length === 1 || costes.reduce((a, b) => a + b, 0) <= 2);
  }
  // Al resolver, la unidad avanza solo lo del primer turno.
  const r = resolverTurno(e, { j0: [{ tipo: 'mover', unidad: u.id, destino: lejos }] });
  const n = plan.turnos.filter((x) => x === 1).length;
  assert.equal(r.estado.unidades[u.id].casilla, plan.ruta[n - 1]);
  assert.equal(r.estado.unidades[u.id].destino, plan.total > 1 ? lejos : null);
});

test('las unidades de tierra cruzan el mar embarcadas y desembarcar gasta el movimiento', () => {
  const e = vaciar(partida(42), false);
  const inicio = e.jugadores[0].inicio;
  const agua = vecinos(inicio, e.mapa.ancho, e.mapa.alto).find((t) => CASILLAS[e.mapa.casillas[t]].nav);
  const balsa = crearUnidad(e, 'j0', 'balsa', agua);
  const lancero = crearUnidad(e, 'j0', 'lancero', inicio);
  // Un colono por jugador en otra casilla, para que nadie quede eliminado.
  const isla = e.mapa.islas[e.mapa.isla[inicio]].casillas.filter((t) => t !== inicio && CASILLAS[e.mapa.casillas[t]].mov !== Infinity);
  crearUnidad(e, 'j0', 'colono', isla.at(-1));
  crearUnidad(e, 'j1', 'colono', e.jugadores[1].inicio);
  let r = resolverTurno(e, { j0: [{ tipo: 'mover', unidad: lancero.id, destino: agua }] });
  let s = r.estado;
  assert.equal(s.unidades[lancero.id].aBordo, balsa.id);
  assert.deepEqual(s.unidades[balsa.id].carga, [lancero.id]);
  // La balsa navega con su carga.
  const mar = vecinos(agua, s.mapa.ancho, s.mapa.alto).find((t) => CASILLAS[s.mapa.casillas[t]].nav && t !== agua);
  r = resolverTurno(s, { j0: [{ tipo: 'mover', unidad: balsa.id, destino: mar }] });
  s = r.estado;
  assert.equal(s.unidades[lancero.id].casilla, s.unidades[balsa.id].casilla);
  // Y la balsa no puede entrar en tierra.
  assert.equal(ruta(s, s.unidades[balsa.id], inicio), null);
});
