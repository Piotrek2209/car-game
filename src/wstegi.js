// Rysowanie dróg jako wstęg ułożonych na terenie.
import * as THREE from 'three';
import { DLA_AUT } from './start.js';
import { zPliku } from './tekstury.js';

// Kolory mnożą szarą teksturę asfaltu, dlatego są jaśniejsze niż gotowa nawierzchnia
// (wartości powyżej 1 rozjaśniają teksturę).
const ASFALT = new THREE.Color(1.6, 1.6, 1.6);
const BRUK = new THREE.Color(2.1, 2.05, 1.95);
const GRUNT = new THREE.Color(2.5, 2.1, 1.55);
const WZOR_CO_M = 6; // tekstura nawierzchni powtarza się co tyle metrów
const KOLORY = {
  track: GRUNT,
  path: GRUNT,
  footway: BRUK,
  pedestrian: BRUK,
  steps: BRUK,
  cycleway: BRUK,
};

// Tyle nawierzchnia wystaje nad trawę; zapas na garby terenu między punktami wstęgi.
export const NAD_TERENEM = 0.1; // m
const ODCINKI_KOLA = 10;
// Długie proste dzielimy na krótkie kawałki, żeby wstęga układała się na pagórkach.
const MAX_KAWALEK = 4; // m
const przesuniecie = (wspolczynnik, jednostki) => ({
  // Droga zawsze wygrywa z trawą tuż pod nią, więc nie migocze i nie znika.
  polygonOffset: true,
  polygonOffsetFactor: wspolczynnik,
  polygonOffsetUnits: jednostki,
});
let nawierzchnia = null;
const materialNawierzchni = () =>
  (nawierzchnia ??= new THREE.MeshLambertMaterial({
    map: zPliku('asfalt'),
    vertexColors: true,
    side: THREE.DoubleSide,
    ...przesuniecie(-2, -4),
  }));
const FARBA = new THREE.MeshLambertMaterial({
  color: '#e9e9e4',
  side: THREE.DoubleSide,
  ...przesuniecie(-4, -8),
});
// Linia przerywana na środku szerszych dróg.
const MIN_SZEROKOSC_Z_LINIA = 5; // m
const KRESKA = 4; // m
const PRZERWA = 8; // m
const POL_LINII = 0.07; // m

// Wstęga o połowie szerokości `pol` ułożona na terenie wzdłuż łamanej `pts`.
// trojkat(a, b, c) dostaje trzy punkty { x, z }; wysokość dobiera już wywołujący.
export function trojkatyWstegi(pts, pol, trojkat) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dl = Math.hypot(b.x - a.x, b.z - a.z);
    if (dl === 0) continue;
    const nx = (-(b.z - a.z) / dl) * pol;
    const nz = ((b.x - a.x) / dl) * pol;
    const kawalki = Math.ceil(dl / MAX_KAWALEK);
    const naOsi = (k) => {
      const t = k / kawalki;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    };
    for (let k = 0; k < kawalki; k++) {
      const p = naOsi(k);
      const q = naOsi(k + 1);
      const p1 = { x: p.x + nx, z: p.z + nz };
      const p2 = { x: p.x - nx, z: p.z - nz };
      const q1 = { x: q.x + nx, z: q.z + nz };
      const q2 = { x: q.x - nx, z: q.z - nz };
      // Środek na osi: wstęga łamie się także w poprzek, więc nie tnie stoku.
      trojkat(p1, q1, p);
      trojkat(p, q1, q);
      trojkat(p, q, p2);
      trojkat(p2, q, q2);
    }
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
      );
    }
  }
}

export function zbudujDrogi(drogi, teren) {
  const pozycje = [];
  const kolory = [];
  const uv = [];

  for (const droga of drogi) {
    const kolor = KOLORY[droga.rodzaj] ?? ASFALT;
    // Asfalt leży odrobinę wyżej niż ścieżki, żeby powierzchnie nie migotały.
    const y = kolor === ASFALT ? NAD_TERENEM : NAD_TERENEM - 0.03;
    trojkatyWstegi(droga.punkty, droga.szerokosc / 2, (...rogi) => {
      for (const p of rogi) {
        pozycje.push(p.x, teren.wysokosc(p.x, p.z) + y, p.z);
        kolory.push(kolor.r, kolor.g, kolor.b);
        uv.push(p.x / WZOR_CO_M, p.z / WZOR_CO_M);
      }
    });
  }

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(kolory, 3));
  geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometria.computeVertexNormals();
  const jezdnie = new THREE.Mesh(geometria, materialNawierzchni());
  jezdnie.receiveShadow = true;

  const grupa = new THREE.Group();
  grupa.add(jezdnie, zbudujLinie(drogi, teren));
  return grupa;
}

// Białe kreski na osi dróg dla aut.
function zbudujLinie(drogi, teren) {
  const pozycje = [];
  const y = NAD_TERENEM + 0.015;
  for (const droga of drogi) {
    if (!DLA_AUT.has(droga.rodzaj) || droga.szerokosc < MIN_SZEROKOSC_Z_LINIA) continue;
    let przebyte = 0;
    for (let i = 0; i < droga.punkty.length - 1; i++) {
      const a = droga.punkty[i];
      const b = droga.punkty[i + 1];
      const dl = Math.hypot(b.x - a.x, b.z - a.z);
      if (dl === 0) continue;
      const ux = (b.x - a.x) / dl;
      const uz = (b.z - a.z) / dl;
      const punkt = (wzdluz, wBok) => {
        const x = a.x + ux * wzdluz - uz * wBok;
        const z = a.z + uz * wzdluz + ux * wBok;
        return [x, teren.wysokosc(x, z) + y, z];
      };
      // Kreski liczymy od początku drogi, więc nie urywają się na jej załamaniach.
      let start = Math.ceil(przebyte / (KRESKA + PRZERWA)) * (KRESKA + PRZERWA) - przebyte;
      for (; start < dl; start += KRESKA + PRZERWA) {
        const koniec = Math.min(dl, start + KRESKA);
        const srodek = (start + koniec) / 2;
        const rogi = [punkt(start, POL_LINII), punkt(srodek, POL_LINII), punkt(koniec, POL_LINII)];
        const dolne = [punkt(start, -POL_LINII), punkt(srodek, -POL_LINII), punkt(koniec, -POL_LINII)];
        for (const k of [0, 1]) {
          pozycje.push(...rogi[k], ...rogi[k + 1], ...dolne[k], ...dolne[k], ...rogi[k + 1], ...dolne[k + 1]);
        }
      }
      przebyte += dl;
    }
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.computeVertexNormals();
  const linie = new THREE.Mesh(geometria, FARBA);
  linie.receiveShadow = true;
  return linie;
}
