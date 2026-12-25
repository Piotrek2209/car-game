// Rysowanie wód: stawy i rzeki jako powierzchnie ułożone na terenie, cieki jako wstęgi.
import * as THREE from 'three';
import { zPlaskiej } from './punkty.js';
import { trojkatyWstegi } from './wstegi.js';

const NAD_TERENEM = 0.05; // m; niżej niż jezdnia, więc most przykrywa rzekę
const MAX_BOK = 10; // m; większe trójkąty dzielimy, żeby woda układała się na terenie
// Gładka tafla odbijająca niebo. Odbicie (envMap) ustawia gra po przygotowaniu nieba.
export const MATERIAL_WODY = new THREE.MeshStandardMaterial({
  color: '#35606b',
  roughness: 0.12,
  metalness: 0.05,
  envMapIntensity: 1.1,
  side: THREE.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
});

const dlugosc = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const polowa = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });

// Dzieli trójkąt na mniejsze, aż żaden bok nie będzie dłuższy niż MAX_BOK.
function podziel(a, b, c, dodaj) {
  const ab = dlugosc(a, b);
  const bc = dlugosc(b, c);
  const ca = dlugosc(c, a);
  const najdluzszy = Math.max(ab, bc, ca);
  if (najdluzszy <= MAX_BOK) return dodaj(a, b, c);
  if (najdluzszy === ab) {
    const m = polowa(a, b);
    podziel(a, m, c, dodaj);
    podziel(m, b, c, dodaj);
  } else if (najdluzszy === bc) {
    const m = polowa(b, c);
    podziel(a, b, m, dodaj);
    podziel(a, m, c, dodaj);
  } else {
    const m = polowa(c, a);
    podziel(a, b, m, dodaj);
    podziel(m, b, c, dodaj);
  }
}

export function zbudujWode(wody, cieki, teren) {
  const pozycje = [];
  const dodaj = (...rogi) => {
    for (const p of rogi) pozycje.push(p.x, teren.wysokosc(p.x, p.z) + NAD_TERENEM, p.z);
  };

  for (const woda of wody) {
    const obrys = zPlaskiej(woda);
    const kontur = obrys.map((p) => new THREE.Vector2(p.x, p.z));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(kontur, [])) {
      podziel(obrys[i], obrys[j], obrys[k], dodaj);
    }
  }
  for (const ciek of cieki) trojkatyWstegi(zPlaskiej(ciek.p), ciek.s / 2, dodaj);

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.computeVertexNormals();
  const woda = new THREE.Mesh(geometria, MATERIAL_WODY);
  woda.receiveShadow = true;
  return woda;
}
