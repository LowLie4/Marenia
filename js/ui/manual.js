// Manual «Cómo se juega». Se genera a partir del catálogo para que nunca se desfase.
import {
  CASILLAS, RECURSOS, ESPECIALES, UNIDADES, EDIFICIOS, TECNOLOGIAS, LUGARES, rendimientoCasilla,
} from '../rules/data.js';
import { COLOR_CASILLA } from './minimapa.js';
import { textoRendimiento, escapar } from './info.js';

export const SECCIONES = [
  { id: 'basico', nombre: 'Lo básico' },
  { id: 'controles', nombre: 'Controles' },
  { id: 'mapa', nombre: 'El mapa' },
  { id: 'recursos', nombre: 'Recursos' },
  { id: 'ciudades', nombre: 'Ciudades' },
  { id: 'unidades', nombre: 'Unidades' },
  { id: 'tecnologias', nombre: 'Tecnologías' },
  { id: 'turnos', nombre: 'Turnos y victoria' },
];

const pronto = (fase) => `<p class="aviso-fase">🛠️ Esto aún no se puede jugar: llega en la <b>fase ${fase}</b> del desarrollo.</p>`;

const coste = (c) => textoRendimiento({ comida: 0, madera: 0, piedra: 0, oro: 0, ...c });
const nombreTec = (id) => (id ? TECNOLOGIAS[id].nombre : '—');

export const CONTROLES = [
  ['Clic izquierdo', 'Seleccionar casilla, unidad o ciudad'],
  ['Clic derecho', 'Orden por defecto: mover o atacar'],
  ['Arrastrar con botón derecho o central', 'Desplazar la cámara'],
  ['W A S D / flechas', 'Mover la cámara'],
  ['Rueda del ratón', 'Zoom'],
  ['Q / E', 'Girar la cámara'],
  ['Doble clic', 'Centrar la cámara en una casilla'],
  ['H', 'Volver a tu isla'],
  ['G', 'Mostrar u ocultar la rejilla'],
  ['?', 'Ver los controles'],
  ['Esc', 'Cancelar, cerrar o abrir el menú'],
  ['Espacio', 'Siguiente unidad sin órdenes (fase 2)'],
  ['Intro', 'Terminar el turno (fase 2)'],
  ['F · B · T · D', 'Fundar · Construir · Tecnologías · Diplomacia (más adelante)'],
];

export function tablaControles() {
  return `<table class="tabla"><tbody>${CONTROLES.map(([k, v]) => `<tr><td>${k.split(' / ').map((x) => `<kbd>${x}</kbd>`).join(' / ')}</td><td>${v}</td></tr>`).join('')}</tbody></table>`;
}

const CONTENIDO = {
  basico: () => `
    <h3>¿Qué es Marenia?</h3>
    <p>Un juego de estrategia por turnos para 2 a 6 jugadores en un archipiélago generado al azar.
    Cada jugador empieza en su propia isla con un colono, un explorador y un lancero.</p>
    <h3>Las cuatro «e»</h3>
    <ul>
      <li>🧭 <b>Explorar</b>: descubre islas, ruinas y pecios. Lo que no ven tus unidades queda bajo la niebla.</li>
      <li>🏘️ <b>Expandirse</b>: funda ciudades con colonos y cruza el mar en barco hacia otras islas.</li>
      <li>⚒️ <b>Explotar</b>: trabaja las casillas, construye edificios e investiga tecnologías.</li>
      <li>⚔️ <b>Exterminar</b>: conquista ciudades enemigas… o gana por prestigio o con la gran maravilla.</li>
    </ul>
    <h3>Turnos simultáneos</h3>
    <p>Todos los jugadores dan sus órdenes <b>a la vez</b> y después se resuelven todas juntas en un orden fijo.
    Así nadie espera a nadie y las partidas duran entre 45 y 90 minutos.</p>
    <h3>¿Qué se puede hacer ya?</h3>
    <p>El juego está en desarrollo. Ahora mismo puedes generar archipiélagos, explorarlos con la cámara y
    consultar la información de cada casilla. Las ciudades, los turnos y el combate llegan en las próximas fases.</p>`,

  controles: () => `<p>Marenia se juega con <b>teclado y ratón</b>.</p>${tablaControles()}`,

  mapa: () => `
    <p>El mapa es una cuadrícula de hexágonos. Cada casilla <b>rinde</b> recursos a la ciudad que la trabaja,
    tiene un <b>coste de movimiento</b> por tierra y puede dar <b>bonus de defensa</b>.</p>
    <table class="tabla"><thead><tr><th></th><th>Casilla</th><th>Rinde</th><th>Movimiento</th><th>Defensa</th></tr></thead><tbody>
    ${Object.entries(CASILLAS).map(([id, c]) => `<tr>
      <td><span class="muestra" style="background:${COLOR_CASILLA[id]}"></span></td>
      <td><b>${c.nombre}</b></td>
      <td>${textoRendimiento(rendimientoCasilla(id))}</td>
      <td>${c.agua ? (c.nav ? 'Navegable' : 'No navegable') : c.mov === Infinity ? 'No se puede pisar' : c.mov}</td>
      <td>${c.defensa ? `+${Math.round(c.defensa * 100)} %` : '—'}</td></tr>`).join('')}
    </tbody></table>
    <h3>Islas</h3>
    <p>Cada jugador empieza en una isla mediana para él solo, con el mismo reparto de terreno y recursos
    que los demás. Las islas pequeñas del centro son más ricas: por ellas merece la pena pelear.</p>
    <h3>Lugares por explorar</h3>
    <ul>${Object.values(LUGARES).map((l) => `<li><b>${l.nombre}</b> (${l.en === 'agua' ? 'en el mar' : 'en tierra'}): la primera unidad que llegue consigue un premio al azar: recursos, una unidad o un mapa de la zona.</li>`).join('')}</ul>`,

  recursos: () => `
    <table class="tabla"><tbody>
      <tr><td>${RECURSOS.comida.icono} <b>Comida</b></td><td>Hace crecer las ciudades y mantiene a muchas unidades.</td></tr>
      <tr><td>${RECURSOS.madera.icono} <b>Madera</b></td><td>Para barcos y edificios.</td></tr>
      <tr><td>${RECURSOS.piedra.icono} <b>Piedra</b></td><td>Para edificios y defensas.</td></tr>
      <tr><td>${RECURSOS.oro.icono} <b>Oro</b></td><td>Para tecnologías, comercio y mercenarios; mantiene a los barcos de guerra.</td></tr>
    </tbody></table>
    <p>La barra de arriba muestra lo que tienes y lo que ganarás el próximo turno.</p>
    <h3>Recursos especiales</h3>
    <table class="tabla"><thead><tr><th>Recurso</th><th>Aparece en</th><th>Rinde de más</th></tr></thead><tbody>
    ${Object.values(ESPECIALES).map((e) => `<tr><td><b>${e.nombre}</b></td><td>${e.en.map((c) => CASILLAS[c].nombre).join(', ')}</td><td>${textoRendimiento({ comida: 0, madera: 0, piedra: 0, oro: 0, ...e.rinde })}</td></tr>`).join('')}
    </tbody></table>`,

  ciudades: () => `${pronto(2)}
    <ul>
      <li>Se fundan con un <b>colono</b> en una casilla de tierra a <b>3 casillas o más</b> de otra ciudad.</li>
      <li>Trabajan las casillas de alrededor (radio 1 y, al crecer, radio 2) y crecen con la comida.</li>
      <li>Construyen <b>un edificio o unidad a la vez</b>, que tarda varios turnos.</li>
      <li>Una ciudad conquistada pasa al conquistador. Conservar tu capital da prestigio extra.</li>
    </ul>
    <h3>Edificios</h3>
    <table class="tabla"><thead><tr><th>Edificio</th><th>Coste</th><th>Turnos</th><th>Necesita</th><th>Efecto</th></tr></thead><tbody>
    ${Object.values(EDIFICIOS).map((e) => `<tr><td><b>${e.nombre}</b></td><td>${coste(e.coste)}</td><td>${e.turnos}</td><td>${nombreTec(e.requiere)}</td><td>${escapar(e.efecto)}</td></tr>`).join('')}
    </tbody></table>`,

  unidades: () => `${pronto('2 a 4')}
    <ul>
      <li>Las unidades de tierra cruzan el mar <b>embarcadas</b> en una balsa o una carabela. Desembarcar gasta todo el movimiento del turno.</li>
      <li>Hace falta un <b>puerto</b> en la ciudad para construir barcos.</li>
      <li>Antes de atacar verás la previsión del combate («ganas ~70 %»). Cuentan el terreno, las murallas y el apoyo de las unidades vecinas.</li>
    </ul>
    <table class="tabla"><thead><tr><th>Unidad</th><th>❤</th><th>⚔</th><th>🛡</th><th>👣</th><th>👁</th><th>Coste</th><th>Mant.</th><th>Necesita</th></tr></thead><tbody>
    ${Object.values(UNIDADES).map((u) => `<tr><td><b>${u.nombre}</b>${u.medio === 'mar' ? ' ⛵' : ''}${u.carga ? ` <small>(lleva ${u.carga})</small>` : ''}${u.alcance ? ` <small>(alcance ${u.alcance})</small>` : ''}</td>
      <td>${u.vida}</td><td>${u.ataque}</td><td>${u.defensa}</td><td>${u.mov}</td><td>${u.vision}</td>
      <td>${coste(u.coste)}</td><td>${coste(u.mant)}</td><td>${nombreTec(u.requiere)}</td></tr>`).join('')}
    </tbody></table>
    <p><small>❤ vida · ⚔ ataque · 🛡 defensa · 👣 movimiento · 👁 visión</small></p>`,

  tecnologias: () => `${pronto(8)}
    <p>Se investigan con <b>oro</b> a lo largo de varios turnos. Cada una desbloquea algo concreto.</p>
    <div class="ramas">${['mar', 'guerra', 'prosperidad'].map((rama) => `
      <div class="rama"><h3>${{ mar: '⛵ Mar', guerra: '⚔️ Guerra', prosperidad: '🌾 Prosperidad' }[rama]}</h3>
      ${Object.values(TECNOLOGIAS).filter((t) => t.rama === rama).map((t) => `
        <div class="tec"><b>${t.nombre}</b> <small>🪙 ${t.coste} · ${t.turnos} turnos</small><br>
        ${escapar(t.da)}${t.previas.length ? `<br><small>Antes: ${t.previas.map(nombreTec).join(', ')}</small>` : ''}</div>`).join('')}
      </div>`).join('')}</div>`,

  turnos: () => `${pronto('2 a 8')}
    <h3>Fase de órdenes</h3>
    <p>Todos planean a la vez: mover (verás la ruta y los turnos que tardará), atacar, fundar, construir,
    investigar, comerciar o proponer tratos. Puedes cambiar tus órdenes hasta pulsar «Terminar turno».
    Si el tiempo se acaba, se juegan las órdenes dadas hasta entonces.</p>
    <h3>Fase de resolución</h3>
    <ol>
      <li>Diplomacia: tratos aceptados y declaraciones de guerra.</li>
      <li>Movimientos, por pasos y a la vez. Si dos unidades enemigas quieren la misma casilla o se cruzan, combaten.</li>
      <li>Ataques a distancia y asedios.</li>
      <li>Combates cuerpo a cuerpo.</li>
      <li>Conquistas y fundaciones.</li>
      <li>Producción, crecimiento, construcción e investigación.</li>
      <li>Exploración de ruinas, eventos y comprobación de la victoria.</li>
    </ol>
    <p>Después verás una repetición animada y un registro de lo que ha pasado.</p>
    <h3>Diplomacia</h3>
    <p>Entre cada pareja de jugadores hay <b>guerra</b>, <b>paz</b> o <b>alianza</b> (con visión compartida).
    Se pueden proponer tratos: intercambiar recursos, paz, alianza o paso por territorio. Romper la paz cuesta prestigio.</p>
    <h3>Cómo se gana</h3>
    <ul>
      <li>🏆 <b>Prestigio</b>: el primero en llegar a la meta. Dan prestigio las ciudades, la población, los templos, las tecnologías, las islas controladas enteras y las batallas ganadas.</li>
      <li>🗼 <b>Gran maravilla</b>: terminar el ${EDIFICIOS.maravilla.nombre} y conservarlo 3 turnos.</li>
      <li>⚔️ <b>Conquista</b>: ser el último con ciudades.</li>
      <li>⏳ <b>Límite de turnos</b>: al llegar al límite, gana quien tenga más prestigio.</li>
    </ul>`,
};

/** Monta el manual dentro de `caja`, con pestañas. */
export function montarManual(caja, seccion = 'basico') {
  caja.innerHTML = `<nav class="pestanas">${SECCIONES.map((s) => `<button data-sec="${s.id}">${s.nombre}</button>`).join('')}</nav><div class="contenido-manual"></div>`;
  const mostrar = (id) => {
    caja.querySelectorAll('.pestanas button').forEach((b) => b.classList.toggle('activa', b.dataset.sec === id));
    const cont = caja.querySelector('.contenido-manual');
    cont.innerHTML = CONTENIDO[id]();
    cont.scrollTop = 0;
  };
  caja.querySelectorAll('.pestanas button').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.sec)));
  mostrar(seccion);
}
