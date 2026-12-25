// Dzieli siatkę auta na części: karoserię, szyby, światła, ciemne elementy i cztery koła.
// Model źródłowy to jedna bryła bez kolorów, więc części wyznaczamy z wymiarów
// odczytanych z widoku z boku i z góry (strona /podglad.html?orto=bok oraz ?orto=gora).
// Współrzędne są w układzie gry: metry, Y w górę, przód auta w stronę ujemnego Z.

// Koła: wszystko w walcu wokół osi koła, po zewnętrznej stronie auta.
// Każde koło jest osobną częścią, żeby gra mogła nim kręcić i skręcać.
export const KOLA = [
  { nazwa: 'kolo_przod_lewe', x: -0.78, y: 0.29, z: -1.21, promien: 0.31, skretne: true },
  { nazwa: 'kolo_przod_prawe', x: 0.78, y: 0.29, z: -1.21, promien: 0.31, skretne: true },
  { nazwa: 'kolo_tyl_lewe', x: -0.78, y: 0.297, z: 1.363, promien: 0.322, skretne: false },
  { nazwa: 'kolo_tyl_prawe', x: 0.78, y: 0.297, z: 1.363, promien: 0.322, skretne: false },
];
const KOLA_OD_SRODKA = 0.55;
const FELGA_DO_PROMIENIA = 0.68; // felga zajmuje taką część promienia koła, reszta to opona

// Światła i ciemne elementy z przodu i z tyłu, odczytane z widoku ?orto=przod i ?orto=tyl.
const SWIATLA_PRZOD = { z: -1.85, y: [0.385, 0.43], x: [0.26, 0.58] };
const SWIATLA_TYL = { z: 1.85, y: [0.68, 0.76], x: [0, 0.74] };
const WLOT_PRZOD = { z: -1.85, y: [0.14, 0.27], x: [0, 0.59] };
const DYFUZOR_TYL = { z: 1.7, y: [0, 0.44], x: [0, 0.62] };

// Szklana kabina widziana z góry: od podstawy przedniej szyby do końca tylnej.
const KABINA = { zPrzod: -1.36, zTyl: 1.22, minY: 0.62 };
// Połowa szerokości kabiny w kolejnych miejscach wzdłuż auta: [z, x].
const BRZEG_KABINY = [
  [-1.36, 0.0],
  [-1.3, 0.5],
  [-1.15, 0.74],
  [-0.2, 0.5],
  [0.6, 0.47],
  [1.22, 0.44],
];

// Szyba boczna widziana z boku: wielokąt [z, y].
const SZYBA_BOCZNA = [
  [0.9, 0.925],
  [0.47, 0.955],
  [-0.17, 0.98],
  [-0.46, 0.915],
  [-1.08, 0.72],
  [-0.12, 0.745],
  [0.33, 0.775],
  [0.78, 0.875],
];
const SZYBA_BOCZNA_OD_SRODKA = 0.56;

// Trójkąty większe niż to są dzielone zawsze; te na granicy części dzielimy drobniej,
// żeby krawędź szyby albo koła była gładka mimo dużych trójkątów w modelu.
const MAX_BOK = 0.04;
const MAX_BOK_NA_GRANICY = 0.012;

function wWielokacie(wielokat, a, b) {
  let w = false;
  for (let i = 0, j = wielokat.length - 1; i < wielokat.length; j = i++) {
    const [ai, bi] = wielokat[i];
    const [aj, bj] = wielokat[j];
    if (bi > b !== bj > b && a < ((aj - ai) * (b - bi)) / (bj - bi) + ai) w = !w;
  }
  return w;
}

function szerokoscKabiny(z) {
  for (let i = 0; i < BRZEG_KABINY.length - 1; i++) {
    const [z1, x1] = BRZEG_KABINY[i];
    const [z2, x2] = BRZEG_KABINY[i + 1];
    if (z >= z1 && z <= z2) return x1 + ((x2 - x1) * (z - z1)) / (z2 - z1);
  }
  return 0;
}

const wPasie = (pas, bok, y) => bok >= pas.x[0] && bok <= pas.x[1] && y >= pas.y[0] && y <= pas.y[1];

// Nazwa części, do której należy punkt.
function czescPunktu(x, y, z) {
  const bok = Math.abs(x);
  if (bok > KOLA_OD_SRODKA) {
    for (const kolo of KOLA) {
      if (Math.sign(x) !== Math.sign(kolo.x)) continue;
      const odOsi = Math.hypot(z - kolo.z, y - kolo.y);
      if (odOsi < kolo.promien) {
        return `${kolo.nazwa}:${odOsi < kolo.promien * FELGA_DO_PROMIENIA ? 'felga' : 'opona'}`;
      }
    }
  }
  if (y > KABINA.minY && z > KABINA.zPrzod && z < KABINA.zTyl && bok < szerokoscKabiny(z)) return 'szyby';
  if (bok > SZYBA_BOCZNA_OD_SRODKA && wWielokacie(SZYBA_BOCZNA, z, y)) return 'szyby';
  if (z < SWIATLA_PRZOD.z && wPasie(SWIATLA_PRZOD, bok, y)) return 'swiatla_przod';
  if (z > SWIATLA_TYL.z && wPasie(SWIATLA_TYL, bok, y)) return 'swiatla_tyl';
  if (z < WLOT_PRZOD.z && wPasie(WLOT_PRZOD, bok, y)) return 'plastik';
  if (z > DYFUZOR_TYL.z && wPasie(DYFUZOR_TYL, bok, y)) return 'plastik';
  return 'karoseria';
}

// Zwraca siatkę z dodatkowymi wierzchołkami na granicach oraz listy trójkątów każdej części.
export function podzielNaCzesci(pozycjeWe, indeksy) {
  const pozycje = Array.from(pozycjeWe);
  const czescWierzcholka = [];
  for (let i = 0; i < pozycje.length; i += 3) {
    czescWierzcholka.push(czescPunktu(pozycje[i], pozycje[i + 1], pozycje[i + 2]));
  }

  const srodkiKrawedzi = new Map();
  const srodekKrawedzi = (a, b) => {
    const klucz = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    let nr = srodkiKrawedzi.get(klucz);
    if (nr === undefined) {
      nr = pozycje.length / 3;
      const p = [0, 1, 2].map((o) => (pozycje[a * 3 + o] + pozycje[b * 3 + o]) / 2);
      pozycje.push(...p);
      czescWierzcholka.push(czescPunktu(...p));
      srodkiKrawedzi.set(klucz, nr);
    }
    return nr;
  };
  const bok = (a, b) =>
    Math.hypot(
      pozycje[a * 3] - pozycje[b * 3],
      pozycje[a * 3 + 1] - pozycje[b * 3 + 1],
      pozycje[a * 3 + 2] - pozycje[b * 3 + 2],
    );

  const czesci = {};
  const stos = Array.from(indeksy);
  while (stos.length) {
    const c = stos.pop();
    const b = stos.pop();
    const a = stos.pop();
    const boki = [bok(a, b), bok(b, c), bok(c, a)];
    const najdluzszy = Math.max(...boki);
    const jednolity = czescWierzcholka[a] === czescWierzcholka[b] && czescWierzcholka[b] === czescWierzcholka[c];
    if (najdluzszy > MAX_BOK || (!jednolity && najdluzszy > MAX_BOK_NA_GRANICY)) {
      // Przecinamy najdłuższy bok na pół; kolejność wierzchołków zachowuje stronę trójkąta.
      const [p, q, r] = boki[0] === najdluzszy ? [a, b, c] : boki[1] === najdluzszy ? [b, c, a] : [c, a, b];
      const m = srodekKrawedzi(p, q);
      stos.push(p, m, r, m, q, r);
      continue;
    }
    const czesc = jednolity
      ? czescWierzcholka[a]
      : czescPunktu(
          ...[0, 1, 2].map((o) => (pozycje[a * 3 + o] + pozycje[b * 3 + o] + pozycje[c * 3 + o]) / 3),
        );
    (czesci[czesc] ??= []).push(a, b, c);
  }
  return { pozycje: new Float32Array(pozycje), czesci };
}
