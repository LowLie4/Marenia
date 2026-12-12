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
import { AnfitrionLocal } from './game/local.js';
import { Juego } from './ui/juego.js';
import { graficaLineas } from './ui/graficas.js';
import { serializar, deserializar } from './rules/state.js';
import { explorada } from './rules/fog.js';
import { ordenadas } from './rules/consultas.js';
import { sonar } from './ui/sonido.js';
import { exportarCodigo, importarTexto, nombreArchivo } from './game/archivo.js';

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
  anfitrion: null, // estado completo y bots (partida local)
  juego: null, // controlador de la partida en la interfaz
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
      : 'La partida queda guardada: podrás seguirla con «Continuar partida».', { si: 'Salir', no: 'Seguir jugando' });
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

  // Exportar e importar
  $('#btn-exportar').addEventListener('click', abrirExportar);
  $('#btn-importar').addEventListener('click', () => { $('#form-importar').reset(); $('#error-importar').hidden = true; abrirCapa('importar'); });
  $('#form-importar').addEventListener('submit', cargarImportada);
  $('#btn-copiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#codigo-exportar').value); aviso('Código copiado'); } catch { $('#codigo-exportar').select(); aviso('Selecciona y copia el código con Ctrl+C'); }
  });
  $('#btn-descargar').addEventListener('click', () => {
    const e = app.anfitrion?.estado;
    if (!e) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([serializar(e)], { type: 'application/json' }));
    a.download = nombreArchivo(e);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // Partida
  $('#btn-continuar').addEventListener('click', continuarPartida);
  $('#btn-turno').addEventListener('click', () => app.juego?.terminarTurno());
  $('#btn-registro').addEventListener('click', () => $('#registro').classList.toggle('abierto'));
  $('#btn-acelerar').addEventListener('click', () => app.juego?.acelerar());
  $('#btn-saltar').addEventListener('click', () => app.juego?.saltarRepeticion());
  $('#fin-mapa').addEventListener('click', () => cerrarCapa('fin'));
  $('#fin-menu').addEventListener('click', () => volverAlMenu());
  window.addEventListener('beforeunload', autoguardar);

  window.addEventListener('keydown', alPulsarTecla);
  window.addEventListener('keyup', alSoltarTecla);
  pintarContinuar();
  montarVitrina();
  window.__mareniaLista = true;
  window.__marenia = app; // para depurar desde la consola y para las pruebas automáticas
}

const pantallaNueva = new PantallaNueva(({ jugadores, semilla, pequeno, duracion }) => {
  cerrarCapa('nueva');
  empezar({ jugadores, semilla, pequeno, duracion });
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
    duracion: 40,
  });
}

/** Clave de jugador de este navegador (identidad para reconectar e importar partidas). */
function miClave() {
  let c = leer(CLAVES.clave, null);
  if (!c) {
    c = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    escribir(CLAVES.clave, c);
  }
  return c;
}

/** Pone en marcha una partida local ya creada (nueva o importada): yo soy el humano con mi clave. */
function arrancarLocal(estado, registro = []) {
  const clave = miClave();
  const yo = estado.jugadores.find((j) => !j.bot && j.clave === clave) || estado.jugadores.find((j) => !j.bot && j.vivo) || estado.jugadores[0];
  yo.clave = clave;
  yo.bot = null;
  // Los huecos de otras personas los llevan bots.
  for (const j of estado.jugadores) if (j !== yo && !j.bot) j.bot = { nivel: 'normal', personalidad: null };
  app.yo = yo.id;
  app.modo = 'partida';
  app.anfitrion = new AnfitrionLocal(estado);
  autoguardar();
  montarPartida(registro);
}

async function abrirExportar() {
  if (!app.anfitrion) { aviso('No hay ninguna partida que exportar'); return; }
  const codigo = await exportarCodigo(app.anfitrion.estado);
  $('#codigo-exportar').value = codigo;
  abrirCapa('exportar');
  $('#codigo-exportar').select();
}

async function cargarImportada(ev) {
  ev.preventDefault();
  const err = $('#error-importar');
  err.hidden = true;
  try {
    const archivo = $('#archivo-importar').files[0];
    const texto = archivo ? await archivo.text() : $('#codigo-importar').value;
    const estado = await importarTexto(texto);
    cerrarCapa('importar');
    arrancarLocal(estado);
    aviso(`Partida importada: turno ${estado.turno}`);
  } catch (e) {
    err.textContent = e.message;
    err.hidden = false;
  }
}

/** Opciones de victoria según la duración elegida. */
function victoriaPorDuracion(duracion = 60) {
  return { limiteTurnos: duracion, prestigio: Math.round(duracion * 5) };
}

function empezar({ jugadores, semilla, pequeno = false, duracion = 60 }, modo = 'partida') {
  const s = semilla || semillaNueva();
  const estado = crearPartida({ semilla: s, jugadores, opciones: { pequeno, victoria: victoriaPorDuracion(duracion) } });
  app.modo = modo;
  console.info(`Marenia: partida nueva con semilla ${s}`);
  if (modo === 'partida') {
    estado.jugadores[0].clave = miClave();
    arrancarLocal(estado);
  } else {
    app.anfitrion = null;
    app.estado = estado;
    montarPartida();
  }
  if (modo === 'partida') aviso(`Semilla del mapa: ${s}`);
}

/** Continúa la partida autoguardada. */
function continuarPartida() {
  const g = leer(CLAVES.autoguardado, null);
  if (!g) return;
  try {
    const estado = deserializar(g.estado);
    arrancarLocal(estado, g.registro || []);
    aviso(`Partida recuperada: turno ${estado.turno}`);
  } catch (err) {
    console.warn('Autoguardado no válido', err);
    aviso('No se pudo cargar la partida guardada', 'error');
    escribir(CLAVES.autoguardado, null);
    pintarContinuar();
  }
}

function autoguardar() {
  if (!app.anfitrion || app.modo !== 'partida') return;
  const e = app.anfitrion.estado;
  if (e.fase === 'fin') { escribir(CLAVES.autoguardado, null); return; }
  escribir(CLAVES.autoguardado, {
    estado: serializar(e),
    yo: app.yo,
    guardado: Date.now(),
    resumen: `turno ${e.turno} · ${e.jugadores.length} jugadores`,
    registro: app.juego ? app.juego.registro.slice(-80) : [],
  });
}

function pintarContinuar() {
  const g = leer(CLAVES.autoguardado, null);
  const b = $('#btn-continuar');
  b.hidden = !g;
  if (g) b.querySelector('small').textContent = g.resumen || '';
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

/** Eventos de la escena: en partida van al controlador del juego; en el tutorial, solo a la información. */
function eventosEscena() {
  return {
    alPasar: (t, raton) => { mostrarTooltip(t, raton); app.juego?.previa(t); },
    alSeleccionar: (t) => {
      if (app.juego) app.juego.seleccionar(t);
      else { mostrarSeleccion(t); app.tutorial?.seleccion(t); }
    },
    alOrdenar: (t) => app.juego?.ordenar(t),
    alCentrar: () => app.tutorial?.notificar('centrar'),
  };
}

function montarPartida(registro = []) {
  desmontarEscena();
  app.juego = null;
  $$('.capa').forEach((c) => { if (c.id !== 'error-fatal') c.hidden = true; });
  ['#barra', '#panel-sel', '#panel-mini'].forEach((s) => { $(s).hidden = false; });
  const enPartida = app.modo === 'partida' && app.anfitrion;
  $('#btn-turno').hidden = !enPartida;
  $('#registro').hidden = !enPartida;
  if (enPartida) {
    app.juego = new Juego({
      anfitrion: app.anfitrion,
      yo: app.yo,
      escena: () => app.escena,
      alCambiar: () => { app.estado = app.juego.vista; },
      alFin: mostrarFin,
      sonido: sonar,
    });
    app.estado = app.juego.vista;
  }
  app.escena = new Escena($('#juego'), app.estado, { ...ajustes, niebla: !!enPartida }, eventosEscena());
  app.minimapa = new Minimapa($('#minimapa'), app.estado, (t) => {
    app.escena.centrarEn(t);
    app.tutorial?.notificar('minimapa');
  });
  const yo = app.estado.jugadores.find((j) => j.id === app.yo);
  const ciudad = ordenadas(app.estado.ciudades).find((c) => c.dueno === app.yo);
  const unidad = ordenadas(app.estado.unidades).find((u) => u.dueno === app.yo);
  app.escena.centrarEn(ciudad?.casilla ?? unidad?.casilla ?? yo.inicio);
  app.escena.control.objetivo.copy(app.escena.control.destino);
  if (app.juego) {
    app.juego.registro = registro;
    app.juego.anotarSucesos(app.juego.vista.sucesos?.length && !registro.length ? app.juego.vista.sucesos : []);
    app.juego.refrescar();
    if (app.estado.turno === 1) aviso('Elige tu colono y pulsa F para fundar tu capital');
  } else {
    mostrarSeleccion(-1);
    actualizarBarra();
  }
  bucleInterfaz();
}

/** Pantalla final con clasificación y gráficas. */
function mostrarFin(estado) {
  autoguardar();
  const ganador = estado.jugadores.find((j) => j.id === estado.ganador);
  const yo = estado.jugadores.find((j) => j.id === app.yo);
  const MOTIVO = { maravilla: 'conservó el Gran Faro de Marenia', conquista: 'conquistó todo el archipiélago', prestigio: 'alcanzó la meta de prestigio', turnos: 'tenía más prestigio al llegar al límite de turnos' };
  if (estado.fase === 'fin') {
    $('#fin-titulo').textContent = ganador?.id === app.yo ? '🏆 ¡Victoria!' : `🏁 Gana ${ganador?.nombre ?? 'nadie'}`;
    $('#fin-texto').textContent = `${ganador?.nombre ?? 'Nadie'} ${MOTIVO[estado.motivoVictoria] || 'gana'} en el turno ${estado.turno}.`;
  } else {
    $('#fin-titulo').textContent = '💀 Has sido eliminado';
    $('#fin-texto').textContent = 'Te has quedado sin ciudades ni colonos. Puedes ver el mapa o volver al menú.';
  }
  const filas = [...estado.jugadores].sort((a, b) => b.prestigio - a.prestigio).map((j, k) => {
    const ciudades = Object.values(estado.ciudades).filter((c) => c.dueno === j.id).length;
    const ejercito = Object.values(estado.unidades).filter((u) => u.dueno === j.id).length;
    return `<tr class="${j.id === app.yo ? 'yo' : ''}"><td>${k + 1}.</td><td><span class="punto" style="background:${colorJugador(estado, j.id)}"></span>${escapar(j.nombre)}${j.bot ? ' 🤖' : ''}${j.vivo ? '' : ' <small>(eliminado)</small>'}</td>
      <td class="num">${j.prestigio}</td><td class="num">${ciudades}</td><td class="num">${ejercito}</td><td class="num">${j.tecnologias.length}</td><td class="num">${j.batallas}</td></tr>`;
  }).join('');
  $('#fin-clasificacion').innerHTML = `<table class="clasificacion"><thead><tr><th></th><th>Jugador</th><th class="num">⭐ Prestigio</th><th class="num">Ciudades</th><th class="num">Unidades</th><th class="num">Tecnologías</th><th class="num">Batallas ganadas</th></tr></thead><tbody>${filas}</tbody></table>`;
  const caja = $('#fin-graficas');
  caja.innerHTML = '';
  caja.className = 'graficas';
  const h = estado.historial || [];
  const turnos = h.map((x) => x.turno);
  const series = (campo) => estado.jugadores.map((j) => ({ id: j.id, nombre: j.nombre, color: colorJugador(estado, j.id), valores: h.map((x) => x[campo]?.[j.id] ?? 0) }));
  if (turnos.length) {
    graficaLineas(caja, { titulo: '⭐ Prestigio', turnos, series: series('prestigio') });
    graficaLineas(caja, { titulo: '🗺️ Territorio (casillas)', turnos, series: series('territorio') });
    graficaLineas(caja, { titulo: '⚔️ Ejército (unidades)', turnos, series: series('ejercito') });
  }
  void yo;
  sonar(estado.ganador === app.yo ? 'victoria' : 'derrota');
  abrirCapa('fin');
}

/** Rehace la escena (tras cambiar ajustes gráficos) conservando la cámara y la selección. */
function rehacerEscena() {
  if (!app.escena) return;
  if (app.modo === 'menu') { montarVitrina(); return; }
  const cam = app.escena.estadoCamara();
  const sel = app.escena.casillaSel;
  const minimapa = app.minimapa;
  app.escena.destruir();
  app.escena = new Escena($('#juego'), app.estado, { ...ajustes, niebla: !!app.juego }, eventosEscena());
  app.minimapa = minimapa;
  app.escena.ponerCamara(cam);
  app.escena.seleccionar(sel);
  app.juego?.refrescar();
  aviso('Ajustes gráficos aplicados');
}

function volverAlMenu() {
  app.tutorial?.destruir();
  app.tutorial = null;
  app.juego = null;
  app.anfitrion = null;
  app.modo = 'menu';
  ['#barra', '#panel-sel', '#panel-mini', '#tooltip', '#btn-turno', '#registro', '#repeticion'].forEach((s) => { $(s).hidden = true; });
  pintarContinuar();
  $$('.capa').forEach((c) => { if (c.id !== 'error-fatal') c.hidden = true; });
  $('#menu').hidden = false;
  montarVitrina();
}

function irAInicio() {
  if (!app.escena || app.modo === 'menu') return;
  const yo = app.estado.jugadores.find((j) => j.id === app.yo);
  const capital = ordenadas(app.estado.ciudades).find((c) => c.dueno === app.yo && c.capital) || ordenadas(app.estado.ciudades).find((c) => c.dueno === app.yo);
  app.escena.centrarEn(capital?.casilla ?? yo.inicio ?? 0);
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
  if (t < 0 || !raton || hayCapaAbierta() || (app.juego && !explorada(app.estado, app.yo, t))) { tip.hidden = true; return; }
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
  const j = app.juego;
  if (e.key === 'Escape') {
    if (cerrarCapaSuperior()) return;
    if (!enJuego) return;
    if (j?.ocupado) { j.saltarRepeticion(); return; }
    if (app.escena.casillaSel >= 0) {
      if (j) j.deseleccionar();
      else { app.escena.seleccionar(-1); mostrarSeleccion(-1); }
      return;
    }
    abrirCapa('pausa');
  } else if (e.key === '?') {
    const ayuda = $('#ayuda');
    if (ayuda.hidden) abrirCapa('ayuda'); else ayuda.hidden = true;
  } else if (hayCapaAbierta()) {
    // Con un diálogo abierto, las teclas de juego no hacen nada.
  } else if (j && j.ocupado) {
    // Mientras se repite el turno solo vale Esc para saltar.
  } else if (j && (e.key === 'Enter')) {
    e.preventDefault();
    j.terminarTurno();
  } else if (j && e.key === ' ') {
    e.preventDefault();
    j.siguiente();
  } else if (j && k === 'f') {
    j.accion('fundar');
  } else if (j && k === 'b') {
    j.abrirCiudad();
  } else if (j && k === 't') {
    j.abrirTecnologias();
  } else if (j && k === 'd') {
    // D también mueve la cámara: un toque corto abre la diplomacia (ver alSoltarTecla).
    if (!e.repeat) app.toqueD = performance.now();
  } else if (j && k === 'l') {
    $('#registro').classList.toggle('abierto');
  } else if (k === 'g' && enJuego) {
    alternarRejilla();
  } else if (k === 'h' && enJuego) {
    irAInicio();
  }
}

function alSoltarTecla(e) {
  if (e.key.toLowerCase() !== 'd' || !app.toqueD) return;
  const corto = performance.now() - app.toqueD < 220;
  app.toqueD = 0;
  if (corto && app.juego && !app.juego.ocupado && !hayCapaAbierta()) app.juego.abrirDiplomacia();
}

function bucleInterfaz(id = ++app.bucle) {
  if (id !== app.bucle || !app.escena || app.modo === 'menu') return;
  // Con un diálogo abierto, el teclado no mueve la cámara.
  app.escena.control.activa = !hayCapaAbierta();
  const o = app.escena.control.objetivo;
  app.minimapa?.dibujar(app.estado, app.escena.mapa3d.casillaEn(o.x, o.z), app.juego ? (t) => explorada(app.estado, app.yo, t) : null);
  setTimeout(() => requestAnimationFrame(() => bucleInterfaz(id)), 120);
}

try {
  iniciar();
} catch (err) {
  window.mostrarErrorFatal?.(err.stack || err);
}
