// Partida en red con el transporte local (BroadcastChannel, también disponible en Node):
// sala, inicio, niebla en lo que se manda, órdenes ajenas rechazadas, turno simultáneo y chat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PartidaRed } from '../js/net/red.js';
import { EVENTOS_RED, limpiarCodigo } from '../js/net/protocolo.js';
import { visibles } from '../js/rules/fog.js';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(cond, ms = 4000) {
  const fin = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fin) throw new Error('tiempo agotado');
    await espera(20);
  }
}

/** Interfaz falsa: guarda lo que recibe como haría Juego. */
function oyente(red, pid, vista) {
  const o = { yo: pid, vista, listo: false, turnos: [], estados: [], paquete: () => [], ordenesCambiadas() {}, alTurno(r) { this.turnos.push(r); this.vista = r.vista; }, alEstado(d) { this.estados.push(d); } };
  red.oyente = o;
  return o;
}

test('los eventos de red no cambian de nombre (solo se añaden al final)', () => {
  assert.deepEqual(EVENTOS_RED.slice(0, 11), ['unirse', 'sala', 'rechazo', 'vista', 'ordenes', 'listo', 'turno', 'estado', 'chat', 'respaldo', 'anfitrion']);
  assert.equal(limpiarCodigo(' ab-cd '), 'ABCD');
  assert.equal(limpiarCodigo('abc'), null);
});

test('anfitrión y cliente juegan un turno; el cliente solo recibe lo que ve', async () => {
  const codigo = `T${Date.now() % 100000}`.replace(/\d/g, (d) => 'ABCDEFGHJK'[d]);
  let empezo = null;
  const anf = new PartidaRed({ codigo, local: true, clave: 'clave-ana', nombre: 'Ana', color: 'rojo' });
  const cli = new PartidaRed({ codigo, local: true, clave: 'clave-bea', nombre: 'Bea', color: 'rojo', alEmpezar: (d) => { empezo = d; } });
  const chats = [];
  anf.alChat = (m) => chats.push(m);
  try {
    await anf.crear({ jugadores: 3, nivelBots: 'normal', duracion: 40, temporizador: 0, pequeno: false });
    await cli.unirse();
    await hasta(() => anf.plazas.length === 2);
    assert.equal(anf.plazas[1].color !== 'rojo', true, 'colores distintos');
    anf.empezar(12345);
    await hasta(() => empezo);
    assert.equal(empezo.pid, 'j1');
    assert.equal(anf.estado.jugadores[2].bot.nivel, 'normal', 'el hueco libre lo lleva un bot');
    // Niebla: el cliente no recibe unidades ni ciudades que no ve.
    const ve = visibles(anf.estado, 'j1');
    for (const u of Object.values(empezo.vista.unidades)) assert.ok(u.dueno === 'j1' || ve.has(u.casilla));
    assert.equal(empezo.vista.jugadores[0].recursos, null, 'no ve los recursos ajenos');
    const oA = oyente(anf, 'j0', anf.vista());
    const oB = oyente(cli, 'j1', empezo.vista);
    // Orden tramposa: el cliente intenta mover una unidad del anfitrión.
    const ajena = Object.values(anf.estado.unidades).find((u) => u.dueno === 'j0');
    const propia = Object.values(anf.estado.unidades).find((u) => u.dueno === 'j1' && u.tipo === 'colono');
    cli.listo([{ tipo: 'mover', unidad: ajena.id, destino: ajena.casilla + 1 }, { tipo: 'fundar', unidad: propia.id }], 1);
    await hasta(() => anf.listos.has('j1'));
    assert.equal(anf.estado.turno, 1, 'espera al anfitrión');
    anf.listo([], 1);
    await hasta(() => oB.turnos.length === 1 && oA.turnos.length === 1);
    assert.equal(anf.estado.turno, 2);
    assert.equal(oB.turnos[0].vista.turno, 2);
    assert.ok(oB.turnos[0].rechazadas.some((r) => /no es tuya/.test(r.motivo)));
    assert.ok(Object.values(anf.estado.ciudades).some((c) => c.dueno === 'j1'), 'el cliente fundó su ciudad');
    assert.equal(anf.estado.unidades[ajena.id].casilla, ajena.casilla, 'la unidad ajena no se movió');
    // Chat privado: llega al destinatario y no a terceros.
    cli.chatear('hola, Ana', 'j0');
    await hasta(() => chats.length === 1);
    assert.equal(chats[0].de, 'j1');
    assert.equal(chats[0].texto, 'hola, Ana');
  } finally {
    anf.salir();
    cli.salir();
  }
});
