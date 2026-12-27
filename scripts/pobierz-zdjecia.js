// Pobiera zdjęcia lotnicze (ortofotomapę) z Geoportalu dla każdego kafla mapy.
// Każdy kafel w dwóch wersjach: ostrej (pół metra terenu na piksel) do wysokiej jakości
// i mniejszej do niskiej. Uruchamianie: npm run zdjecia (po „npm run mapa”).
// Pobrane już kafle są pomijane.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { naStopnie } from '../src/geo.js';

const DANE = new URL('../public/data/', import.meta.url);
const USLUGA = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution';
// folder → liczba pikseli na bok kafla
const WERSJE = { 'zdjecia-hd': 2048, zdjecia: 1024 };
const NARAZ = 4;
const KAFLE_RYNKU = new Set(['0_0', '-1_0', '0_-1', '-1_-1']);

const indeks = JSON.parse(await readFile(new URL('gmina.json', DANE), 'utf8'));
for (const folder of Object.keys(WERSJE)) await mkdir(new URL(`${folder}/`, DANE), { recursive: true });

async function pobierz(klucz, folder) {
  // Cztery kafle stykające się w rynku dostają w ostrej wersji pełną rozdzielczość zdjęcia
  // (25 cm na piksel), żeby było widać wzór bruku na płycie rynku.
  const PIKSELI = folder === 'zdjecia-hd' && KAFLE_RYNKU.has(klucz) ? 4096 : WERSJE[folder];
  const plik = new URL(`${folder}/${klucz}.jpg`, DANE);
  try {
    await access(plik);
    return false;
  } catch {
    // nie ma jeszcze pliku, pobieramy
  }
  const [kx, kz] = klucz.split('_').map(Number);
  const s = indeks.rozmiarKafla;
  const dol = naStopnie(kx * s, (kz + 1) * s); // południowo-zachodni róg
  const gora = naStopnie((kx + 1) * s, kz * s); // północno-wschodni róg
  const adres =
    `${USLUGA}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Raster&STYLES=&CRS=EPSG:4326` +
    `&BBOX=${dol.lat},${dol.lon},${gora.lat},${gora.lon}&WIDTH=${PIKSELI}&HEIGHT=${PIKSELI}&FORMAT=image/jpeg`;
  let ostatniBlad;
  for (let proba = 0; proba < 4; proba++) {
    try {
      const odp = await fetch(adres, { signal: AbortSignal.timeout(60_000) });
      if (!odp.ok || !odp.headers.get('content-type')?.includes('jpeg')) {
        throw new Error(`Geoportal odpowiedział kodem ${odp.status}`);
      }
      await writeFile(plik, Buffer.from(await odp.arrayBuffer()));
      return true;
    } catch (blad) {
      ostatniBlad = blad;
    }
  }
  throw ostatniBlad;
}

const kolejka = Object.keys(WERSJE).flatMap((folder) => indeks.kafle.map((klucz) => [klucz, folder]));
let pobrane = 0;
let bledy = 0;
await Promise.all(
  Array.from({ length: NARAZ }, async () => {
    while (kolejka.length > 0) {
      const [klucz, folder] = kolejka.shift();
      try {
        if (await pobierz(klucz, folder)) pobrane++;
      } catch (blad) {
        bledy++;
        console.warn(`Kafel ${klucz}: ${blad.message}`);
      }
    }
  }),
);
console.log(`Zdjęcia lotnicze: pobrano ${pobrane}, błędów ${bledy}, kafli razem ${indeks.kafle.length}.`);
if (bledy > 0) process.exit(1);
