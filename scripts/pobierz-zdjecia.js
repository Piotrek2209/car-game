// Pobiera zdjęcia lotnicze (ortofotomapę) z Geoportalu dla każdego kafla mapy.
// Uruchamianie: npm run zdjecia (po „npm run mapa”). Pobrane już kafle są pomijane.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { naStopnie } from '../src/geo.js';

const DANE = new URL('../public/data/', import.meta.url);
const USLUGA = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution';
const PIKSELI = 1024; // na bok kafla, czyli ok. 1 m terenu na piksel
const NARAZ = 4;

const indeks = JSON.parse(await readFile(new URL('gmina.json', DANE), 'utf8'));
await mkdir(new URL('zdjecia/', DANE), { recursive: true });

async function pobierz(klucz) {
  const plik = new URL(`zdjecia/${klucz}.jpg`, DANE);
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

const kolejka = [...indeks.kafle];
let pobrane = 0;
let bledy = 0;
await Promise.all(
  Array.from({ length: NARAZ }, async () => {
    while (kolejka.length > 0) {
      const klucz = kolejka.shift();
      try {
        if (await pobierz(klucz)) pobrane++;
      } catch (blad) {
        bledy++;
        console.warn(`Kafel ${klucz}: ${blad.message}`);
      }
    }
  }),
);
console.log(`Zdjęcia lotnicze: pobrano ${pobrane}, błędów ${bledy}, kafli razem ${indeks.kafle.length}.`);
if (bledy > 0) process.exit(1);
