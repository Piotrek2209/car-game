// Pobiera wysokości terenu z państwowego Numerycznego Modelu Terenu (GUGiK, pomiar laserowy
// z samolotu, oczko 1 m) i układa je w równą siatkę w lokalnych metrach gry.
// Pobrane bloki zostają w folderze zrodla/nmt, więc drugie uruchomienie nie pobiera ich ponownie.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { naStopnie } from '../src/geo.js';
import { naPL1992 } from '../src/pl1992.js';

const USLUGA =
  'https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF';
const WARSTWA = 'DTM_PL-KRON86-NH_TIFF';
const OCZKO = 5; // m; w takiej rozdzielczości prosimy serwer o dane
const BLOK = 2000; // m; bok jednego pobieranego kawałka
const NARAZ = 4;
const SCHOWEK = new URL('../zrodla/nmt/', import.meta.url);

// Czyta nieskompresowany GeoTIFF z jedną warstwą liczb 32-bitowych (taki oddaje serwer).
function czytajTiff(bufor) {
  const d = new DataView(bufor.buffer, bufor.byteOffset, bufor.byteLength);
  if (d.getUint16(0, true) !== 0x4949 || d.getUint16(2, true) !== 42) throw new Error('to nie jest plik TIFF');
  const ifd = d.getUint32(4, true);
  const pola = new Map();
  const ROZMIARY = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8 };
  for (let i = 0; i < d.getUint16(ifd, true); i++) {
    const p = ifd + 2 + i * 12;
    const typ = d.getUint16(p + 2, true);
    const ile = d.getUint32(p + 4, true);
    const rozmiar = ROZMIARY[typ] ?? 1;
    const gdzie = rozmiar * ile <= 4 ? p + 8 : d.getUint32(p + 8, true);
    const wartosci = [];
    for (let k = 0; k < ile; k++) {
      const o = gdzie + k * rozmiar;
      if (typ === 3) wartosci.push(d.getUint16(o, true));
      else if (typ === 4) wartosci.push(d.getUint32(o, true));
      else if (typ === 12) wartosci.push(d.getFloat64(o, true));
      else wartosci.push(d.getUint8(o));
    }
    pola.set(d.getUint16(p, true), wartosci);
  }
  const szer = pola.get(256)[0];
  const wys = pola.get(257)[0];
  if (pola.get(259)[0] !== 1 || pola.get(258)[0] !== 32) throw new Error('nieobsługiwany rodzaj pliku TIFF');
  const dane = new Float32Array(szer * wys);
  const naPasek = pola.get(278)[0];
  pola.get(273).forEach((poczatek, nr) => {
    const od = nr * naPasek * szer;
    const ile = Math.min(naPasek * szer, dane.length - od);
    for (let i = 0; i < ile; i++) dane[od + i] = d.getFloat32(poczatek + i * 4, true);
  });
  return { szer, wys, dane };
}

async function pobierzBlok(e0, n0) {
  const plik = new URL(`${e0}_${n0}.tif`, SCHOWEK);
  try {
    return czytajTiff(await readFile(plik));
  } catch {
    // nie ma jeszcze w schowku
  }
  const adres =
    `${USLUGA}?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=${WARSTWA}&FORMAT=image/tiff` +
    `&SUBSET=x(${e0},${e0 + BLOK})&SUBSET=y(${n0},${n0 + BLOK})&SCALESIZE=x(${BLOK / OCZKO}),y(${BLOK / OCZKO})`;
  let ostatniBlad;
  for (let proba = 0; proba < 5; proba++) {
    try {
      const odp = await fetch(adres, { signal: AbortSignal.timeout(120_000) });
      if (!odp.ok || !odp.headers.get('content-type')?.includes('tiff')) {
        throw new Error(`serwer wysokości odpowiedział kodem ${odp.status}`);
      }
      const bufor = Buffer.from(await odp.arrayBuffer());
      const blok = czytajTiff(bufor);
      await writeFile(plik, bufor);
      return blok;
    } catch (blad) {
      ostatniBlad = blad;
    }
  }
  throw ostatniBlad;
}

// Dziury w danych (zera) wypełnia średnią z sąsiadów, aż znikną.
function zalatajDziury(h, kolumny, wiersze) {
  for (let obieg = 0; obieg < 200; obieg++) {
    const dziury = [];
    for (let i = 0; i < h.length; i++) if (!(h[i] > 1)) dziury.push(i);
    if (dziury.length === 0) return;
    const nowe = new Map();
    for (const i of dziury) {
      const k = i % kolumny;
      const w = (i - k) / kolumny;
      let suma = 0;
      let ile = 0;
      for (const [dk, dw] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const kk = k + dk;
        const ww = w + dw;
        if (kk < 0 || ww < 0 || kk >= kolumny || ww >= wiersze) continue;
        const v = h[ww * kolumny + kk];
        if (v > 1) {
          suma += v;
          ile++;
        }
      }
      if (ile > 0) nowe.set(i, suma / ile);
    }
    if (nowe.size === 0) throw new Error('serwer wysokości nie zwrócił danych dla tego obszaru');
    for (const [i, v] of nowe) h[i] = v;
  }
}

// obszar: { minX, maxX, minZ, maxZ } w metrach od rynku; krok: odstęp siatki w metrach.
// Wysokości w wyniku są liczone względem rynku (rynek = 0).
export async function pobierzWysokosci(obszar, krok) {
  const x0 = Math.floor(obszar.minX / krok) * krok;
  const z0 = Math.floor(obszar.minZ / krok) * krok;
  const kolumny = Math.ceil((obszar.maxX - x0) / krok) + 1;
  const wiersze = Math.ceil((obszar.maxZ - z0) / krok) + 1;
  const naPanstwowe = (x, z) => {
    const { lat, lon } = naStopnie(x, z);
    return naPL1992(lat, lon);
  };

  // Prostokąt w układzie państwowym (PL-1992), który przykrywa całą mapę gry z zapasem.
  const rogi = [
    naPanstwowe(x0, z0),
    naPanstwowe(x0 + kolumny * krok, z0),
    naPanstwowe(x0, z0 + wiersze * krok),
    naPanstwowe(x0 + kolumny * krok, z0 + wiersze * krok),
  ];
  const e0 = Math.floor((Math.min(...rogi.map((r) => r.e)) - 100) / BLOK) * BLOK;
  const n0 = Math.floor((Math.min(...rogi.map((r) => r.n)) - 100) / BLOK) * BLOK;
  const blokowE = Math.ceil((Math.max(...rogi.map((r) => r.e)) + 100 - e0) / BLOK);
  const blokowN = Math.ceil((Math.max(...rogi.map((r) => r.n)) + 100 - n0) / BLOK);
  const naBlok = BLOK / OCZKO;
  const mKol = blokowE * naBlok;
  const mWie = blokowN * naBlok;
  // Mozaika: wiersz 0 to północ. Piksel (k, w) ma środek w e0 + (k + 0,5)·OCZKO.
  const mozaika = new Float32Array(mKol * mWie);

  await mkdir(SCHOWEK, { recursive: true });
  const kolejka = [];
  for (let be = 0; be < blokowE; be++) for (let bn = 0; bn < blokowN; bn++) kolejka.push([be, bn]);
  const wszystkich = kolejka.length;
  let gotowych = 0;
  await Promise.all(
    Array.from({ length: NARAZ }, async () => {
      while (kolejka.length > 0) {
        const [be, bn] = kolejka.shift();
        const blok = await pobierzBlok(e0 + be * BLOK, n0 + bn * BLOK);
        if (blok.szer !== naBlok || blok.wys !== naBlok) throw new Error('serwer wysokości zwrócił inny rozmiar');
        const wierszGory = (blokowN - 1 - bn) * naBlok;
        for (let w = 0; w < naBlok; w++) {
          mozaika.set(blok.dane.subarray(w * naBlok, (w + 1) * naBlok), (wierszGory + w) * mKol + be * naBlok);
        }
        gotowych++;
        if (gotowych % 20 === 0) console.log(`  teren: ${gotowych} z ${wszystkich} bloków`);
      }
    }),
  );
  zalatajDziury(mozaika, mKol, mWie);

  const gora = n0 + blokowN * BLOK;
  const probka = (e, n) => {
    const fk = Math.min(mKol - 1.001, Math.max(0, (e - e0) / OCZKO - 0.5));
    const fw = Math.min(mWie - 1.001, Math.max(0, (gora - n) / OCZKO - 0.5));
    const k = Math.floor(fk);
    const w = Math.floor(fw);
    const tk = fk - k;
    const tw = fw - w;
    const i = w * mKol + k;
    return (
      (mozaika[i] * (1 - tk) + mozaika[i + 1] * tk) * (1 - tw) +
      (mozaika[i + mKol] * (1 - tk) + mozaika[i + mKol + 1] * tk) * tw
    );
  };
  // Średnia z okolicy punktu: wygładza rowy i miedze mniejsze od oczka siatki gry.
  const R = krok * 0.35;
  const wysokoscW = (x, z) => {
    const { e, n } = naPanstwowe(x, z);
    return (
      probka(e, n) * 0.4 +
      (probka(e - R, n - R) + probka(e + R, n - R) + probka(e - R, n + R) + probka(e + R, n + R)) * 0.15
    );
  };

  const h = new Float64Array(kolumny * wiersze);
  for (let w = 0; w < wiersze; w++) {
    for (let k = 0; k < kolumny; k++) h[w * kolumny + k] = wysokoscW(x0 + k * krok, z0 + w * krok);
  }
  const rynekNpm = wysokoscW(0, 0);
  return {
    x0,
    z0,
    krok,
    kolumny,
    wiersze,
    rynekNpm: Math.round(rynekNpm * 10) / 10,
    wysokosci: Array.from(h, (v) => Math.round((v - rynekNpm) * 100) / 100),
  };
}
