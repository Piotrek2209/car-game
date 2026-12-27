// Czyta państwową Bazę Danych Obiektów Topograficznych (BDOT10k, GUGiK) pobraną przez „npm run bdot”:
// zmierzone szerokości i nawierzchnie dróg, lasy z podziałem na iglaste i liściaste,
// pojedyncze drzewa i rzędy drzew. Gdy plików nie ma, zwraca null i mapa powstaje bez nich.
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { naMetry } from '../src/geo.js';
import { wObwodzie } from '../src/granica.js';
import { zPL1992 } from '../src/pl1992.js';

export const FOLDER_BDOT = new URL('../zrodla/bdot/gpkg/', import.meta.url);
export const WARSTWY_BDOT = ['SKJZ_L', 'OIPR_P', 'OIPR_L', 'PTLZ_A'];
const plikWarstwy = (warstwa) =>
  fileURLToPath(new URL(`PL.PZGiK.238.BDOT10k.2404__OT_${warstwa}.gpkg`, FOLDER_BDOT));

const NAWIERZCHNIE = {
  'masa bitumiczna': 'asfalt',
  beton: 'beton',
  'płyty betonowe': 'beton',
  bruk: 'bruk',
  'kostka kamienna': 'bruk',
  'kostka prefabrykowana': 'bruk',
  tłuczeń: 'zwir',
  żwir: 'zwir',
  'grunt naturalny': 'grunt',
};

// Geometria w pliku GeoPackage: krótki nagłówek, prostokąt otaczający i zapis WKB.
// Zwraca { ramka: [minE, maxE, minN, maxN] | null, czesci: [[ [e, n], … ], …] }.
function czytajGeometrie(blob) {
  const d = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const flagi = d.getUint8(3);
  const rodzajRamki = (flagi >> 1) & 7;
  const dlugoscRamki = [0, 32, 48, 48, 64][rodzajRamki] ?? 0;
  const ramka = rodzajRamki > 0 ? [0, 8, 16, 24].map((o) => d.getFloat64(8 + o, true)) : null;
  let p = 8 + dlugoscRamki;
  const czesci = [];
  const czytaj = () => {
    const le = d.getUint8(p) === 1;
    const typ = d.getUint32(p + 1, le);
    p += 5;
    const rodzaj = typ % 1000;
    const wymiary = 2 + (typ > 1000 && typ < 4000 ? (typ > 3000 ? 2 : 1) : 0);
    const punkty = (ile) => {
      const lista = [];
      for (let i = 0; i < ile; i++) {
        lista.push([d.getFloat64(p, le), d.getFloat64(p + 8, le)]);
        p += wymiary * 8;
      }
      return lista;
    };
    const liczba = () => {
      const v = d.getUint32(p, le);
      p += 4;
      return v;
    };
    if (rodzaj === 1) czesci.push(punkty(1));
    else if (rodzaj === 2) czesci.push(punkty(liczba()));
    else if (rodzaj === 3) {
      // Wielokąt: pierwszy pierścień to obrys, kolejne to dziury (oznaczamy je pustą częścią przed).
      const pierscieni = liczba();
      for (let i = 0; i < pierscieni; i++) czesci.push(Object.assign(punkty(liczba()), { dziura: i > 0 }));
    } else if (rodzaj >= 4 && rodzaj <= 7) {
      const ile = liczba();
      for (let i = 0; i < ile; i++) czytaj();
    } else throw new Error(`nieznany rodzaj geometrii ${typ}`);
  };
  czytaj();
  return { ramka, czesci };
}

// obwod: granica gminy w metrach gry. Zwraca tylko obiekty z gminy i jej najbliższej okolicy.
export function wczytajBdot(obwod) {
  if (!WARSTWY_BDOT.every((w) => existsSync(plikWarstwy(w)))) return null;
  const naGre = ([e, n]) => {
    const { lat, lon } = zPL1992(e, n);
    return naMetry(lat, lon);
  };
  const xs = obwod.map((p) => p.x);
  const zs = obwod.map((p) => p.z);
  const zakres = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  const wZakresie = (p) => p.x >= zakres.minX && p.x <= zakres.maxX && p.z >= zakres.minZ && p.z <= zakres.maxZ;

  function* wiersze(warstwa, kolumny) {
    const baza = new DatabaseSync(plikWarstwy(warstwa), { readOnly: true });
    const zapytanie = baza.prepare(`select geometria, ${kolumny.join(', ')} from OT_${warstwa}`);
    for (const wiersz of zapytanie.iterate()) {
      const { ramka, czesci } = czytajGeometrie(wiersz.geometria);
      // Szybkie odrzucenie po środku prostokąta otaczającego, zanim przeliczymy wszystkie punkty.
      const srodek = naGre(ramka ? [(ramka[0] + ramka[1]) / 2, (ramka[2] + ramka[3]) / 2] : czesci[0][0]);
      if (!wZakresie(srodek)) continue;
      yield {
        ...wiersz,
        srodek,
        czesci: czesci.map((c) => Object.assign(c.map(naGre), { dziura: c.dziura })),
      };
    }
    baza.close();
  }

  const drogi = [];
  for (const w of wiersze('SKJZ_L', ['SZEROKOSCNAWIERZCHNI as szer', 'MATERIALNAWIERZCHNI as material'])) {
    for (const punkty of w.czesci) {
      drogi.push({ szerokosc: w.szer > 0 ? w.szer : null, nawierzchnia: NAWIERZCHNIE[w.material] ?? null, punkty });
    }
  }

  const drzewa = [];
  const kepy = [];
  const skaly = [];
  for (const w of wiersze('OIPR_P', ['RODZAJ as rodzaj'])) {
    if (!wObwodzie(obwod, w.srodek.x, w.srodek.z)) continue;
    if (w.rodzaj === 'drzewo lub grupa drzew') drzewa.push(w.czesci[0][0]);
    else if (w.rodzaj === 'mały las') kepy.push(w.czesci[0][0]);
    else if (w.rodzaj === 'odosobniona skała' || w.rodzaj === 'głaz narzutowy lub grupa głazów') skaly.push(w.czesci[0][0]);
  }

  const rzedy = [];
  for (const w of wiersze('OIPR_L', ['RODZAJ as rodzaj'])) {
    if (w.rodzaj === 'rząd drzew') rzedy.push(...w.czesci);
  }

  const lasy = [];
  for (const w of wiersze('PTLZ_A', ['RODZAJ as rodzaj', 'KATEGORIA as kategoria'])) {
    let las = null;
    for (const czesc of w.czesci) {
      if (czesc.dziura) las?.dziury.push([...czesc]);
      else {
        las = { rodzaj: w.rodzaj, kategoria: w.kategoria, punkty: [...czesc], dziury: [] };
        lasy.push(las);
      }
    }
  }
  return { drogi, drzewa, kepy, rzedy, lasy, skaly };
}

// Przenosi zmierzone szerokości i nawierzchnie z dróg BDOT10k na drogi z OpenStreetMap.
// Drogi łączymy po położeniu: co kilka metrów szukamy najbliższej drogi z bazy.
export function dopasujDrogi(drogiOsm, drogiBdot, czyDopasowac) {
  const OCZKO = 20;
  const MAX_ODLEGLOSC = 7;
  const siatka = new Map();
  const klucz = (x, z) => `${Math.floor(x / OCZKO)},${Math.floor(z / OCZKO)}`;
  const wzdluz = (punkty, co, zrob) => {
    for (let i = 0; i < punkty.length - 1; i++) {
      const a = punkty[i];
      const b = punkty[i + 1];
      const kroki = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / co));
      for (let k = 0; k <= kroki; k++) zrob(a.x + ((b.x - a.x) * k) / kroki, a.z + ((b.z - a.z) * k) / kroki);
    }
  };
  for (const droga of drogiBdot) {
    wzdluz(droga.punkty, 4, (x, z) => {
      const k = klucz(x, z);
      if (!siatka.has(k)) siatka.set(k, []);
      siatka.get(k).push({ x, z, droga });
    });
  }
  let dopasowane = 0;
  for (const droga of drogiOsm) {
    if (!czyDopasowac(droga)) continue;
    const trafienia = [];
    let probek = 0;
    wzdluz(droga.punkty, 8, (x, z) => {
      probek++;
      let najblizsza = null;
      let najmniej = MAX_ODLEGLOSC;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (const p of siatka.get(klucz(x + dx * OCZKO, z + dz * OCZKO)) ?? []) {
            const d = Math.hypot(p.x - x, p.z - z);
            if (d < najmniej) {
              najmniej = d;
              najblizsza = p.droga;
            }
          }
        }
      }
      if (najblizsza) trafienia.push(najblizsza);
    });
    if (trafienia.length < probek * 0.6) continue;
    const szerokosci = trafienia.map((t) => t.szerokosc).filter(Boolean).sort((a, b) => a - b);
    const ile = new Map();
    for (const t of trafienia) if (t.nawierzchnia) ile.set(t.nawierzchnia, (ile.get(t.nawierzchnia) ?? 0) + 1);
    const nawierzchnia = [...ile].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (szerokosci.length > 0) droga.szerokosc = Math.min(12, Math.max(3, szerokosci[Math.floor(szerokosci.length / 2)]));
    if (nawierzchnia) droga.nawierzchnia = nawierzchnia;
    dopasowane++;
  }
  return dopasowane;
}
