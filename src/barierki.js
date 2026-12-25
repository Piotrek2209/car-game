// Rysowanie stalowych barierek: taśma na słupkach wzdłuż łamanej.
import * as THREE from 'three';
import { zPlaskiej } from './punkty.js';
import { NAD_TERENEM } from './wstegi.js';

const MATERIAL = new THREE.MeshLambertMaterial({ color: '#b9bec3', side: THREE.DoubleSide });
const ODSTEP_SLUPKOW = 3; // m
const DOL_TASMY = 0.45;
const GORA_TASMY = 0.78;
const SLUPEK = 0.05; // m; połowa grubości słupka

// barierki: lista łamanych zapisanych płasko [x, z, x, z, …].
export function zbudujBarierki(barierki, teren) {
  const pozycje = [];
  const czworokat = (a, b, c, d) => pozycje.push(...a, ...b, ...c, ...a, ...c, ...d);
  const ziemia = (p) => teren.wysokosc(p.x, p.z) + NAD_TERENEM;

  for (const lista of barierki) {
    const pts = zPlaskiej(lista);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const kawalki = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / ODSTEP_SLUPKOW));
      for (let k = 0; k < kawalki; k++) {
        const p = { x: a.x + ((b.x - a.x) * k) / kawalki, z: a.z + ((b.z - a.z) * k) / kawalki };
        const q = { x: a.x + ((b.x - a.x) * (k + 1)) / kawalki, z: a.z + ((b.z - a.z) * (k + 1)) / kawalki };
        const yp = ziemia(p);
        const yq = ziemia(q);
        czworokat(
          [p.x, yp + DOL_TASMY, p.z],
          [q.x, yq + DOL_TASMY, q.z],
          [q.x, yq + GORA_TASMY, q.z],
          [p.x, yp + GORA_TASMY, p.z],
        );
        // Słupek: dwie skrzyżowane płytki, widoczne z każdej strony.
        for (const s of k === kawalki - 1 ? [p, q] : [p]) {
          const y = ziemia(s);
          czworokat([s.x - SLUPEK, y, s.z], [s.x + SLUPEK, y, s.z], [s.x + SLUPEK, y + GORA_TASMY, s.z], [s.x - SLUPEK, y + GORA_TASMY, s.z]);
          czworokat([s.x, y, s.z - SLUPEK], [s.x, y, s.z + SLUPEK], [s.x, y + GORA_TASMY, s.z + SLUPEK], [s.x, y + GORA_TASMY, s.z - SLUPEK]);
        }
      }
    }
  }

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.computeVertexNormals();
  const siatka = new THREE.Mesh(geometria, MATERIAL);
  siatka.castShadow = true;
  return siatka;
}
