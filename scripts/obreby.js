// Pobiera z Państwowego Rejestru Granic (GUGiK) urzędowe granice obrębów ewidencyjnych
// i skleja je w jeden obszar gry. Odpowiedź serwera zostaje w zrodla/prg, więc kolejne
// uruchomienia nie pobierają jej ponownie.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { naMetry } from '../src/geo.js';
import { zlozObwod } from '../src/granica.js';

const USLUGA = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/PRG/WFS/AdministrativeBoundaries';
const SCHOWEK = new URL('../zrodla/prg/', import.meta.url);

// okno: { minLat, minLon, maxLat, maxLon } obejmujące szukane obręby.
// Zwraca Map: nazwa obrębu → pierścień punktów { lat, lon }.
async function pobierzObreby(okno) {
  const plik = new URL('obreby.gml', SCHOWEK);
  let gml;
  try {
    gml = await readFile(plik, 'utf8');
  } catch {
    const adres =
      `${USLUGA}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:A06_Granice_obrebow_ewidencyjnych` +
      `&SRSNAME=EPSG:4326&COUNT=200&BBOX=${okno.minLat},${okno.minLon},${okno.maxLat},${okno.maxLon},urn:ogc:def:crs:EPSG::4326`;
    const odp = await fetch(adres, { signal: AbortSignal.timeout(120_000) });
    if (!odp.ok) throw new Error(`rejestr granic odpowiedział kodem ${odp.status}`);
    gml = await odp.text();
    await mkdir(SCHOWEK, { recursive: true });
    await writeFile(plik, gml);
  }
  const obreby = new Map();
  for (const obiekt of gml.split('<wfs:member>').slice(1)) {
    const nazwa = obiekt.match(/<ms:JPT_NAZWA_>([^<]*)/)?.[1];
    const liczby = obiekt.match(/<gml:posList[^>]*>([^<]*)/)?.[1]?.trim().split(/\s+/).map(Number);
    if (!nazwa || !liczby) continue;
    const pierscien = [];
    for (let i = 0; i < liczby.length - 1; i += 2) pierscien.push({ lat: liczby[i], lon: liczby[i + 1] });
    obreby.set(nazwa, pierscien);
  }
  return obreby;
}

// Granica obszaru złożonego z sąsiadujących obrębów o podanych nazwach, w metrach gry.
// Wspólne odcinki granic (te same punkty w obu obrębach) znikają, zostaje obwód zewnętrzny.
export async function granicaObrebow(nazwy, okno) {
  const obreby = await pobierzObreby(okno);
  const klucz = (p) => `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;
  const odcinki = new Map();
  for (const nazwa of nazwy) {
    const pierscien = obreby.get(nazwa);
    if (!pierscien) throw new Error(`w rejestrze granic nie ma obrębu „${nazwa}”`);
    for (let i = 0; i < pierscien.length - 1; i++) {
      const [a, b] = [pierscien[i], pierscien[i + 1]];
      const [ka, kb] = [klucz(a), klucz(b)];
      if (ka === kb) continue;
      const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (odcinki.has(id)) odcinki.delete(id);
      else odcinki.set(id, [a, b]);
    }
  }
  const obwod = zlozObwod([...odcinki.values()].map((o) => o.map((p) => naMetry(p.lat, p.lon))));
  if (obwod.length < 4) throw new Error('nie udało się złożyć granicy obszaru gry');
  return obwod;
}
