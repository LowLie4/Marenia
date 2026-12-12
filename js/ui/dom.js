// Utilidades de DOM: atajos, capas (diálogos), avisos y confirmaciones.

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

/** Capas que no se cierran con Esc. */
const FIJAS = new Set(['menu', 'error-fatal']);

export function abrirCapa(id) {
  const c = document.getElementById(id);
  c.hidden = false;
  // Lo último abierto queda encima.
  c.style.zIndex = String(20 + (abrirCapa.n = (abrirCapa.n || 0) + 1));
  c.querySelector('[autofocus], .primario')?.focus({ preventScroll: true });
  return c;
}

export function cerrarCapa(id) {
  document.getElementById(id).hidden = true;
}

/** Cierra la capa de más arriba que se pueda cerrar. Devuelve true si cerró alguna. */
export function cerrarCapaSuperior() {
  const abiertas = $$('.capa').filter((c) => !c.hidden && !FIJAS.has(c.id));
  if (!abiertas.length) return false;
  abiertas.sort((a, b) => Number(b.style.zIndex || 20) - Number(a.style.zIndex || 20));
  const c = abiertas[0];
  c.hidden = true;
  c.dispatchEvent(new CustomEvent('cerrada'));
  return true;
}

export function hayCapaAbierta() {
  return $$('.capa').some((c) => !c.hidden && c.id !== 'menu');
}

/** Aviso breve arriba en el centro. */
export function aviso(texto, tipo = 'info', ms = 2600) {
  const caja = $('#avisos');
  const el = document.createElement('div');
  el.className = `aviso ${tipo}`;
  el.textContent = texto;
  caja.appendChild(el);
  setTimeout(() => el.classList.add('saliendo'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

/** Diálogo de confirmación. Devuelve una promesa con true (aceptar) o false. */
export function confirmar(titulo, texto, { si = 'Aceptar', no = 'Cancelar', html = false } = {}) {
  return new Promise((resolver) => {
    const capa = $('#confirmar');
    $('h2', capa).textContent = titulo;
    if (html) $('.texto', capa).innerHTML = texto;
    else $('.texto', capa).textContent = texto;
    const bSi = $('.si', capa), bNo = $('.no', capa);
    bSi.textContent = si;
    bNo.textContent = no;
    const fin = (valor) => {
      capa.hidden = true;
      bSi.onclick = bNo.onclick = null;
      capa.removeEventListener('cerrada', alCerrar);
      resolver(valor);
    };
    const alCerrar = () => fin(false);
    bSi.onclick = () => fin(true);
    bNo.onclick = () => fin(false);
    capa.addEventListener('cerrada', alCerrar);
    abrirCapa('confirmar');
    bSi.focus();
  });
}
