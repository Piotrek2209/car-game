// Pobiera drogi, budynki, wody, lasy i granicę gminy Mstów z OpenStreetMap oraz wysokości terenu,
// tnie wszystko na kafle i zapisuje w projekcie. Gra czyta potem tylko te pliki.
// Uruchamianie: npm run mapa
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { naMetry } from '../src/geo.js';
import { drogiZOsm } from '../src/drogi.js';
import { przytnijDoObwodu, wObwodzie, zlozObwod } from '../src/granica.js';
import { kafleWZasiegu, kluczKafla, potnijNaKafle, ROZMIAR_KAFLA } from '../src/kafle.js';
import { krajobrazZOsm } from '../src/krajobraz.js';
import { utworzSiec } from '../src/siec.js';
import { DLA_AUT } from '../src/start.js';
import { odsunLamana, przytnijDoProstokata, rozsiejPunkty, srodek } from '../src/wielokaty.js';
import { pobierzWysokosci } from './wysokosci.js';

const RELACJA_GMINY = 2831153; // „gmina Mstów” w OpenStreetMap
const DANE = new URL('../public/data/', import.meta.url);
const KROK_TERENU_M = 25;
// Teren sięga poza granicę gminy, żeby z drogi przy granicy nie było widać jego końca.
const ZAPAS_TERENU_M = 2000;
const TABLICA_PRZED_GRANICA_M = 10;
const ODSTEP_DRZEW_M = 16;
const DRZEWO_OD_DROGI_M = 4; // tyle wolnego miejsca zostaje między jezdnią a pniem
const BARIERKA_OD_JEZDNI_M = 0.35;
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
function dodajKrajobraz(kafle, krajobraz, drogi) {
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

  // Drzewa: rozsiane po lasach, ale nie na drogach i nie w wodzie.
  const siec = utworzSiec(drogi);
  const wWodzie = (x, z) =>
    krajobraz.wody.some((w, nr) => {
      const r = ramkiWod[nr];
      return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ && wObwodzie(w.punkty, x, z);
    });
  const zajete = new Set();
  let drzewa = 0;
  for (const las of krajobraz.lasy) {
    for (const p of rozsiejPunkty(las.punkty, las.dziury, ODSTEP_DRZEW_M)) {
      const oczko = `${p.i},${p.j}`;
      if (zajete.has(oczko)) continue;
      zajete.add(oczko);
      const kafel = kafelDla(kafle, p.x, p.z);
      if (!kafel || siec.odlegloscDoKrawedzi(p.x, p.z) > -DRZEWO_OD_DROGI_M || wWodzie(p.x, p.z)) continue;
      kafel.drzewa.push(Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10);
      drzewa++;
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
  console.log('Pobieram drogi…');
  const drogiOsm = await pobierzDrogi();
  if (drogiOsm.length === 0) throw new Error('OpenStreetMap nie zwrócił żadnej drogi');

  console.log('Pobieram budynki, wody i lasy…');
  const krajobraz = await pobierzKrajobraz();

  const kafle = wyznaczKafle(obwod);
  const przycieteDrogi = [];
  let liczbaDrog = 0;
  let liczbaTablic = 0;
  for (const droga of drogiOsm) {
    const { czesci, wyjazdy } = przytnijDoObwodu(droga.punkty, obwod);
    if (czesci.length > 0) liczbaDrog++;
    for (const czesc of czesci) {
      przycieteDrogi.push({ ...droga, punkty: czesc });
      for (const [klucz, kawalki] of potnijNaKafle(czesc)) {
        for (const punkty of kawalki) {
          kafle.get(klucz)?.drogi.push({
            nazwa: droga.nazwa,
            rodzaj: droga.rodzaj,
            szerokosc: droga.szerokosc,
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

  const { drzewa, mosty } = dodajKrajobraz(kafle, krajobraz, przycieteDrogi);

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

  await rm(new URL('kafle/', DANE), { recursive: true, force: true });
  await rm(new URL('drogi-centrum.json', DANE), { force: true });
  await rm(new URL('teren-centrum.json', DANE), { force: true });
  await mkdir(new URL('kafle/', DANE), { recursive: true });

  let najnizej = Infinity;
  let najwyzej = -Infinity;
  for (const kafel of wszystkie) {
    kafel.teren = terenKafla(teren, kafel.kx, kafel.kz);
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
      zrodla: ['© autorzy OpenStreetMap (ODbL)', 'Mapzen Terrain Tiles (m.in. SRTM, EU-DEM)'],
      rozmiarKafla: ROZMIAR_KAFLA,
      rynekNpm: teren.rynekNpm,
      najnizej,
      najwyzej,
      kafle: [...kafle.keys()],
      granica: obwod.map((p) => ({ x: Math.round(p.x), z: Math.round(p.z) })),
    }),
  );
  console.log(
    `Zapisano ${liczbaDrog} dróg w ${kafle.size} kaflach (public/data/kafle), ` +
      `tablic na granicy: ${liczbaTablic}, ` +
      `budynków: ${krajobraz.budynki.length}, wód: ${krajobraz.wody.length + krajobraz.cieki.length}, ` +
      `lasów: ${krajobraz.lasy.length} (drzew: ${drzewa}), mostów z barierkami: ${mosty}, ` +
      `teren od ${najnizej} do ${najwyzej} m względem rynku (${teren.rynekNpm} m n.p.m.)`,
  );
} catch (blad) {
  console.error(`Błąd przygotowania mapy: ${blad.message}`);
  process.exit(1);
}
