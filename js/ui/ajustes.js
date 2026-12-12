// Panel de ajustes: calidad gráfica, decorado, rejilla, cámara, sonido y repetición del turno.
import { $ } from './dom.js';
import { CLAVES, leer, escribir } from '../storage.js';

export const AJUSTES_POR_DEFECTO = { sombras: true, calidad: 'alta', densidad: 1, rejilla: true, velocidadCamara: 1, sonido: true, repeticion: 1 };

export function cargarAjustes() {
  const a = { ...AJUSTES_POR_DEFECTO, ...leer(CLAVES.ajustes, {}) };
  delete a.vitrina;
  return a;
}

/**
 * Enlaza el formulario #form-ajustes con el objeto de ajustes.
 * alCambiar(ajustes, graficos) se llama al cambiar algo; graficos = true si hay que rehacer la escena.
 */
export function enlazarAjustes(ajustes, alCambiar) {
  const f = $('#form-ajustes');
  const pintar = () => {
    f.sombras.checked = ajustes.sombras;
    f.calidad.value = ajustes.calidad;
    f.densidad.value = String(ajustes.densidad);
    f.rejilla.checked = ajustes.rejilla;
    f.velocidadCamara.value = String(ajustes.velocidadCamara);
    f.sonido.checked = ajustes.sonido !== false;
    f.repeticion.value = String(ajustes.repeticion ?? 1);
  };
  pintar();
  f.addEventListener('change', (e) => {
    const campo = e.target.name;
    const antes = JSON.stringify(ajustes);
    ajustes.sombras = f.sombras.checked;
    ajustes.calidad = f.calidad.value;
    ajustes.densidad = Number(f.densidad.value);
    ajustes.rejilla = f.rejilla.checked;
    ajustes.velocidadCamara = Number(f.velocidadCamara.value);
    ajustes.sonido = f.sonido.checked;
    ajustes.repeticion = Number(f.repeticion.value);
    if (JSON.stringify(ajustes) === antes) return;
    escribir(CLAVES.ajustes, ajustes);
    alCambiar(ajustes, ['sombras', 'calidad', 'densidad'].includes(campo));
  });
  $('#aj-restaurar').addEventListener('click', () => {
    Object.assign(ajustes, AJUSTES_POR_DEFECTO);
    escribir(CLAVES.ajustes, ajustes);
    pintar();
    alCambiar(ajustes, true);
  });
  return { pintar };
}
