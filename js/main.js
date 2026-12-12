// Arranque, menús y bucle de la interfaz.
import { VERSION, CHANGELOG } from './version.js';
import { semillaNueva } from './rng.js';
import { crearPartida } from './rules/state.js';
import { RECURSOS, IDS_RECURSOS } from './rules/data.js';
import { Escena } from './view/escena.js';
import { Minimapa } from './ui/minimapa.js';
import { infoCasilla, escapar } from './ui/info.js';
import { CLAVES, leer, escribir } from './storage.js';

const $ = (sel) => document.querySelector(sel);

const AJUSTES_POR_DEFECTO = { sombras: true, densidad: 1, calidad: 'alta', rejilla: true };
const ajustes = { ...AJUSTES_POR_DEFECTO, ...leer(CLAVES.ajustes, {}) };

const app = {
  estado: null,
  escena: null,
  minimapa: null,
  yo: 'j0', // jugador local
};

function iniciar() {
  $('#version').textContent = VERSION;
  $('#btn-rapida').addEventListener('click', () => empezar({ jugadores: 2, pequeno: true }));
  $('#btn-nueva').addEventListener('click', () => {
    const f = $('#form-nueva');
    f.hidden = !f.hidden;
  });
  $('#form-nueva').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = Number($('#op-jugadores').value);
    const texto = $('#op-semilla').value.trim();
    const semilla = texto ? Number(texto.replace(/\D/g, '')) >>> 0 : undefined;
    empezar({ jugadores: n, semilla });
  });
  $('#ver-cambios').addEventListener('click', (e) => {
    e.preventDefault();
    $('#lista-cambios').innerHTML = CHANGELOG.map((c) => `<h3>v${c.version} · ${escapar(c.titulo)} <small>${c.fecha}</small></h3><ul>${c.cambios.map((x) => `<li>${escapar(x)}</li>`).join('')}</ul>`).join('');
    $('#cambios').hidden = false;
  });
  document.querySelectorAll('.capa .cerrar').forEach((b) => b.addEventListener('click', () => { b.closest('.capa').hidden = true; }));
  $('#btn-ayuda').addEventListener('click', () => { $('#ayuda').hidden = false; });
  $('#btn-menu').addEventListener('click', volverAlMenu);
  window.addEventListener('keydown', alPulsarTecla);
  window.__mareniaLista = true;
}

function empezar({ jugadores, semilla, pequeno = false }) {
  const s = semilla || semillaNueva();
  const lista = [{ nombre: leer(CLAVES.nombre, 'Tú') }];
  for (let k = 1; k < jugadores; k++) lista.push({ nombre: `Bot ${k}`, bot: { nivel: 'normal', personalidad: null } });
  app.estado = crearPartida({ semilla: s, jugadores: lista, opciones: { pequeno } });
  console.info(`Marenia: partida nueva con semilla ${s}`);
  montarPartida();
}

function montarPartida() {
  app.escena?.destruir();
  $('#menu').hidden = true;
  ['#barra', '#panel-sel', '#panel-mini'].forEach((s) => { $(s).hidden = false; });
  app.escena = new Escena($('#juego'), app.estado, ajustes, {
    alPasar: mostrarTooltip,
    alSeleccionar: mostrarSeleccion,
    alOrdenar: () => {},
  });
  app.minimapa = new Minimapa($('#minimapa'), app.estado, (t) => app.escena.centrarEn(t));
  const yo = app.estado.jugadores.find((j) => j.id === app.yo);
  app.escena.centrarEn(yo.inicio);
  app.escena.control.objetivo.copy(app.escena.control.destino);
  mostrarSeleccion(-1);
  actualizarBarra();
  bucleInterfaz();
}

function volverAlMenu() {
  app.escena?.destruir();
  app.escena = null;
  ['#barra', '#panel-sel', '#panel-mini', '#tooltip'].forEach((s) => { $(s).hidden = true; });
  $('#menu').hidden = false;
}

function actualizarBarra() {
  const yo = app.estado.jugadores.find((j) => j.id === app.yo);
  $('#recursos').innerHTML = IDS_RECURSOS.map((r) => `<span class="rec" title="${RECURSOS[r].nombre}">${RECURSOS[r].icono} <b>${yo.recursos[r]}</b> <small class="saldo">+0</small></span>`).join('');
  $('#turno').textContent = `Turno ${app.estado.turno}`;
}

function mostrarTooltip(t, raton) {
  const tip = $('#tooltip');
  if (t < 0 || !raton) { tip.hidden = true; return; }
  tip.innerHTML = infoCasilla(app.estado, t);
  tip.hidden = false;
  const x = Math.min(raton.x + 18, window.innerWidth - tip.offsetWidth - 8);
  const y = Math.min(raton.y + 18, window.innerHeight - tip.offsetHeight - 8);
  tip.style.transform = `translate(${x}px, ${y}px)`;
}

function mostrarSeleccion(t) {
  const panel = $('#panel-sel');
  if (t < 0) {
    panel.innerHTML = '<p class="vacio">Haz clic en una casilla para ver qué hay.<br><small>Pulsa <kbd>?</kbd> para ver los controles.</small></p>';
    return;
  }
  panel.innerHTML = infoCasilla(app.estado, t);
}

function alPulsarTecla(e) {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === 'Escape') {
    const abierta = [...document.querySelectorAll('.capa')].find((c) => !c.hidden && c.id !== 'menu' && c.id !== 'error-fatal');
    if (abierta) abierta.hidden = true;
    else if (app.escena) { app.escena.seleccionar(-1); mostrarSeleccion(-1); }
  } else if (e.key === '?') {
    $('#ayuda').hidden = !$('#ayuda').hidden;
  } else if (e.key.toLowerCase() === 'g' && app.escena) {
    ajustes.rejilla = !ajustes.rejilla;
    app.escena.ponerRejilla(ajustes.rejilla);
    escribir(CLAVES.ajustes, ajustes);
  }
}

function bucleInterfaz() {
  if (!app.escena) return;
  const o = app.escena.control.objetivo;
  app.minimapa.dibujar(app.estado, app.escena.mapa3d.casillaEn(o.x, o.z));
  setTimeout(() => requestAnimationFrame(bucleInterfaz), 120);
}

try {
  iniciar();
} catch (err) {
  window.mostrarErrorFatal?.(err.stack || err);
}
