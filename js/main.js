// Arranque, menús y bucle de la interfaz.
import { VERSION, CHANGELOG } from './version.js';
import { semillaNueva } from './rng.js';
import { crearPartida } from './rules/state.js';
import { RECURSOS, IDS_RECURSOS, NOMBRES_BOTS } from './rules/data.js';
import { Escena } from './view/escena.js';
import { Minimapa } from './ui/minimapa.js';
import { infoCasilla, escapar, colorJugador } from './ui/info.js';
import { $, $$, abrirCapa, cerrarCapa, cerrarCapaSuperior, hayCapaAbierta, aviso, confirmar } from './ui/dom.js';
import { montarManual, tablaControles } from './ui/manual.js';
import { cargarAjustes, enlazarAjustes } from './ui/ajustes.js';
import { PantallaNueva } from './ui/nueva-partida.js';
import { Tutorial } from './ui/tutorial.js';
import { SEMILLA_TUTORIAL } from './ui/pasos-tutorial.js';
import { CLAVES, leer, escribir } from './storage.js';

/** Semilla del archipiélago que se ve de fondo en el menú. */
const SEMILLA_VITRINA = 7310;

const DESCRIPCION_RECURSO = {
  comida: 'Hace crecer las ciudades y mantiene a las unidades',
  madera: 'Para barcos y edificios',
  piedra: 'Para edificios y defensas',
  oro: 'Para tecnologías, comercio y mercenarios',
};

const ajustes = cargarAjustes();

const app = {
  modo: 'menu', // 'menu' | 'partida' | 'tutorial'
  estado: null,
  escena: null,
  minimapa: null,
  tutorial: null,
  yo: 'j0', // jugador local
  bucle: 0, // id del bucle de interfaz activo
};

function iniciar() {
  $('#version').textContent = VERSION;
  $('#tabla-controles').innerHTML = tablaControles();

  // Menú principal
  $('#btn-rapida').addEventListener('click', partidaRapida);
  $('#btn-nueva').addEventListener('click', () => { pantallaNueva.abrir(); abrirCapa('nueva'); });
  $('#btn-tutorial').addEventListener('click', empezarTutorial);
  $('#btn-como').addEventListener('click', () => abrirManual());
  $('#btn-ajustes-menu').addEventListener('click', () => abrirCapa('ajustes'));
  $('#ver-cambios').addEventListener('click', (e) => {
    e.preventDefault();
    $('#lista-cambios').innerHTML = CHANGELOG.map((c) => `<h3>v${c.version} · ${escapar(c.titulo)} <small>${c.fecha}</small></h3><ul>${c.cambios.map((x) => `<li>${escapar(x)}</li>`).join('')}</ul>`).join('');
    abrirCapa('cambios');
  });

  // Barra superior y pausa
  $('#btn-manual').addEventListener('click', () => abrirManual());
  $('#btn-ayuda').addEventListener('click', () => abrirCapa('ayuda'));
  $('#btn-ajustes').addEventListener('click', () => abrirCapa('ajustes'));
  $('#btn-menu').addEventListener('click', () => abrirCapa('pausa'));
  $$('#pausa [data-abrir]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.abrir === 'manual') abrirManual();
    else abrirCapa(b.dataset.abrir);
  }));
  $('#btn-salir').addEventListener('click', async () => {
    const ok = await confirmar('¿Salir al menú principal?', app.modo === 'tutorial'
      ? 'Saldrás del tutorial. Puedes repetirlo cuando quieras desde el menú.'
      : 'Se perderá la partida actual (guardar partidas llega en una fase posterior).', { si: 'Salir', no: 'Seguir jugando' });
    if (ok) volverAlMenu();
  });
  $$('.capa .cerrar').forEach((b) => b.addEventListener('click', () => { b.closest('.capa').hidden = true; }));

  // Controles de cámara junto al minimapa
  $('#controles-camara').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cam]');
    if (!b || !app.escena) return;
    const c = app.escena.control;
    ({
      mas: () => c.zoom(1 / 1.35),
      menos: () => c.zoom(1.35),
      norte: () => c.norte(),
      inicio: irAInicio,
      rejilla: alternarRejilla,
    })[b.dataset.cam]();
  });

  enlazarAjustes(ajustes, (a, graficos) => {
    if (app.escena) app.escena.control.velocidad = a.velocidadCamara;
    if (app.escena) app.escena.ponerRejilla(a.rejilla);
    if (graficos) rehacerEscena();
  });
  $('#aj-tutorial').addEventListener('click', () => {
    escribir(CLAVES.tutorial, false);
    aviso('Te ofreceremos el tutorial en tu próxima partida rápida.');
  });

  window.addEventListener('keydown', alPulsarTecla);
  montarVitrina();
  window.__mareniaLista = true;
  window.__marenia = app; // para depurar desde la consola y para las pruebas automáticas
}

const pantallaNueva = new PantallaNueva(({ jugadores, semilla, pequeno }) => {
  cerrarCapa('nueva');
  empezar({ jugadores, semilla, pequeno });
});

// ---------- Fondo del menú ----------

function montarVitrina() {
  desmontarEscena();
  const estado = crearPartida({ semilla: SEMILLA_VITRINA, jugadores: [{}, {}, {}, {}] });
  app.estado = estado;
  app.escena = new Escena($('#juego'), estado, { ...ajustes, vitrina: true, rejilla: false });
  const { ancho, alto } = estado.mapa;
  const [x, z] = app.escena.mapa3d.centro(Math.floor(alto / 2) * ancho + Math.floor(ancho / 2));
  app.escena.control.objetivo.set(x, 0, z);
}

function desmontarEscena() {
  app.escena?.destruir();
  app.escena = null;
  app.minimapa?.destruir();
  app.minimapa = null;
}

// ---------- Partidas ----------

async function partidaRapida() {
  if (!leer(CLAVES.tutorial, false)) {
    escribir(CLAVES.tutorial, true);
    const hacer = await confirmar('¿Es tu primera vez en Marenia?', 'Un tutorial de 3 minutos te enseña a moverte por el mapa y a leer lo que ves.', { si: '🎓 Hacer el tutorial', no: 'Jugar directamente' });
    if (hacer) { empezarTutorial(); return; }
  }
  const nombre = leer(CLAVES.nombre, 'Tú');
  empezar({
    jugadores: [{ nombre }, { nombre: NOMBRES_BOTS[0], bot: { nivel: 'normal', personalidad: null } }],
    pequeno: true,
  });
}

function empezar({ jugadores, semilla, pequeno = false }, modo = 'partida') {
  const s = semilla || semillaNueva();
  app.estado = crearPartida({ semilla: s, jugadores, opciones: { pequeno } });
  app.modo = modo;
  console.info(`Marenia: partida nueva con semilla ${s}`);
  montarPartida();
  if (modo === 'partida') aviso(`Semilla del mapa: ${s}`);
}

function empezarTutorial() {
  escribir(CLAVES.tutorial, true);
  const nombre = leer(CLAVES.nombre, 'Tú');
  empezar({ jugadores: [{ nombre }, { nombre: NOMBRES_BOTS[0], bot: { nivel: 'normal', personalidad: null } }], semilla: SEMILLA_TUTORIAL, pequeno: true }, 'tutorial');
  app.tutorial = new Tutorial({
    escena: () => app.escena,
    estado: app.estado,
    yo: app.yo,
    alTerminar: (motivo, siguiente) => {
      app.tutorial = null;
      app.modo = 'partida';
      if (siguiente === 'jugar') partidaRapida();
      else if (siguiente === 'menu') volverAlMenu();
      else aviso('Tutorial terminado. Puedes repetirlo desde el menú principal.');
    },
  });
  app.tutorial.empezar();
}

function montarPartida() {
  desmontarEscena();
  $$('.capa').forEach((c) => { if (c.id !== 'error-fatal') c.hidden = true; });
  ['#barra', '#panel-sel', '#panel-mini'].forEach((s) => { $(s).hidden = false; });
  app.escena = new Escena($('#juego'), app.estado, ajustes, {
    alPasar: mostrarTooltip,
    alSeleccionar: (t) => { mostrarSeleccion(t); app.tutorial?.seleccion(t); },
    alOrdenar: () => {},
    alCentrar: () => app.tutorial?.notificar('centrar'),
  });
  app.minimapa = new Minimapa($('#minimapa'), app.estado, (t) => {
    app.escena.centrarEn(t);
    app.tutorial?.notificar('minimapa');
  });
  const yo = app.estado.jugadores.find((j) => j.id === app.yo);
  app.escena.centrarEn(yo.inicio);
  app.escena.control.objetivo.copy(app.escena.control.destino);
  mostrarSeleccion(-1);
  actualizarBarra();
  bucleInterfaz();
}

/** Rehace la escena (tras cambiar ajustes gráficos) conservando la cámara y la selección. */
function rehacerEscena() {
  if (!app.escena) return;
  if (app.modo === 'menu') { montarVitrina(); return; }
  const cam = app.escena.estadoCamara();
  const sel = app.escena.casillaSel;
  const minimapa = app.minimapa;
  app.escena.destruir();
  app.escena = new Escena($('#juego'), app.estado, ajustes, {
    alPasar: mostrarTooltip,
    alSeleccionar: (t) => { mostrarSeleccion(t); app.tutorial?.seleccion(t); },
    alOrdenar: () => {},
    alCentrar: () => app.tutorial?.notificar('centrar'),
  });
  app.minimapa = minimapa;
  app.escena.ponerCamara(cam);
  app.escena.seleccionar(sel);
  aviso('Ajustes gráficos aplicados');
}

function volverAlMenu() {
  app.tutorial?.destruir();
  app.tutorial = null;
  app.modo = 'menu';
  ['#barra', '#panel-sel', '#panel-mini', '#tooltip'].forEach((s) => { $(s).hidden = true; });
  $$('.capa').forEach((c) => { if (c.id !== 'error-fatal') c.hidden = true; });
  $('#menu').hidden = false;
  montarVitrina();
}

function irAInicio() {
  if (!app.escena || app.modo === 'menu') return;
  const yo = app.estado.jugadores.find((j) => j.id === app.yo);
  app.escena.centrarEn(yo.inicio);
  app.tutorial?.notificar('inicio');
}

function alternarRejilla() {
  ajustes.rejilla = !ajustes.rejilla;
  app.escena?.ponerRejilla(ajustes.rejilla);
  escribir(CLAVES.ajustes, ajustes);
  $('#form-ajustes').rejilla.checked = ajustes.rejilla;
  aviso(ajustes.rejilla ? 'Rejilla visible' : 'Rejilla oculta');
  app.tutorial?.notificar('rejilla');
}

function abrirManual(seccion) {
  montarManual($('#contenido-manual'), seccion);
  abrirCapa('manual');
}

// ---------- Interfaz ----------

function actualizarBarra() {
  const yo = app.estado.jugadores.find((j) => j.id === app.yo);
  $('#jugador').innerHTML = `<span class="punto" style="background:${colorJugador(app.estado, app.yo)}"></span>${escapar(yo.nombre)}`;
  $('#recursos').innerHTML = IDS_RECURSOS.map((r) => `<span class="rec" title="${RECURSOS[r].nombre}: ${DESCRIPCION_RECURSO[r]}">${RECURSOS[r].icono} <b>${yo.recursos[r]}</b> <small class="saldo">+0</small></span>`).join('');
  $('#turno').textContent = app.modo === 'tutorial' ? 'Tutorial' : `Turno ${app.estado.turno}`;
}

function mostrarTooltip(t, raton) {
  const tip = $('#tooltip');
  if (t < 0 || !raton || hayCapaAbierta()) { tip.hidden = true; return; }
  tip.innerHTML = infoCasilla(app.estado, t, { compacto: true });
  tip.hidden = false;
  const x = Math.min(raton.x + 18, window.innerWidth - tip.offsetWidth - 8);
  const y = Math.min(raton.y + 18, window.innerHeight - tip.offsetHeight - 8);
  tip.style.transform = `translate(${x}px, ${y}px)`;
}

function mostrarSeleccion(t) {
  const panel = $('#panel-sel');
  if (t < 0) {
    panel.innerHTML = '<p class="vacio">Haz clic en una casilla para ver qué hay.<br><small><kbd>?</kbd> controles · <kbd>H</kbd> volver a tu isla</small></p>';
    return;
  }
  panel.innerHTML = infoCasilla(app.estado, t);
}

function alPulsarTecla(e) {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  const enJuego = app.modo !== 'menu' && app.escena;
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    if (cerrarCapaSuperior()) return;
    if (!enJuego) return;
    if (app.escena.casillaSel >= 0) { app.escena.seleccionar(-1); mostrarSeleccion(-1); return; }
    abrirCapa('pausa');
  } else if (e.key === '?') {
    const ayuda = $('#ayuda');
    if (ayuda.hidden) abrirCapa('ayuda'); else ayuda.hidden = true;
  } else if (hayCapaAbierta()) {
    // Con un diálogo abierto, las teclas de juego no hacen nada.
  } else if (k === 'g' && enJuego) {
    alternarRejilla();
  } else if (k === 'h' && enJuego) {
    irAInicio();
  }
}

function bucleInterfaz(id = ++app.bucle) {
  if (id !== app.bucle || !app.escena || app.modo === 'menu') return;
  // Con un diálogo abierto, el teclado no mueve la cámara.
  app.escena.control.activa = !hayCapaAbierta();
  const o = app.escena.control.objetivo;
  app.minimapa?.dibujar(app.estado, app.escena.mapa3d.casillaEn(o.x, o.z));
  setTimeout(() => requestAnimationFrame(() => bucleInterfaz(id)), 120);
}

try {
  iniciar();
} catch (err) {
  window.mostrarErrorFatal?.(err.stack || err);
}
