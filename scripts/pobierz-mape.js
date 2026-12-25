// Pobiera drogi z OpenStreetMap dla centrum Mstowa i zapisuje je w projekcie.
// Uruchamianie: npm run mapa
import { mkdir, writeFile } from 'node:fs/promises';
import { RYNEK } from '../src/geo.js';
import { drogiZOsm } from '../src/drogi.js';

const PROMIEN_M = 1000;
const PLIK = new URL('../public/data/drogi-centrum.json', import.meta.url);
const SERWERY = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const zapytanie = `[out:json][timeout:60];
way["highway"](around:${PROMIEN_M},${RYNEK.lat},${RYNEK.lon});
out geom;`;

async function pobierz() {
  let ostatniBlad;
  for (const serwer of SERWERY) {
    try {
      const odp = await fetch(serwer, {
        method: 'POST',
        headers: { 'User-Agent': 'car-game-map-prep/0.1' },
        body: new URLSearchParams({ data: zapytanie }),
        signal: AbortSignal.timeout(90_000),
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

try {
  const drogi = drogiZOsm(await pobierz()).map((d) => ({
    ...d,
    punkty: d.punkty.map((p) => ({ x: zaokraglij(p.x), z: zaokraglij(p.z) })),
  }));
  if (drogi.length === 0) throw new Error('OpenStreetMap nie zwrócił żadnej drogi');

  await mkdir(new URL('.', PLIK), { recursive: true });
  await writeFile(
    PLIK,
    JSON.stringify({ zrodlo: '© autorzy OpenStreetMap (ODbL)', promien: PROMIEN_M, drogi }),
  );
  console.log(`Zapisano ${drogi.length} dróg do public/data/drogi-centrum.json`);
} catch (blad) {
  console.error(`Błąd przygotowania mapy: ${blad.message}`);
  process.exit(1);
}
