// Zamiana surowych danych OpenStreetMap na listę dróg w układzie gry.
import { naMetry } from './geo.js';

export const MIN_SZEROKOSC = 3;

// Szerokości w metrach według rodzaju drogi w OSM (tag highway).
const SZEROKOSCI = {
  motorway: 10,
  trunk: 9,
  primary: 8,
  secondary: 7,
  tertiary: 6,
  unclassified: 5,
  residential: 5,
  living_street: 4.5,
  service: 4,
  pedestrian: 4,
  track: 3,
};

// Rodzaje, które nie są jeszcze (albo już) prawdziwą drogą.
const POMIJANE = new Set(['proposed', 'construction', 'razed', 'abandoned', 'platform']);

function szerokoscDla(rodzaj) {
  const bezLink = rodzaj.replace(/_link$/, '');
  return Math.max(MIN_SZEROKOSC, SZEROKOSCI[bezLink] ?? MIN_SZEROKOSC);
}

export function drogiZOsm(odpowiedz) {
  const drogi = [];
  for (const el of odpowiedz.elements ?? []) {
    const rodzaj = el.tags?.highway;
    if (el.type !== 'way' || !rodzaj || POMIJANE.has(rodzaj)) continue;
    if (!el.geometry || el.geometry.length < 2) continue;
    drogi.push({
      id: el.id,
      nazwa: el.tags.name ?? null,
      rodzaj,
      szerokosc: szerokoscDla(rodzaj),
      most: Boolean(el.tags.bridge) && el.tags.bridge !== 'no',
      punkty: el.geometry.map((p) => naMetry(p.lat, p.lon)),
    });
  }
  return drogi;
}
