// Zamienia ciężkie pliki STL z Teslą na lekki model GLB z materiałami.
// Uruchamianie: npm run auto
// Oryginalne pliki STL są tylko czytane, nigdy zapisywane.
import { readFile, mkdir, stat } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { KOLA, podzielNaCzesci } from './czesci-auta.js';

// Model źródłowy to dwie połówki auta przygotowane do druku 3D (przód i tył),
// rozpakowane z archiwum tesla-roadster.zip do folderu zrodla/tesla-roadster.
const ZRODLA = new URL('../zrodla/tesla-roadster/', import.meta.url);
const POLOWKA_STALA = 'obj_2_Object_1_B.stl';
const POLOWKA_ODWRACANA = 'obj_3_Object_1_A.stl';
// Ustawienie złożonego auta, dobrane po obejrzeniu modelu.
const DOL_W_STRONE_PLUS_X = false;
const PRZOD_W_STRONE_PLUS_Z = false;
const WYJSCIE = new URL('../public/modele/roadster.glb', import.meta.url);

const DLUGOSC_AUTA_M = 4.2;
const DOCELOWO_TROJKATOW = 90_000;
const MAX_ROZMIAR = 5 * 1024 * 1024;
// Krawędzie ostrzejsze niż ten kąt zostają ostre, łagodniejsze są wygładzane.
const KAT_OSTREJ_KRAWEDZI = (35 * Math.PI) / 180;

// krycie: 1 = pełne; mniej oznacza szkło, przez które widać wnętrze.
// swieci: kolor własnego światła (lampy).
const MATERIALY = {
  karoseria: { kolor: [0.8, 0.8, 0.78], metal: 0.1, szorstkosc: 0.3, lakier: 1 },
  szyby: { kolor: [0.006, 0.008, 0.01], metal: 0, szorstkosc: 0.05, krycie: 0.82 },
  opona: { kolor: [0.012, 0.012, 0.013], metal: 0, szorstkosc: 0.9 },
  felga: { kolor: [0.09, 0.09, 0.1], metal: 0.9, szorstkosc: 0.3 },
  plastik: { kolor: [0.015, 0.015, 0.017], metal: 0, szorstkosc: 0.7 },
  swiatla_przod: { kolor: [0.9, 0.9, 0.9], metal: 0, szorstkosc: 0.2, swieci: [1, 1, 1] },
  swiatla_tyl: { kolor: [0.25, 0, 0], metal: 0, szorstkosc: 0.25, swieci: [0.85, 0, 0] },
};

// Wczytuje trójkąty z binarnego pliku STL jako płaską listę współrzędnych.
// Pomija ścianki leżące na płaszczyźnie cięcia (z = 0), bo po złożeniu są w środku auta.
function wczytajStl(buf) {
  const ile = buf.readUInt32LE(80);
  if (buf.length !== 84 + ile * 50) throw new Error('to nie jest binarny plik STL');
  const wsp = [];
  for (let i = 0; i < ile; i++) {
    const t = [];
    for (let k = 0; k < 9; k++) t.push(buf.readFloatLE(84 + i * 50 + 12 + k * 4));
    if (Math.abs(t[2]) < 0.02 && Math.abs(t[5]) < 0.02 && Math.abs(t[8]) < 0.02) continue;
    wsp.push(...t);
  }
  return wsp;
}

// Zakres współrzędnych wierzchołków leżących na płaszczyźnie cięcia.
function przekroj(wsp) {
  const min = [Infinity, Infinity];
  const max = [-Infinity, -Infinity];
  for (let i = 0; i < wsp.length; i += 3) {
    if (Math.abs(wsp[i + 2]) > 0.02) continue;
    for (const o of [0, 1]) {
      min[o] = Math.min(min[o], wsp[i + o]);
      max[o] = Math.max(max[o], wsp[i + o]);
    }
  }
  return { min, max };
}

// Składa dwie połówki w jedno auto: druga jest obracana o 180° i dosuwana tak,
// żeby jej przekrój pokrył się z przekrojem pierwszej.
function zlozPolowki(stala, odwracana) {
  const a = przekroj(stala);
  const b = przekroj(odwracana);
  const wsp = stala.slice();
  for (let i = 0; i < odwracana.length; i += 3) {
    wsp.push(
      odwracana[i] - b.min[0] + a.min[0],
      -(odwracana[i + 1] - (b.min[1] + b.max[1]) / 2) + (a.min[1] + a.max[1]) / 2,
      -odwracana[i + 2],
    );
  }
  return wsp;
}

// Skleja powtarzające się wierzchołki w siatkę z indeksami.
function sklej(wsp) {
  const indeksy = new Uint32Array(wsp.length / 3);
  const znane = new Map();
  const pozycje = [];
  for (let i = 0; i < wsp.length; i += 3) {
    const klucz = `${wsp[i]},${wsp[i + 1]},${wsp[i + 2]}`;
    let nr = znane.get(klucz);
    if (nr === undefined) {
      nr = pozycje.length / 3;
      znane.set(klucz, nr);
      pozycje.push(wsp[i], wsp[i + 1], wsp[i + 2]);
    }
    indeksy[i / 3] = nr;
  }
  return { pozycje: new Float32Array(pozycje), indeksy };
}

function granice(pozycje) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pozycje.length; i++) {
    min[i % 3] = Math.min(min[i % 3], pozycje[i]);
    max[i % 3] = Math.max(max[i % 3], pozycje[i]);
  }
  return { min, max };
}

// Przelicza złożoną siatkę na układ gry: metry, Y w górę, przód auta w stronę
// ujemnego Z, koła na wysokości 0. Połówki były drukowane pochylone, więc najpierw
// szukamy obrotu, przy którym auto jest najniższe, czyli leży poziomo.
function doUkladuGry(pozycje) {
  const wysokoscPrzy = (kat) => {
    const c = Math.cos(kat);
    const s = Math.sin(kat);
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < pozycje.length; i += 3 * 7) {
      const h = pozycje[i] * c - pozycje[i + 2] * s;
      min = Math.min(min, h);
      max = Math.max(max, h);
    }
    return max - min;
  };
  let kat = 0;
  for (let k = -0.6; k <= 0.6; k += 0.002) if (wysokoscPrzy(k) < wysokoscPrzy(kat)) kat = k;

  const c = Math.cos(kat);
  const s = Math.sin(kat);
  const poziomo = new Float32Array(pozycje.length);
  for (let i = 0; i < pozycje.length; i += 3) {
    poziomo[i] = pozycje[i] * c - pozycje[i + 2] * s; // wysokość
    poziomo[i + 1] = pozycje[i + 1]; // szerokość
    poziomo[i + 2] = pozycje[i] * s + pozycje[i + 2] * c; // długość
  }

  const { min, max } = granice(poziomo);
  const skala = DLUGOSC_AUTA_M / (max[2] - min[2]);
  const gora = DOL_W_STRONE_PLUS_X ? -1 : 1;
  const tyl = PRZOD_W_STRONE_PLUS_Z ? -1 : 1;
  const wynik = new Float32Array(pozycje.length);
  for (let i = 0; i < poziomo.length; i += 3) {
    // Odbicie szerokości pilnuje, żeby auto nie wyszło jako lustrzane odbicie.
    wynik[i] = -(poziomo[i + 1] - (min[1] + max[1]) / 2) * skala * gora * tyl;
    wynik[i + 1] = (gora > 0 ? poziomo[i] - min[0] : max[0] - poziomo[i]) * skala;
    wynik[i + 2] = (poziomo[i + 2] - (min[2] + max[2]) / 2) * skala * tyl;
  }
  const g = granice(wynik);
  console.log(
    `  wymiary: ${(g.max[2] - g.min[2]).toFixed(2)} m długości, ${(g.max[0] - g.min[0]).toFixed(2)} m szerokości, ${(g.max[1] - g.min[1]).toFixed(2)} m wysokości`,
  );
  return wynik;
}

function normalnaTrojkata(p, a, b, c) {
  const ux = p[b * 3] - p[a * 3];
  const uy = p[b * 3 + 1] - p[a * 3 + 1];
  const uz = p[b * 3 + 2] - p[a * 3 + 2];
  const vx = p[c * 3] - p[a * 3];
  const vy = p[c * 3 + 1] - p[a * 3 + 1];
  const vz = p[c * 3 + 2] - p[a * 3 + 2];
  // Długość tego wektora to podwojone pole trójkąta, więc większe trójkąty ważą więcej.
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}

// Upraszcza część i liczy normalne: gładkie na łagodnych powierzchniach, ostre na kantach.
// srodek: punkt, który ma się stać początkiem układu części (oś koła).
function uproscIWygladz(pozycje, indeksyCzesci, cel, srodek = [0, 0, 0]) {
  let ind = new Uint32Array(indeksyCzesci);
  if (ind.length > cel) {
    // LockBorder: brzeg części zostaje nietknięty, więc części nadal do siebie pasują.
    [ind] = MeshoptSimplifier.simplify(ind, pozycje, 3, cel, 0.02, ['LockBorder']);
  }

  const ileT = ind.length / 3;
  const normalne = new Float32Array(ileT * 3);
  const przyWierzcholku = new Map();
  for (let t = 0; t < ileT; t++) {
    normalne.set(normalnaTrojkata(pozycje, ind[t * 3], ind[t * 3 + 1], ind[t * 3 + 2]), t * 3);
    for (let k = 0; k < 3; k++) {
      const w = ind[t * 3 + k];
      if (!przyWierzcholku.has(w)) przyWierzcholku.set(w, []);
      przyWierzcholku.get(w).push(t);
    }
  }

  const prog = Math.cos(KAT_OSTREJ_KRAWEDZI);
  const noweNr = new Map();
  const wyjPoz = [];
  const wyjNorm = [];
  const wyjInd = new Uint32Array(ind.length);
  for (let t = 0; t < ileT; t++) {
    const [nx, ny, nz] = normalne.subarray(t * 3, t * 3 + 3);
    const dl = Math.hypot(nx, ny, nz) || 1;
    for (let k = 0; k < 3; k++) {
      const w = ind[t * 3 + k];
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (const s of przyWierzcholku.get(w)) {
        const [mx, my, mz] = normalne.subarray(s * 3, s * 3 + 3);
        const dlS = Math.hypot(mx, my, mz) || 1;
        if ((nx * mx + ny * my + nz * mz) / (dl * dlS) >= prog) {
          sx += mx;
          sy += my;
          sz += mz;
        }
      }
      const dlSumy = Math.hypot(sx, sy, sz) || 1;
      const q = [sx, sy, sz].map((v) => Math.round((v / dlSumy) * 100) / 100);
      const klucz = `${w}|${q}`;
      let nr = noweNr.get(klucz);
      if (nr === undefined) {
        nr = wyjPoz.length / 3;
        noweNr.set(klucz, nr);
        wyjPoz.push(pozycje[w * 3] - srodek[0], pozycje[w * 3 + 1] - srodek[1], pozycje[w * 3 + 2] - srodek[2]);
        const dlQ = Math.hypot(...q) || 1;
        wyjNorm.push(q[0] / dlQ, q[1] / dlQ, q[2] / dlQ);
      }
      wyjInd[t * 3 + k] = nr;
    }
  }
  return {
    pozycje: new Float32Array(wyjPoz),
    normalne: new Float32Array(wyjNorm),
    indeksy: wyjInd,
  };
}

// Składa plik GLB: nadwozie jako jeden węzeł i każde koło jako osobny, obracalny węzeł.
function zbudujGlb(czesci) {
  const dok = new Document();
  const bufor = dok.createBuffer();
  const lakier = dok.createExtension(KHRMaterialsClearcoat);
  const materialy = {};
  const material = (nazwa) => {
    if (materialy[nazwa]) return materialy[nazwa];
    const m = MATERIALY[nazwa];
    const krycie = m.krycie ?? 1;
    const wynik = dok
      .createMaterial(nazwa)
      .setBaseColorFactor([...m.kolor, krycie])
      .setAlphaMode(krycie < 1 ? 'BLEND' : 'OPAQUE')
      .setMetallicFactor(m.metal)
      .setRoughnessFactor(m.szorstkosc);
    if (m.swieci) wynik.setEmissiveFactor(m.swieci);
    if (m.lakier) {
      wynik.setExtension(
        'KHR_materials_clearcoat',
        lakier.createClearcoat().setClearcoatFactor(m.lakier).setClearcoatRoughnessFactor(0.06),
      );
    }
    materialy[nazwa] = wynik;
    return wynik;
  };
  const prymityw = (geo, nazwaMaterialu) =>
    dok
      .createPrimitive()
      .setMaterial(material(nazwaMaterialu))
      .setIndices(dok.createAccessor().setType('SCALAR').setArray(geo.indeksy).setBuffer(bufor))
      .setAttribute('POSITION', dok.createAccessor().setType('VEC3').setArray(geo.pozycje).setBuffer(bufor))
      .setAttribute('NORMAL', dok.createAccessor().setType('VEC3').setArray(geo.normalne).setBuffer(bufor));

  const scena = dok.createScene('auto');
  const nadwozie = dok.createMesh('nadwozie');
  const kola = new Map(KOLA.map((k) => [k.nazwa, dok.createMesh(k.nazwa)]));
  for (const [nazwa, geo] of Object.entries(czesci)) {
    const [kolo, rodzaj] = nazwa.split(':');
    if (rodzaj) kola.get(kolo).addPrimitive(prymityw(geo, rodzaj));
    else nadwozie.addPrimitive(prymityw(geo, nazwa));
  }
  scena.addChild(dok.createNode('nadwozie').setMesh(nadwozie));
  for (const k of KOLA) {
    scena.addChild(
      dok
        .createNode(k.nazwa)
        .setMesh(kola.get(k.nazwa))
        .setTranslation([k.x, k.y, k.z])
        .setExtras({ promien: k.promien, skretne: k.skretne }),
    );
  }
  return dok;
}

try {
  await MeshoptSimplifier.ready;
  const stala = wczytajStl(await readFile(new URL(POLOWKA_STALA, ZRODLA)));
  const odwracana = wczytajStl(await readFile(new URL(POLOWKA_ODWRACANA, ZRODLA)));
  const stl = sklej(zlozPolowki(stala, odwracana));
  const pozycje = doUkladuGry(stl.pozycje);
  const { pozycje: gesta, czesci: surowe } = podzielNaCzesci(pozycje, stl.indeksy);
  const wszystkich = Object.values(surowe).reduce((suma, ind) => suma + ind.length, 0);

  const czesci = {};
  let razem = 0;
  for (const [nazwa, indeksy] of Object.entries(surowe)) {
    const cel = Math.floor((DOCELOWO_TROJKATOW * indeksy.length) / wszystkich) * 3;
    const kolo = KOLA.find((k) => k.nazwa === nazwa.split(':')[0]);
    czesci[nazwa] = uproscIWygladz(gesta, indeksy, cel, kolo ? [kolo.x, kolo.y, kolo.z] : undefined);
    razem += czesci[nazwa].indeksy.length / 3;
    console.log(`  ${nazwa}: ${indeksy.length / 3} → ${czesci[nazwa].indeksy.length / 3} trójkątów`);
  }

  await mkdir(new URL('.', WYJSCIE), { recursive: true });
  await new NodeIO().registerExtensions([KHRMaterialsClearcoat]).write(WYJSCIE.pathname, zbudujGlb(czesci));

  const { size } = await stat(WYJSCIE);
  const mb = (size / 1024 / 1024).toFixed(2);
  if (size >= MAX_ROZMIAR) throw new Error(`model ma ${mb} MB, a limit to 5 MB`);
  console.log(`Zapisano public/modele/roadster.glb: ${razem} trójkątów, ${mb} MB`);
} catch (blad) {
  console.error(`Błąd przygotowania auta: ${blad.message}`);
  process.exit(1);
}
