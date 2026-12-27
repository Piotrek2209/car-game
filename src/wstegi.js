// Rysowanie dróg jako wstęg ułożonych na terenie.
import * as THREE from 'three';
import { DLA_AUT } from './start.js';
import { wypuklosci, zPliku } from './tekstury.js';
import { odsunLamana } from './wielokaty.js';
import { wCentrum } from './geo.js';
import { dodajRelief, wariantPBR } from './relief.js';
import { DEKLARACJE_KALUZ, dodajOdbicieKaluz, KOD_KALUZ, POLYSK_KALUZ } from './kaluze.js';

// Kolory mnożą szarą teksturę asfaltu, dlatego są jaśniejsze niż gotowa nawierzchnia
// (wartości powyżej 1 rozjaśniają teksturę).
const ASFALT = new THREE.Color(2.3, 2.3, 2.35);
const BRUK = new THREE.Color(2.1, 2.05, 1.95);
const GRUNT = new THREE.Color(2.5, 2.1, 1.55);
const WZOR_CO_M = 6; // tekstura nawierzchni powtarza się co tyle metrów
const ZWIR = new THREE.Color(2.9, 2.75, 2.5);
const BETON = new THREE.Color(3.0, 3.0, 2.95);
// Nawierzchnia zmierzona w terenie (BDOT10k) ma pierwszeństwo przed zgadywaniem z rodzaju drogi.
const KOLORY_NAWIERZCHNI = { asfalt: ASFALT, beton: BETON, bruk: BRUK, zwir: ZWIR, grunt: GRUNT };
// Pobocze: pas ubitego żwiru po obu stronach asfaltu, odrobinę niżej niż jezdnia.
// Kolor mnoży brązową teksturę ziemi tak, żeby wyszedł jasny, szarobeżowy żwir.
const POBOCZE = new THREE.Color(3.6, 5.6, 6.8);
const SZEROKOSC_POBOCZA = 0.9; // m
const POBOCZE_NIZEJ = 0.05; // m
// Białe linie krawędziowe na szerszych drogach.
const MIN_SZEROKOSC_Z_KRAWEDZIA = 6; // m
const KRAWEDZ_OD_BRZEGU = 0.28; // m
const KOLORY = {
  track: GRUNT,
  path: GRUNT,
  footway: BRUK,
  pedestrian: BRUK,
  steps: BRUK,
  cycleway: BRUK,
};

// Tyle nawierzchnia wystaje nad trawę; zapas na garby terenu między punktami wstęgi.
export const NAD_TERENEM = 0.14; // m
const ODCINKI_KOLA = 10;
// Długie proste dzielimy na krótkie kawałki, żeby wstęga układała się na pagórkach.
const MAX_KAWALEK = 2.5; // m
const przesuniecie = (wspolczynnik, jednostki) => ({
  // Droga zawsze wygrywa z trawą tuż pod nią, więc nie migocze i nie znika.
  polygonOffset: true,
  polygonOffsetFactor: wspolczynnik,
  polygonOffsetUnits: jednostki,
});
const SZUM = `float los2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float szum(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(los2(i), los2(i + vec2(1, 0)), f.x), mix(los2(i + vec2(0, 1)), los2(i + vec2(1, 1)), f.x), f.y);
      }`;
// Dopisuje do materiału położenie punktu na mapie, z którego shader liczy nierówne plamy.
function zMiejscem(material, deklaracje, kod, kodPolysku = '', zKaluzami = false) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 os;\nvarying vec2 odOsi;\nvarying vec2 miejsce;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nodOsi = os;\nmiejsce = position.xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 odOsi;\nvarying vec2 miejsce;\n${SZUM}\n${deklaracje}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${kod}`);
    if (kodPolysku) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n${kodPolysku}`,
      );
    }
    dodajRelief(shader);
    if (zKaluzami) dodajOdbicieKaluz(shader);
  };
  return material;
}

// Prawdziwe mapy wypukłości i połysku ze skanu tej samej powierzchni co zdjęcie koloru.
const fizyczny = (nazwa, opcje) =>
  new THREE.MeshStandardMaterial({
    map: zPliku(nazwa),
    normalMap: wypuklosci(`${nazwa}-n`),
    roughnessMap: wypuklosci(`${nazwa}-r`),
    metalness: 0,
    envMapIntensity: 0.1,
    vertexColors: true,
    side: THREE.DoubleSide,
    ...opcje,
  });

// Materiał z samą wypukłością faktury; wysokosc: ile metrów ma najjaśniejsze miejsce tekstury.
function zFaktura(material, wysokosc) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>\nwysokoscFaktury = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * ${wysokosc.toFixed(3)};`,
    );
    dodajRelief(shader);
  };
  return material;
}

let nawierzchnia = null;
// Prawdziwa jezdnia nie jest jednolita: ma jaśniejsze i ciemniejsze płaty, wyjeżdżone koleiny
// i pas kurzu przy krawędziach.
const KOD_ASFALTU = `    float d = abs(odOsi.x);
    float pol = max(odOsi.y, 1.0);
    float platy = szum(miejsce * 0.06) * 0.55 + szum(miejsce * 0.33) * 0.3 + szum(miejsce * 1.9) * 0.15;
    diffuseColor.rgb *= 0.9 + 0.36 * platy;
    // Koleiny: dwa pasy na każdym pasie ruchu, ciemniejsze od gumy opon.
    float koleiny = exp(-pow((d - pol * 0.27) / 0.3, 2.0)) + exp(-pow((d - pol * 0.72) / 0.3, 2.0));
    diffuseColor.rgb *= 1.0 - 0.13 * koleiny * (0.4 + 0.6 * szum(miejsce * 0.5));
    // Kurz i piasek nawiany na krawędzie jezdni.
    float brzeg = smoothstep(pol - 0.75, pol, d) * (0.35 + 0.65 * szum(miejsce * 1.3));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 1.36, 1.15) + vec3(0.015, 0.012, 0.006), brzeg * 0.7);`;
const materialNawierzchni = () =>
  (nawierzchnia ??= wariantPBR(
    zMiejscem(
      new THREE.MeshLambertMaterial({
        map: zPliku('asfalt'),
        vertexColors: true,
        side: THREE.DoubleSide,
        ...przesuniecie(-2, -4),
      }),
      DEKLARACJE_KALUZ,
      `wysokoscFaktury = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 0.035;\n${KOD_ASFALTU}\n${KOD_KALUZ}`,
      '',
      true,
    ),
    // W koleinach asfalt jest wypolerowany oponami, więc bardziej błyszczy pod słońce.
    zMiejscem(
      fizyczny('asfalt', { normalScale: new THREE.Vector2(1.7, 1.7), ...przesuniecie(-2, -4) }),
      DEKLARACJE_KALUZ,
      `${KOD_ASFALTU}\n${KOD_KALUZ}`,
      `roughnessFactor *= 1.0 - 0.3 * koleiny;\n${POLYSK_KALUZ}`,
      true,
    ),
  ));
// Farba linii jest miejscami starta.
const FARBA = zMiejscem(
  new THREE.MeshLambertMaterial({
    color: '#e9e9e4',
    side: THREE.DoubleSide,
    ...przesuniecie(-4, -8),
  }),
  '',
  `float starcie = szum(miejsce * 2.3) * 0.6 + szum(miejsce * 9.0) * 0.4;
  diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(0.25, 0.6, starcie);`,
);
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
      // b: położenie w poprzek wstęgi (0 = oś, 1 i −1 = krawędzie).
      p.b = q.b = 0;
      const p1 = { x: p.x + nx, z: p.z + nz, b: 1 };
      const p2 = { x: p.x - nx, z: p.z - nz, b: -1 };
      const q1 = { x: q.x + nx, z: q.z + nz, b: 1 };
      const q2 = { x: q.x - nx, z: q.z - nz, b: -1 };
      // Środek na osi: wstęga łamie się także w poprzek, więc nie tnie stoku.
      trojkat(p1, q1, p);
      trojkat(p, q1, q);
      trojkat(p, q, p2);
      trojkat(p2, q, q2);
    }
  }

  // Koło w każdym punkcie wypełnia zakręty i skrzyżowania.
  pts.forEach((p, nr) => {
    // Położenie w poprzek liczymy względem sąsiedniego odcinka, żeby koleiny i brzegi
    // na kole zgadzały się z tymi na wstędze.
    const a = pts[Math.max(0, nr - 1)];
    const c = pts[Math.min(pts.length - 1, nr + 1)];
    const dl = Math.hypot(c.x - a.x, c.z - a.z) || 1;
    const wx = -(c.z - a.z) / dl;
    const wz = (c.x - a.x) / dl;
    const wPoprzek = (kat) => Math.cos(kat) * wx + Math.sin(kat) * wz;
    for (let k = 0; k < ODCINKI_KOLA; k++) {
      const k1 = (k / ODCINKI_KOLA) * Math.PI * 2;
      const k2 = ((k + 1) / ODCINKI_KOLA) * Math.PI * 2;
      trojkat(
        { x: p.x, z: p.z, b: 0 },
        { x: p.x + Math.cos(k2) * pol, z: p.z + Math.sin(k2) * pol, b: wPoprzek(k2) },
        { x: p.x + Math.cos(k1) * pol, z: p.z + Math.sin(k1) * pol, b: wPoprzek(k1) },
      );
    }
  });
}

const PRZED_SKRZYZOWANIEM = 10; // m; tyle przed końcem drogi urywa się linia krawędziowa

// Skraca łamaną o kawałek na każdym końcu, żeby linie krawędziowe nie przecinały skrzyżowań.
// Koniec leżący na brzegu kafla zostaje: tam droga biegnie dalej w sąsiednim kaflu.
function bezKoncow(punkty) {
  const naBrzeguKafla = (p) =>
    [p.x, p.z].some((v) => Math.abs(v / 1000 - Math.round(v / 1000)) < 0.00005);
  const skroc = (pts) => {
    if (pts.length < 2 || naBrzeguKafla(pts[0])) return pts;
    let zostalo = PRZED_SKRZYZOWANIEM;
    for (let i = 0; i < pts.length - 1; i++) {
      const dl = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      if (dl > zostalo) {
        const t = zostalo / dl;
        const start = { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, z: pts[i].z + (pts[i + 1].z - pts[i].z) * t };
        return [start, ...pts.slice(i + 1)];
      }
      zostalo -= dl;
    }
    return [];
  };
  return skroc(skroc(punkty).reverse()).reverse();
}

let materialPobocza = null;

// Pobocza asfaltowych dróg dla aut: osobna siatka pod jezdnią.
function zbudujPobocza(drogi, teren) {
  const pozycje = [];
  const kolory = [];
  const uv = [];
  for (const droga of drogi) {
    if (!DLA_AUT.has(droga.rodzaj) || (droga.nawierzchnia && droga.nawierzchnia !== 'asfalt')) continue;
    trojkatyWstegi(droga.punkty, droga.szerokosc / 2 + SZEROKOSC_POBOCZA, (...rogi) => {
      // W centrum zamiast żwirowego pobocza jest chodnik z krawężnikiem.
      if (wCentrum((rogi[0].x + rogi[1].x + rogi[2].x) / 3, (rogi[0].z + rogi[1].z + rogi[2].z) / 3)) return;
      for (const p of rogi) {
        pozycje.push(p.x, teren.wysokosc(p.x, p.z) + NAD_TERENEM - POBOCZE_NIZEJ, p.z);
        kolory.push(POBOCZE.r, POBOCZE.g, POBOCZE.b);
        uv.push(p.x / 2, p.z / 2);
      }
    });
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(kolory, 3));
  geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometria.computeVertexNormals();
  materialPobocza ??= wariantPBR(
    zFaktura(
      new THREE.MeshLambertMaterial({
        map: zPliku('ziemia'),
        vertexColors: true,
        side: THREE.DoubleSide,
        ...przesuniecie(-1, -2),
      }),
      0.12,
    ),
    fizyczny('ziemia', { normalScale: new THREE.Vector2(1.4, 1.4), ...przesuniecie(-1, -2) }),
  );
  const pobocza = new THREE.Mesh(geometria, materialPobocza);
  pobocza.receiveShadow = true;
  return pobocza;
}

const SZEROKOSC_CHODNIKA = 2; // m
const KRAWEZNIK = 0.1; // m; tyle chodnik jest wyżej niż jezdnia
const KOSTKA = new THREE.Color(1.5, 1.48, 1.44);
const KAMIEN_KRAWEZNIKA = new THREE.Color(1.75, 1.75, 1.72);
let materialChodnika = null;

// Odległość punktu od łamanej.
function odLamanej(punkty, x, z) {
  let najmniej = Infinity;
  for (let i = 0; i < punkty.length - 1; i++) {
    const a = punkty[i];
    const b = punkty[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    najmniej = Math.min(najmniej, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return najmniej;
}

// Chodniki w centrum: po obu stronach asfaltowych ulic pas kostki brukowej podniesiony
// o wysokość krawężnika. Na wylotach innych ulic chodnik się urywa.
function zbudujChodniki(drogi, teren) {
  const pozycje = [];
  const kolory = [];
  const uv = [];
  const jezdnie = drogi.filter((d) => DLA_AUT.has(d.rodzaj));
  const naJezdni = (x, z, pomin) =>
    jezdnie.some((d) => d !== pomin && odLamanej(d.punkty, x, z) < d.szerokosc / 2 + 0.2);
  const wierzcholek = (x, y, z, kolor, u, v) => {
    pozycje.push(x, y, z);
    kolory.push(kolor.r, kolor.g, kolor.b);
    uv.push(u, v);
  };
  for (const droga of jezdnie) {
    if (droga.nawierzchnia && droga.nawierzchnia !== 'asfalt') continue;
    if (!droga.punkty.some((p) => wCentrum(p.x, p.z))) continue;
    const pol = droga.szerokosc / 2;
    for (const strona of [-1, 1]) {
      const os = odsunLamana(droga.punkty, strona * (pol + SZEROKOSC_CHODNIKA / 2));
      trojkatyWstegi(os, SZEROKOSC_CHODNIKA / 2, (...rogi) => {
        const sx = (rogi[0].x + rogi[1].x + rogi[2].x) / 3;
        const sz = (rogi[0].z + rogi[1].z + rogi[2].z) / 3;
        if (!wCentrum(sx, sz) || naJezdni(sx, sz, null)) return;
        for (const p of rogi) {
          wierzcholek(p.x, teren.wysokosc(p.x, p.z) + NAD_TERENEM + KRAWEZNIK, p.z, KOSTKA, p.x / 1.6, p.z / 1.6);
        }
      });
      // Krawężnik: pionowa ścianka między jezdnią a chodnikiem.
      const brzeg = odsunLamana(droga.punkty, strona * pol);
      for (let i = 0; i < brzeg.length - 1; i++) {
        const a = brzeg[i];
        const b = brzeg[i + 1];
        const kroki = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2.5));
        for (let k = 0; k < kroki; k++) {
          const p = { x: a.x + ((b.x - a.x) * k) / kroki, z: a.z + ((b.z - a.z) * k) / kroki };
          const q = { x: a.x + ((b.x - a.x) * (k + 1)) / kroki, z: a.z + ((b.z - a.z) * (k + 1)) / kroki };
          const sx = (p.x + q.x) / 2;
          const sz = (p.z + q.z) / 2;
          if (!wCentrum(sx, sz) || naJezdni(sx, sz, droga)) continue;
          const yp = teren.wysokosc(p.x, p.z) + NAD_TERENEM;
          const yq = teren.wysokosc(q.x, q.z) + NAD_TERENEM;
          const rogi = [[p, yp - 0.03], [q, yq - 0.03], [q, yq + KRAWEZNIK + 0.004], [p, yp - 0.03], [q, yq + KRAWEZNIK + 0.004], [p, yp + KRAWEZNIK + 0.004]];
          for (const [r, y] of rogi) wierzcholek(r.x, y, r.z, KAMIEN_KRAWEZNIKA, (r.x + r.z) / 1.2, y * 4);
        }
      }
    }
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(kolory, 3));
  geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometria.computeVertexNormals();
  materialChodnika ??= wariantPBR(
    zFaktura(
      new THREE.MeshLambertMaterial({ map: zPliku('kostka'), vertexColors: true, side: THREE.DoubleSide }),
      0.05,
    ),
    fizyczny('kostka', { normalScale: new THREE.Vector2(1.6, 1.6) }),
  );
  const chodniki = new THREE.Mesh(geometria, materialChodnika);
  chodniki.receiveShadow = true;
  chodniki.castShadow = true;
  return chodniki;
}

export function zbudujDrogi(drogi, teren) {
  const pozycje = [];
  const kolory = [];
  const uv = [];
  const os = [];

  for (const droga of drogi) {
    const kolor = KOLORY_NAWIERZCHNI[droga.nawierzchnia] ?? KOLORY[droga.rodzaj] ?? ASFALT;
    // Asfalt leży odrobinę wyżej niż ścieżki, żeby powierzchnie nie migotały.
    const y = kolor === ASFALT ? NAD_TERENEM : NAD_TERENEM - 0.015;
    trojkatyWstegi(droga.punkty, droga.szerokosc / 2, (...rogi) => {
      for (const p of rogi) {
        pozycje.push(p.x, teren.wysokosc(p.x, p.z) + y, p.z);
        kolory.push(kolor.r, kolor.g, kolor.b);
        uv.push(p.x / WZOR_CO_M, p.z / WZOR_CO_M);
        os.push(((p.b ?? 0) * droga.szerokosc) / 2, droga.szerokosc / 2);
      }
    });
  }

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.setAttribute('os', new THREE.Float32BufferAttribute(os, 2));
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(kolory, 3));
  geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometria.computeVertexNormals();
  const jezdnie = new THREE.Mesh(geometria, materialNawierzchni());
  jezdnie.receiveShadow = true;

  const grupa = new THREE.Group();
  grupa.add(zbudujPobocza(drogi, teren), zbudujChodniki(drogi, teren), jezdnie, zbudujLinie(drogi, teren));
  // W odbiciu kałuż dróg nie rysujemy: widziane od spodu zasłaniałyby to, co ma się odbijać.
  grupa.userData.bezOdbicia = true;
  return grupa;
}

// Białe kreski na osi dróg dla aut.
function zbudujLinie(drogi, teren) {
  const pozycje = [];
  const y = NAD_TERENEM + 0.015;
  for (const droga of drogi) {
    if (!DLA_AUT.has(droga.rodzaj) || droga.szerokosc < MIN_SZEROKOSC_Z_LINIA) continue;
    if (droga.nawierzchnia && droga.nawierzchnia !== 'asfalt') continue;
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
  // Ciągłe linie przy obu krawędziach szerszych dróg asfaltowych.
  for (const droga of drogi) {
    if (!DLA_AUT.has(droga.rodzaj) || droga.szerokosc < MIN_SZEROKOSC_Z_KRAWEDZIA) continue;
    if (droga.nawierzchnia && droga.nawierzchnia !== 'asfalt') continue;
    for (const strona of [-1, 1]) {
      const linia = bezKoncow(odsunLamana(droga.punkty, strona * (droga.szerokosc / 2 - KRAWEDZ_OD_BRZEGU)));
      if (linia.length < 2) continue;
      trojkatyWstegi(linia, POL_LINII, (...rogi) => {
        for (const p of rogi) pozycje.push(p.x, teren.wysokosc(p.x, p.z) + y, p.z);
      });
    }
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.setAttribute('os', new THREE.Float32BufferAttribute(new Float32Array((pozycje.length / 3) * 2), 2));
  geometria.computeVertexNormals();
  const linie = new THREE.Mesh(geometria, FARBA);
  linie.receiveShadow = true;
  return linie;
}
