// Controlador de la partida en la interfaz: selección, órdenes, paneles, fin de turno y repetición.
// Trabaja SIEMPRE con la vista del jugador (con niebla), igual que un cliente en red.
import { UNIDADES, EDIFICIOS, TECNOLOGIAS, RECURSOS, IDS_RECURSOS } from '../rules/data.js';
import { validarOrden, motivoNoFundar } from '../rules/orders.js';
import { planRuta } from '../rules/movimiento.js';
import { prever, mejorDefensor, fuerzas, alcanza } from '../rules/combat.js';
import { prevision } from '../rules/economy.js';
import { visibles, explorada } from '../rules/fog.js';
import { ordenadas, ciudadEn, relacion, esBarco, puedeLuchar, movMax } from '../rules/consultas.js';
import { distancia } from '../rules/hex.js';
import { CLAVES, leer } from '../storage.js';
import { $, $$, abrirCapa, cerrarCapa, aviso, confirmar, hayCapaAbierta } from './dom.js';
import { escapar, colorJugador, infoCasilla } from './info.js';
import {
  panelUnidad, resumenCiudad, panelCiudad, panelTecnologias, panelDiplomacia, formularioComercio,
  textoPrevision, textoOrdenDiplo,
} from './paneles.js';

const ICONO_SUCESO = { aviso: '⚠️', combate: '⚔️' };

export class Juego {
  /**
   * @param {{anfitrion: object, yo: string, escena: ()=>object, alCambiar?: Function, alFin?: Function, sonido?: Function}} op
   */
  constructor({ anfitrion, yo, escena, alCambiar, alFin, sonido }) {
    this.anfitrion = anfitrion;
    this.yo = yo;
    this.escena = escena;
    this.alCambiar = alCambiar || (() => {});
    this.alFin = alFin || (() => {});
    this.sonido = sonido || (() => {});
    this.ordenes = new Map(); // 'u:id' | 'c:id' | 'inv' → orden
    this.diplo = []; // órdenes de diplomacia del turno
    this.esperando = new Set(); // unidades a las que se dijo «espera» (no cuentan como sin órdenes)
    this.sel = { casilla: -1, unidad: null, ciudad: null };
    this.ocupado = false; // resolviendo o repitiendo el turno
    this.registro = [];
    this.vista = anfitrion.vista(yo);
    this.ve = visibles(this.vista, yo);
    this.listo = false;
    this.infoRed = null;
    this.finTiempo = null;
    anfitrion.oyente = this;
  }

  // ---------- Datos ----------

  get jugador() {
    return this.vista.jugadores.find((j) => j.id === this.yo);
  }

  misUnidades() {
    return ordenadas(this.vista.unidades).filter((u) => u.dueno === this.yo);
  }

  ordenDe(u) {
    return this.ordenes.get(`u:${u.id}`) || null;
  }

  /** ¿La unidad necesita una orden este turno? */
  sinOrdenes(u) {
    if (this.ordenDe(u) || this.esperando.has(u.id)) return false;
    if (u.destino !== null && u.destino !== undefined) return false;
    if (u.objetivo !== null && u.objetivo !== undefined) return false;
    if (u.aBordo) return false; // viaja con su barco
    return u.mov > 0;
  }

  ciudadesSinObra() {
    return ordenadas(this.vista.ciudades).filter((c) => c.dueno === this.yo && !c.obra && !this.ordenes.has(`c:${c.id}`));
  }

  paquete() {
    return [...this.ordenes.values(), ...this.diplo];
  }

  // ---------- Pintado ----------

  /** Refresca escena, niebla, rutas y paneles. */
  refrescar({ figuras = true } = {}) {
    const esc = this.escena();
    if (!esc) return;
    if (figuras) {
      esc.actualizarFiguras(this.vista);
      esc.ponerNiebla((t) => explorada(this.vista, this.yo, t), this.ve);
    }
    this.pintarRutas();
    this.pintarSeleccion();
    this.pintarBarra();
    this.pintarBotonTurno();
    this.alCambiar();
    if (!this.ocupado && !this.listo) this.ordenesCambiadas();
  }

  pintarRutas() {
    const esc = this.escena();
    esc.rutas.limpiar();
    for (const u of this.misUnidades()) {
      const o = this.ordenDe(u);
      let destino = null, ataque = false;
      if (o?.tipo === 'mover') destino = o.destino;
      else if (o?.tipo === 'atacar') { destino = o.objetivo; ataque = true; }
      else if (!o) {
        if (u.objetivo !== null && u.objetivo !== undefined) { destino = u.objetivo; ataque = true; }
        else if (u.destino !== null && u.destino !== undefined) destino = u.destino;
      }
      if (destino === null || destino === u.casilla) continue;
      const elegida = this.sel.unidad === u.id;
      const d = distancia(u.casilla, destino, this.vista.mapa.ancho);
      if (ataque && alcanza(this.vista, u, destino, d)) {
        esc.rutas.añadir(u.casilla, [{ t: destino, turno: 1 }], { color: '#ff7a6a', ataque: true, etiquetas: false, opacidad: elegida ? 1 : 0.6 });
        continue;
      }
      const plan = planRuta(this.vista, u, destino, ataque ? destino : -1);
      if (!plan) continue;
      esc.rutas.añadir(u.casilla, plan.ruta.map((t, i) => ({ t, turno: plan.turnos[i] })), {
        color: elegida ? '#ffe36a' : '#ffffff', opacidad: elegida ? 1 : 0.55, etiquetas: elegida, ataque,
      });
    }
  }

  /** Vista previa de la ruta al pasar el ratón con una unidad elegida. */
  previa(t) {
    const esc = this.escena();
    if (!esc || this.ocupado) return;
    esc.rutas.limpiar();
    this.pintarRutas();
    const u = this.unidadSel();
    if (!u || t < 0 || t === u.casilla) return;
    const enemigo = this.hayEnemigo(t);
    const d = distancia(u.casilla, t, this.vista.mapa.ancho);
    if (enemigo && puedeLuchar(u) && alcanza(this.vista, u, t, d)) {
      esc.rutas.añadir(u.casilla, [{ t, turno: 1 }], { color: '#ff7a6a', ataque: true, etiquetas: false });
      return;
    }
    const plan = planRuta(this.vista, u, t, enemigo ? t : -1);
    if (plan) esc.rutas.añadir(u.casilla, plan.ruta.map((x, i) => ({ t: x, turno: plan.turnos[i] })), { color: enemigo ? '#ff9a8a' : '#9ff0ff', ataque: !!enemigo });
  }

  pintarBarra() {
    const j = this.jugador;
    const p = prevision(this.vista, this.yo);
    $('#jugador').innerHTML = `<span class="punto" style="background:${colorJugador(this.vista, this.yo)}"></span>${escapar(j.nombre)} <small title="Prestigio">⭐ ${j.prestigio}</small>`;
    $('#recursos').innerHTML = IDS_RECURSOS.map((r) => {
      const s = p.saldo[r];
      const clase = s < 0 ? 'neg' : s > 0 ? 'pos' : '';
      const tip = `${RECURSOS[r].nombre}: ingresas ${p.ingresos[r]} y gastas ${p.gastos[r]} por turno`;
      return `<span class="rec" title="${tip}">${RECURSOS[r].icono} <b>${j.recursos[r]}</b> <small class="saldo ${clase}">${s >= 0 ? '+' : ''}${s}</small></span>`;
    }).join('');
    const inv = j.investigando ? TECNOLOGIAS[j.investigando.id] : null;
    const pend = this.ordenes.get('inv');
    const texto = pend ? TECNOLOGIAS[pend.tecnologia].nombre : inv ? `${inv.nombre} ${j.investigando.progreso}/${inv.turnos}` : 'nada';
    $('#turno').innerHTML = `<button id="btn-tecs" class="chip-boton" title="Tecnologías (T)">💡 ${escapar(texto)}</button>
      <button id="btn-diplo" class="chip-boton" title="Diplomacia (D)">🕊️${this.vista.tratos.some((t) => t.para === this.yo && t.estado === 'propuesto') ? ' <b class="alerta">!</b>' : ''}</button>
      <span>Turno ${this.vista.turno}${this.vista.opciones?.victoria?.limiteTurnos ? `/${this.vista.opciones.victoria.limiteTurnos}` : ''}</span>`;
    $('#btn-tecs').onclick = () => this.abrirTecnologias();
    $('#btn-diplo').onclick = () => this.abrirDiplomacia();
  }

  pintarBotonTurno() {
    const b = $('#btn-turno');
    if (!b) return;
    const pendientes = this.misUnidades().filter((u) => this.sinOrdenes(u)).length;
    const sinObra = this.ciudadesSinObra().length;
    const partes = [];
    if (pendientes) partes.push(`${pendientes} sin órdenes`);
    if (sinObra) partes.push(`${sinObra} ${sinObra === 1 ? 'ciudad parada' : 'ciudades paradas'}`);
    const info = this.infoRed;
    const reloj = this.finTiempo ? ` · ⏱ ${formatoTiempo(Math.max(0, (this.finTiempo - performance.now()) / 1000))}` : '';
    b.disabled = this.ocupado;
    if (this.ocupado) b.innerHTML = '⏳ Resolviendo…';
    else if (this.listo) {
      const faltan = info ? info.esperando.map((id) => this.vista.jugadores.find((j) => j.id === id)?.nombre).filter(Boolean) : [];
      b.innerHTML = `✅ Esperando${faltan.length ? ` a ${escapar(faltan.join(', '))}` : '…'}<small>clic para cambiar tus órdenes${reloj}</small>`;
    } else b.innerHTML = `Terminar turno <kbd>⏎</kbd><small>${partes.join(' · ') || 'todo listo'}${reloj}</small>`;
    b.classList.toggle('listo', !partes.length && !this.ocupado && !this.listo);
    b.classList.toggle('esperando', !!this.listo);
  }

  pintarSeleccion() {
    const panel = $('#panel-sel');
    const t = this.sel.casilla;
    if (t < 0) {
      panel.innerHTML = '<p class="vacio">Haz clic en una unidad o ciudad tuya.<br><small><kbd>␣</kbd> siguiente unidad · <kbd>⏎</kbd> terminar turno · <kbd>?</kbd> controles</small></p>';
      return;
    }
    const partes = [];
    const u = this.unidadSel();
    const c = this.sel.ciudad ? this.vista.ciudades[this.sel.ciudad] : null;
    if (u) partes.push(panelUnidad(this.vista, u, this.ordenDe(u), { esperando: this.esperando.has(u.id) }));
    else if (c && c.dueno === this.yo) partes.push(resumenCiudad(this.vista, c, this.ordenes.get(`c:${c.id}`)?.obra));
    const propias = this.misUnidades().filter((x) => x.casilla === t);
    if (propias.length > 1 || (propias.length && ciudadEn(this.vista, t)?.dueno === this.yo)) {
      const fichas = propias.map((x) => `<button class="ficha ${x.id === this.sel.unidad ? 'elegida' : ''}" data-unidad="${x.id}" title="${UNIDADES[x.tipo].nombre}">${UNIDADES[x.tipo].nombre}${this.sinOrdenes(x) ? ' •' : ''}</button>`);
      const ci = ciudadEn(this.vista, t);
      if (ci?.dueno === this.yo) fichas.push(`<button class="ficha ${this.sel.ciudad && !u ? 'elegida' : ''}" data-ciudad="${ci.id}">🏠 ${escapar(ci.nombre)}</button>`);
      partes.unshift(`<div class="fichas">${fichas.join('')}</div>`);
    }
    partes.push(`<details class="casilla-info" ${u || c ? '' : 'open'}><summary>La casilla</summary>${infoCasilla(this.vista, t)}</details>`);
    panel.innerHTML = partes.join('');
    panel.querySelectorAll('[data-accion]').forEach((b) => b.addEventListener('click', () => this.accion(b.dataset.accion)));
    panel.querySelectorAll('[data-unidad]').forEach((b) => b.addEventListener('click', () => { this.sel.unidad = b.dataset.unidad; this.sel.ciudad = null; this.refrescar({ figuras: false }); }));
    panel.querySelectorAll('[data-ciudad]').forEach((b) => b.addEventListener('click', () => { this.sel.unidad = null; this.sel.ciudad = b.dataset.ciudad; this.refrescar({ figuras: false }); }));
  }

  // ---------- Selección ----------

  unidadSel() {
    const u = this.sel.unidad ? this.vista.unidades[this.sel.unidad] : null;
    return u && u.dueno === this.yo ? u : null;
  }

  /** Clic izquierdo en una casilla. Repetir el clic va pasando por las unidades de la pila. */
  seleccionar(t) {
    if (this.ocupado) return;
    const propias = t >= 0 ? this.misUnidades().filter((u) => u.casilla === t) : [];
    const ciudad = t >= 0 ? ciudadEn(this.vista, t) : null;
    const misma = t === this.sel.casilla;
    this.sel = { casilla: t, unidad: null, ciudad: ciudad?.id || null };
    if (propias.length) {
      // Primero las que esperan órdenes.
      const orden = [...propias].sort((a, b) => Number(this.sinOrdenes(b)) - Number(this.sinOrdenes(a)));
      if (misma && this.ultimaPila) {
        const i = this.ultimaPila.indice + 1;
        if (i < orden.length) this.sel.unidad = orden[i].id;
        else if (!ciudad || ciudad.dueno !== this.yo) this.sel.unidad = orden[0].id;
        this.ultimaPila = { indice: this.sel.unidad ? orden.findIndex((u) => u.id === this.sel.unidad) : -1 };
      } else {
        this.sel.unidad = orden[0].id;
        this.ultimaPila = { indice: 0 };
      }
    } else this.ultimaPila = null;
    this.escena()?.seleccionar(t);
    this.refrescar({ figuras: false });
  }

  deseleccionar() {
    this.sel = { casilla: -1, unidad: null, ciudad: null };
    this.escena()?.seleccionar(-1);
    this.refrescar({ figuras: false });
  }

  /** Espacio: siguiente unidad que espera órdenes (o ciudad parada). */
  siguiente() {
    const lista = this.misUnidades().filter((u) => this.sinOrdenes(u));
    if (!lista.length) {
      const c = this.ciudadesSinObra()[0];
      if (c) { this.seleccionar(c.casilla); this.sel.unidad = null; this.sel.ciudad = c.id; this.refrescar({ figuras: false }); this.escena().centrarEn(c.casilla); aviso(`${c.nombre} no está construyendo nada`); return; }
      aviso('Todas tus unidades tienen órdenes. Pulsa Intro para terminar el turno.');
      return;
    }
    const i = lista.findIndex((u) => u.id === this.sel.unidad);
    const u = lista[(i + 1) % lista.length];
    this.escena()?.seleccionar(u.casilla);
    this.sel = { casilla: u.casilla, unidad: u.id, ciudad: null };
    this.ultimaPila = null;
    this.escena()?.centrarEn(u.casilla);
    this.refrescar({ figuras: false });
  }

  // ---------- Órdenes ----------

  dar(clave, o) {
    if (this.listo) { aviso('Ya has terminado el turno: pulsa el botón para cambiar tus órdenes'); return false; }
    const motivo = validarOrden(this.vista, this.yo, o);
    if (motivo) { aviso(motivo, 'error'); this.sonido('error'); return false; }
    this.ordenes.set(clave, o);
    if (o.unidad) this.esperando.delete(o.unidad);
    this.sonido('orden');
    return true;
  }

  hayEnemigo(t) {
    const enemigos = Object.values(this.vista.unidades).filter((x) => x.casilla === t && x.dueno !== this.yo && !x.aBordo && relacion(this.vista, this.yo, x.dueno) !== 'alianza');
    const c = ciudadEn(this.vista, t);
    if (enemigos.length) return enemigos[0].dueno;
    if (c && c.dueno !== this.yo && relacion(this.vista, this.yo, c.dueno) !== 'alianza') return c.dueno;
    return null;
  }

  /** Clic derecho: orden por defecto (mover o atacar). */
  async ordenar(t) {
    if (this.ocupado || t < 0) return;
    if (this.listo) { aviso('Ya has terminado el turno: pulsa el botón para cambiar tus órdenes'); return; }
    const u = this.unidadSel();
    if (!u) {
      if (this.sel.ciudad) aviso('Las ciudades no se mueven: elige qué construir con B.');
      return;
    }
    const enemigo = this.hayEnemigo(t);
    if (enemigo && puedeLuchar(u)) {
      const def = mejorDefensor(this.vista, t, u);
      const d = distancia(u.casilla, t, this.vista.mapa.ancho);
      const lejos = alcanza(this.vista, u, t, d) && d > 1;
      if (def) {
        const r = { ...prever(this.vista, u, def, lejos), ...fuerzas(this.vista, u, def) };
        const ok = await confirmar('Previsión de combate', textoPrevision(this.vista, u, def, r, lejos), { si: '⚔️ Atacar', no: 'Cancelar', html: true });
        if (!ok) return;
      }
      if (relacion(this.vista, this.yo, enemigo) === 'paz') {
        const ok = await confirmar('¿Declarar la guerra?', `Atacar a ${this.vista.jugadores.find((j) => j.id === enemigo).nombre} rompe la paz: le declaras la guerra y pierdes 20 de prestigio.`, { si: 'Declarar la guerra', no: 'Mejor no' });
        if (!ok) return;
      }
      if (this.dar(`u:${u.id}`, { tipo: 'atacar', unidad: u.id, objetivo: t })) this.trasOrden();
      return;
    }
    if (enemigo && !puedeLuchar(u)) { aviso('Esta unidad no puede atacar', 'error'); return; }
    if (t === u.casilla) { this.accion('esperar'); return; }
    if (this.dar(`u:${u.id}`, { tipo: 'mover', unidad: u.id, destino: t })) this.trasOrden();
  }

  /** Tras dar una orden a una unidad, refresca (y no salta sola a la siguiente: el jugador manda). */
  trasOrden() {
    this.refrescar({ figuras: false });
  }

  accion(a) {
    const u = this.unidadSel();
    if (a === 'siguiente') return this.siguiente();
    if (a === 'ciudad') return this.abrirCiudad();
    if (!u) return;
    if (a === 'fundar') {
      if (u.tipo !== 'colono') { aviso('Solo los colonos fundan ciudades', 'error'); return; }
      const motivo = motivoNoFundar(this.vista, u.casilla);
      if (motivo) { aviso(motivo, 'error'); this.sonido('error'); return; }
      if (this.dar(`u:${u.id}`, { tipo: 'fundar', unidad: u.id })) aviso('Fundará una ciudad al terminar el turno');
    } else if (a === 'esperar') {
      this.ordenes.delete(`u:${u.id}`);
      if (u.destino !== null || u.objetivo !== null) this.ordenes.set(`u:${u.id}`, { tipo: 'detener', unidad: u.id });
      this.esperando.add(u.id);
    } else if (a === 'cancelar') {
      const tenia = this.ordenes.has(`u:${u.id}`);
      this.ordenes.delete(`u:${u.id}`);
      if (!tenia && (u.destino !== null || u.objetivo !== null)) this.ordenes.set(`u:${u.id}`, { tipo: 'detener', unidad: u.id });
      this.esperando.delete(u.id);
    }
    this.refrescar({ figuras: false });
  }

  // ---------- Paneles ----------

  abrirCiudad(id = this.sel.ciudad) {
    let c = id ? this.vista.ciudades[id] : null;
    if (!c || c.dueno !== this.yo) c = ordenadas(this.vista.ciudades).find((x) => x.dueno === this.yo && x.casilla === this.sel.casilla) || this.ciudadesSinObra()[0] || ordenadas(this.vista.ciudades).find((x) => x.dueno === this.yo);
    if (!c) { aviso('Aún no tienes ciudades: funda una con un colono (F).'); return; }
    const pintar = () => {
      $('#ciudad h2').textContent = `🏠 ${c.nombre}`;
      const caja = $('#contenido-ciudad');
      caja.innerHTML = panelCiudad(this.vista, c, this.ordenes.get(`c:${c.id}`)?.obra);
      caja.querySelectorAll('[data-obra]').forEach((b) => b.addEventListener('click', () => {
        const obra = b.dataset.obra;
        if (c.obra?.id === obra) this.ordenes.delete(`c:${c.id}`);
        else if (!this.dar(`c:${c.id}`, { tipo: 'construir', ciudad: c.id, obra })) return;
        pintar();
        this.refrescar({ figuras: false });
      }));
      // Navegar entre ciudades propias.
      const mias = ordenadas(this.vista.ciudades).filter((x) => x.dueno === this.yo);
      $('#ciudad .navegar').innerHTML = mias.length > 1 ? mias.map((x) => `<button data-ir="${x.id}" class="${x.id === c.id ? 'elegida' : ''}">${escapar(x.nombre)}${!x.obra && !this.ordenes.has(`c:${x.id}`) ? ' ⚠️' : ''}</button>`).join('') : '';
      $$('#ciudad [data-ir]').forEach((b) => b.addEventListener('click', () => { c = this.vista.ciudades[b.dataset.ir]; this.escena().centrarEn(c.casilla); pintar(); }));
    };
    pintar();
    abrirCapa('ciudad');
  }

  abrirTecnologias() {
    const pintar = () => {
      const caja = $('#contenido-tecs');
      caja.innerHTML = panelTecnologias(this.vista, this.yo, this.ordenes.get('inv')?.tecnologia);
      caja.querySelectorAll('[data-tec]').forEach((b) => b.addEventListener('click', () => {
        const tec = b.dataset.tec;
        if (this.jugador.investigando?.id === tec) this.ordenes.delete('inv');
        else if (!this.dar('inv', { tipo: 'investigar', tecnologia: tec })) return;
        pintar();
        this.refrescar({ figuras: false });
      }));
    };
    pintar();
    abrirCapa('tecnologias');
  }

  abrirDiplomacia() {
    const pintar = () => {
      const caja = $('#contenido-diplo');
      caja.innerHTML = panelDiplomacia(this.vista, this.yo, this.diplo);
      caja.querySelectorAll('[data-diplo]').forEach((b) => b.addEventListener('click', async () => {
        const con = b.dataset.con, tipo = b.dataset.diplo;
        let o;
        if (tipo === 'guerra') {
          const ok = await confirmar('¿Declarar la guerra?', 'Romper la paz o una alianza cuesta 20 de prestigio y todos se enterarán.', { si: 'Declarar la guerra', no: 'Cancelar' });
          if (!ok) return;
          o = { tipo: 'guerra', con };
        } else if (tipo === 'comercio') {
          o = await this.pedirComercio(con);
          if (!o) return;
        } else o = { tipo: 'proponer', con, trato: tipo };
        const motivo = validarOrden(this.vista, this.yo, o);
        if (motivo) { aviso(motivo, 'error'); return; }
        this.diplo = this.diplo.filter((d) => !(d.con === con && d.tipo !== 'responder'));
        this.diplo.push(o);
        aviso(`${textoOrdenDiplo(this.vista, o)} al terminar el turno.`);
        pintar();
        this.refrescar({ figuras: false });
      }));
      caja.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', () => {
        this.diplo = this.diplo.filter((d) => !(d.con === b.dataset.quitar && d.tipo !== 'responder'));
        pintar();
      }));
      caja.querySelectorAll('[data-responder]').forEach((b) => b.addEventListener('click', () => {
        const o = { tipo: 'responder', trato: b.dataset.responder, aceptar: b.dataset.si === '1' };
        const motivo = validarOrden(this.vista, this.yo, o);
        if (motivo) { aviso(motivo, 'error'); return; }
        this.diplo.push(o);
        pintar();
        this.refrescar({ figuras: false });
      }));
      caja.querySelectorAll('[data-deshacer]').forEach((b) => b.addEventListener('click', () => {
        this.diplo = this.diplo.filter((d) => !(d.tipo === 'responder' && d.trato === b.dataset.deshacer));
        pintar();
      }));
    };
    pintar();
    abrirCapa('diplomacia');
  }

  pedirComercio(con) {
    return new Promise((fin) => {
      const form = $('#form-comercio');
      $('#contenido-comercio').innerHTML = formularioComercio(this.vista, this.yo, con);
      const capa = abrirCapa('comercio');
      const cerrar = (valor) => { capa.hidden = true; form.onsubmit = null; capa.removeEventListener('cerrada', alCerrar); fin(valor); };
      const alCerrar = () => cerrar(null);
      capa.addEventListener('cerrada', alCerrar);
      form.querySelector('.cerrar-comercio').onclick = () => cerrar(null);
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const leer = (pref) => Object.fromEntries(IDS_RECURSOS.map((k) => [k, Math.max(0, Math.min(999, parseInt(form[`${pref}-${k}`].value, 10) || 0))]).filter(([, v]) => v > 0));
        cerrar({ tipo: 'proponer', con, trato: 'recursos', da: leer('da'), pide: leer('pide'), turnos: Number(form.turnos.value) });
      };
    });
  }

  // ---------- Fin de turno ----------

  async terminarTurno() {
    if (this.ocupado || this.listo || this.vista.fase === 'fin') return;
    const pendientes = this.misUnidades().filter((u) => this.sinOrdenes(u));
    const sinObra = this.ciudadesSinObra();
    const sinInv = !this.jugador.investigando && !this.ordenes.has('inv') && Object.keys(TECNOLOGIAS).some((id) => !this.jugador.tecnologias.includes(id));
    if (pendientes.length || sinObra.length || sinInv) {
      const lineas = [];
      if (pendientes.length) lineas.push(`${pendientes.length} ${pendientes.length === 1 ? 'unidad sin órdenes' : 'unidades sin órdenes'} (se quedarán quietas)`);
      if (sinObra.length) lineas.push(`${sinObra.map((c) => c.nombre).join(', ')} no ${sinObra.length === 1 ? 'construye' : 'construyen'} nada`);
      if (sinInv) lineas.push('no estás investigando ninguna tecnología');
      const ok = await confirmar('¿Terminar el turno?', `Ojo: ${lineas.join('; ')}.`, { si: 'Terminar igualmente', no: 'Volver' });
      if (!ok) {
        if (pendientes.length) this.siguiente();
        return;
      }
    }
    if (this.ocupado || this.listo) return;
    this.listo = true;
    this.pintarBotonTurno();
    this.sonido('turno');
    // Un respiro para que se pinte el botón antes de calcular.
    await new Promise((r) => setTimeout(r, 30));
    this.anfitrion.listo(this.paquete(), this.vista.turno);
  }

  /** En red: vuelve a dar órdenes antes de que se resuelva el turno. */
  cancelarListo() {
    if (!this.listo || this.ocupado) return;
    this.listo = false;
    this.anfitrion.cancelarListo?.(this.vista.turno);
    this.pintarBotonTurno();
  }

  /** Las órdenes cambiaron: en red se mandan ya (por si se acaba el tiempo). */
  ordenesCambiadas() {
    clearTimeout(this._envio);
    this._envio = setTimeout(() => this.anfitrion.actualizar?.(this.paquete(), this.vista.turno), 300);
  }

  /** Llega el resultado del turno: { vista, animacion, rechazadas, final? }. */
  async alTurno(r) {
    if (r.vista.turno === this.vista.turno && r.vista.fase === this.vista.fase) return; // repetido
    this.ocupado = true;
    this.listo = false;
    this.pintarBotonTurno();
    cerrarCapasDeJuego();
    const antes = this.vista;
    this.ordenes.clear();
    this.diplo = [];
    this.vista = r.vista;
    this.ve = visibles(this.vista, this.yo);
    // Las unidades que ya no existen dejan de esperar.
    for (const id of [...this.esperando]) if (!this.vista.unidades[id]) this.esperando.delete(id);
    await this.repetir(r.animacion || [], antes);
    this.ocupado = false;
    this.sel.unidad = this.sel.unidad && this.vista.unidades[this.sel.unidad] ? this.sel.unidad : null;
    if (this.sel.ciudad && this.vista.ciudades[this.sel.ciudad]?.dueno !== this.yo) this.sel.ciudad = null;
    this.refrescar();
    this.anotarSucesos(this.vista.sucesos);
    for (const x of r.rechazadas || []) aviso(`Orden rechazada: ${x.motivo}`, 'error');
    if (this.vista.fase === 'fin' || !this.jugador.vivo) { this.alFin(r.final || this.vista); return; }
    aviso(`Turno ${this.vista.turno}`);
  }

  /** Estado de la sala en red: quién está listo, quién conectado y cuánto queda. */
  alEstado(info) {
    this.infoRed = info;
    if (info.quedan !== null && info.quedan !== undefined) this.finTiempo = performance.now() + info.quedan * 1000;
    else this.finTiempo = null;
    this.pintarBotonTurno();
  }

  // ---------- Repetición animada ----------

  /** La animación ya llega filtrada por la niebla desde el anfitrión. */
  async repetir(vistos, antes) {
    const esc = this.escena();
    if (!esc) return;
    if (!vistos.length) return;
    const barra = $('#repeticion');
    barra.hidden = false;
    const aj = leer(CLAVES.ajustes, {});
    this.saltar = aj.repeticion === 0;
    this.rapido = aj.repeticion === 2 ? 2 : 1;
    if (this.saltar) { barra.hidden = true; return; }
    esc.actualizarFiguras(antes);
    const ms = (x) => (this.saltar ? 0 : x / this.rapido);
    // Agrupa los pasos de movimiento simultáneos.
    let i = 0;
    while (i < vistos.length && !this.saltar) {
      const a = vistos[i];
      if (a.tipo === 'mover') {
        const grupo = [];
        while (i < vistos.length && vistos[i].tipo === 'mover' && vistos[i].paso === a.paso) grupo.push(vistos[i++]);
        await Promise.all(grupo.map((m) => {
          const f = esc.figuras.get(m.unidad);
          if (!f) return null;
          const p = esc.punto(m.a);
          // Las figuras de una casilla con varias se reparten: mantenemos el desplazamiento relativo.
          return esc.deslizar(f, p, ms(260));
        }));
        continue;
      }
      i++;
      if (a.tipo === 'disparo') {
        this.sonido('disparo');
        esc.efectos.proyectil(esc.punto(a.de, 0.3), esc.punto(a.a, 0.2), ms(420));
        await espera(ms(420));
        if (a.danio) esc.efectos.texto(esc.punto(a.a, 0.6), `−${a.danio}`);
        if (a.muere) { const f = esc.figuras.get(antesUnidadEn(antes, a.a, a.unidad)); if (f) esc.desvanecer(f, ms(400)); }
        await espera(ms(250));
      } else if (a.tipo === 'combate') {
        this.sonido('combate');
        const fa = esc.figuras.get(a.unidad);
        if (fa) await esc.deslizar(fa, esc.punto(a.a), ms(420), { vuelta: true });
        if (a.danioDefensor) esc.efectos.texto(esc.punto(a.a, 0.6), `−${a.danioDefensor}`);
        if (a.danioAtacante) esc.efectos.texto(esc.punto(a.de, 0.6), `−${a.danioAtacante}`, '#ffb36a');
        const fd = esc.figuras.get(a.defensor);
        if (a.muereDefensor && fd) esc.desvanecer(fd, ms(400));
        if (a.muereAtacante && fa) esc.desvanecer(fa, ms(400));
        await espera(ms(350));
      } else if (a.tipo === 'conquista') {
        this.sonido('conquista');
        esc.efectos.destello(esc.punto(a.casilla), '#ff5a4a', ms(900));
        await espera(ms(500));
      } else if (a.tipo === 'funda') {
        this.sonido('funda');
        esc.efectos.destello(esc.punto(a.casilla), '#ffd84a', ms(900));
        await espera(ms(350));
      } else if (a.tipo === 'nace') {
        esc.efectos.destello(esc.punto(a.casilla), '#7dffb0', ms(700));
        await espera(ms(150));
      }
    }
    esc.acabarAnimaciones();
    barra.hidden = true;
  }

  acelerar() { this.rapido = Math.min(8, (this.rapido || 1) * 2); }
  saltarRepeticion() { this.saltar = true; this.escena()?.acabarAnimaciones(); }

  // ---------- Registro de sucesos ----------

  anotarSucesos(sucesos) {
    const nuevos = (sucesos || []).map((s) => ({ ...s }));
    this.registro.push(...nuevos);
    const lista = $('#lista-sucesos');
    if (!lista) return;
    const ultimos = this.registro.slice(-80).reverse();
    lista.innerHTML = ultimos.map((s, k) => `<li class="suceso ${s.tipo}" ${s.casilla !== undefined ? `data-casilla="${s.casilla}"` : ''} title="${s.casilla !== undefined ? 'Clic para ir allí' : ''}"><small>T${s.turno}</small> ${s.tipo in ICONO_SUCESO && !/^\p{Extended_Pictographic}/u.test(s.texto) ? ICONO_SUCESO[s.tipo] + ' ' : ''}${escapar(s.texto)}</li>`).join('');
    lista.querySelectorAll('[data-casilla]').forEach((li) => li.addEventListener('click', () => this.escena()?.centrarEn(Number(li.dataset.casilla))));
    $('#num-sucesos').textContent = String(nuevos.length);
    // Los importantes, también como aviso.
    for (const s of nuevos.filter((x) => ['conquista', 'guerra', 'paz', 'alianza', 'victoria', 'eliminado', 'maravilla', 'tecnologia'].includes(x.tipo)).slice(0, 4)) aviso(s.texto, s.tipo === 'guerra' || s.tipo === 'conquista' ? 'error' : 'info', 4000);
  }
}

function formatoTiempo(s) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** Cierra los paneles que dependen del turno (ciudad, tecnologías, diplomacia, comercio, confirmación). */
function cerrarCapasDeJuego() {
  for (const id of ['ciudad', 'tecnologias', 'diplomacia', 'comercio', 'confirmar']) {
    const c = document.getElementById(id);
    if (c && !c.hidden) { c.hidden = true; c.dispatchEvent(new CustomEvent('cerrada')); }
  }
}

function espera(ms) {
  return new Promise((r) => (ms > 0 ? setTimeout(r, ms) : r()));
}

/** Id de la unidad que había en t (para el disparo, que no lleva el id del defensor). */
function antesUnidadEn(antes, t, atacante) {
  const u = Object.values(antes.unidades).find((x) => x.casilla === t && x.id !== atacante && x.dueno !== antes.unidades[atacante]?.dueno && !x.aBordo);
  return u?.id;
}
