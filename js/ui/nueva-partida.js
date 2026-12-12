// Pantalla de nueva partida local: nombre, color, jugadores, bots, tamaño, semilla y vista previa del mapa.
import { $, $$ } from './dom.js';
import { COLORES, NIVELES_BOT, NOMBRES_BOTS } from '../rules/data.js';
import { generarMapa } from '../rules/mapgen.js';
import { semillaNueva } from '../rng.js';
import { pintarMapa, centroPixel } from './minimapa.js';
import { escapar } from './info.js';
import { CLAVES, leer, escribir } from '../storage.js';

export class PantallaNueva {
  /** @param {(config:{jugadores:object[], semilla:number, pequeno:boolean}) => void} alEmpezar */
  constructor(alEmpezar) {
    this.alEmpezar = alEmpezar;
    this.capa = $('#nueva');
    const previas = leer(CLAVES.nuevaPartida, {});
    this.op = {
      nombre: leer(CLAVES.nombre, ''),
      color: previas.color || 'rojo',
      jugadores: previas.jugadores || 4,
      pequeno: false,
      semilla: '',
      niveles: previas.niveles || [],
    };
    this.montar();
  }

  montar() {
    const c = this.capa;
    $('#np-nombre', c).value = this.op.nombre;
    $('#np-colores', c).innerHTML = COLORES.map((col) => `<button type="button" class="color" data-color="${col.id}" title="${col.nombre}" style="--c:${col.hex}"></button>`).join('');
    $('#np-num', c).innerHTML = [2, 3, 4, 5, 6].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('');

    $('#np-nombre', c).addEventListener('input', (e) => { this.op.nombre = e.target.value; this.pintarHuecos(); });
    $('#np-colores', c).addEventListener('click', (e) => {
      const b = e.target.closest('[data-color]');
      if (b) { this.op.color = b.dataset.color; this.refrescar(); }
    });
    $('#np-num', c).addEventListener('click', (e) => {
      const b = e.target.closest('[data-n]');
      if (!b) return;
      this.op.jugadores = Number(b.dataset.n);
      if (this.op.jugadores > 2) this.op.pequeno = false;
      this.refrescar(true);
    });
    $$('input[name=np-tam]', c).forEach((r) => r.addEventListener('change', () => {
      this.op.pequeno = $('input[name=np-tam]:checked', c).value === 'pequeno';
      this.refrescar(true);
    }));
    $('#np-semilla', c).addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
      this.op.semilla = e.target.value;
      this.programarVista();
    });
    $('#np-dado', c).addEventListener('click', () => {
      this.op.semilla = String(semillaNueva());
      $('#np-semilla', c).value = this.op.semilla;
      this.programarVista();
    });
    $('#np-huecos', c).addEventListener('change', (e) => {
      const s = e.target.closest('select[data-hueco]');
      if (s) this.op.niveles[Number(s.dataset.hueco)] = s.value;
    });
    $('#form-nueva', c).addEventListener('submit', (e) => {
      e.preventDefault();
      this.empezar();
    });
  }

  abrir() {
    if (!this.op.semilla) {
      this.op.semilla = String(semillaNueva());
      $('#np-semilla', this.capa).value = this.op.semilla;
    }
    this.refrescar(true);
  }

  /** Colores de cada hueco: el tuyo y los demás por orden. */
  colores() {
    const resto = COLORES.map((c) => c.id).filter((id) => id !== this.op.color);
    return [this.op.color, ...resto].slice(0, this.op.jugadores);
  }

  refrescar(vista = false) {
    const c = this.capa;
    $$('#np-colores .color', c).forEach((b) => b.classList.toggle('activo', b.dataset.color === this.op.color));
    $$('#np-num button', c).forEach((b) => b.classList.toggle('activo', Number(b.dataset.n) === this.op.jugadores));
    const peq = $('input[value=pequeno]', c);
    peq.disabled = this.op.jugadores > 2;
    peq.closest('label').title = peq.disabled ? 'El mapa pequeño es solo para 2 jugadores' : '';
    $(`input[name=np-tam][value=${this.op.pequeno ? 'pequeno' : 'normal'}]`, c).checked = true;
    this.pintarHuecos();
    if (vista) this.programarVista();
  }

  pintarHuecos() {
    const cols = this.colores();
    const hex = (id) => COLORES.find((x) => x.id === id).hex;
    const filas = cols.map((col, k) => {
      if (k === 0) {
        return `<li><span class="punto" style="background:${hex(col)}"></span><b>${escapar(this.op.nombre.trim() || 'Tú')}</b><span class="etiqueta">👤 jugador local</span></li>`;
      }
      const nivel = this.op.niveles[k] || 'normal';
      return `<li><span class="punto" style="background:${hex(col)}"></span>${escapar(NOMBRES_BOTS[(k - 1) % NOMBRES_BOTS.length])}
        <select data-hueco="${k}" title="Nivel del bot">${Object.entries(NIVELES_BOT).map(([id, n]) => `<option value="${id}" ${id === nivel ? 'selected' : ''}>${n.nombre}</option>`).join('')}</select></li>`;
    });
    $('#np-huecos', this.capa).innerHTML = filas.join('');
  }

  programarVista() {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.pintarVista(), 120);
  }

  pintarVista() {
    const lienzo = $('#np-vista', this.capa);
    const info = $('#np-info', this.capa);
    const semilla = Number(this.op.semilla) >>> 0;
    let mapa;
    try {
      mapa = generarMapa({ semilla, jugadores: this.op.jugadores, pequeno: this.op.pequeno });
    } catch {
      info.textContent = 'Esta semilla no da un mapa válido: prueba otra.';
      return;
    }
    const celda = Math.floor(Math.min(320 / (mapa.ancho + 0.5), 230 / mapa.alto));
    const ctx = pintarMapa(lienzo, mapa, celda);
    const cols = this.colores();
    mapa.inicios.forEach((t, k) => {
      const [x, y] = centroPixel(t, mapa.ancho, celda);
      ctx.fillStyle = COLORES.find((c) => c.id === cols[k]).hex;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, celda * 0.9 + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    info.textContent = `${mapa.islas.length} islas · ${mapa.ancho}×${mapa.alto} casillas · ${Object.keys(mapa.lugares).length} ruinas y pecios`;
  }

  empezar() {
    const nombre = this.op.nombre.trim().slice(0, 24) || 'Tú';
    escribir(CLAVES.nombre, nombre);
    escribir(CLAVES.nuevaPartida, { color: this.op.color, jugadores: this.op.jugadores, niveles: this.op.niveles });
    const cols = this.colores();
    const jugadores = cols.map((color, k) => (k === 0
      ? { nombre, color }
      : { nombre: NOMBRES_BOTS[(k - 1) % NOMBRES_BOTS.length], color, bot: { nivel: this.op.niveles[k] || 'normal', personalidad: null } }));
    const duracion = Number($('input[name=np-duracion]:checked')?.value) || 60;
    this.alEmpezar({ jugadores, semilla: Number(this.op.semilla) >>> 0 || semillaNueva(), pequeno: this.op.pequeno, duracion });
  }
}
