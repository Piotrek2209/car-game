// Pobiera drogi, budynki, wody, lasy i granicę gminy Mstów z OpenStreetMap, wysokości terenu z GUGiK
// oraz (gdy jest pobrana) szerokości dróg i drzewa z bazy BDOT10k,
// tnie wszystko na kafle i zapisuje w projekcie. Gra czyta potem tylko te pliki.
// Uruchamianie: npm run mapa
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { naMetry } from '../src/geo.js';
import { drogiZOsm } from '../src/drogi.js';
import { przytnijDoObwodu, wObwodzie, zlozObwod } from '../src/granica.js';
import { kafleWZasiegu, kluczKafla, potnijNaKafle, ROZMIAR_KAFLA } from '../src/kafle.js';
import { krajobrazZOsm } from '../src/krajobraz.js';
import { utworzSiec } from '../src/siec.js';
import { DLA_AUT } from '../src/start.js';
import { los, odsunLamana, przytnijDoProstokata, rozsiejPunkty, srodek } from '../src/wielokaty.js';
import { dopasujDrogi, wczytajBdot } from './bdot.js';
import { granicaObrebow } from './obreby.js';
import { pobierzWysokosci } from './wysokosci.js';

const RELACJA_GMINY = 2831153; // „gmina Mstów” w OpenStreetMap
// Jeździć można tylko po tych dwóch miejscowościach; reszta gminy to krajobraz w tle.
const OBREBY_GRY = ['Mstów', 'Wancerzów'];
const OKNO_OBREBOW = { minLat: 50.8, minLon: 19.25, maxLat: 50.86, maxLon: 19.32 };
const DANE = new URL('../public/data/', import.meta.url);
const KROK_TERENU_M = 10;
// Teren sięga poza granicę gminy, żeby z drogi przy granicy nie było widać jego końca.
const ZAPAS_TERENU_M = 2000;
const TABLICA_PRZED_GRANICA_M = 10;
const ODSTEP_DRZEW_M = 16;
const ODSTEP_W_ZAGAJNIKU_M = 12;
const ODSTEP_W_RZEDZIE_M = 9;
const UDZIAL_SOSEN = 0.55; // w lesie mieszanym
const DRZEWA_RYNKU = [
  [-6.8, -7.7], [0, -6.1], [5, -1.1], [-10.5, -2], [-4.3, 1.4], [-17.3, 23.7],
  [-8.6, 28.7], [29.8, 9.4], [37.9, 11.9], [21.7, 32.4], [31.7, 33.6], [27.9, 22.5],
];
const SOSNA = 0;
const LISCIASTE = 1;
const DRZEWO_OD_DROGI_M = 4; // tyle wolnego miejsca zostaje między jezdnią a pniem
const BARIERKA_OD_JEZDNI_M = 0.35;
// Pojedyncze drzewa stoją za pasem, po którym auto może jeszcze jechać (2 m pobocza).
const DRZEWO_PRZY_DRODZE_M = 3;
const SERWERY = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

async function zapytaj(zapytanie) {
  let ostatniBlad;
  for (const serwer of SERWERY) {
    try {
      const odp = await fetch(serwer, {
        method: 'POST',
        headers: { 'User-Agent': 'car-game-map-prep/0.1' },
        body: new URLSearchParams({ data: zapytanie }),
        signal: AbortSignal.timeout(180_000),
      });
      if (!odp.ok) throw new Error(`serwer odpowiedział kodem ${odp.status}`);
      return await odp.json();
    } catch (blad) {
      ostatniBlad = blad;
      console.warn(`Nie udało się pobrać z ${new URL(serwer).host}: ${blad.message}`);
    }
  }
  throw ostatniBlad;
}

const zaokraglij = (v) => Math.round(v * 100) / 100;
const zaokraglijPunkt = (p) => ({ x: zaokraglij(p.x), z: zaokraglij(p.z) });

async function pobierzObwod() {
  const odp = await zapytaj(`[out:json][timeout:120];rel(${RELACJA_GMINY});out geom;`);
  const relacja = odp.elements?.find((el) => el.type === 'relation');
  if (!relacja) throw new Error('OpenStreetMap nie zwrócił granicy gminy');
  const kawalki = relacja.members
    .filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry)
    .map((m) => m.geometry.map((p) => naMetry(p.lat, p.lon)));
  const obwod = zlozObwod(kawalki);
  if (obwod.length < 4) throw new Error('nie udało się złożyć granicy gminy');
  return obwod;
}

async function pobierzDrogi() {
  const odp = await zapytaj(
    `[out:json][timeout:170];rel(${RELACJA_GMINY});map_to_area->.gmina;` +
      `way["highway"](area.gmina);out geom;`,
  );
  return drogiZOsm(odp);
}

async function pobierzKrajobraz() {
  const odp = await zapytaj(
    `[out:json][timeout:170];rel(${RELACJA_GMINY});map_to_area->.gmina;(` +
      `wr["building"](area.gmina);wr["natural"="water"](area.gmina);` +
      `way["waterway"~"^(river|canal|stream)$"](area.gmina);` +
      `wr["landuse"="forest"](area.gmina);wr["natural"="wood"](area.gmina););out geom;`,
  );
  return krajobrazZOsm(odp);
}

// Punkty jako płaska lista [x, z, x, z, …] z dokładnością do 10 cm: tak pliki są mniejsze.
const plasko = (punkty) => punkty.flatMap((p) => [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10]);

const kafelDla = (kafle, x, z) =>
  kafle.get(kluczKafla(Math.floor(x / ROZMIAR_KAFLA), Math.floor(z / ROZMIAR_KAFLA)));

function ramka(punkty) {
  const xs = punkty.map((p) => p.x);
  const zs = punkty.map((p) => p.z);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

// Rozkłada budynki, wody, cieki, drzewa i barierki mostów po kaflach. Zwraca liczby do raportu.
function dodajKrajobraz(kafle, krajobraz, drogi, bdot) {
  for (const b of krajobraz.budynki) {
    const s = srodek(b.punkty);
    kafelDla(kafle, s.x, s.z)?.budynki.push({ h: b.wysokosc, p: plasko(b.punkty) });
  }

  const ramkiWod = krajobraz.wody.map((w) => ramka(w.punkty));
  krajobraz.wody.forEach((woda, nr) => {
    const r = ramkiWod[nr];
    for (let kx = Math.floor(r.minX / ROZMIAR_KAFLA); kx * ROZMIAR_KAFLA <= r.maxX; kx++) {
      for (let kz = Math.floor(r.minZ / ROZMIAR_KAFLA); kz * ROZMIAR_KAFLA <= r.maxZ; kz++) {
        const kafel = kafle.get(kluczKafla(kx, kz));
        if (!kafel) continue;
        const czesc = przytnijDoProstokata(woda.punkty, {
          minX: kx * ROZMIAR_KAFLA,
          maxX: (kx + 1) * ROZMIAR_KAFLA,
          minZ: kz * ROZMIAR_KAFLA,
          maxZ: (kz + 1) * ROZMIAR_KAFLA,
        });
        if (czesc.length >= 3) kafel.wody.push(plasko(czesc));
      }
    }
  });

  for (const ciek of krajobraz.cieki) {
    for (const [klucz, kawalki] of potnijNaKafle(ciek.punkty)) {
      for (const punkty of kawalki) kafle.get(klucz)?.cieki.push({ s: ciek.szerokosc, p: plasko(punkty) });
    }
  }

  // Drzewa: rozsiane po lasach, ale nie na drogach i nie w wodzie. Każde drzewo to trójka
  // liczb [x, z, gatunek]. Z BDOT10k znamy rodzaj lasu, rzędy drzew i pojedyncze drzewa;
  // bez tej bazy zostają lasy z OpenStreetMap z losowym gatunkiem.
  const siec = utworzSiec(drogi);
  const wWodzie = (x, z) =>
    krajobraz.wody.some((w, nr) => {
      const r = ramkiWod[nr];
      return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ && wObwodzie(w.punkty, x, z);
    });
  const zajete = new Set();
  let drzewa = 0;
  const posadz = (x, z, gatunek, odDrogi) => {
    const kafel = kafelDla(kafle, x, z);
    if (!kafel || siec.odlegloscDoKrawedzi(x, z) > -odDrogi || wWodzie(x, z)) return;
    kafel.drzewa.push(Math.round(x * 10) / 10, Math.round(z * 10) / 10, gatunek);
    drzewa++;
  };
  const gatunekWedlug = (kategoria, x, z) => {
    if (kategoria === 'iglasty') return SOSNA;
    if (kategoria === 'liściasty') return LISCIASTE;
    return los(Math.round(x), Math.round(z), 5) < UDZIAL_SOSEN ? SOSNA : LISCIASTE;
  };
  for (const las of bdot?.lasy ?? krajobraz.lasy) {
    const odstep = las.rodzaj && las.rodzaj !== 'las' ? ODSTEP_W_ZAGAJNIKU_M : ODSTEP_DRZEW_M;
    for (const p of rozsiejPunkty(las.punkty, las.dziury, odstep)) {
      const oczko = `${odstep}:${p.i},${p.j}`;
      if (zajete.has(oczko)) continue;
      zajete.add(oczko);
      posadz(p.x, p.z, gatunekWedlug(las.kategoria, p.x, p.z), DRZEWO_OD_DROGI_M);
    }
  }
  // Drzewa na płycie rynku: położenia odczytane ze zdjęcia lotniczego.
  for (const [x, z] of DRZEWA_RYNKU) posadz(x, z, LISCIASTE, 1);
  // Skały i głazy zaznaczone w BDOT10k (wapienne ostańce Jury).
  for (const p of bdot?.skaly ?? []) {
    if (siec.odlegloscDoKrawedzi(p.x, p.z) > -3) continue;
    kafelDla(kafle, p.x, p.z)?.skaly.push(Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10);
  }
  if (bdot) {
    // Drzewa przy drogach, na miedzach i w ogrodach to prawie zawsze liściaste.
    for (const p of bdot.drzewa) posadz(p.x, p.z, LISCIASTE, DRZEWO_PRZY_DRODZE_M);
    for (const [nr, p] of bdot.kepy.entries()) {
      for (let k = 0; k < 6; k++) {
        const kat = los(nr, k, 41) * Math.PI * 2;
        const r = 3 + los(nr, k, 42) * 11;
        const x = p.x + Math.cos(kat) * r;
        const z = p.z + Math.sin(kat) * r;
        if (wObwodzie(krajobraz.obwod, x, z)) posadz(x, z, gatunekWedlug(null, x, z), DRZEWO_PRZY_DRODZE_M);
      }
    }
    for (const rzad of bdot.rzedy) {
      let doNastepnego = 0;
      for (let i = 0; i < rzad.length - 1; i++) {
        const a = rzad[i];
        const b = rzad[i + 1];
        const dl = Math.hypot(b.x - a.x, b.z - a.z);
        for (let t = doNastepnego; t <= dl; t += ODSTEP_W_RZEDZIE_M) {
          const x = a.x + ((b.x - a.x) * t) / dl;
          const z = a.z + ((b.z - a.z) * t) / dl;
          if (wObwodzie(krajobraz.obwod, x, z)) posadz(x, z, LISCIASTE, DRZEWO_PRZY_DRODZE_M);
          doNastepnego = t + ODSTEP_W_RZEDZIE_M - dl;
        }
      }
    }
  }

  // Barierki po obu stronach każdego mostu.
  let mosty = 0;
  for (const droga of drogi) {
    if (!droga.most) continue;
    mosty++;
    for (const strona of [-1, 1]) {
      const linia = odsunLamana(droga.punkty, strona * (droga.szerokosc / 2 + BARIERKA_OD_JEZDNI_M));
      for (const [klucz, kawalki] of potnijNaKafle(linia)) {
        for (const punkty of kawalki) kafle.get(klucz)?.barierki.push(plasko(punkty));
      }
    }
  }
  return { drzewa, mosty };
}

// Kafle, które gra ma znać: wszystko w gminie i pas dookoła niej.
function wyznaczKafle(obwod) {
  const kafle = new Map();
  const dodaj = (kx, kz) =>
    kafle.set(kluczKafla(kx, kz), {
      kx,
      kz,
      drogi: [],
      tablice: [],
      budynki: [],
      wody: [],
      cieki: [],
      drzewa: [],
      skaly: [],
      barierki: [],
    });
  const xs = obwod.map((p) => p.x);
  const zs = obwod.map((p) => p.z);
  const pol = ROZMIAR_KAFLA / 2;
  for (let kx = Math.floor(Math.min(...xs) / ROZMIAR_KAFLA); kx * ROZMIAR_KAFLA < Math.max(...xs); kx++) {
    for (let kz = Math.floor(Math.min(...zs) / ROZMIAR_KAFLA); kz * ROZMIAR_KAFLA < Math.max(...zs); kz++) {
      if (wObwodzie(obwod, kx * ROZMIAR_KAFLA + pol, kz * ROZMIAR_KAFLA + pol)) dodaj(kx, kz);
    }
  }
  for (let i = 0; i < obwod.length; i++) {
    const a = obwod[i];
    const b = obwod[(i + 1) % obwod.length];
    const kroki = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 200));
    for (let k = 0; k < kroki; k++) {
      const x = a.x + ((b.x - a.x) * k) / kroki;
      const z = a.z + ((b.z - a.z) * k) / kroki;
      for (const { kx, kz } of kafleWZasiegu(x, z, ZAPAS_TERENU_M)) {
        if (!kafle.has(kluczKafla(kx, kz))) dodaj(kx, kz);
      }
    }
  }
  return kafle;
}

// Wyrównuje teren pod drogami. Prawdziwa droga leży na równej ławie wyciętej w stoku
// albo usypanej na nasypie, a siatka co 10 m sama tego nie odda. Mosty dostają równą linię
// od brzegu do brzegu, bo pomiar terenu pokazuje pod nimi dno doliny.
function wyrownajPodDrogami(teren, drogi) {
  const { x0, z0, krok, kolumny, wiersze } = teren;
  const surowe = Float64Array.from(teren.wysokosci);
  const wys = (x, z) => {
    const fk = Math.min(kolumny - 1.001, Math.max(0, (x - x0) / krok));
    const fw = Math.min(wiersze - 1.001, Math.max(0, (z - z0) / krok));
    const k = Math.floor(fk);
    const w = Math.floor(fw);
    const i = w * kolumny + k;
    const tk = fk - k;
    const tw = fw - w;
    return (
      (surowe[i] * (1 - tk) + surowe[i + 1] * tk) * (1 - tw) +
      (surowe[i + kolumny] * (1 - tk) + surowe[i + kolumny + 1] * tk) * tw
    );
  };
  const waga = new Float32Array(surowe.length);
  const cel = new Float32Array(surowe.length);
  for (const droga of drogi) {
    // Ścieżki i drogi polne dostają węższą ławę niż drogi dla aut.
    const dlaAut = DLA_AUT.has(droga.rodzaj);
    const pelna = droga.szerokosc / 2 + (droga.most ? 5 : dlaAut ? 2 : 1); // tu teren jest równy z drogą
    const zasieg = pelna + (dlaAut ? 12 : 8); // dalej teren zostaje bez zmian
    const pts = droga.punkty;
    let dlugosc = 0;
    for (let i = 0; i < pts.length - 1; i++) dlugosc += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    if (dlugosc === 0) continue;
    const hPoczatku = wys(pts[0].x, pts[0].z);
    const hKonca = wys(pts.at(-1).x, pts.at(-1).z);
    let przebyte = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dl = Math.hypot(b.x - a.x, b.z - a.z);
      const kroki = Math.max(1, Math.ceil(dl / 2.5));
      for (let n = 0; n <= kroki; n++) {
        const t = n / kroki;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const h = droga.most
          ? hPoczatku + ((hKonca - hPoczatku) * (przebyte + dl * t)) / dlugosc
          : wys(x, z);
        const k1 = Math.max(0, Math.ceil((x - zasieg - x0) / krok));
        const k2 = Math.min(kolumny - 1, Math.floor((x + zasieg - x0) / krok));
        const w1 = Math.max(0, Math.ceil((z - zasieg - z0) / krok));
        const w2 = Math.min(wiersze - 1, Math.floor((z + zasieg - z0) / krok));
        for (let w = w1; w <= w2; w++) {
          for (let k = k1; k <= k2; k++) {
            const d = Math.hypot(x0 + k * krok - x, z0 + w * krok - z);
            if (d >= zasieg) continue;
            const u = Math.max(0, (d - pelna) / (zasieg - pelna));
            const sila = 1 - u * u * (3 - 2 * u);
            const nr = w * kolumny + k;
            if (sila > waga[nr]) {
              waga[nr] = sila;
              cel[nr] = h;
            }
          }
        }
      }
      przebyte += dl;
    }
  }
  for (let i = 0; i < surowe.length; i++) {
    if (waga[i] > 0) teren.wysokosci[i] = Math.round((surowe[i] * (1 - waga[i]) + cel[i] * waga[i]) * 100) / 100;
  }
}

// Bryły budynków dopisuje osobny skrypt („npm run budynki”); przenosimy je ze starych plików,
// żeby ponowne przygotowanie mapy ich nie kasowało.
async function wczytajStareBryly(klucze) {
  const bryly = new Map();
  for (const klucz of klucze) {
    try {
      const stary = JSON.parse(await readFile(new URL(`kafle/${klucz}.json`, DANE), 'utf8'));
      if (stary.bryly) bryly.set(klucz, stary.bryly);
    } catch {
      // kafla jeszcze nie było
    }
  }
  return bryly;
}

// Wycina z siatki całej mapy teren jednego kafla, z marginesem jednego oczka z każdej strony.
function terenKafla(calosc, kx, kz) {
  const oczek = ROZMIAR_KAFLA / KROK_TERENU_M;
  const bok = oczek + 3;
  const kol0 = Math.round((kx * ROZMIAR_KAFLA - KROK_TERENU_M - calosc.x0) / KROK_TERENU_M);
  const wiersz0 = Math.round((kz * ROZMIAR_KAFLA - KROK_TERENU_M - calosc.z0) / KROK_TERENU_M);
  const wysokosci = [];
  for (let w = 0; w < bok; w++) {
    for (let k = 0; k < bok; k++) {
      wysokosci.push(calosc.wysokosci[(wiersz0 + w) * calosc.kolumny + kol0 + k]);
    }
  }
  return {
    x0: kx * ROZMIAR_KAFLA - KROK_TERENU_M,
    z0: kz * ROZMIAR_KAFLA - KROK_TERENU_M,
    krok: KROK_TERENU_M,
    kolumny: bok,
    wiersze: bok,
    wysokosci,
  };
}

try {
  console.log('Pobieram granicę gminy…');
  const obwod = await pobierzObwod();
  console.log('Pobieram granice Mstowa i Wancerzowa…');
  const obszar = await granicaObrebow(OBREBY_GRY, OKNO_OBREBOW);
  console.log('Pobieram drogi…');
  const drogiOsm = await pobierzDrogi();
  if (drogiOsm.length === 0) throw new Error('OpenStreetMap nie zwrócił żadnej drogi');

  console.log('Pobieram budynki, wody i lasy…');
  const krajobraz = await pobierzKrajobraz();

  // Lasy z bazy sięgają poza gminę; zostawiamy te, które zaczynają się w granicach.
  const bdot = wczytajBdot(obwod);
  let zmierzoneDrogi = 0;
  if (bdot) {
    console.log('Dopasowuję szerokości dróg z BDOT10k…');
    zmierzoneDrogi = dopasujDrogi(drogiOsm, bdot.drogi, (droga) => DLA_AUT.has(droga.rodzaj));
    bdot.lasy = bdot.lasy.filter((las) => las.punkty.some((p) => wObwodzie(obwod, p.x, p.z)));
  } else {
    console.log('Brak bazy BDOT10k (pobiera ją „npm run bdot”): szerokości dróg będą szacowane.');
  }
  krajobraz.obwod = obwod;

  const kafle = wyznaczKafle(obszar);
  const przycieteDrogi = [];
  let liczbaDrog = 0;
  let liczbaTablic = 0;
  for (const droga of drogiOsm) {
    const { czesci, wyjazdy } = przytnijDoObwodu(droga.punkty, obszar);
    if (czesci.length > 0) liczbaDrog++;
    for (const czesc of czesci) {
      przycieteDrogi.push({ ...droga, punkty: czesc });
      for (const [klucz, kawalki] of potnijNaKafle(czesc)) {
        for (const punkty of kawalki) {
          kafle.get(klucz)?.drogi.push({
            nazwa: droga.nazwa,
            rodzaj: droga.rodzaj,
            szerokosc: droga.szerokosc,
            nawierzchnia: droga.nawierzchnia,
            most: droga.most || undefined,
            punkty: punkty.map(zaokraglijPunkt),
          });
        }
      }
    }
    if (!DLA_AUT.has(droga.rodzaj)) continue;
    for (const w of wyjazdy) {
      // Tablica stoi kawałek przed granicą, po prawej stronie drogi.
      const obok = droga.szerokosc / 2 + 1.5;
      const x = w.x - Math.sin(w.kierunek) * TABLICA_PRZED_GRANICA_M + Math.cos(w.kierunek) * obok;
      const z = w.z + Math.cos(w.kierunek) * TABLICA_PRZED_GRANICA_M + Math.sin(w.kierunek) * obok;
      const kafel = kafle.get(kluczKafla(Math.floor(x / ROZMIAR_KAFLA), Math.floor(z / ROZMIAR_KAFLA)));
      if (!kafel) continue;
      kafel.tablice.push({ x: zaokraglij(x), z: zaokraglij(z), kierunek: zaokraglij(w.kierunek) });
      liczbaTablic++;
    }
  }

  const { drzewa, mosty } = dodajKrajobraz(kafle, krajobraz, przycieteDrogi, bdot);

  console.log('Pobieram wysokości terenu…');
  const wszystkie = [...kafle.values()];
  const teren = await pobierzWysokosci(
    {
      minX: Math.min(...wszystkie.map((k) => k.kx)) * ROZMIAR_KAFLA - KROK_TERENU_M,
      maxX: (Math.max(...wszystkie.map((k) => k.kx)) + 1) * ROZMIAR_KAFLA + KROK_TERENU_M,
      minZ: Math.min(...wszystkie.map((k) => k.kz)) * ROZMIAR_KAFLA - KROK_TERENU_M,
      maxZ: (Math.max(...wszystkie.map((k) => k.kz)) + 1) * ROZMIAR_KAFLA + KROK_TERENU_M,
    },
    KROK_TERENU_M,
  );
  wyrownajPodDrogami(teren, przycieteDrogi);
  const stareBryly = await wczytajStareBryly(kafle.keys());

  await rm(new URL('kafle/', DANE), { recursive: true, force: true });
  await rm(new URL('drogi-centrum.json', DANE), { force: true });
  await rm(new URL('teren-centrum.json', DANE), { force: true });
  await mkdir(new URL('kafle/', DANE), { recursive: true });

  let najnizej = Infinity;
  let najwyzej = -Infinity;
  for (const kafel of wszystkie) {
    kafel.teren = terenKafla(teren, kafel.kx, kafel.kz);
    const bryly = stareBryly.get(kluczKafla(kafel.kx, kafel.kz));
    if (bryly) kafel.bryly = bryly;
    for (const h of kafel.teren.wysokosci) {
      najnizej = Math.min(najnizej, h);
      najwyzej = Math.max(najwyzej, h);
    }
    await writeFile(
      new URL(`kafle/${kluczKafla(kafel.kx, kafel.kz)}.json`, DANE),
      JSON.stringify(kafel),
    );
  }
  await writeFile(
    new URL('gmina.json', DANE),
    JSON.stringify({
      zrodla: ['© autorzy OpenStreetMap (ODbL)', 'BDOT10k, GUGiK (geoportal.gov.pl)', 'Numeryczny Model Terenu, GUGiK (geoportal.gov.pl)'],
      rozmiarKafla: ROZMIAR_KAFLA,
      rynekNpm: teren.rynekNpm,
      najnizej,
      najwyzej,
      kafle: [...kafle.keys()],
      granica: obszar.map((p) => ({ x: Math.round(p.x), z: Math.round(p.z) })),
    }),
  );
  console.log(
    `Zapisano ${liczbaDrog} dróg w ${kafle.size} kaflach (public/data/kafle), ` +
      `dróg ze zmierzoną szerokością: ${zmierzoneDrogi}, ` +
      `tablic na granicy: ${liczbaTablic}, ` +
      `budynków: ${krajobraz.budynki.length}, wód: ${krajobraz.wody.length + krajobraz.cieki.length}, ` +
      `lasów: ${krajobraz.lasy.length} (drzew: ${drzewa}), mostów z barierkami: ${mosty}, ` +
      `teren od ${najnizej} do ${najwyzej} m względem rynku (${teren.rynekNpm} m n.p.m.)`,
  );
} catch (blad) {
  console.error(`Błąd przygotowania mapy: ${blad.message}`);
  process.exit(1);
}
