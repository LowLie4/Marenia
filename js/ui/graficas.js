// Gráficas de líneas de la pantalla final (SVG a mano, sin librerías).
// Un eje, líneas finas de 2 px con el color de cada jugador, nombre al final de cada línea,
// leyenda y retícula discretas, y una línea vertical que sigue al ratón con los valores de todos.
// La tabla de clasificación de la pantalla final es la vista en tabla de estos datos.

const NS = 'http://www.w3.org/2000/svg';

function el(tipo, attrs = {}, padre = null) {
  const n = document.createElementNS(NS, tipo);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (padre) padre.appendChild(n);
  return n;
}

/** Redondeo «bonito» del máximo del eje. */
function maximoBonito(v) {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * Dibuja una gráfica de líneas.
 * @param {HTMLElement} caja
 * @param {{titulo:string, turnos:number[], series:Array<{id:string, nombre:string, color:string, valores:number[]}>}} datos
 */
export function graficaLineas(caja, { titulo, turnos, series }) {
  const fig = document.createElement('figure');
  fig.className = 'grafica';
  const h3 = document.createElement('h3');
  h3.textContent = titulo;
  fig.appendChild(h3);
  caja.appendChild(fig);

  const W = 330, H = 200, m = { izq: 30, der: 70, arr: 10, aba: 24 };
  const ancho = W - m.izq - m.der, alto = H - m.arr - m.aba;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': titulo }, fig);
  const n = turnos.length;
  const maxV = maximoBonito(Math.max(1, ...series.flatMap((s) => s.valores)));
  const x = (i) => m.izq + (n <= 1 ? ancho / 2 : (i / (n - 1)) * ancho);
  const y = (v) => m.arr + alto - (v / maxV) * alto;

  // Retícula y ejes discretos.
  for (let k = 0; k <= 4; k++) {
    const v = (maxV / 4) * k;
    el('line', { x1: m.izq, x2: m.izq + ancho, y1: y(v), y2: y(v), stroke: 'rgba(255,255,255,0.09)', 'stroke-width': 1 }, svg);
    const t = el('text', { x: m.izq - 6, y: y(v) + 4, 'text-anchor': 'end', fill: '#a9c2d4', 'font-size': 11 }, svg);
    t.textContent = Number.isInteger(v) ? v : v.toFixed(1);
  }
  const paso = Math.max(1, Math.ceil(n / 6));
  for (let i = 0; i < n; i += paso) {
    const t = el('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', fill: '#a9c2d4', 'font-size': 11 }, svg);
    t.textContent = `T${turnos[i]}`;
  }

  // Líneas, con un nombre al final de cada una (separados para que no se pisen).
  const finales = [];
  for (const s of series) {
    const d = s.valores.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    finales.push({ s, y: y(s.valores[n - 1] ?? 0) });
  }
  finales.sort((a, b) => a.y - b.y);
  for (let k = 1; k < finales.length; k++) finales[k].y = Math.max(finales[k].y, finales[k - 1].y + 12);
  for (const f of finales) {
    el('line', { x1: m.izq + ancho + 3, x2: m.izq + ancho + 9, y1: f.y - 3, y2: f.y - 3, stroke: f.s.color, 'stroke-width': 2 }, svg);
    const t = el('text', { x: m.izq + ancho + 12, y: f.y, fill: '#f3f7fa', 'font-size': 11 }, svg);
    t.textContent = f.s.nombre.length > 10 ? `${f.s.nombre.slice(0, 9)}…` : f.s.nombre;
  }

  // Capa de ratón: línea vertical que salta al turno más cercano y ficha con todos los valores.
  const guia = el('line', { y1: m.arr, y2: m.arr + alto, stroke: 'rgba(255,255,255,0.45)', 'stroke-width': 1, visibility: 'hidden' }, svg);
  const puntos = series.map((s) => el('circle', { r: 4, fill: s.color, stroke: '#10283d', 'stroke-width': 2, visibility: 'hidden' }, svg));
  const zona = el('rect', { x: m.izq, y: m.arr, width: ancho, height: alto, fill: 'transparent', tabindex: 0 }, svg);
  const ficha = document.createElement('div');
  ficha.className = 'ficha-grafica';
  ficha.hidden = true;
  fig.appendChild(ficha);
  const mostrar = (i) => {
    guia.setAttribute('x1', x(i)); guia.setAttribute('x2', x(i)); guia.setAttribute('visibility', 'visible');
    series.forEach((s, k) => { puntos[k].setAttribute('cx', x(i)); puntos[k].setAttribute('cy', y(s.valores[i])); puntos[k].setAttribute('visibility', 'visible'); });
    ficha.replaceChildren();
    const cab = document.createElement('div');
    cab.className = 'cab-ficha';
    cab.textContent = `Turno ${turnos[i]}`;
    ficha.appendChild(cab);
    for (const s of [...series].sort((a, b) => b.valores[i] - a.valores[i])) {
      const fila = document.createElement('div');
      const raya = document.createElement('span');
      raya.className = 'raya';
      raya.style.background = s.color;
      const v = document.createElement('b');
      v.textContent = String(s.valores[i]);
      const nom = document.createElement('span');
      nom.textContent = ` ${s.nombre}`;
      fila.append(raya, v, nom);
      ficha.appendChild(fila);
    }
    ficha.hidden = false;
    const izq = (x(i) / W) * fig.clientWidth;
    ficha.style.left = `${Math.min(Math.max(0, izq + 10), fig.clientWidth - ficha.offsetWidth)}px`;
  };
  const ocultar = () => {
    guia.setAttribute('visibility', 'hidden');
    puntos.forEach((p) => p.setAttribute('visibility', 'hidden'));
    ficha.hidden = true;
  };
  let actual = n - 1;
  zona.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    actual = Math.max(0, Math.min(n - 1, Math.round(((px - m.izq) / ancho) * (n - 1))));
    mostrar(actual);
  });
  zona.addEventListener('pointerleave', ocultar);
  zona.addEventListener('focus', () => mostrar(actual));
  zona.addEventListener('blur', ocultar);
  zona.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { actual = Math.max(0, actual - 1); mostrar(actual); }
    if (e.key === 'ArrowRight') { actual = Math.min(n - 1, actual + 1); mostrar(actual); }
  });
}
