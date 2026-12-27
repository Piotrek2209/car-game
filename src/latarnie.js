// Latarnie uliczne w centrum: słup z wysięgnikiem i oprawą, co kilkadziesiąt metrów,
// na przemian po obu stronach ulicy.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wCentrum } from './geo.js';
import { DLA_AUT } from './start.js';
import { NAD_TERENEM } from './wstegi.js';

const CO_ILE_M = 32;
const OD_KRAWEDZI_M = 0.7;
const WYSOKOSC = 7.2;
const WYSIEG = 1.6;
const STAL = new THREE.MeshLambertMaterial({ color: '#5d6266' });

let wzor = null;
// Jedna latarnia w swoim układzie: słup w (0, 0), wysięgnik w stronę +x.
function latarnia() {
  if (wzor) return wzor;
  const slup = new THREE.CylinderGeometry(0.055, 0.09, WYSOKOSC, 8).translate(0, WYSOKOSC / 2, 0);
  const stopa = new THREE.CylinderGeometry(0.13, 0.15, 0.9, 8).translate(0, 0.45, 0);
  const ramie = new THREE.CylinderGeometry(0.04, 0.05, WYSIEG, 6)
    .rotateZ(-Math.PI / 2 + 0.16)
    .translate(WYSIEG / 2, WYSOKOSC + 0.1, 0);
  const oprawa = new THREE.BoxGeometry(0.62, 0.11, 0.26).rotateZ(0.16).translate(WYSIEG + 0.25, WYSOKOSC + 0.24, 0);
  wzor = mergeGeometries([slup, stopa, ramie, oprawa]);
  return wzor;
}

// drogi: drogi kafla; siec: sieć dróg świata (żeby latarnia nie stanęła na innej ulicy).
export function zbudujLatarnie(drogi, teren, siec) {
  const miejsca = [];
  for (const droga of drogi) {
    if (!DLA_AUT.has(droga.rodzaj) || droga.szerokosc < 4.5) continue;
    let doNastepnej = CO_ILE_M / 2;
    let strona = 1;
    for (let i = 0; i < droga.punkty.length - 1; i++) {
      const a = droga.punkty[i];
      const b = droga.punkty[i + 1];
      const dl = Math.hypot(b.x - a.x, b.z - a.z);
      if (dl === 0) continue;
      let t = doNastepnej;
      for (; t <= dl; t += CO_ILE_M) {
        const ux = (b.x - a.x) / dl;
        const uz = (b.z - a.z) / dl;
        const obok = strona * (droga.szerokosc / 2 + OD_KRAWEDZI_M);
        const x = a.x + ux * t - uz * obok;
        const z = a.z + uz * t + ux * obok;
        // Wysięgnik wskazuje środek jezdni.
        const obrot = Math.atan2(strona * ux, strona * uz);
        strona = -strona;
        if (!wCentrum(x, z) || siec.odlegloscDoKrawedzi(x, z) > -0.4) continue;
        miejsca.push({ x, z, obrot });
      }
      doNastepnej = t - dl;
    }
  }
  if (miejsca.length === 0) return null;
  const latarnie = new THREE.InstancedMesh(latarnia(), STAL, miejsca.length);
  const ustawienie = new THREE.Object3D();
  miejsca.forEach((m, i) => {
    ustawienie.position.set(m.x, teren.wysokosc(m.x, m.z) + NAD_TERENEM, m.z);
    ustawienie.rotation.y = m.obrot;
    ustawienie.updateMatrix();
    latarnie.setMatrixAt(i, ustawienie.matrix);
  });
  latarnie.castShadow = true;
  return latarnie;
}
