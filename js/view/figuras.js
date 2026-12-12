// Figuritas de juego de mesa para las unidades y ciudades, con el color del jugador.
import * as THREE from 'three';

const cacheGeo = new Map();
function geo(clave, crear) {
  if (!cacheGeo.has(clave)) cacheGeo.set(clave, crear());
  return cacheGeo.get(clave);
}

function pieza(g, color, opciones = {}) {
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.55, ...opciones }));
  m.castShadow = true;
  return m;
}

/** Crea la figura de una unidad. Origen en la base. */
export function figuraUnidad(tipo, colorHex) {
  const g = new THREE.Group();
  const color = new THREE.Color(colorHex);
  const claro = color.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  const madera = '#8a6239';
  const esBarco = ['balsa', 'carabela', 'galera'].includes(tipo);

  if (esBarco) {
    const largo = tipo === 'balsa' ? 0.45 : tipo === 'carabela' ? 0.6 : 0.7;
    const casco = pieza(geo(`casco${largo}`, () => new THREE.BoxGeometry(largo, 0.12, 0.22)), tipo === 'balsa' ? madera : '#6b4a2b');
    casco.position.y = 0.06;
    g.add(casco);
    const franja = pieza(geo(`franja${largo}`, () => new THREE.BoxGeometry(largo + 0.01, 0.04, 0.23)), color);
    franja.position.y = 0.1;
    g.add(franja);
    if (tipo !== 'balsa') {
      const mastil = pieza(geo('mastil', () => new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5)), madera);
      mastil.position.y = 0.35;
      const vela = pieza(geo(`vela${tipo}`, () => new THREE.PlaneGeometry(0.28, 0.3)), claro, { side: THREE.DoubleSide });
      vela.position.set(0, 0.4, 0.02);
      vela.rotation.y = Math.PI / 2;
      g.add(mastil, vela);
      if (tipo === 'galera') {
        for (let i = -2; i <= 2; i++) {
          const remo = pieza(geo('remo', () => new THREE.BoxGeometry(0.02, 0.02, 0.5)), madera);
          remo.position.set(i * 0.1, 0.07, 0);
          g.add(remo);
        }
      }
    }
    return g;
  }

  // Peana redonda del color del jugador.
  const peana = pieza(geo('peana', () => new THREE.CylinderGeometry(0.2, 0.22, 0.06, 10)), color);
  peana.position.y = 0.03;
  g.add(peana);
  const cuerpo = pieza(geo('cuerpo', () => new THREE.CylinderGeometry(0.07, 0.13, 0.3, 8)), claro);
  cuerpo.position.y = 0.21;
  const cabeza = pieza(geo('cabeza', () => new THREE.SphereGeometry(0.075, 8, 6)), claro);
  cabeza.position.y = 0.42;
  g.add(cuerpo, cabeza);

  if (tipo === 'colono') {
    const fardo = pieza(geo('fardo', () => new THREE.BoxGeometry(0.12, 0.12, 0.1)), madera);
    fardo.position.set(0, 0.25, -0.12);
    g.add(fardo);
  } else if (tipo === 'explorador') {
    const sombrero = pieza(geo('sombrero', () => new THREE.CylinderGeometry(0.02, 0.13, 0.06, 8)), '#c99a52');
    sombrero.position.y = 0.49;
    g.add(sombrero);
  } else if (tipo === 'lancero') {
    const lanza = pieza(geo('lanza', () => new THREE.CylinderGeometry(0.012, 0.012, 0.65, 4)), madera);
    lanza.position.set(0.14, 0.33, 0);
    const punta = pieza(geo('punta', () => new THREE.ConeGeometry(0.03, 0.08, 4)), '#cfd3d6', { metalness: 0.5 });
    punta.position.set(0.14, 0.69, 0);
    g.add(lanza, punta);
  } else if (tipo === 'arquero') {
    const arco = pieza(geo('arco', () => new THREE.TorusGeometry(0.15, 0.012, 4, 10, Math.PI)), madera);
    arco.position.set(0.13, 0.3, 0);
    arco.rotation.z = -Math.PI / 2;
    g.add(arco);
  } else if (tipo === 'jinete') {
    const caballo = pieza(geo('caballo', () => new THREE.BoxGeometry(0.34, 0.14, 0.12)), '#7b5a3c');
    caballo.position.y = 0.16;
    cuerpo.position.y = 0.33;
    cabeza.position.y = 0.53;
    const testa = pieza(geo('testa', () => new THREE.BoxGeometry(0.08, 0.14, 0.08)), '#7b5a3c');
    testa.position.set(0.17, 0.25, 0);
    g.add(caballo, testa);
  } else if (tipo === 'catapulta') {
    g.remove(cuerpo, cabeza);
    const base = pieza(geo('basecat', () => new THREE.BoxGeometry(0.3, 0.08, 0.2)), madera);
    base.position.y = 0.1;
    const brazo = pieza(geo('brazo', () => new THREE.BoxGeometry(0.04, 0.04, 0.4)), madera);
    brazo.position.set(0, 0.22, 0);
    brazo.rotation.x = 0.7;
    g.add(base, brazo);
  }
  return g;
}

/** Ciudad: casitas y una bandera del color del jugador. */
export function figuraCiudad(colorHex, poblacion = 1) {
  const g = new THREE.Group();
  const color = new THREE.Color(colorHex);
  const n = Math.min(2 + poblacion, 7);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.35;
    const casa = pieza(geo('casa', () => new THREE.BoxGeometry(0.2, 0.18, 0.2)), '#efe6d2');
    casa.position.set(Math.cos(a) * r, 0.09, Math.sin(a) * r);
    const tejado = pieza(geo('tejado', () => new THREE.ConeGeometry(0.17, 0.14, 4)), i === 0 ? color : '#c0583c');
    tejado.position.set(casa.position.x, 0.25, casa.position.z);
    tejado.rotation.y = Math.PI / 4;
    g.add(casa, tejado);
  }
  const mastil = pieza(geo('mastilBandera', () => new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4)), '#5a3d22');
  mastil.position.set(0.05, 0.5, 0.05);
  const bandera = pieza(geo('bandera', () => new THREE.PlaneGeometry(0.2, 0.12)), color, { side: THREE.DoubleSide });
  bandera.position.set(0.15, 0.68, 0.05);
  g.add(mastil, bandera);
  return g;
}
