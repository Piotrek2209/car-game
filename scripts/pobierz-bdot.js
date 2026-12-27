// Pobiera bazę BDOT10k powiatu częstochowskiego (GUGiK, ok. 95 MB) i rozpakowuje potrzebne warstwy
// do folderu zrodla/bdot. Uruchamianie: npm run bdot, potem npm run mapa.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FOLDER_BDOT, WARSTWY_BDOT } from './bdot.js';

const ADRES = 'https://opendata.geoportal.gov.pl/bdot10k/schemat2021/GPKG/24/2404_GPKG.zip';
const ARCHIWUM = fileURLToPath(new URL('../2404_GPKG.zip', FOLDER_BDOT));

await mkdir(FOLDER_BDOT, { recursive: true });
if (!existsSync(ARCHIWUM)) {
  console.log('Pobieram BDOT10k (ok. 95 MB)…');
  const odp = await fetch(ADRES);
  if (!odp.ok) throw new Error(`Geoportal odpowiedział kodem ${odp.status}`);
  await writeFile(ARCHIWUM, Buffer.from(await odp.arrayBuffer()));
}
execFileSync('unzip', ['-o', '-q', '-j', ARCHIWUM, ...WARSTWY_BDOT.map((w) => `*OT_${w}*`), '-d', fileURLToPath(FOLDER_BDOT)]);
console.log(`Gotowe: warstwy ${WARSTWY_BDOT.join(', ')} są w zrodla/bdot/gpkg. Teraz uruchom „npm run mapa”.`);
