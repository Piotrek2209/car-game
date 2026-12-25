// Rysowanie prawdziwych brył budynków z pomiaru laserowego (modele LOD2 GUGiK).
// Kształt dachu i ścian pochodzi z danych; okna, drzwi, cokół i komin dokładamy sami,
// bo dane ich nie zawierają. Współrzędne w kaflu: centymetry od rogu kafla, wysokości od podstawy.
import * as THREE from 'three';
import { KAFELKI as K } from './atlas.js';
import { DACHY, narzedziaSciany, TYNKI, zbieracz } from './domy.js';
import { los } from './wielokaty.js';

const BIALY = [1, 1, 1];
const RAMY = [[1.1, 1.1, 1.1], [1.1, 1.1, 1.1], [0.62, 0.42, 0.3]];
const COKOL = [0.72, 0.71, 0.7];
const PAPA = [0.5, 0.5, 0.52]; // pokrycie płaskich dachów
const STARE_DESKI = [0.74, 0.66, 0.56];
const POD_ZIEMIA = 1.2; // m; ściany schodzą pod teren, żeby na stoku nie było szpar
const PIETRO = 2.8; // m
const MALY_BUDYNEK = 38; // m²; mniejsze to szopy i garaże bez okien
const DACHOWKA_CO_M = 2.4;

// Zamienia płaską listę [x, z, h, …] w centymetrach na punkty świata { x, y, z }.
function punkty(lista, x0, z0, podstawa) {
  const wynik = [];
  for (let i = 0; i < lista.length; i += 3) {
    wynik.push(new THREE.Vector3(x0 + lista[i] / 100, podstawa + lista[i + 2] / 100, z0 + lista[i + 1] / 100));
  }
  return wynik;
}

// Normalna wielokąta (metoda Newella): działa też dla wielokątów wklęsłych.
function normalna(p) {
  const n = new THREE.Vector3();
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.normalize();
}

// Trójkąty wielokąta leżącego w płaszczyźnie wyznaczonej przez osie u i v.
function trojkaty(p, u, v) {
  const plaskie = p.map((q) => new THREE.Vector2(q.dot(u), q.dot(v)));
  return { plaskie, indeksy: THREE.ShapeUtils.triangulateShape(plaskie, []) };
}

const pozycja = (q) => [q.x, q.y, q.z];

export function zbudujBryly(kafel, teren, material) {
  const z = zbieracz();
  const x0 = kafel.kx * 1000;
  const z0 = kafel.kz * 1000;
  const GORA = new THREE.Vector3(0, 1, 0);

  // Wielokąt z teksturą rozłożoną w jego płaszczyźnie (skala: metry na powtórzenie).
  const wielokat = (p, u, v, kafelek, odcien, skala) => {
    const { plaskie, indeksy } = trojkaty(p, u, v);
    for (const [a, b, c] of indeksy) {
      z.trojkatUv(
        [pozycja(p[a]), pozycja(p[b]), pozycja(p[c])],
        [plaskie[a], plaskie[b], plaskie[c]].map((q) => [q.x / skala, q.y / skala]),
        kafelek,
        odcien,
      );
    }
  };

  for (const b of kafel.bryly) {
    // Podstawa: najwyższy punkt terenu pod obrysem, żeby parter nie był zakopany.
    let podstawa = -Infinity;
    let sx = 0;
    let sz = 0;
    let pole = 0;
    const n = b.g.length / 2;
    for (let i = 0; i < n; i++) {
      const x = x0 + b.g[i * 2] / 100;
      const zz = z0 + b.g[i * 2 + 1] / 100;
      const j = ((i + 1) % n) * 2;
      pole += (b.g[i * 2] * b.g[j + 1] - b.g[j] * b.g[i * 2 + 1]) / 20000;
      podstawa = Math.max(podstawa, teren.wysokosc(x, zz));
      sx += x / n;
      sz += zz / n;
    }
    pole = Math.abs(pole);
    const ix = Math.round(sx);
    const iz = Math.round(sz);
    const wybierz = (lista, ziarno) => lista[Math.floor(los(ix, iz, ziarno) * lista.length)];
    const maly = pole < MALY_BUDYNEK;
    const drewniany = maly && los(ix, iz, 10) < 0.4;
    const tynk = wybierz(TYNKI, 3);
    const dach = wybierz(DACHY, 4);
    const rama = wybierz(RAMY, 5);

    // Dach: połacie dokładnie takie, jak w pomiarze.
    let szczyt = null;
    for (const lista of b.d) {
      const p = punkty(lista, x0, z0, podstawa);
      const nor = normalna(p);
      if (nor.y < 0) nor.negate();
      for (const q of p) if (!szczyt || q.y > szczyt.y) szczyt = q;
      if (nor.y > 0.985) {
        wielokat(p, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), K.beton, PAPA, 3);
      } else {
        // Dachówka układa się rzędami w poprzek spadku.
        const wPoprzek = new THREE.Vector3().crossVectors(GORA, nor).normalize();
        const poSpadku = new THREE.Vector3().crossVectors(nor, wPoprzek);
        wielokat(p, wPoprzek, poSpadku, drewniany ? K.lupek : dach.kafelek, drewniany ? [0.7, 0.7, 0.74] : dach.odcien, DACHOWKA_CO_M);
      }
    }

    // Ściany: każda to pionowy wielokąt; najdłuższa z oknami dostaje drzwi.
    const sciany = [];
    for (const lista of b.s) {
      const p = punkty(lista, x0, z0, podstawa);
      const nor = normalna(p);
      nor.y = 0;
      if (nor.lengthSq() < 1e-6) continue;
      nor.normalize();
      // Normalna ma wskazywać na zewnątrz budynku.
      const c = p.reduce((s, q) => s.add(q), new THREE.Vector3()).divideScalar(p.length);
      if (nor.x * (c.x - sx) + nor.z * (c.z - sz) < 0) nor.negate();
      const wzdluz = new THREE.Vector3(-nor.z, 0, nor.x);
      let sMin = Infinity;
      let sMax = -Infinity;
      for (const q of p) {
        sMin = Math.min(sMin, q.dot(wzdluz));
        sMax = Math.max(sMax, q.dot(wzdluz));
      }
      // Dół ściany schodzi pod teren.
      const dol = Math.min(...p.map((q) => q.y));
      for (const q of p) if (q.y < dol + 0.05) q.y = podstawa - POD_ZIEMIA;
      const [kafelek, odcien, skala] = drewniany ? [K.drewno, STARE_DESKI, 2.2] : [K.tynk, tynk, 3];
      wielokat(p, wzdluz, GORA, kafelek, odcien, skala);

      const dlugosc = sMax - sMin;
      // Wysokość, do której ściana jest pełna na całej długości (okap), i jej najwyższy punkt.
      const gorne = p.filter((q) => q.y > podstawa + 0.5);
      if (gorne.length === 0 || dlugosc < 1) continue;
      const okap = Math.min(...gorne.map((q) => q.y)) - podstawa;
      const najwyzszy = gorne.reduce((m, q) => (q.y > m.y ? q : m));
      const poczatek = c.clone().addScaledVector(wzdluz, sMin - c.dot(wzdluz));
      const F = (s, y, wysun = 0) => [
        poczatek.x + wzdluz.x * s + nor.x * wysun,
        podstawa + y,
        poczatek.z + wzdluz.z * s + nor.z * wysun,
      ];
      sciany.push({ narzedzia: narzedziaSciany(z, F, dlugosc), dlugosc, okap, szczytS: najwyzszy.dot(wzdluz) - sMin, szczytY: najwyzszy.y - podstawa });
    }

    let front = null;
    for (const s of sciany) if (s.okap >= 2.3 && (!front || s.dlugosc > front.dlugosc)) front = s;
    for (const s of sciany) {
      const t = s.narzedzia;
      if (!drewniany) t.plyta(0, s.dlugosc, -POD_ZIEMIA, 0.4, 0.05, K.kamien, COKOL);
      if (maly) {
        // Szopa albo garaż: bez okien, na najdłuższej ścianie brama lub wrota.
        if (s === front && s.dlugosc >= 3) {
          if (drewniany) t.drzwi(s.dlugosc / 2, 0.05, Math.min(2.6, s.dlugosc - 0.8), Math.min(2.4, s.okap - 0.2), STARE_DESKI, K.drewno, [0.6, 0.5, 0.42]);
          else t.drzwi(s.dlugosc / 2, 0.02, Math.min(2.4, s.dlugosc - 0.7), Math.min(2.05, s.okap - 0.2), BIALY, K.brama);
        }
        continue;
      }
      if (s.dlugosc < 2.6 || s.okap < 2.4) continue;
      const pietra = Math.min(4, Math.max(1, Math.floor((s.okap - 0.2) / PIETRO)));
      const okien = Math.max(1, Math.round(s.dlugosc / 3.4));
      const srodkowe = Math.floor(okien / 2);
      for (let pietro = 0; pietro < pietra; pietro++) {
        const y = 0.45 + pietro * PIETRO + 0.9;
        if (y + 1.4 > s.okap - 0.15) break;
        for (let k = 0; k < okien; k++) {
          const srodek = ((k + 0.5) * s.dlugosc) / okien;
          if (s === front && pietro === 0 && k === srodkowe) {
            t.drzwi(srodek, 0.05, 1.0, 2.1, rama, K.drzwi, los(ix, iz, 6) < 0.5 ? BIALY : [0.75, 0.8, 0.85]);
            continue;
          }
          t.okno(srodek, y, Math.min(1.2, s.dlugosc / okien - 1), 1.4, rama, los(ix + k, iz + pietro, 31) < 0.45 ? K.oknoZFiranka : K.okno);
        }
      }
      // Okno poddasza w ścianie szczytowej.
      if (s.szczytY - s.okap >= 2.5 && s.szczytS > 0.9 && s.szczytS < s.dlugosc - 0.9) {
        t.okno(s.szczytS, s.okap + 0.3, 0.95, Math.min(1.1, s.szczytY - s.okap - 1.2), rama);
      }
    }

    // Komin przy najwyższym miejscu dachu (tylko domy mieszkalne).
    if (!maly && szczyt && szczyt.y - podstawa > 3.5) {
      const dl = Math.hypot(sx - szczyt.x, sz - szczyt.z) || 1;
      const kx = szczyt.x + ((sx - szczyt.x) / dl) * Math.min(1.2, dl * 0.5) + 0.5;
      const kz = szczyt.z + ((sz - szczyt.z) / dl) * Math.min(1.2, dl * 0.5);
      const r = 0.3;
      const rogi = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([dx, dz]) => [kx + dx, kz + dz]);
      const [od, doo] = [szczyt.y - 1.8, szczyt.y + 0.8];
      for (let i = 0; i < 4; i++) {
        const [ax, az] = rogi[i];
        const [bx, bz] = rogi[(i + 1) % 4];
        z.czworokat([ax, od, az], [bx, od, bz], [bx, doo, bz], [ax, doo, az], K.cegla, BIALY, 0.5, 2.2);
      }
      z.czworokat(...rogi.map(([x, zz]) => [x, doo, zz]), K.beton, COKOL);
    }
  }
  return z.siatka(material);
}
