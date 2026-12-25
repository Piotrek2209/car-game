// Dokłada do kafli mapy prawdziwe bryły budynków z pomiaru laserowego:
// „Modele 3D budynków” LOD2 GUGiK dla powiatu częstochowskiego (CC BY 4.0).
// Uruchamianie: npm run budynki (po „npm run mapa”).
// Opcjonalnie: npm run budynki -- <folder z rozpakowanymi plikami .gml>, żeby nie pobierać paczki.
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { naMetry } from '../src/geo.js';
import { kluczKafla } from '../src/kafle.js';
import { zPL1992 } from '../src/pl1992.js';

const PACZKA = 'https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD2/2404_gml.zip';
const DANE = new URL('../public/data/', import.meta.url);

async function folderZPlikami() {
  if (process.argv[2]) return process.argv[2];
  const folder = await mkdtemp(join(tmpdir(), 'budynki3d-'));
  console.log('Pobieram paczkę budynków 3D (ok. 35 MB)…');
  const odp = await fetch(PACZKA, { signal: AbortSignal.timeout(600_000) });
  if (!odp.ok) throw new Error(`serwer GUGiK odpowiedział kodem ${odp.status}`);
  const zip = join(folder, 'budynki.zip');
  await writeFile(zip, Buffer.from(await odp.arrayBuffer()));
  execFileSync('unzip', ['-q', '-o', zip, '-d', folder]);
  return folder;
}

async function plikiGml(folder) {
  const wynik = [];
  for (const wpis of await readdir(folder, { withFileTypes: true })) {
    const sciezka = join(folder, wpis.name);
    if (wpis.isDirectory()) wynik.push(...(await plikiGml(sciezka)));
    else if (wpis.name.endsWith('.gml')) wynik.push(sciezka);
  }
  return wynik;
}

// „E N H” z pliku → punkt w układzie gry { x, z, h } (h: metry nad poziomem morza).
function punkt(tekst) {
  const [e, n, h] = tekst.trim().split(/\s+/).map(Number);
  const { lat, lon } = zPL1992(e, n);
  return { ...naMetry(lat, lon), h };
}

// Zewnętrzne pierścienie wszystkich wielokątów danego rodzaju powierzchni w budynku.
function pierscienie(budynek, rodzaj) {
  const wynik = [];
  const powierzchnie = new RegExp(`<bldg:${rodzaj}Surface[\\s\\S]*?</bldg:${rodzaj}Surface>`, 'g');
  for (const [powierzchnia] of budynek.matchAll(powierzchnie)) {
    for (const [, zewnetrzny] of powierzchnia.matchAll(/<gml:exterior>([\s\S]*?)<\/gml:exterior>/g)) {
      const punkty = [...zewnetrzny.matchAll(/<gml:pos[^>]*>([^<]+)<\/gml:pos>/g)].map((m) => punkt(m[1]));
      punkty.pop(); // ostatni punkt powtarza pierwszy
      if (punkty.length >= 3) wynik.push(punkty);
    }
  }
  return wynik;
}

try {
  const indeks = JSON.parse(await readFile(new URL('gmina.json', DANE), 'utf8'));
  const rozmiar = indeks.rozmiarKafla;
  const bryly = new Map(indeks.kafle.map((klucz) => [klucz, []]));
  const cm = (v) => Math.round(v * 100);

  const pliki = await plikiGml(await folderZPlikami());
  let budynkow = 0;
  let polaci = 0;
  for (const plik of pliki) {
    const tresc = await readFile(plik, 'utf8');
    // Arkusz poza mapą gry: sprawdzamy po narożniku ramki zapisanej na początku pliku.
    const rog = tresc.match(/<gml:lowerCorner[^>]*>([^<]+)</);
    if (rog) {
      const p = punkt(rog[1]);
      const kx = Math.floor(p.x / rozmiar);
      const kz = Math.floor(p.z / rozmiar);
      let blisko = false;
      for (let dx = -1; dx <= 3 && !blisko; dx++) {
        for (let dz = -3; dz <= 1 && !blisko; dz++) blisko = bryly.has(kluczKafla(kx + dx, kz + dz));
      }
      if (!blisko) continue;
    }
    for (const budynek of tresc.split('<bldg:Building ').slice(1)) {
      const grunt = pierscienie(budynek, 'Ground')[0];
      const dachy = pierscienie(budynek, 'Roof');
      if (!grunt || dachy.length === 0) continue;
      const sx = grunt.reduce((s, p) => s + p.x, 0) / grunt.length;
      const sz = grunt.reduce((s, p) => s + p.z, 0) / grunt.length;
      const kx = Math.floor(sx / rozmiar);
      const kz = Math.floor(sz / rozmiar);
      const lista = bryly.get(kluczKafla(kx, kz));
      if (!lista) continue;
      // Wszystko w centymetrach: x, z względem rogu kafla, wysokości względem podstawy budynku.
      const poziom = Math.min(...grunt.map((p) => p.h));
      const plasko = (p) => [cm(p.x - kx * rozmiar), cm(p.z - kz * rozmiar), cm(p.h - poziom)];
      lista.push({
        t: Number(budynek.match(/<bldg:roofType>(\d+)</)?.[1] ?? 0),
        g: grunt.flatMap((p) => [cm(p.x - kx * rozmiar), cm(p.z - kz * rozmiar)]),
        d: dachy.map((r) => r.flatMap(plasko)),
        s: pierscienie(budynek, 'Wall').map((r) => r.flatMap(plasko)),
      });
      budynkow++;
      polaci += dachy.length;
    }
  }
  if (budynkow === 0) throw new Error('w plikach nie było żadnego budynku z obszaru mapy');

  let kafli = 0;
  for (const [klucz, lista] of bryly) {
    const plik = new URL(`kafle/${klucz}.json`, DANE);
    const kafel = JSON.parse(await readFile(plik, 'utf8'));
    kafel.bryly = lista;
    await writeFile(plik, JSON.stringify(kafel));
    if (lista.length > 0) kafli++;
  }
  console.log(`Zapisano ${budynkow} brył budynków (połaci dachowych: ${polaci}) w ${kafli} kaflach.`);
} catch (blad) {
  console.error(`Błąd przygotowania budynków 3D: ${blad.message}`);
  process.exit(1);
}
