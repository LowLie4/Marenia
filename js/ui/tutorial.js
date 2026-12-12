// Tutorial interactivo: muestra los pasos, comprueba los objetivos y resalta la interfaz.
import { PASOS } from './pasos-tutorial.js';
import { $ } from './dom.js';

export class Tutorial {
  /**
   * @param {{ escena: () => object, estado: object, yo: string, alTerminar: (motivo: 'fin'|'saltar', siguiente?: string) => void }} op
   */
  constructor({ escena, estado, yo, alTerminar }) {
    this.escena = escena;
    this.estado = estado;
    this.yo = yo;
    this.alTerminar = alTerminar;
    this.caja = $('#tutorial');
    this.indice = 0;
    this.sel = -1;
    this.hechos = new Set();
    this.hecho = false;
    this.resaltado = null;
    this._clic = (e) => {
      const b = e.target.closest('[data-accion]');
      if (b) this.accion(b.dataset.accion);
    };
    this.caja.addEventListener('click', this._clic);
  }

  empezar() {
    this.caja.hidden = false;
    this.ir(0);
    this.intervalo = setInterval(() => this.comprobar(), 150);
  }

  /** La interfaz avisa de acciones: 'centrar', 'inicio', 'minimapa', 'rejilla'. */
  notificar(accion) {
    this.hechos.add(accion);
  }

  seleccion(t) {
    this.sel = t;
  }

  get paso() {
    return PASOS[this.indice];
  }

  ir(i) {
    this.indice = Math.max(0, Math.min(PASOS.length - 1, i));
    this.hechos = new Set();
    this.sel = -1;
    this.hecho = !this.paso.comprobar;
    const cam = this.escena().estadoCamara();
    this.camInicial = cam;
    this.escena().guiar(-1);
    this.ponerResaltado(this.paso.resaltar);
    this.pintar();
  }

  ponerResaltado(selector) {
    this.resaltado?.classList.remove('resaltado');
    this.resaltado = selector ? document.querySelector(selector) : null;
    this.resaltado?.classList.add('resaltado');
  }

  contexto() {
    const a = this.camInicial, b = this.escena().estadoCamara();
    return {
      estado: this.estado,
      yo: this.yo,
      sel: this.sel,
      cam: { movido: Math.hypot(b.x - a.x, b.z - a.z), zoomRel: b.distancia / a.distancia, giro: b.giro - a.giro },
      hechos: this.hechos,
    };
  }

  comprobar() {
    if (this.hecho || !this.paso.comprobar) return;
    if (this.paso.comprobar(this.contexto())) {
      this.hecho = true;
      this.escena().guiar(-1);
      this.pintar();
    }
  }

  pintar() {
    const p = this.paso;
    const ultimo = this.indice === PASOS.length - 1;
    const botones = ultimo
      ? `<button data-accion="menu">Volver al menú</button><button data-accion="jugar" class="primario">Jugar una partida rápida</button>`
      : `${this.indice > 0 ? '<button data-accion="anterior">Anterior</button>' : ''}
         <button data-accion="siguiente" class="primario ${this.hecho && p.comprobar ? 'latido' : ''}" ${this.hecho ? '' : 'disabled'}>Siguiente</button>`;
    this.caja.innerHTML = `
      <div class="cab-tutorial">
        <span>Tutorial · ${this.indice + 1}/${PASOS.length}</span>
        ${ultimo ? '' : '<button data-accion="saltar" class="enlace" title="Salir del tutorial">Saltar ✕</button>'}
      </div>
      <div class="progreso"><div style="width:${((this.indice + (this.hecho ? 1 : 0)) / PASOS.length) * 100}%"></div></div>
      <h3>${p.titulo}</h3>
      <p>${p.texto}</p>
      ${p.objetivo ? `<div class="objetivo ${this.hecho ? 'hecho' : ''}"><span class="marca">${this.hecho ? '✓' : '○'}</span> ${p.objetivo}
        ${p.mostrar && !this.hecho ? '<button data-accion="mostrar" class="enlace">Muéstramelo</button>' : ''}</div>` : ''}
      <div class="botones-tutorial">${botones}</div>`;
  }

  accion(a) {
    if (a === 'siguiente' && this.hecho) this.ir(this.indice + 1);
    else if (a === 'anterior') this.ir(this.indice - 1);
    else if (a === 'mostrar') {
      const t = this.paso.mostrar(this.estado, this.yo);
      if (t >= 0) {
        this.escena().centrarEn(t);
        this.escena().guiar(t);
      }
    } else if (a === 'saltar') this.terminar('saltar');
    else if (a === 'menu') this.terminar('fin', 'menu');
    else if (a === 'jugar') this.terminar('fin', 'jugar');
  }

  terminar(motivo, siguiente) {
    this.destruir();
    this.alTerminar(motivo, siguiente);
  }

  destruir() {
    clearInterval(this.intervalo);
    this.caja.removeEventListener('click', this._clic);
    this.ponerResaltado(null);
    this.escena()?.guiar(-1);
    this.caja.hidden = true;
    this.caja.innerHTML = '';
  }
}
