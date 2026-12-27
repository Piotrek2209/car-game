// Polskie domy budowane kodem z obrysów na mapie, w kilku typowych odmianach:
//   – dom parterowy z poddaszem: dach dwuspadowy, lukarny, ganek, deskowany szczyt,
//   – „kostka”: piętrowa, na wysokim cokole, ze schodami, balkonem i płaskim lub niskim dachem,
//   – dom z dachem czterospadowym,
//   – stodoła z desek i murowany garaż (małe budynki gospodarcze).
// Wszystko korzysta z atlasu malowanych tekstur (patrz atlas.js) i trafia do jednej siatki na kafel.
import * as THREE from 'three';
import { KAFELKI as K } from './atlas.js';
import { zPlaskiej } from './punkty.js';
import { los, prostokatOtaczajacy } from './wielokaty.js';

const MIN_WYPELNIENIE = 0.8; // obrys musi być prawie prostokątem
const MAX_DLUGOSC = 30; // m; dłuższe budynki to hale
const POD_ZIEMIA = 1.2; // m; ściany schodzą pod teren, żeby na stoku nie było szpar

// Odcienie mnożące kafelek atlasu (1 = bez zmiany).
export const TYNKI = [
  [1, 1, 1], [1.05, 1, 0.86], [1.08, 0.97, 0.78], [1.08, 0.9, 0.8], [0.93, 0.95, 0.97], [0.9, 1, 0.92],
  [1.1, 0.93, 0.72], [0.98, 0.9, 0.84],
];
export const DACHY = [
  { kafelek: K.dachowka, odcien: [1, 1, 1] }, // ceglasta dachówka
  { kafelek: K.dachowka, odcien: [0.72, 0.62, 0.6] }, // brązowa
  { kafelek: K.lupek, odcien: [0.62, 0.64, 0.7] }, // grafitowa blachodachówka
  { kafelek: K.lupek, odcien: [0.95, 0.95, 1] }, // szary eternit
];
const BIALY = [1, 1, 1];
const RAMY = [[1.1, 1.1, 1.1], [1.1, 1.1, 1.1], [0.62, 0.42, 0.3]];
const COKOL = [0.72, 0.71, 0.7];
const RYNNA = [0.42, 0.43, 0.45];
const DREWNO = [0.82, 0.7, 0.58];
const STARE_DESKI = [0.74, 0.66, 0.56];

// Zbiera trójkąty: pozycje, powtórzenia kafelka (uv) oraz kafelek z odcieniem (info).
export function zbieracz() {
  const pozycje = [];
  const uv = [];
  const info = [];
  const wys = [];
  // Poziom gruntu budowanego właśnie domu; z niego shader liczy zabrudzenie dołu ścian.
  let grunt = null;
  const wierzcholek = (p, u, v, kafelek, o) => {
    pozycje.push(p[0], p[1], p[2]);
    wys.push(grunt === null ? 99 : p[1] - grunt);
    uv.push(u, v);
    info.push(Math.min(255, o[0] * 220), Math.min(255, o[1] * 220), Math.min(255, o[2] * 220), kafelek);
  };
  return {
    // Ustawia poziom gruntu dla kolejnych wierzchołków (null: bez zabrudzeń przy ziemi).
    naGruncie(poziom) {
      grunt = poziom;
    },
    // Czworokąt a-b-c-d (dookoła); kafelek powtarza się uw × uh razy.
    czworokat(a, b, c, d, kafelek, odcien, uw = 1, uh = 1) {
      const rogi = [[a, 0, 0], [b, uw, 0], [c, uw, uh], [d, 0, uh]];
      for (const i of [0, 1, 2, 0, 2, 3]) wierzcholek(rogi[i][0], rogi[i][1], rogi[i][2], kafelek, odcien);
    },
    // Trójkąt z własnymi współrzędnymi tekstury dla każdego rogu.
    trojkatUv(rogi, tekstura, kafelek, odcien) {
      for (let i = 0; i < 3; i++) wierzcholek(rogi[i], tekstura[i][0], tekstura[i][1], kafelek, odcien);
    },
    // Trójkąt o podstawie a-b i wierzchołku c.
    trojkat(a, b, c, kafelek, odcien, uw = 1, uh = 1) {
      wierzcholek(a, 0, 0, kafelek, odcien);
      wierzcholek(b, uw, 0, kafelek, odcien);
      wierzcholek(c, uw / 2, uh, kafelek, odcien);
    },
    siatka(material) {
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
      geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometria.setAttribute('info', new THREE.Uint8BufferAttribute(info, 4));
      geometria.setAttribute('wys', new THREE.Float32BufferAttribute(wys, 1));
      geometria.computeVertexNormals();
      const siatka = new THREE.Mesh(geometria, material);
      siatka.castShadow = true;
      siatka.receiveShadow = true;
      return siatka;
    },
  };
}

// Narzędzia do pracy na jednej ścianie. F(s, y, wysun) zamienia położenie na ścianie
// (s metrów od lewego końca, y nad gruntem, wysun przed lico) na punkt w świecie.
export function narzedziaSciany(z, F, dlugosc) {
  const lico = (s0, s1, y0, y1, wysun, kafelek, odcien, uw = 1, uh = 1) =>
    z.czworokat(F(s0, y0, wysun), F(s1, y0, wysun), F(s1, y1, wysun), F(s0, y1, wysun), kafelek, odcien, uw, uh);
  // Płyta wystająca ze ściany: lico, góra i dwa boki.
  const plyta = (s0, s1, y0, y1, wysun, kafelek, odcien) => {
    lico(s0, s1, y0, y1, wysun, kafelek, odcien);
    z.czworokat(F(s0, y1, 0), F(s1, y1, 0), F(s1, y1, wysun), F(s0, y1, wysun), kafelek, odcien);
    z.czworokat(F(s0, y0, 0), F(s0, y0, wysun), F(s0, y1, wysun), F(s0, y1, 0), kafelek, odcien);
    z.czworokat(F(s1, y0, 0), F(s1, y0, wysun), F(s1, y1, wysun), F(s1, y1, 0), kafelek, odcien);
  };
  return {
    dlugosc,
    F,
    lico,
    plyta,
    mur: (y0, y1, kafelek, odcien, skala = 3) => lico(0, dlugosc, y0, y1, 0, kafelek, odcien, dlugosc / skala, (y1 - y0) / skala),
    // Okno: szyba, opaska dookoła i parapet. s = środek, y = dół szyby.
    okno(s, y, w, h, rama, kafelek = K.okno) {
      // Opaska wystaje ze ściany jak prawdziwa: ma boki i rzuca cień, a szyba siedzi w jej głębi.
      const o = 0.12;
      const g = 0.1;
      lico(s - w / 2, s + w / 2, y, y + h, 0.015, kafelek, BIALY);
      plyta(s - w / 2 - o, s + w / 2 + o, y + h, y + h + o + 0.03, g + 0.02, K.biel, rama);
      plyta(s - w / 2 - o, s - w / 2, y, y + h, g, K.biel, rama);
      plyta(s + w / 2, s + w / 2 + o, y, y + h, g, K.biel, rama);
      // Wewnętrzne boki opaski: to one dają wrażenie wnęki.
      z.czworokat(F(s - w / 2, y, 0.015), F(s - w / 2, y, g), F(s - w / 2, y + h, g), F(s - w / 2, y + h, 0.015), K.biel, rama);
      z.czworokat(F(s + w / 2, y, g), F(s + w / 2, y, 0.015), F(s + w / 2, y + h, 0.015), F(s + w / 2, y + h, g), K.biel, rama);
      z.czworokat(F(s - w / 2, y + h, 0.015), F(s + w / 2, y + h, 0.015), F(s + w / 2, y + h, g), F(s - w / 2, y + h, g), K.biel, [rama[0] * 0.7, rama[1] * 0.7, rama[2] * 0.7]);
      // Parapet: gruba płyta z blachy wystająca przed opaskę.
      plyta(s - w / 2 - o - 0.04, s + w / 2 + o + 0.04, y - 0.06, y, 0.22, K.biel, [0.8, 0.8, 0.8]);
      z.czworokat(F(s - w / 2 - o - 0.04, y - 0.06, 0), F(s + w / 2 + o + 0.04, y - 0.06, 0), F(s + w / 2 + o + 0.04, y - 0.06, 0.22), F(s - w / 2 - o - 0.04, y - 0.06, 0.22), K.biel, [0.5, 0.5, 0.5]);
    },
    // Betonowy schodek przed drzwiami i daszek nad nimi.
    wejscie(s, y, w, h) {
      const SZARY = [0.74, 0.73, 0.71];
      plyta(s - w / 2 - 0.35, s + w / 2 + 0.35, -0.4, y + 0.02, 0.85, K.beton, SZARY);
      plyta(s - w / 2 - 0.2, s + w / 2 + 0.2, -0.4, y - 0.14, 1.2, K.beton, SZARY);
      const d0 = y + h + 0.22;
      const lewy = s - w / 2 - 0.3;
      const prawy = s + w / 2 + 0.3;
      // Daszek: skośna płyta z blachy i dwa trójkątne wsporniki.
      z.czworokat(F(lewy, d0 + 0.22, 0), F(prawy, d0 + 0.22, 0), F(prawy, d0, 0.8), F(lewy, d0, 0.8), K.blacha, [0.5, 0.42, 0.4]);
      z.czworokat(F(lewy, d0, 0.8), F(prawy, d0, 0.8), F(prawy, d0 - 0.06, 0.8), F(lewy, d0 - 0.06, 0.8), K.biel, [0.4, 0.35, 0.33]);
      for (const bok of [lewy + 0.05, prawy - 0.05]) {
        z.trojkatUv([F(bok, d0 - 0.45, 0.02), F(bok, d0 + 0.2, 0.02), F(bok, d0, 0.78)], [[0, 0], [0, 1], [1, 1]], K.biel, [0.35, 0.32, 0.3]);
      }
    },
    drzwi(s, y, w, h, rama, kafelek = K.drzwi, odcien = BIALY) {
      const o = 0.12;
      const g = 0.11;
      lico(s - w / 2, s + w / 2, y, y + h, 0.02, kafelek, odcien);
      plyta(s - w / 2 - o, s + w / 2 + o, y + h, y + h + o, g + 0.02, K.biel, rama);
      plyta(s - w / 2 - o, s - w / 2, y, y + h, g, K.biel, rama);
      plyta(s + w / 2, s + w / 2 + o, y, y + h, g, K.biel, rama);
      z.czworokat(F(s - w / 2, y, 0.02), F(s - w / 2, y, g), F(s - w / 2, y + h, g), F(s - w / 2, y + h, 0.02), K.biel, rama);
      z.czworokat(F(s + w / 2, y, g), F(s + w / 2, y, 0.02), F(s + w / 2, y + h, 0.02), F(s + w / 2, y + h, g), K.biel, rama);
    },
  };
}

// Narzędzia do budowania jednego domu w jego własnym układzie:
// a – wzdłuż frontu (0 = środek), b – w głąb domu (0 = ściana frontowa), y – w górę (0 = poziom gruntu).
function plac(z, poczatek, wzdluz, wGlab) {
  const P = (a, b, y) => [
    poczatek.x + wzdluz.x * a + wGlab.x * b,
    poczatek.y + y,
    poczatek.z + wzdluz.z * a + wGlab.z * b,
  ];

  // Prostopadłościan w układzie domu; bez spodu, bo nigdy go nie widać.
  function skrzynka(a0, a1, b0, b1, y0, y1, kafelek, odcien, skala = 1.5) {
    const boki = [[a0, b0, a1, b0], [a1, b0, a1, b1], [a1, b1, a0, b1], [a0, b1, a0, b0]];
    for (const [p, q, r, s] of boki) {
      z.czworokat(P(p, q, y0), P(r, s, y0), P(r, s, y1), P(p, q, y1), kafelek, odcien, Math.hypot(r - p, s - q) / skala, (y1 - y0) / skala);
    }
    z.czworokat(P(a0, b0, y1), P(a1, b0, y1), P(a1, b1, y1), P(a0, b1, y1), kafelek, odcien, (a1 - a0) / skala, (b1 - b0) / skala);
  }

  // Ściana budynku: punkt (s, y, wysun) leży s metrów od jej lewego końca i `wysun` przed nią.
  function sciana(a, b, ta, tb, dlugosc) {
    const na = tb; // normalna na zewnątrz: styczna obrócona w prawo
    const nb = -ta;
    return narzedziaSciany(z, (s, y, wysun = 0) => P(a + ta * s + na * wysun, b + tb * s + nb * wysun, y), dlugosc);
  }

  // Cztery ściany prostokąta a0…a1 × b0…b1: front, prawa, tył, lewa.
  const sciany = (a0, a1, b0, b1) => ({
    front: sciana(a0, b0, 1, 0, a1 - a0),
    prawa: sciana(a1, b0, 0, 1, b1 - b0),
    tyl: sciana(a1, b1, -1, 0, a1 - a0),
    lewa: sciana(a0, b1, 0, -1, b1 - b0),
  });

  return { P, skrzynka, sciany };
}

// Rozmieszcza okna równo na ścianie; pomin(s) pozwala zostawić miejsce na drzwi.
function oknaNaScianie(s, y, w, h, rama, ziarno, pomin) {
  const ile = Math.max(1, Math.round(s.dlugosc / 3.3));
  if (s.dlugosc < 2.6) return;
  for (let k = 0; k < ile; k++) {
    const srodek = ((k + 0.5) * s.dlugosc) / ile;
    if (pomin?.(srodek)) continue;
    s.okno(srodek, y, Math.min(w, s.dlugosc / ile - 1), h, rama, los(ziarno, k, 31) < 0.45 ? K.oknoZFiranka : K.okno);
  }
}

function komin(d, a, b, yOd, yDo) {
  d.skrzynka(a - 0.3, a + 0.3, b - 0.3, b + 0.3, yOd, yDo, K.cegla, BIALY, 1.2);
  d.skrzynka(a - 0.36, a + 0.36, b - 0.36, b + 0.36, yDo, yDo + 0.08, K.beton, COKOL);
}

// Rynny wzdłuż okapów (front i tył) z rurami spustowymi przy narożnikach.
function rynny(d, a0, a1, b0, b1, y) {
  for (const [b, strona] of [[b0, -1], [b1, 1]]) {
    const bb = [b + strona * 0.02, b + strona * 0.14].sort((p, q) => p - q);
    d.skrzynka(a0, a1, bb[0], bb[1], y - 0.13, y - 0.02, K.metal, RYNNA);
  }
}

// Dach dwuspadowy z kalenicą wzdłuż frontu. Zwraca wysokość dachu nad punktem b.
function dachDwuspadowy(z, d, w, gl, okap, wznios, dach, szczyt, tynk) {
  const a0 = -w / 2;
  const a1 = w / 2;
  const bm = gl / 2;
  const wysieg = 0.35; // poza ściany szczytowe
  const nawis = 0.5; // poza ściany boczne
  const spadek = wznios / bm;
  const nad = (b) => okap + spadek * (bm - Math.abs(b - bm));
  const skos = Math.hypot(bm + nawis, wznios + spadek * nawis) / 2.4;
  const grubosc = 0.16;
  for (const [b, strona] of [[-nawis, 0], [gl + nawis, 1]]) {
    const y = nad(strona ? gl : 0) - spadek * nawis;
    z.czworokat(
      d.P(a0 - wysieg, b, y), d.P(a1 + wysieg, b, y), d.P(a1 + wysieg, bm, okap + wznios), d.P(a0 - wysieg, bm, okap + wznios),
      dach.kafelek, dach.odcien, (w + 2 * wysieg) / 2.4, skos,
    );
    // Deska czołowa wzdłuż okapu i wiatrownice na skośnych krawędziach.
    z.czworokat(d.P(a0 - wysieg, b, y - grubosc), d.P(a1 + wysieg, b, y - grubosc), d.P(a1 + wysieg, b, y), d.P(a0 - wysieg, b, y), K.biel, BIALY);
    for (const a of [a0 - wysieg, a1 + wysieg]) {
      z.czworokat(d.P(a, b, y - grubosc), d.P(a, bm, okap + wznios - grubosc), d.P(a, bm, okap + wznios), d.P(a, b, y), K.biel, BIALY);
    }
    // Podbitka pod okapem.
    z.czworokat(
      d.P(a0 - wysieg, b, y - grubosc), d.P(a1 + wysieg, b, y - grubosc), d.P(a1 + wysieg, strona ? gl : 0, okap - grubosc), d.P(a0 - wysieg, strona ? gl : 0, okap - grubosc),
      K.drewno, DREWNO, w / 2, 0.3,
    );
  }
  // Gąsior na kalenicy.
  d.skrzynka(a0 - wysieg, a1 + wysieg, bm - 0.11, bm + 0.11, okap + wznios - 0.03, okap + wznios + 0.09, dach.kafelek, dach.odcien.map((v) => v * 0.85), 0.6);
  // Szczyty: tynk albo deski.
  for (const a of [a0, a1]) {
    z.trojkat(d.P(a, 0, okap), d.P(a, gl, okap), d.P(a, bm, okap + wznios), szczyt ? K.drewno : K.tynk, szczyt ? DREWNO : tynk, gl / 2.5, wznios / 2.5);
  }
  rynny(d, a0 - wysieg, a1 + wysieg, -nawis, gl + nawis, okap - spadek * nawis);
  return nad;
}

// Dach czterospadowy (kopertowy). Zwraca wysokość kalenicy.
function dachCzterospadowy(z, d, w, gl, okap, wznios, dach) {
  const nawis = 0.5;
  const a0 = -w / 2 - nawis;
  const a1 = w / 2 + nawis;
  const b0 = -nawis;
  const b1 = gl + nawis;
  const bm = gl / 2;
  const polowa = Math.min(w, gl) / 2 + nawis;
  const k0 = a0 + polowa; // końce kalenicy
  const k1 = Math.max(k0, a1 - polowa);
  const y = okap - 0.05;
  const g = okap + wznios;
  const skos = Math.hypot(polowa, wznios) / 2.4;
  z.czworokat(d.P(a0, b0, y), d.P(a1, b0, y), d.P(k1, bm, g), d.P(k0, bm, g), dach.kafelek, dach.odcien, (a1 - a0) / 2.4, skos);
  z.czworokat(d.P(a1, b1, y), d.P(a0, b1, y), d.P(k0, bm, g), d.P(k1, bm, g), dach.kafelek, dach.odcien, (a1 - a0) / 2.4, skos);
  z.trojkat(d.P(a0, b1, y), d.P(a0, b0, y), d.P(k0, bm, g), dach.kafelek, dach.odcien, (b1 - b0) / 2.4, skos);
  z.trojkat(d.P(a1, b0, y), d.P(a1, b1, y), d.P(k1, bm, g), dach.kafelek, dach.odcien, (b1 - b0) / 2.4, skos);
  // Okap: biała deska dookoła i podbitka.
  d.skrzynka(a0, a1, b0, b1, y - 0.18, y - 0.001, K.biel, BIALY);
  rynny(d, a0, a1, b0, b1, y);
  d.skrzynka(k0, k1, bm - 0.11, bm + 0.11, g - 0.03, g + 0.09, dach.kafelek, dach.odcien.map((v) => v * 0.85), 0.6);
  return g;
}

// Lukarna na frontowej połaci: ścianka z oknem i własny daszek dwuspadowy.
function lukarna(z, d, a, nad, spadek, dach, tynk, rama) {
  const w = 1.7;
  const bf = 0.55; // cofnięcie od lica ściany
  const dol = nad(bf);
  const gora = dol + 1.3;
  const bTyl = bf + 1.3 / spadek;
  const wz = 0.6;
  const bKal = bf + (1.3 + wz) / spadek;
  const front = d.sciany(a - w / 2, a + w / 2, bf, bTyl).front;
  front.mur(dol, gora, K.tynk, tynk);
  front.okno(w / 2, dol + 0.3, 0.95, 0.85, rama);
  for (const s of [-1, 1]) {
    const x = a + (s * w) / 2;
    z.trojkat(d.P(x, bf, gora), d.P(x, bTyl, gora), d.P(x, bf, dol), K.tynk, tynk, 0.5, 0.5);
    z.czworokat(
      d.P(x + s * 0.2, bf - 0.25, gora - 0.07), d.P(a, bf - 0.25, gora + wz), d.P(a, bKal, gora + wz), d.P(x + s * 0.2, bTyl, gora - 0.07),
      dach.kafelek, dach.odcien, 0.6, 0.6,
    );
  }
  z.trojkat(d.P(a - w / 2, bf, gora), d.P(a + w / 2, bf, gora), d.P(a, bf, gora + wz), K.drewno, DREWNO, 0.7, 0.3);
}

// Ganek: schodki, dwa słupki i daszek nad drzwiami.
function ganek(z, d, a, podloga, dach) {
  d.skrzynka(a - 1.15, a + 1.15, -1.25, 0, -POD_ZIEMIA, podloga, K.beton, COKOL);
  d.skrzynka(a - 1.15, a + 1.15, -1.6, -1.25, -POD_ZIEMIA, podloga * 0.5, K.beton, COKOL);
  const okap = podloga + 2.35;
  for (const s of [-1, 1]) {
    d.skrzynka(a + s * 1.0 - 0.06, a + s * 1.0 + 0.06, -1.2, -1.08, podloga, okap, K.drewno, DREWNO);
    z.czworokat(d.P(a + s * 1.3, -1.45, okap - 0.05), d.P(a, -1.45, okap + 0.6), d.P(a, 0, okap + 0.6), d.P(a + s * 1.3, 0, okap - 0.05), dach.kafelek, dach.odcien, 0.6, 0.6);
  }
  z.trojkat(d.P(a - 1.3, -1.45, okap - 0.05), d.P(a + 1.3, -1.45, okap - 0.05), d.P(a, -1.45, okap + 0.6), K.drewno, DREWNO, 1, 0.3);
}

// Dom parterowy z poddaszem (albo piętrowy) pod dachem dwu- lub czterospadowym.
function domZDachem(z, d, w, gl, pietra, ziarno, czterospadowy, miejsce) {
  const wybierz = (lista, n) => lista[Math.floor(los(ziarno[0], ziarno[1], n) * lista.length)];
  const tynk = wybierz(TYNKI, 3);
  const dach = wybierz(DACHY, 4);
  const rama = wybierz(RAMY, 5);
  const cokol = 0.45;
  const okap = cokol + pietra * 2.85 + (pietra === 1 && !czterospadowy ? 0.7 : 0.15);
  const s = d.sciany(-w / 2, w / 2, 0, gl);
  for (const sc of Object.values(s)) {
    sc.mur(-POD_ZIEMIA, okap, K.tynk, tynk);
    sc.plyta(0, sc.dlugosc, -POD_ZIEMIA, cokol, 0.05, K.kamien, COKOL);
  }
  // Drzwi w przęśle najbliższym środka frontu.
  const przesel = Math.max(1, Math.round(w / 3.3));
  const drzwiS = ((Math.floor(przesel / 2) + 0.5) * w) / przesel;
  const przyDrzwiach = (srodek) => Math.abs(srodek - drzwiS) < 0.1;
  for (let p = 0; p < pietra; p++) {
    const y = cokol + p * 2.85 + 0.9;
    oknaNaScianie(s.front, y, 1.2, 1.4, rama, ziarno[0] + p, p === 0 ? przyDrzwiach : null);
    oknaNaScianie(s.tyl, y, 1.2, 1.4, rama, ziarno[1] + p);
    oknaNaScianie(s.lewa, y, 1.1, 1.4, rama, ziarno[0] + 7 + p);
    oknaNaScianie(s.prawa, y, 1.1, 1.4, rama, ziarno[1] + 9 + p);
  }
  // Bez ganku drzwi schodzą do poziomu chodnika.
  s.front.drzwi(drzwiS, miejsce >= 2.4 ? cokol : 0.05, 1.0, 2.1, rama, K.drzwi, los(ziarno[0], ziarno[1], 6) < 0.5 ? BIALY : [0.75, 0.8, 0.85]);

  let szczytKomina;
  if (czterospadowy) {
    szczytKomina = dachCzterospadowy(z, d, w, gl, okap, Math.min(gl, w) * 0.3, dach) + 0.5;
  } else {
    const wznios = Math.min(gl * 0.47, 4.6);
    const nad = dachDwuspadowy(z, d, w, gl, okap, wznios, dach, los(ziarno[0], ziarno[1], 7) < 0.4, tynk);
    szczytKomina = okap + wznios + 0.8;
    // Okna poddasza w szczytach.
    if (wznios > 2.6) {
      s.lewa.okno(gl / 2, okap + 0.35, 1.0, 1.1, rama);
      s.prawa.okno(gl / 2, okap + 0.35, 1.0, 1.1, rama);
    }
    // Lukarny nad oknami frontu.
    if (pietra === 1 && wznios > 3 && los(ziarno[0], ziarno[1], 8) < 0.65) {
      const spadek = wznios / (gl / 2);
      const ile = w > 11 ? 2 : 1;
      for (let k = 0; k < ile; k++) lukarna(z, d, -w / 2 + ((k + 0.5) * w) / ile + (ile === 1 ? w * 0.18 : 0), nad, spadek, dach, tynk, rama);
    }
  }
  if (miejsce >= 2.4) ganek(z, d, -w / 2 + drzwiS, cokol, dach);
  komin(d, w * 0.2, gl * 0.5 + 0.9, okap, szczytKomina);
  if (w > 10) komin(d, -w * 0.25, gl * 0.5 - 0.9, okap, szczytKomina - 0.2);
}

// „Kostka” z lat 70.: wysoki cokół, dwa piętra, schody do wejścia, balkon, płaski lub niski dach.
function kostka(z, d, w, gl, ziarno, miejsce) {
  const wybierz = (lista, n) => lista[Math.floor(los(ziarno[0], ziarno[1], n) * lista.length)];
  const tynk = wybierz(TYNKI, 3);
  const rama = wybierz(RAMY, 5);
  const cokol = 1.0;
  const pietro = 2.8;
  const gora = cokol + 2 * pietro + 0.3;
  const s = d.sciany(-w / 2, w / 2, 0, gl);
  for (const sc of Object.values(s)) {
    sc.mur(-POD_ZIEMIA, gora, K.tynk, tynk);
    sc.plyta(0, sc.dlugosc, -POD_ZIEMIA, cokol, 0.05, K.beton, COKOL);
    // Gzyms między piętrami.
    sc.plyta(0, sc.dlugosc, cokol + pietro - 0.08, cokol + pietro + 0.08, 0.04, K.biel, BIALY);
  }
  const drzwiS = w * 0.28;
  const balkonS = w * 0.68;
  for (let p = 0; p < 2; p++) {
    const y = cokol + p * pietro + 0.9;
    oknaNaScianie(s.front, y, 1.4, 1.4, rama, ziarno[0] + p, (srodek) => Math.abs(srodek - drzwiS) < 1.2 || (p === 1 && Math.abs(srodek - balkonS) < 1.3));
    oknaNaScianie(s.tyl, y, 1.4, 1.4, rama, ziarno[1] + p);
    oknaNaScianie(s.lewa, y, 1.2, 1.4, rama, ziarno[0] + 7 + p);
    oknaNaScianie(s.prawa, y, 1.2, 1.4, rama, ziarno[1] + 9 + p);
  }
  // Okienka piwnicy w cokole.
  for (const sc of [s.lewa, s.prawa]) sc.okno(sc.dlugosc / 2, 0.35, 0.8, 0.4, rama);
  // Wejście: schody z podestem i balustradą (gdy przed domem jest na nie miejsce).
  const a = -w / 2 + drzwiS;
  if (miejsce >= 3.2) {
    s.front.drzwi(drzwiS, cokol, 1.0, 2.1, rama);
    d.skrzynka(a - 0.9, a + 0.9, -1.3, 0, -POD_ZIEMIA, cokol, K.beton, COKOL);
    for (let k = 1; k <= 4; k++) d.skrzynka(a - 0.9, a + 0.9, -1.3 - k * 0.3, -1.3 - (k - 1) * 0.3, -POD_ZIEMIA, cokol - k * 0.2, K.beton, COKOL);
    for (const bok of [-0.9, 0.86]) d.skrzynka(a + bok, a + bok + 0.04, -1.3, 0, cokol + 0.85, cokol + 0.9, K.metal, RYNNA);
    for (const bok of [-0.9, 0.86]) d.skrzynka(a + bok, a + bok + 0.04, -1.3, -1.26, cokol, cokol + 0.9, K.metal, RYNNA);
  } else {
    // Ciasno przy ulicy: wejście z poziomu chodnika, bez schodów.
    s.front.drzwi(drzwiS, 0.05, 1.0, 2.1, rama);
  }
  // Balkon na piętrze: płyta, drzwi balkonowe i pełna balustrada.
  const ab = -w / 2 + balkonS;
  const yb = cokol + pietro;
  const wysiegBalkonu = Math.min(1.15, miejsce - 0.4);
  s.front.drzwi(balkonS, yb, 0.95, 2.15, rama, K.oknoZFiranka);
  if (wysiegBalkonu >= 0.6) {
    d.skrzynka(ab - 1.6, ab + 1.6, -wysiegBalkonu, 0, yb - 0.15, yb, K.beton, COKOL);
    d.skrzynka(ab - 1.6, ab + 1.6, -wysiegBalkonu, -wysiegBalkonu + 0.05, yb, yb + 1.0, K.blacha, tynk.map((v) => v * 0.8));
    for (const bok of [-1.6, 1.55]) d.skrzynka(ab + bok, ab + bok + 0.05, -wysiegBalkonu, 0, yb, yb + 1.0, K.blacha, tynk.map((v) => v * 0.8));
  }

  // Niski dach czterospadowy: z ulicy widać go wyraźnie, inaczej niż płaski.
  const kalenica = dachCzterospadowy(z, d, w, gl, gora, Math.min(w, gl) * 0.22, wybierz(DACHY, 4));
  komin(d, w * 0.15, gl * 0.5 + 0.8, gora, kalenica + 0.6);
}

// Stodoła albo szopa: ściany z desek, wielkie wrota, dach dwuspadowy z blachy lub eternitu.
function stodola(z, d, w, gl, wysokosc, ziarno) {
  const okap = Math.max(2.3, wysokosc * 0.75);
  const s = d.sciany(-w / 2, w / 2, 0, gl);
  for (const sc of Object.values(s)) {
    sc.lico(0, sc.dlugosc, -POD_ZIEMIA, okap, 0, K.drewno, STARE_DESKI, sc.dlugosc / 2.2, (okap + POD_ZIEMIA) / 2.2);
    sc.plyta(0, sc.dlugosc, -POD_ZIEMIA, 0.3, 0.04, K.kamien, COKOL);
  }
  const wrota = Math.min(3, w * 0.5);
  s.front.drzwi(w / 2, 0.3, wrota, Math.min(okap - 0.5, 2.8), DREWNO, K.drewno, [0.6, 0.5, 0.42]);
  dachDwuspadowy(z, d, w, gl, okap, Math.min(gl * 0.4, 3.2), DACHY[los(ziarno[0], ziarno[1], 4) < 0.5 ? 3 : 2], true, STARE_DESKI);
}

// Murowany garaż albo budynek gospodarczy z bramą i niskim dachem dwuspadowym.
function garaz(z, d, w, gl, wysokosc, ziarno) {
  const tynk = TYNKI[Math.floor(los(ziarno[0], ziarno[1], 3) * TYNKI.length)];
  const okap = Math.max(2.5, wysokosc * 0.85);
  const s = d.sciany(-w / 2, w / 2, 0, gl);
  for (const sc of Object.values(s)) sc.mur(-POD_ZIEMIA, okap, K.tynk, tynk);
  s.front.drzwi(w / 2, 0.02, Math.min(2.5, w - 0.8), 2.05, BIALY, K.brama);
  dachDwuspadowy(z, d, w, gl, okap, Math.min(gl * 0.3, 1.8), DACHY[los(ziarno[0], ziarno[1], 4) < 0.5 ? 2 : 0], false, tynk);
}

const OD_JEZDNI = 0.9; // m; tyle wolnego miejsca zostaje między domem (z okapem) a krawędzią drogi

// Obrysy na mapie bywają dosunięte do osi drogi, a jezdnie w grze są szersze niż w rzeczywistości.
// Odsuwa prostokąt domu od jezdni, a gdy to nie wystarcza, zmniejsza go. Zwraca null, gdy dom
// i tak stałby na drodze. p: prostokąt z prostokatOtaczajacy; zmienia jego kopię.
function odsunOdDrogi(p, siec) {
  const dom = { ...p };
  const ux = Math.cos(p.kat);
  const uz = Math.sin(p.kat);
  for (let proba = 0; proba < 6; proba++) {
    let najgorszy = null;
    for (const [wzdluz, wPoprzek] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) {
      const x = dom.x + (ux * wzdluz * dom.dl) / 2 - (uz * wPoprzek * dom.szer) / 2;
      const z = dom.z + (uz * wzdluz * dom.dl) / 2 + (ux * wPoprzek * dom.szer) / 2;
      const wJezdni = siec.odlegloscDoKrawedzi(x, z) + OD_JEZDNI;
      if (wJezdni > 0 && (!najgorszy || wJezdni > najgorszy.wJezdni)) najgorszy = { x, z, wJezdni };
    }
    if (!najgorszy) return dom;
    const os = siec.najblizszaOs(najgorszy.x, najgorszy.z);
    if (!os || os.odleglosc < 0.01) return null;
    if (proba < 3) {
      // Odsuwamy cały dom prostopadle od osi drogi.
      dom.x += ((najgorszy.x - os.x) / os.odleglosc) * najgorszy.wJezdni;
      dom.z += ((najgorszy.z - os.z) / os.odleglosc) * najgorszy.wJezdni;
    } else {
      dom.dl *= 0.86;
      dom.szer *= 0.86;
    }
  }
  return null;
}

// Buduje domy jednego kafla. Zwraca siatkę oraz listę budynków, które się nie nadają
// (nieregularny obrys albo hala) – te rysuje prostszy generator brył.
// siec: sieć dróg; front domu zwraca się w stronę najbliższej drogi i nie wchodzi na jezdnię.
export function zbudujDomy(budynki, teren, siec, material) {
  const z = zbieracz();
  const reszta = [];
  for (const budynek of budynki) {
    const obrys = zPlaskiej(budynek.p);
    const zMapy = obrys.length >= 4 ? prostokatOtaczajacy(obrys) : null;
    if (!zMapy || zMapy.wypelnienie < MIN_WYPELNIENIE || zMapy.dl > MAX_DLUGOSC || zMapy.szer < 2.2) {
      reszta.push(budynek);
      continue;
    }
    const p = odsunOdDrogi(zMapy, siec);
    if (!p || p.szer < 2.2) continue; // stałby na jezdni: lepiej go pominąć
    const ziarno = [Math.round(p.x), Math.round(p.z)];
    // Kierunek „w głąb domu”: prostopadły do dłuższego boku, od strony drogi.
    let wGlab = { x: -Math.sin(p.kat), z: Math.cos(p.kat) };
    const doDrogi = (znak) =>
      siec.najblizszaOs(p.x - wGlab.x * znak * (p.szer / 2 + 2), p.z - wGlab.z * znak * (p.szer / 2 + 2))?.odleglosc ?? Infinity;
    const [a, b] = [doDrogi(1), doDrogi(-1)];
    if (b < a || (a === b && los(ziarno[0], ziarno[1], 21) < 0.5)) wGlab = { x: -wGlab.x, z: -wGlab.z };
    const wzdluz = { x: -wGlab.z, z: wGlab.x };
    const x = p.x - (wGlab.x * p.szer) / 2;
    const zz = p.z - (wGlab.z * p.szer) / 2;
    // Poziom gruntu domu: najwyższy punkt terenu pod obrysem, żeby parter nie był zakopany.
    const grunt = Math.max(...obrys.map((r) => teren.wysokosc(r.x, r.z)));
    const d = plac(z, { x, y: grunt, z: zz }, wzdluz, wGlab);
    // Ile metrów wolnego miejsca jest przed ścianą frontową (na ganek, schody, balkon).
    let miejsce = 6;
    for (const wBok of [-0.3, 0, 0.3]) {
      for (let m = 0.5; m <= 6; m += 0.5) {
        const px = x + wzdluz.x * wBok * p.dl - wGlab.x * m;
        const pz = zz + wzdluz.z * wBok * p.dl - wGlab.z * m;
        if (siec.odlegloscDoKrawedzi(px, pz) > -0.3) {
          miejsce = Math.min(miejsce, m - 0.5);
          break;
        }
      }
    }

    const maly = p.szer < 5.2 || budynek.h < 3.2 || p.dl * p.szer < 34;
    if (maly) {
      if (los(ziarno[0], ziarno[1], 10) < 0.45 && p.dl > 4) stodola(z, d, p.dl, p.szer, budynek.h, ziarno);
      else garaz(z, d, p.dl, p.szer, budynek.h, ziarno);
    } else if (p.dl / p.szer < 1.3 && p.szer >= 8 && los(ziarno[0], ziarno[1], 11) < 0.6) {
      kostka(z, d, p.dl, p.szer, ziarno, miejsce);
    } else {
      const pietra = budynek.h >= 6.5 ? 2 : 1;
      domZDachem(z, d, p.dl, p.szer, pietra, ziarno, los(ziarno[0], ziarno[1], 12) < 0.28, miejsce);
    }
  }
  return { siatka: z.siatka(material), reszta };
}
