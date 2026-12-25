// Rysowanie dróg jako płaskich wstęg leżących na ziemi.
import * as THREE from 'three';

const ASFALT = new THREE.Color('#4d5157');
const BRUK = new THREE.Color('#8c8a84');
const GRUNT = new THREE.Color('#a48a63');
const KOLORY = {
  track: GRUNT,
  path: GRUNT,
  footway: BRUK,
  pedestrian: BRUK,
  steps: BRUK,
  cycleway: BRUK,
};

const ODCINKI_KOLA = 10;

export function zbudujDrogi(drogi) {
  const pozycje = [];
  const kolory = [];

  const trojkat = (a, b, c, y, kolor) => {
    for (const p of [a, b, c]) {
      pozycje.push(p.x, y, p.z);
      kolory.push(kolor.r, kolor.g, kolor.b);
    }
  };

  for (const droga of drogi) {
    const kolor = KOLORY[droga.rodzaj] ?? ASFALT;
    // Asfalt leży odrobinę wyżej niż ścieżki, żeby powierzchnie nie migotały.
    const y = kolor === ASFALT ? 0.06 : 0.03;
    const pol = droga.szerokosc / 2;
    const pts = droga.punkty;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dl = Math.hypot(b.x - a.x, b.z - a.z);
      if (dl === 0) continue;
      const nx = (-(b.z - a.z) / dl) * pol;
      const nz = ((b.x - a.x) / dl) * pol;
      const a1 = { x: a.x + nx, z: a.z + nz };
      const a2 = { x: a.x - nx, z: a.z - nz };
      const b1 = { x: b.x + nx, z: b.z + nz };
      const b2 = { x: b.x - nx, z: b.z - nz };
      trojkat(a1, b1, a2, y, kolor);
      trojkat(a2, b1, b2, y, kolor);
    }

    // Koło w każdym punkcie wypełnia zakręty i skrzyżowania.
    for (const p of pts) {
      for (let k = 0; k < ODCINKI_KOLA; k++) {
        const k1 = (k / ODCINKI_KOLA) * Math.PI * 2;
        const k2 = ((k + 1) / ODCINKI_KOLA) * Math.PI * 2;
        trojkat(
          p,
          { x: p.x + Math.cos(k2) * pol, z: p.z + Math.sin(k2) * pol },
          { x: p.x + Math.cos(k1) * pol, z: p.z + Math.sin(k1) * pol },
          y,
          kolor,
        );
      }
    }
  }

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(kolory, 3));
  geometria.computeVertexNormals();
  return new THREE.Mesh(
    geometria,
    new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  );
}
