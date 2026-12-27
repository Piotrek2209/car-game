// Drobne elementy, które wypełniają świat (poziom grafiki 1): ławki, kosze, donice, znaki,
// studzienki, słupy z przewodami, anteny na dachach i skrzynki z kwiatami pod oknami.
// Każdy rodzaj części to jedna siatka powielana w wielu miejscach (InstancedMesh), więc
// tysiące kopii kosztują tyle rysowań, ile jest rodzajów. Rozmieszczenie wynika z zasad
// i stałego ziarna: te same elementy stoją zawsze w tych samych miejscach.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wCentrum } from './geo.js';
import { DLA_AUT } from './start.js';
import { los } from './wielokaty.js';
import { NAD_TERENEM } from './wstegi.js';

const MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true });
const MATERIAL_PRZEWODOW = new THREE.LineBasicMaterial({ color: '#23262a' });
const KRAWEZNIK = 0.1; // m; chodnik w centrum jest o tyle wyżej niż jezdnia
const MARKIZY = ['#b8322c', '#2f6b4a', '#d9a02a', '#2d4f8a', '#e7e2d2'].map((k) => new THREE.Color(k));

// Bryła w jednym kolorze, gotowa do sklejenia z innymi.
function czesc(geometria, kolor) {
  const g = geometria.toNonIndexed();
  const k = new THREE.Color(kolor);
  const kolory = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < kolory.length; i += 3) kolory.set([k.r, k.g, k.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(kolory, 3));
  g.deleteAttribute('uv');
  return g;
}
const pudlo = (w, h, d, x, y, z, kolor) => czesc(new THREE.BoxGeometry(w, h, d).translate(x, y, z), kolor);
const walec = (r1, r2, h, x, y, z, kolor, boki = 8) =>
  czesc(new THREE.CylinderGeometry(r1, r2, h, boki).translate(x, y, z), kolor);

// Wzory części w ich własnym układzie: stoją w (0, 0, 0), przodem w stronę +z.
const WZORY = {
  lawka: () =>
    mergeGeometries([
      ...[-0.16, 0, 0.16].map((z) => pudlo(1.8, 0.045, 0.13, 0, 0.46, z, '#7b5a3c')),
      ...[0.62, 0.8].map((y) => pudlo(1.8, 0.13, 0.04, 0, y, -0.27 - (y - 0.62) * 0.25, '#7b5a3c')),
      ...[-0.75, 0.75].flatMap((x) => [
        pudlo(0.06, 0.46, 0.5, x, 0.23, 0, '#2c2f33'),
        pudlo(0.06, 0.45, 0.05, x, 0.68, -0.29, '#2c2f33'),
      ]),
    ]),
  kosz: () =>
    mergeGeometries([
      walec(0.2, 0.17, 0.62, 0, 0.45, 0, '#2f4f3a', 10),
      walec(0.22, 0.22, 0.05, 0, 0.78, 0, '#1f2a24', 10),
      walec(0.035, 0.035, 0.9, 0, 0.45, -0.24, '#3a3d40', 6),
    ]),
  donica: () =>
    mergeGeometries([
      walec(0.52, 0.4, 0.5, 0, 0.25, 0, '#a7a39b', 8),
      czesc(new THREE.IcosahedronGeometry(0.46, 1).scale(1, 0.7, 1).translate(0, 0.68, 0), '#4d7a3a'),
      ...[[0.2, 0.92, 0.1, '#d8423c'], [-0.22, 0.86, 0.16, '#f0c63d'], [0.02, 0.98, -0.2, '#d8423c'], [-0.1, 0.9, -0.3, '#e58fb1'], [0.3, 0.8, -0.18, '#f0c63d']].map(
        ([x, y, z, kolor]) => czesc(new THREE.IcosahedronGeometry(0.09, 0).translate(x, y, z), kolor),
      ),
    ]),
  // Trzy znaki: zakaz (czerwona obwódka), nakaz (niebieski), droga z pierwszeństwem (żółty romb).
  znakZakazu: () =>
    mergeGeometries([
      walec(0.03, 0.03, 2.5, 0, 1.25, 0, '#8d9296', 6),
      czesc(new THREE.CircleGeometry(0.36, 20).translate(0, 2.35, 0.035), '#c8232b'),
      czesc(new THREE.CircleGeometry(0.27, 20).translate(0, 2.35, 0.04), '#f2f2ee'),
      czesc(new THREE.CircleGeometry(0.36, 20).rotateY(Math.PI).translate(0, 2.35, 0.03), '#8d9296'),
    ]),
  znakNakazu: () =>
    mergeGeometries([
      walec(0.03, 0.03, 2.5, 0, 1.25, 0, '#8d9296', 6),
      czesc(new THREE.CircleGeometry(0.36, 20).translate(0, 2.35, 0.035), '#1d55a8'),
      pudlo(0.08, 0.36, 0.005, 0, 2.35, 0.04, '#f2f2ee'),
      czesc(new THREE.CircleGeometry(0.36, 20).rotateY(Math.PI).translate(0, 2.35, 0.03), '#8d9296'),
    ]),
  znakPierwszenstwa: () =>
    mergeGeometries([
      walec(0.03, 0.03, 2.5, 0, 1.25, 0, '#8d9296', 6),
      czesc(new THREE.CircleGeometry(0.42, 4).translate(0, 2.35, 0.035), '#f2f2ee'),
      czesc(new THREE.CircleGeometry(0.31, 4).translate(0, 2.35, 0.04), '#f0c020'),
      czesc(new THREE.CircleGeometry(0.42, 4).rotateY(Math.PI).translate(0, 2.35, 0.03), '#8d9296'),
    ]),
  studzienka: () =>
    mergeGeometries([walec(0.33, 0.33, 0.012, 0, 0.006, 0, '#2a2b2d', 14), walec(0.26, 0.26, 0.016, 0, 0.008, 0, '#3b3c3f', 14)]),
  // Betonowy słup linii energetycznej z poprzeczką i trzema izolatorami.
  slup: () =>
    mergeGeometries([
      walec(0.09, 0.15, 8.6, 0, 4.3, 0, '#9b9a94', 6),
      pudlo(1.5, 0.09, 0.09, 0, 8.3, 0, '#77766f'),
      ...[-0.65, 0, 0.65].map((x) => walec(0.035, 0.045, 0.16, x, 8.42, 0, '#5b3a2a', 6)),
    ]),
  antena: () =>
    mergeGeometries([
      walec(0.018, 0.018, 1.7, 0, 0.85, 0, '#7d8286', 5),
      pudlo(0.02, 0.02, 1.1, 0, 1.55, 0, '#7d8286'),
      ...[-0.4, -0.2, 0, 0.2, 0.4].map((z) => pudlo(0.5 - Math.abs(z) * 0.4, 0.015, 0.015, 0, 1.55, z, '#7d8286')),
    ]),
  // Biało-czerwony słupek przy krawężniku, typowy dla polskich rynków.
  slupek: () =>
    mergeGeometries([
      walec(0.05, 0.055, 0.34, 0, 0.17, 0, '#e9e9e4', 8),
      walec(0.05, 0.05, 0.2, 0, 0.44, 0, '#c8232b', 8),
      walec(0.05, 0.05, 0.2, 0, 0.64, 0, '#e9e9e4', 8),
      walec(0.05, 0.045, 0.14, 0, 0.81, 0, '#c8232b', 8),
      czesc(new THREE.IcosahedronGeometry(0.055, 1).translate(0, 0.89, 0), '#e9e9e4'),
    ]),
  // Markiza nad oknem parteru: biała, kolor nadaje jej potem konkretne miejsce.
  markiza: () =>
    mergeGeometries([
      czesc(new THREE.PlaneGeometry(1.7, 1.0).rotateX(-Math.PI / 2 + 0.5).translate(0, 0.22, 0.44), '#ffffff'),
      pudlo(1.7, 0.16, 0.02, 0, -0.06, 0.88, '#f1efe6'),
      ...[-0.85, 0.85].map((x) => czesc(new THREE.PlaneGeometry(0.9, 0.5).rotateY(Math.PI / 2).translate(x, 0.2, 0.44), '#d9d6cc')),
      pudlo(1.74, 0.05, 0.05, 0, 0.46, 0.02, '#4a4d50'),
    ]),
  // Balkon: płyta, poręcz i szczebelki.
  balkon: () =>
    mergeGeometries([
      pudlo(1.9, 0.12, 0.95, 0, 0, 0.475, '#b9b6ae'),
      pudlo(1.9, 0.05, 0.05, 0, 1.0, 0.92, '#2f3235'),
      ...[-0.93, 0.93].map((x) => pudlo(0.05, 0.05, 0.92, x, 1.0, 0.46, '#2f3235')),
      ...Array.from({ length: 13 }, (_, i) => pudlo(0.025, 0.95, 0.025, -0.9 + i * 0.15, 0.52, 0.92, '#2f3235')),
      ...[-0.93, 0.93].flatMap((x) => [0.2, 0.5, 0.8].map((z) => pudlo(0.025, 0.95, 0.025, x, 0.52, z, '#2f3235'))),
    ]),
  // Wapienna skała: nieregularna bryła, jasna u góry, ciemniejsza i omszała przy ziemi.
  skala: () => {
    const g = new THREE.IcosahedronGeometry(1, 2).toNonIndexed();
    const p = g.attributes.position;
    const kolory = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // To samo miejsce na kuli dostaje zawsze to samo wybrzuszenie, więc bryła jest szczelna.
      const wybrzuszenie =
        0.72 + 0.4 * los(Math.round(v.x * 3), Math.round(v.y * 3 + v.z * 7), 81) + 0.14 * los(Math.round(v.x * 9), Math.round(v.z * 9 + v.y * 5), 82);
      v.multiplyScalar(wybrzuszenie);
      v.y = v.y * 0.85 + 0.45;
      p.setXYZ(i, v.x, v.y, v.z);
      const jasnosc = 0.42 + 0.3 * Math.min(1, Math.max(0, v.y)) + 0.12 * los(Math.round(v.x * 5), Math.round(v.z * 5), 83);
      kolory.set([jasnosc, jasnosc * 0.98, jasnosc * (v.y < 0.25 ? 0.8 : 0.92)], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(kolory, 3));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  },
  // Skrzynka z kwiatami wieszana pod oknem; przód w stronę +z.
  skrzynka: () =>
    mergeGeometries([
      pudlo(0.95, 0.15, 0.17, 0, 0.075, 0.085, '#6d4a33'),
      pudlo(0.9, 0.16, 0.15, 0, 0.22, 0.09, '#3f7a34'),
      ...[-0.34, -0.12, 0.1, 0.32].map((x, i) =>
        czesc(new THREE.IcosahedronGeometry(0.075, 0).translate(x, 0.31, 0.11), i % 2 ? '#e0453d' : '#e86fa0'),
      ),
    ]),
};
const gotoweWzory = new Map();
const wzor = (nazwa) => {
  if (!gotoweWzory.has(nazwa)) gotoweWzory.set(nazwa, WZORY[nazwa]());
  return gotoweWzory.get(nazwa);
};

// Idzie wzdłuż drogi i co `odstep` metrów podaje punkt obok jezdni.
// zrob({ x, z, doDrogiX, doDrogiZ, wzdluzX, wzdluzZ, nr }); strony zmieniają się na przemian.
function wzdluzDrogi(droga, odstep, odKrawedzi, ziarno, zrob) {
  let doNastepnego = odstep * (0.3 + 0.7 * los(Math.round(droga.punkty[0].x), Math.round(droga.punkty[0].z), ziarno));
  let nr = 0;
  for (let i = 0; i < droga.punkty.length - 1; i++) {
    const a = droga.punkty[i];
    const b = droga.punkty[i + 1];
    const dl = Math.hypot(b.x - a.x, b.z - a.z);
    if (dl === 0) continue;
    const ux = (b.x - a.x) / dl;
    const uz = (b.z - a.z) / dl;
    let t = doNastepnego;
    for (; t <= dl; t += odstep) {
      const strona = nr % 2 === 0 ? 1 : -1;
      const obok = strona * (droga.szerokosc / 2 + odKrawedzi);
      zrob({
        x: a.x + ux * t - uz * obok,
        z: a.z + uz * t + ux * obok,
        doDrogiX: strona * uz,
        doDrogiZ: -strona * ux,
        wzdluzX: ux,
        wzdluzZ: uz,
        nr: nr++,
      });
    }
    doNastepnego = t - dl;
  }
}

// dane: kafel mapy; okna: miejsca okien zebrane przy budowie domów ({ x, y, z, nx, nz });
// dachy: najwyższe punkty dachów domów mieszkalnych ({ x, y, z }).
export function zbudujDetale(dane, teren, siec, okna, dachy) {
  const miejsca = new Map(); // nazwa wzoru → [{ x, y, z, obrot }]
  const postaw = (nazwa, x, y, z, obrot, kolor = null, skala = 1) => {
    if (!miejsca.has(nazwa)) miejsca.set(nazwa, []);
    miejsca.get(nazwa).push({ x, y, z, obrot, kolor, skala });
  };
  const wolne = (x, z, zapas) => siec.odlegloscDoKrawedzi(x, z) < -zapas;
  const naChodniku = (x, z) => teren.wysokosc(x, z) + NAD_TERENEM + KRAWEZNIK;
  const przodemDo = (dx, dz) => Math.atan2(dx, dz);
  const przewody = [];

  for (const droga of dane.drogi) {
    if (!DLA_AUT.has(droga.rodzaj)) continue;
    const asfalt = !droga.nawierzchnia || droga.nawierzchnia === 'asfalt';
    const ix = Math.round(droga.punkty[0].x);
    const iz = Math.round(droga.punkty[0].z);

    if (asfalt && droga.szerokosc >= 4.5) {
      // Centrum: ławka z koszem, donice i znaki stoją na chodniku w równych odstępach.
      wzdluzDrogi(droga, 30, 1.45, 51, (m) => {
        if (!wCentrum(m.x, m.z) || !wolne(m.x, m.z, 1)) return;
        postaw('lawka', m.x, naChodniku(m.x, m.z), m.z, przodemDo(m.doDrogiX, m.doDrogiZ));
        const kx = m.x + m.wzdluzX * 1.35;
        const kz = m.z + m.wzdluzZ * 1.35;
        if (wolne(kx, kz, 1)) postaw('kosz', kx, naChodniku(kx, kz), kz, przodemDo(m.doDrogiX, m.doDrogiZ));
      });
      // Rząd słupków oddziela chodnik od jezdni.
      wzdluzDrogi(droga, 1.6, 0.32, 62, (m) => {
        if (!wCentrum(m.x, m.z) || !wolne(m.x, m.z, 0.25)) return;
        postaw('slupek', m.x, naChodniku(m.x, m.z), m.z, 0);
      });
      wzdluzDrogi(droga, 11, 1.5, 52, (m) => {
        if (!wCentrum(m.x, m.z) || !wolne(m.x, m.z, 1) || los(ix + m.nr, iz, 53) < 0.25) return;
        postaw('donica', m.x, naChodniku(m.x, m.z), m.z, los(ix, iz + m.nr, 54) * 6.28);
      });
      wzdluzDrogi(droga, 60, 0.75, 55, (m) => {
        if (!wolne(m.x, m.z, 0.5)) return;
        const rodzaj = ['znakZakazu', 'znakNakazu', 'znakPierwszenstwa'][Math.floor(los(ix + m.nr, iz, 56) * 3)];
        const y = teren.wysokosc(m.x, m.z) + NAD_TERENEM + (wCentrum(m.x, m.z) ? KRAWEZNIK : 0);
        // Tarcza znaku jest zwrócona do nadjeżdżających, czyli wzdłuż drogi.
        postaw(rodzaj, m.x, y, m.z, przodemDo(-m.wzdluzX, -m.wzdluzZ));
      });
      // Pokrywy studzienek leżą w jezdni, co kilkadziesiąt metrów, trochę obok osi.
      wzdluzDrogi(droga, 38, -droga.szerokosc / 2 + 0.9, 57, (m) => {
        postaw('studzienka', m.x, teren.wysokosc(m.x, m.z) + NAD_TERENEM + 0.004, m.z, 0);
      });
    }

    // Poza centrum wzdłuż dróg biegnie linia energetyczna: słupy po jednej stronie i trzy przewody.
    if (droga.szerokosc >= 4) {
      let poprzedni = null;
      wzdluzDrogi(droga, 21, 2.7, 58, (m) => {
        if (m.nr % 2 === 1) return; // tylko jedna strona drogi, czyli co 42 m
        if (wCentrum(m.x, m.z) || !wolne(m.x, m.z, 2.2)) {
          poprzedni = null;
          return;
        }
        const y = teren.wysokosc(m.x, m.z);
        const obrot = przodemDo(m.wzdluzX, m.wzdluzZ);
        postaw('slup', m.x, y, m.z, obrot);
        const slup = { x: m.x, y: y + 8.5, z: m.z, bx: Math.cos(obrot), bz: -Math.sin(obrot) };
        if (poprzedni && Math.hypot(slup.x - poprzedni.x, slup.z - poprzedni.z) < 60) przewody.push([poprzedni, slup]);
        poprzedni = slup;
      });
    }
  }

  // Skały z mapy: każda to grupa dwóch–trzech brył różnej wielkości.
  const skaly = dane.skaly ?? [];
  for (let i = 0; i < skaly.length; i += 2) {
    const sx = skaly[i];
    const sz = skaly[i + 1];
    const ix = Math.round(sx);
    const iz = Math.round(sz);
    for (let k = 0; k < 3; k++) {
      const x = sx + (los(ix, iz + k, 84) - 0.5) * 5 * k;
      const z = sz + (los(ix + k, iz, 85) - 0.5) * 5 * k;
      postaw('skala', x, teren.wysokosc(x, z) - 0.5, z, los(ix, iz + k, 86) * 6.28, null, (k === 0 ? 2.6 : 1.2) + los(ix + k, iz, 87) * 2.2);
    }
  }

  // Domy: antena na co trzecim dachu, skrzynka z kwiatami pod co czwartym oknem.
  for (const d of dachy) {
    if (los(Math.round(d.x), Math.round(d.z), 59) < 0.33) postaw('antena', d.x + 0.4, d.y - 0.25, d.z + 0.3, los(Math.round(d.x), Math.round(d.z), 60) * 6.28);
  }
  // Okna: na piętrze część ma balkon, na parterze w centrum część ma markizę,
  // a pod co czwartym z pozostałych wisi skrzynka z kwiatami.
  for (const o of okna) {
    const traf = los(Math.round(o.x * 3), Math.round(o.z * 3 + o.y * 7), 61);
    const obrot = przodemDo(o.nx, o.nz);
    if (o.pietro > 0 && traf < 0.3) postaw('balkon', o.x - o.nx * 0.2, o.y - 0.15, o.z - o.nz * 0.2, obrot);
    else if (o.pietro === 0 && wCentrum(o.x, o.z) && traf < 0.4) {
      const kolor = MARKIZY[Math.floor(los(Math.round(o.x), Math.round(o.z), 63) * MARKIZY.length)];
      postaw('markiza', o.x - o.nx * 0.2, o.y + 1.85, o.z - o.nz * 0.2, obrot, kolor);
    } else if (traf > 0.75) postaw('skrzynka', o.x, o.y, o.z, obrot);
  }

  const grupa = new THREE.Group();
  const ustawienie = new THREE.Object3D();
  let kopii = 0;
  for (const [nazwa, lista] of miejsca) {
    const siatka = new THREE.InstancedMesh(wzor(nazwa), MATERIAL, lista.length);
    lista.forEach((m, i) => {
      ustawienie.position.set(m.x, m.y, m.z);
      ustawienie.rotation.y = m.obrot;
      ustawienie.scale.setScalar(m.skala);
      ustawienie.updateMatrix();
      siatka.setMatrixAt(i, ustawienie.matrix);
      if (lista[0].kolor) siatka.setColorAt(i, m.kolor);
    });
    siatka.castShadow = nazwa !== 'studzienka';
    siatka.receiveShadow = true;
    grupa.add(siatka);
    kopii += lista.length;
  }

  // Przewody: trzy linie między sąsiednimi słupami, zwisające pośrodku.
  if (przewody.length > 0) {
    const punkty = [];
    const ODCINKI = 8;
    for (const [a, b] of przewody) {
      for (const bok of [-0.65, 0, 0.65]) {
        for (let k = 0; k < ODCINKI; k++) {
          for (const t of [k / ODCINKI, (k + 1) / ODCINKI]) {
            const zwis = 4 * t * (1 - t) * 0.7;
            punkty.push(
              a.x + (b.x - a.x) * t + (a.bx + (b.bx - a.bx) * t) * bok,
              a.y + (b.y - a.y) * t - zwis,
              a.z + (b.z - a.z) * t + (a.bz + (b.bz - a.bz) * t) * bok,
            );
          }
        }
      }
    }
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(punkty, 3));
    grupa.add(new THREE.LineSegments(geometria, MATERIAL_PRZEWODOW));
  }
  grupa.userData.kopii = kopii;
  grupa.userData.bezOdbicia = true; // w kałużach drobnych detali nie widać, a kosztują
  return grupa;
}
