// Partida en red con anfitrión con autoridad.
// El anfitrión guarda el estado completo, valida y resuelve; cada cliente solo recibe su vista con niebla.
// La misma clase hace de anfitrión o de cliente, y un cliente puede pasar a anfitrión si el anfitrión se va.
import { crearPartida, serializar, deserializar } from '../rules/state.js';
import { vistaJugador } from '../rules/fog.js';
import { COLORES, NOMBRES_BOTS } from '../rules/data.js';
import { resolverConBots } from '../game/local.js';
import { crearTransporte } from './transporte.js';
import { VERSION_PROTOCOLO, MAX_CHAT } from './protocolo.js';

export const TEMPORIZADORES = [60, 120, 180, 0];

export class PartidaRed {
  /**
   * @param {{codigo:string, local:boolean, clave:string, nombre:string, color:string,
   *          alSala?:Function, alEmpezar?:Function, alRechazo?:Function, alAviso?:Function, alChat?:Function, alResolver?:Function}} op
   */
  constructor(op) {
    Object.assign(this, op);
    this.rol = 'cliente';
    this.anfitrionPeer = null;
    this.oyente = null; // Juego
    this.estado = null; // solo el anfitrión
    this.plazas = []; // humanos: { clave, nombre, color, peer, pid }
    this.ordenesDe = {}; // pid → paquete del turno
    this.listos = new Set();
    this.respaldo = null; // copia del estado si soy el sucesor
    this.chats = [];
  }

  // ---------- Conexión ----------

  async conectar() {
    this.t = await crearTransporte(this.codigo, { local: this.local });
    this.t.alMensaje((tipo, d, de) => this.recibir(tipo, d, de));
    this.t.alUnirse((p) => this.alUnirsePar(p));
    this.t.alSalir((p) => this.alSalirPar(p));
    return this;
  }

  /** Crea la sala como anfitrión. */
  async crear(opciones) {
    this.rol = 'anfitrion';
    this.opciones = opciones;
    this.plazas = [{ clave: this.clave, nombre: this.nombre, color: this.color, peer: null, pid: null }];
    await this.conectar();
    this.anunciarSala();
    return this;
  }

  /** Se une a una sala como cliente. */
  async unirse() {
    await this.conectar();
    this.pedirEntrada();
    // Por si el anfitrión ya estaba antes que nosotros y no nos ve llegar.
    this.reintento = setInterval(() => { if (!this.anfitrionPeer) this.pedirEntrada(); }, 2000);
    return this;
  }

  /** Vuelve a ser anfitrión de una partida guardada (continuar una partida en red). */
  async reanudar(estado, plazas, opciones) {
    this.rol = 'anfitrion';
    this.estado = estado;
    this.opciones = opciones;
    this.plazas = plazas.map((p) => ({ ...p, peer: p.clave === this.clave ? null : undefined }));
    await this.conectar();
    this.empezarTurno();
    return this;
  }

  pedirEntrada() {
    this.t.enviar('unirse', { clave: this.clave, nombre: this.nombre, color: this.color, version: VERSION_PROTOCOLO }, this.anfitrionPeer);
  }

  salir() {
    clearInterval(this.reintento);
    clearTimeout(this.reloj);
    this.t?.cerrar();
  }

  alUnirsePar() {
    if (this.rol === 'cliente' && !this.anfitrionPeer) this.pedirEntrada();
  }

  alSalirPar(p) {
    if (this.rol === 'anfitrion') {
      const pl = this.plazas.find((x) => x.peer === p);
      if (!pl) return;
      pl.peer = undefined;
      if (!this.estado) this.anunciarSala();
      else {
        this.alAviso?.(`${pl.nombre} se ha desconectado`);
        this.comprobarTurno();
        this.difundirEstado();
        this.mandarRespaldo(); // quizá hay un sucesor nuevo
      }
      return;
    }
    if (p !== this.anfitrionPeer) return;
    // Se ha ido el anfitrión.
    this.anfitrionPeer = null;
    if (this.respaldo) this.tomarRelevo();
    else this.alAviso?.('El anfitrión se ha desconectado. Esperando a que otro jugador tome el relevo…');
  }

  // ---------- Mensajes ----------

  recibir(tipo, d, de) {
    if (this.rol === 'anfitrion') return this.recibirAnfitrion(tipo, d, de);
    // Cliente: solo hace caso al anfitrión (salvo el anuncio de un anfitrión nuevo).
    if (tipo === 'anfitrion') {
      this.anfitrionPeer = de;
      this.alAviso?.('Otro jugador ha tomado el relevo como anfitrión');
      this.pedirEntrada();
      return;
    }
    if (['sala', 'vista', 'rechazo'].includes(tipo) && !this.anfitrionPeer) this.anfitrionPeer = de;
    if (de !== this.anfitrionPeer) return;
    if (tipo === 'sala') { clearInterval(this.reintento); this.alSala?.(d); }
    else if (tipo === 'rechazo') { clearInterval(this.reintento); this.alRechazo?.(d.motivo); }
    else if (tipo === 'vista') {
      clearInterval(this.reintento);
      this.pid = d.pid;
      if (this.oyente) {
        // Reconexión o anfitrión nuevo: se reenvían las órdenes que había.
        if (d.vista.turno !== this.oyente.vista.turno) this.oyente.alTurno({ vista: d.vista, animacion: [], rechazadas: [] });
        else this.oyente.ordenesCambiadas();
        if (this.oyente.listo) this.listo(this.oyente.paquete(), this.oyente.vista.turno);
      } else this.alEmpezar?.(d);
    } else if (tipo === 'turno') this.oyente?.alTurno(d);
    else if (tipo === 'estado') { this.sucesor = d.sucesor; this.oyente?.alEstado(d); }
    else if (tipo === 'chat') this.anotarChat(d);
    else if (tipo === 'respaldo') this.respaldo = d;
  }

  recibirAnfitrion(tipo, d, de) {
    if (tipo === 'unirse') return this.alPedirEntrada(d, de);
    const pl = this.plazas.find((x) => x.peer === de);
    if (!pl || !this.estado || !pl.pid) return;
    if (tipo === 'ordenes' && d.turno === this.estado.turno && Array.isArray(d.ordenes)) {
      this.ordenesDe[pl.pid] = d.ordenes.slice(0, 300);
    } else if (tipo === 'listo' && d.turno === this.estado.turno) {
      if (d.listo) this.listos.add(pl.pid); else this.listos.delete(pl.pid);
      this.difundirEstado();
      this.comprobarTurno();
    } else if (tipo === 'chat') this.repartirChat(pl.pid, d);
  }

  alPedirEntrada(d, de) {
    if (d.version !== VERSION_PROTOCOLO) { this.t.enviar('rechazo', { motivo: 'Tenéis versiones distintas del juego: recargad la página.' }, de); return; }
    if (typeof d.clave !== 'string' || d.clave.length > 64) return;
    const nombre = String(d.nombre || 'Jugador').slice(0, 24);
    let pl = this.plazas.find((x) => x.clave === d.clave);
    if (!this.estado) {
      // Sala de espera
      if (!pl) {
        if (this.plazas.length >= this.opciones.jugadores) { this.t.enviar('rechazo', { motivo: 'La sala está llena.' }, de); return; }
        const usados = new Set(this.plazas.map((x) => x.color));
        const color = !usados.has(d.color) && COLORES.some((c) => c.id === d.color) ? d.color : COLORES.find((c) => !usados.has(c.id)).id;
        pl = { clave: d.clave, nombre, color };
        this.plazas.push(pl);
      }
      pl.peer = de;
      pl.nombre = nombre;
      this.anunciarSala();
      return;
    }
    // Partida empezada: solo vuelve quien ya jugaba (por su clave).
    const j = pl && this.estado.jugadores.find((x) => x.id === pl.pid);
    if (!j) { this.t.enviar('rechazo', { motivo: 'La partida ya ha empezado y no estabas en ella.' }, de); return; }
    pl.peer = de;
    this.t.enviar('vista', { pid: j.id, vista: vistaJugador(this.estado, j.id) }, de);
    this.alAviso?.(`${pl.nombre} se ha conectado`);
    this.difundirEstado();
    this.mandarRespaldo();
  }

  // ---------- Sala de espera ----------

  infoSala() {
    return {
      codigo: this.codigo,
      opciones: this.opciones,
      empezada: !!this.estado,
      plazas: this.plazas.map((p) => ({ nombre: p.nombre, color: p.color, conectado: p.peer !== undefined, anfitrion: p.clave === this.clave })),
    };
  }

  anunciarSala() {
    const info = this.infoSala();
    this.t.enviar('sala', info);
    this.alSala?.(info);
  }

  /** El anfitrión empieza la partida: los huecos sin persona los llevan bots. */
  empezar(semilla) {
    const o = this.opciones;
    const humanos = this.plazas.filter((p) => p.peer !== undefined);
    this.plazas = humanos;
    const usados = new Set(humanos.map((p) => p.color));
    const libres = COLORES.filter((c) => !usados.has(c.id));
    const jugadores = [];
    for (let k = 0; k < o.jugadores; k++) {
      const h = humanos[k];
      if (h) jugadores.push({ nombre: h.nombre, color: h.color, clave: h.clave });
      else jugadores.push({ nombre: NOMBRES_BOTS[k % NOMBRES_BOTS.length], color: libres.shift().id, bot: { nivel: o.nivelBots || 'normal', personalidad: null } });
    }
    this.estado = crearPartida({
      semilla,
      jugadores,
      opciones: { pequeno: o.pequeno, temporizador: o.temporizador, victoria: { limiteTurnos: o.duracion, prestigio: Math.round(o.duracion * 5) } },
    });
    humanos.forEach((h, k) => { h.pid = this.estado.jugadores[k].id; });
    this.anunciarSala();
    this.empezarTurno();
  }

  /** Manda a cada cliente su vista y arranca el reloj del turno. */
  empezarTurno() {
    for (const p of this.plazas) {
      if (p.clave === this.clave || !p.peer) continue;
      this.t.enviar('vista', { pid: p.pid, vista: vistaJugador(this.estado, p.pid) }, p.peer);
    }
    this.ordenesDe = {};
    this.listos.clear();
    this.ponerReloj();
    this.difundirEstado();
    this.mandarRespaldo();
  }

  ponerReloj() {
    clearTimeout(this.reloj);
    const s = this.estado.opciones.temporizador;
    this.finTurno = s > 0 ? Date.now() + s * 1000 : null;
    if (s > 0) this.reloj = setTimeout(() => this.resolver(), s * 1000);
  }

  // ---------- Turnos (anfitrión) ----------

  /** Humanos vivos de los que se esperan órdenes ahora (los desconectados no bloquean el turno). */
  esperados() {
    return this.plazas.filter((p) => p.pid && (p.clave === this.clave || p.peer) && this.estado.jugadores.find((j) => j.id === p.pid)?.vivo).map((p) => p.pid);
  }

  comprobarTurno() {
    if (!this.estado || this.estado.fase === 'fin' || this.resolviendo) return;
    const esperados = this.esperados();
    if (esperados.length && esperados.every((pid) => this.listos.has(pid))) this.resolver();
  }

  resolver() {
    if (this.resolviendo || this.estado.fase === 'fin') return;
    this.resolviendo = true;
    clearTimeout(this.reloj);
    const paquetes = {};
    for (const p of this.plazas) if (p.pid) paquetes[p.pid] = this.ordenesDe[p.pid] || [];
    const { estado, paraJugador } = resolverConBots(this.estado, paquetes);
    this.estado = estado;
    for (const p of this.plazas) {
      if (!p.pid) continue;
      if (p.clave === this.clave) continue;
      if (p.peer) this.t.enviar('turno', paraJugador(p.pid), p.peer);
    }
    this.resolviendo = false;
    this.alResolver?.();
    const mia = this.plazas.find((p) => p.clave === this.clave);
    if (this.estado.fase !== 'fin') this.empezarTurno();
    else { clearTimeout(this.reloj); this.difundirEstado(); }
    if (mia?.pid) this.oyente?.alTurno(paraJugador(mia.pid));
  }

  difundirEstado() {
    if (!this.estado) return;
    const esperados = this.esperados();
    const d = {
      turno: this.estado.turno,
      listos: [...this.listos],
      esperando: esperados.filter((pid) => !this.listos.has(pid)),
      conectados: this.plazas.filter((p) => p.clave === this.clave || p.peer).map((p) => p.pid),
      quedan: this.finTurno ? Math.max(0, Math.round((this.finTurno - Date.now()) / 1000)) : null,
      sucesor: this.sucesor = this.elegirSucesor(),
    };
    this.t.enviar('estado', d);
    this.oyente?.alEstado(d);
  }

  /** El primer humano conectado que no es el anfitrión guarda la copia de respaldo. */
  elegirSucesor() {
    const p = this.plazas.find((x) => x.clave !== this.clave && x.peer && x.pid);
    return p ? p.pid : null;
  }

  mandarRespaldo() {
    const p = this.plazas.find((x) => x.pid === this.sucesor && x.peer);
    if (!p) return;
    this.t.enviar('respaldo', {
      estado: serializar(this.estado),
      codigo: this.codigo,
      opciones: this.opciones,
      plazas: this.plazas.map((x) => ({ clave: x.clave, nombre: x.nombre, color: x.color, pid: x.pid })),
    }, p.peer);
  }

  /** El anfitrión se fue y yo tengo la copia: paso a ser el anfitrión. */
  tomarRelevo() {
    try {
      const r = this.respaldo;
      this.respaldo = null;
      this.rol = 'anfitrion';
      this.estado = deserializar(r.estado);
      this.opciones = r.opciones;
      // Los demás volverán a pedir entrada con su clave; el anfitrión viejo queda desconectado.
      this.plazas = r.plazas.map((p) => ({ ...p, peer: p.clave === this.clave ? null : undefined }));
      this.t.enviar('anfitrion', {});
      this.alAviso?.('El anfitrión se ha ido: ahora eres tú el anfitrión de la partida');
      this.empezarTurno();
      // Mis órdenes del turno en curso siguen valiendo.
      if (this.oyente) {
        this.ordenesDe[this.oyente.yo] = this.oyente.paquete();
        if (this.oyente.listo) this.listos.add(this.oyente.yo);
      }
    } catch (err) {
      console.warn('No se pudo tomar el relevo', err);
      this.alAviso?.('No se pudo continuar la partida: el anfitrión se ha ido');
    }
  }

  // ---------- Interfaz con Juego (igual que el anfitrión local) ----------

  vista() {
    if (this.rol === 'anfitrion') return vistaJugador(this.estado, this.plazas.find((p) => p.clave === this.clave).pid);
    return this.vistaInicial;
  }

  listo(paquete, turno) {
    if (this.rol === 'anfitrion') {
      const pid = this.oyente.yo;
      this.ordenesDe[pid] = paquete;
      this.listos.add(pid);
      this.difundirEstado();
      this.comprobarTurno();
      return;
    }
    this.t.enviar('ordenes', { turno, ordenes: paquete }, this.anfitrionPeer);
    this.t.enviar('listo', { turno, listo: true }, this.anfitrionPeer);
  }

  cancelarListo(turno) {
    if (this.rol === 'anfitrion') { this.listos.delete(this.oyente.yo); this.difundirEstado(); return; }
    this.t.enviar('listo', { turno, listo: false }, this.anfitrionPeer);
  }

  actualizar(paquete, turno) {
    if (this.rol === 'anfitrion') { this.ordenesDe[this.oyente.yo] = paquete; return; }
    if (this.anfitrionPeer) this.t.enviar('ordenes', { turno, ordenes: paquete }, this.anfitrionPeer);
  }

  // ---------- Chat ----------

  /** Manda un mensaje: para = null (todos) o el id de un jugador (privado). */
  chatear(texto, para = null) {
    const limpio = String(texto || '').trim().slice(0, MAX_CHAT);
    if (!limpio) return;
    if (this.rol === 'anfitrion') this.repartirChat(this.oyente.yo, { texto: limpio, para });
    else this.t.enviar('chat', { texto: limpio, para }, this.anfitrionPeer);
  }

  repartirChat(de, d) {
    const texto = String(d.texto || '').trim().slice(0, MAX_CHAT);
    if (!texto) return;
    const para = d.para && this.estado.jugadores.some((j) => j.id === d.para) ? d.para : null;
    const m = { de, para, texto, turno: this.estado.turno };
    for (const p of this.plazas) {
      if (!p.pid || (para && p.pid !== para && p.pid !== de)) continue;
      if (p.clave === this.clave) this.anotarChat(m);
      else if (p.peer) this.t.enviar('chat', m, p.peer);
    }
  }

  anotarChat(m) {
    this.chats.push(m);
    this.alChat?.(m);
  }
}
