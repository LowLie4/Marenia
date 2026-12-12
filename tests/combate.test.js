import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partida, vaciar, parTierra, crearUnidad } from './ayuda.js';
import { prever, combatir, fuerzas } from '../js/rules/combat.js';
import { crearRng } from '../js/rng.js';
import { resolverTurno } from '../js/rules/resolve.js';

function escenario(terreno = 'llanura') {
  const e = vaciar(partida(42));
  const [a, b] = parTierra(e);
  e.mapa.casillas[a] = 'llanura';
  e.mapa.casillas[b] = terreno;
  const at = crearUnidad(e, 'j0', 'lancero', a);
  const df = crearUnidad(e, 'j1', 'lancero', b);
  return { e, at, df, a, b };
}

test('la previsión coincide con la fórmula del combate', () => {
  const { e, at, df } = escenario();
  const pv = prever(e, at, df);
  let gana = 0, muere = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const a = { ...at }, d = { ...df };
    const r = combatir(e, a, d, crearRng(i));
    const pierdeA = at.vida - a.vida, pierdeD = df.vida - d.vida;
    if (r.muereDefensor || (!r.muereAtacante && pierdeD > pierdeA)) gana++;
    if (r.muereDefensor) muere++;
  }
  assert.ok(Math.abs(gana / N - pv.gana) < 0.03, `simulado ${gana / N} vs previsto ${pv.gana}`);
  assert.ok(Math.abs(muere / N - pv.muereDefensor) < 0.03);
});

test('el terreno y las murallas ayudan al defensor', () => {
  const llano = escenario('llanura');
  const colina = escenario('colina');
  assert.ok(prever(colina.e, colina.at, colina.df).gana < prever(llano.e, llano.at, llano.df).gana);
  // Ciudad con muralla
  const c = escenario('llanura');
  c.e.ciudades.c1 = { id: 'c1', dueno: 'j1', fundador: 'j1', casilla: c.b, nombre: 'X', poblacion: 1, comidaAcum: 0, edificios: [], obra: null, capital: true };
  const sinMuralla = prever(c.e, c.at, c.df).gana;
  c.e.ciudades.c1.edificios.push('muralla');
  const conMuralla = prever(c.e, c.at, c.df).gana;
  assert.ok(conMuralla < sinMuralla && sinMuralla < prever(llano.e, llano.at, llano.df).gana);
  // Las catapultas ignoran la muralla.
  const cat = crearUnidad(c.e, 'j0', 'catapulta', c.a);
  assert.ok(fuerzas(c.e, cat, c.df).fd < fuerzas(c.e, c.at, c.df).fd);
});

test('al resolver, el combate usa la semilla del turno y es reproducible', () => {
  const { e, at, b } = escenario();
  const r1 = resolverTurno(e, { j0: [{ tipo: 'atacar', unidad: at.id, objetivo: b }] });
  const r2 = resolverTurno(e, { j0: [{ tipo: 'atacar', unidad: at.id, objetivo: b }] });
  assert.deepEqual(r1, r2);
  assert.ok(r1.sucesos.some((s) => s.tipo === 'combate'));
});

test('atacar a quien está en paz le declara la guerra', () => {
  const { e, at, b } = escenario();
  e.diplomacia['j0|j1'] = 'paz';
  const r = resolverTurno(e, { j0: [{ tipo: 'atacar', unidad: at.id, objetivo: b }] });
  assert.equal(r.estado.diplomacia['j0|j1'], 'guerra');
});

test('una ciudad sin defensores se conquista', () => {
  const { e, at, b, df } = escenario();
  delete e.unidades[df.id];
  e.ciudades.c1 = { id: 'c1', dueno: 'j1', fundador: 'j1', casilla: b, nombre: 'Ciudadela', poblacion: 2, comidaAcum: 0, edificios: [], obra: null, capital: true };
  const r = resolverTurno(e, { j0: [{ tipo: 'atacar', unidad: at.id, objetivo: b }] });
  assert.equal(r.estado.ciudades.c1.dueno, 'j0');
  assert.equal(r.estado.unidades[at.id].casilla, b);
});
