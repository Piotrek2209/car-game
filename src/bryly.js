// Rysowanie prawdziwych brył budynków z pomiaru laserowego (modele LOD2 GUGiK).
// Kształt dachu i ścian pochodzi z danych; okna, drzwi, cokół i komin dokładamy sami,
// bo dane ich nie zawierają. Współrzędne w kaflu: centymetry od rogu kafla, wysokości od podstawy.
import * as THREE from 'three';
import { KAFELKI as K } from './atlas.js';
import { DACHY, narzedziaSciany, TYNKI, zbieracz } from './domy.js';
import { los } from './wielokaty.js';
import { wCentrum } from './geo.js';

const BIALY = [1, 1, 1];
const RAMY = [[1.1, 1.1, 1.1], [1.1, 1.1, 1.1], [0.62, 0.42, 0.3]];
const COKOL = [0.72, 0.71, 0.7];
const RYNNA = [0.52, 0.5, 0.48];
const PAPA = [0.5, 0.5, 0.52]; // pokrycie płaskich dachów
const STARE_DESKI = [0.74, 0.66, 0.56];
const POD_ZIEMIA = 1.2; // m; ściany schodzą pod teren, żeby na stoku nie było szpar
const PIETRO = 2.8; // m
const MALY_BUDYNEK = 38; // m²; mniejsze to szopy i garaże bez okien
const DACHOWKA_CO_M = 2.4;
const OKAP = 0.42; // m; tyle dach wystaje poza ścianę
const DESKA_OKAPU = 0.14; // m; grubość krawędzi dachu
const PLOT_OD_JEZDNI = 3; // m; za pasem pobocza, po którym auto może jeszcze jechać
const PLOT_WYSOKOSC = 1.35; // m
const PLOT_CO_M = 2.5; // długość jednego przęsła
const BRAMA_PLOTU = 3.4; // m; przerwa na wjazd na wprost domu
// Okna to wycinki prawdziwych fotografii; zwykłe białe okno trafia się najczęściej.
const OKNA = [K.okno, K.okno, K.oknoZFiranka, K.oknoZZaslona];
const PLOTY = [
  { kafelek: K.beton, odcien: [0.86, 0.86, 0.84] }, // betonowe płyty
  { kafelek: K.deski, odcien: [0.6, 0.48, 0.38] }, // sztachety
  { kafelek: K.deski, odcien: [0.42, 0.45, 0.4] }, // deski malowane na zielono
];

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

// siec: sieć dróg świata; z nią domy przy drogach dostają płot od strony jezdni.
// materialDachu: materiał ze zdjęciem lotniczym kafla; dachy biorą z niego swój prawdziwy wygląd.
// miejsca: { okna: [], dachy: [] }; funkcja dopisuje tam położenia okien i szczytów dachów,
// z których korzystają potem detale (skrzynki z kwiatami, anteny).
export function zbudujBryly(kafel, teren, material, siec = null, materialDachu = null, miejsca = null) {
  const z = zbieracz();
  const dachy = { pozycje: [], uv: [] };
  // Punkt dachu z miejscem na zdjęciu lotniczym; gdzie: skąd wziąć kolor (domyślnie spod punktu).
  const naZdjeciu = (q, gdzie = q) => {
    dachy.pozycje.push(q.x, q.y, q.z);
    dachy.uv.push((gdzie.x - x0) / 1000, 1 - (gdzie.z - z0) / 1000);
  };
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
    z.naGruncie(null);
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
    let skosne = 0;
    for (const lista of b.d) {
      const p = punkty(lista, x0, z0, podstawa);
      const nor = normalna(p);
      if (nor.y < 0) nor.negate();
      for (const q of p) if (!szczyt || q.y > szczyt.y) szczyt = q;
      if (materialDachu) {
        const u = new THREE.Vector3(1, 0, 0);
        const v = nor.y > 0.5 ? new THREE.Vector3(0, 0, 1) : GORA;
        for (const [a, bb, c] of trojkaty(p, u, v).indeksy) for (const i of [a, bb, c]) naZdjeciu(p[i]);
        if (nor.y <= 0.985) skosne++;
      } else if (nor.y > 0.985) {
        wielokat(p, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), K.beton, PAPA, 3);
      } else {
        skosne++;
        // Dachówka układa się rzędami w poprzek spadku.
        const wPoprzek = new THREE.Vector3().crossVectors(GORA, nor).normalize();
        const poSpadku = new THREE.Vector3().crossVectors(nor, wPoprzek);
        wielokat(p, wPoprzek, poSpadku, drewniany ? K.lupek : dach.kafelek, drewniany ? [0.7, 0.7, 0.74] : dach.odcien, DACHOWKA_CO_M);
      }
    }

    z.naGruncie(podstawa);
    // Pokrycie okapów: takie samo jak dachu.
    const [kafelekOkapu, odcienOkapu] =
      skosne === 0 ? [K.beton, PAPA] : drewniany ? [K.lupek, [0.7, 0.7, 0.74]] : [dach.kafelek, dach.odcien];
    const wysieg = skosne === 0 ? 0.15 : maly ? 0.25 : OKAP;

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
      const [kafelek, odcien, skala] = drewniany ? [K.drewno, STARE_DESKI, 2.2] : [K.tynkGladki, tynk, 4];
      wielokat(p, wzdluz, GORA, kafelek, odcien, skala);

      // Okap: dach wystaje poza każdą górną krawędź ściany i kończy się deską czołową.
      // Dzięki temu pod dachem jest cień, a dom nie wygląda jak pudełko z przyklejonym daszkiem.
      for (let i = 0; i < p.length; i++) {
        const a = p[i];
        const bb = p[(i + 1) % p.length];
        if (a.y < podstawa + 0.5 || bb.y < podstawa + 0.5) continue;
        const dl = a.distanceTo(bb);
        if (dl < 0.4) continue;
        // Na poziomej krawędzi (okap) dach opada dalej; na skośnej (szczyt) biegnie równo z nią.
        const spadek = Math.abs(a.y - bb.y) < 0.05 * dl && skosne > 0 ? wysieg * 0.45 : 0;
        const brzeg = (q, wDol) => [q.x + nor.x * wysieg, q.y + 0.04 - spadek - wDol, q.z + nor.z * wysieg];
        if (materialDachu) {
          // Okap ma kolor krawędzi dachu ze zdjęcia.
          const [a2, b2] = [brzeg(a, 0), brzeg(bb, 0)].map((r) => new THREE.Vector3(...r));
          const [a1, b1] = [a, bb].map((q) => new THREE.Vector3(q.x, q.y + 0.04, q.z));
          const doSrodka = (q) => ({ x: q.x - nor.x * 0.6, z: q.z - nor.z * 0.6 });
          for (const q of [a1, b1, b2, a1, b2, a2]) naZdjeciu(q, doSrodka(q === a2 ? a1 : q === b2 ? b1 : q));
        } else {
          z.czworokat([a.x, a.y + 0.04, a.z], [bb.x, bb.y + 0.04, bb.z], brzeg(bb, 0), brzeg(a, 0), kafelekOkapu, odcienOkapu, dl / DACHOWKA_CO_M, wysieg / DACHOWKA_CO_M);
        }
        z.czworokat(brzeg(a, 0), brzeg(bb, 0), brzeg(bb, DESKA_OKAPU), brzeg(a, DESKA_OKAPU), K.biel, rama);
        if (spadek > 0 && dl > 2.5 && !maly) {
          // Rynna pod krawędzią okapu i rura spustowa przy narożniku.
          const rynna = (q, wBok, wDol) => [q.x + nor.x * (wysieg + wBok), q.y - spadek - wDol, q.z + nor.z * (wysieg + wBok)];
          z.czworokat(rynna(a, 0.12, 0.02), rynna(bb, 0.12, 0.02), rynna(bb, 0.12, 0.14), rynna(a, 0.12, 0.14), K.metal, RYNNA);
          z.czworokat(rynna(a, 0, 0.14), rynna(bb, 0, 0.14), rynna(bb, 0.12, 0.14), rynna(a, 0.12, 0.14), K.metal, RYNNA);
          const kx = (bb.x - a.x) / dl;
          const kz = (bb.z - a.z) / dl;
          const rura = (wzd, wBok, yy) => [a.x + kx * wzd + nor.x * wBok, yy, a.z + kz * wzd + nor.z * wBok];
          const gora = a.y - spadek - 0.1;
          const dol = podstawa - 0.2;
          z.czworokat(rura(0.25, 0.14, dol), rura(0.35, 0.14, dol), rura(0.35, 0.14, gora), rura(0.25, 0.14, gora), K.metal, RYNNA);
          z.czworokat(rura(0.25, 0.04, dol), rura(0.25, 0.14, dol), rura(0.25, 0.14, gora), rura(0.25, 0.04, gora), K.metal, RYNNA);
          z.czworokat(rura(0.35, 0.14, dol), rura(0.35, 0.04, dol), rura(0.35, 0.04, gora), rura(0.35, 0.14, gora), K.metal, RYNNA);
          // Kolanko od rynny do ściany.
          z.czworokat(rura(0.25, 0.14, gora), rura(0.35, 0.14, gora), rynna({ x: a.x + kx * 0.35, y: a.y, z: a.z + kz * 0.35 }, 0.1, 0.1), rynna({ x: a.x + kx * 0.25, y: a.y, z: a.z + kz * 0.25 }, 0.1, 0.1), K.metal, RYNNA);
        }
        z.czworokat([a.x, a.y - 0.1, a.z], [bb.x, bb.y - 0.1, bb.z], brzeg(bb, DESKA_OKAPU), brzeg(a, DESKA_OKAPU), K.biel, rama);
      }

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
      sciany.push({ narzedzia: narzedziaSciany(z, F, dlugosc), nor, dlugosc, okap, szczytS: najwyzszy.dot(wzdluz) - sMin, szczytY: najwyzszy.y - podstawa });
    }

    let front = null;
    for (const s of sciany) if (s.okap >= 2.3 && (!front || s.dlugosc > front.dlugosc)) front = s;
    for (const s of sciany) {
      const t = s.narzedzia;
      if (!drewniany) t.plyta(0, s.dlugosc, -POD_ZIEMIA, 0.45, 0.07, K.kamien, COKOL);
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
            t.wejscie(srodek, 0.05, 1.0, 2.1);
            t.drzwi(srodek, 0.05, 1.0, 2.1, rama, K.drzwi, los(ix, iz, 6) < 0.5 ? BIALY : [0.8, 0.72, 0.66]);
            continue;
          }
          if (miejsca) {
            const [ox, oy, oz] = t.F(srodek, y - 0.24, 0.2);
            miejsca.okna.push({ x: ox, y: oy, z: oz, nx: s.nor.x, nz: s.nor.z, pietro });
          }
          t.okno(srodek, y, Math.min(1.2, s.dlugosc / okien - 1), 1.4, rama, OKNA[Math.floor(los(ix + k, iz + pietro, 31) * OKNA.length)]);
        }
      }
      // Okno poddasza w ścianie szczytowej.
      if (s.szczytY - s.okap >= 2.5 && s.szczytS > 0.9 && s.szczytS < s.dlugosc - 0.9) {
        t.okno(s.szczytS, s.okap + 0.3, 0.95, Math.min(1.1, s.szczytY - s.okap - 1.2), rama);
      }
    }

    // Komin przy najwyższym miejscu dachu (tylko domy mieszkalne).
    if (!maly && szczyt && miejsca) miejsca.dachy.push({ x: szczyt.x, y: szczyt.y, z: szczyt.z });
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

    // Płot od strony drogi: równolegle do jezdni, z przerwą na wjazd na wprost domu.
    const os = !maly && siec && !wCentrum(sx, sz) ? siec.najblizszaOs(sx, sz) : null;
    if (os && os.odleglosc < 26 && os.odleglosc > 1) {
      const nx = (sx - os.x) / os.odleglosc;
      const nz = (sz - os.z) / os.odleglosc;
      const fx = -nz;
      const fz = nx;
      let blisko = Infinity;
      let tMin = Infinity;
      let tMax = -Infinity;
      for (let i = 0; i < n; i++) {
        const dx = x0 + b.g[i * 2] / 100 - os.x;
        const dz = z0 + b.g[i * 2 + 1] / 100 - os.z;
        blisko = Math.min(blisko, dx * nx + dz * nz);
        tMin = Math.min(tMin, dx * fx + dz * fz);
        tMax = Math.max(tMax, dx * fx + dz * fz);
      }
      const odOsi = os.polSzerokosci + PLOT_OD_JEZDNI;
      // Płot ma sens tylko przed domem z ogródkiem: dom przy samej jezdni (jak w rynku)
      // go nie ma, a dom daleko od drogi stoi już przy innej ulicy albo w polu.
      if (blisko > odOsi + 2.5 && blisko < os.polSzerokosci + 15) {
        // Rodzaj płotu jest wspólny dla odcinka ulicy, a przęsła leżą na wspólnej siatce,
        // więc płoty sąsiadów łączą się w jeden ciąg.
        const plot = PLOTY[Math.floor(los(Math.round(os.x / 150), Math.round(os.z / 150), 12) * PLOTY.length)];
        const wzdluzOsi = os.x * fx + os.z * fz;
        const przeslo = (t) => Math.round((wzdluzOsi + t) / PLOT_CO_M) * PLOT_CO_M - wzdluzOsi;
        const punkt = (t, wGore) => {
          const x = os.x + nx * odOsi + fx * t;
          const zz = os.z + nz * odOsi + fz * t;
          return [x, teren.wysokosc(x, zz) + wGore, zz];
        };
        const srodek = (tMin + tMax) / 2;
        for (let t = przeslo(tMin - 5); t < tMax + 5; t += PLOT_CO_M) {
          const polowa = t + PLOT_CO_M / 2;
          if (Math.abs(polowa - srodek) < BRAMA_PLOTU / 2) continue;
          const [mx, , mz] = punkt(polowa, 0);
          if (siec.odlegloscDoKrawedzi(mx, mz) > -1.2) continue; // nie stawiamy płotu w poprzek dróg
          z.czworokat(punkt(t, -0.3), punkt(t + PLOT_CO_M, -0.3), punkt(t + PLOT_CO_M, PLOT_WYSOKOSC), punkt(t, PLOT_WYSOKOSC), plot.kafelek, plot.odcien, 2, 1);
          // Słupek na styku przęseł.
          const s0 = punkt(t - 0.07, -0.3);
          const s1 = punkt(t + 0.07, -0.3);
          const wysun = (q, y) => [q[0] - nx * 0.05, q[1] + 0.3 + y, q[2] - nz * 0.05];
          z.czworokat(wysun(s0, -0.3), wysun(s1, -0.3), wysun(s1, PLOT_WYSOKOSC + 0.08), wysun(s0, PLOT_WYSOKOSC + 0.08), K.beton, [0.6, 0.6, 0.6]);
        }
      }
    }
  }
  const grupa = new THREE.Group();
  grupa.add(z.siatka(material));
  if (materialDachu) {
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(dachy.pozycje, 3));
    geometria.setAttribute('uv', new THREE.Float32BufferAttribute(dachy.uv, 2));
    geometria.computeVertexNormals();
    const siatka = new THREE.Mesh(geometria, materialDachu);
    siatka.castShadow = true;
    siatka.receiveShadow = true;
    siatka.userData.wlasnyMaterial = true;
    grupa.add(siatka);
  }
  return grupa;
}
