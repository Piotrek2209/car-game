// Zamiana surowych danych OpenStreetMap na krajobraz gry: budynki, wody, cieki i lasy.
import { naMetry } from './geo.js';
import { zlozPetle } from './granica.js';

const WYSOKOSC_KONDYGNACJI = 3; // m
// Wysokość ścian, gdy OSM jej nie podaje.
const WYSOKOSCI = {
  garage: 2.6,
  garages: 2.6,
  shed: 2.4,
  hut: 2.4,
  carport: 2.4,
  roof: 3,
  greenhouse: 2.5,
  church: 12,
  chapel: 6,
  monastery: 12,
  school: 8,
  industrial: 7,
  warehouse: 7,
  retail: 5,
  barn: 6,
  farm_auxiliary: 4.5,
  apartments: 10,
};
const DOMYSLNA_WYSOKOSC = 4.5;

// Szerokości cieków w metrach; rowy i dreny pomijamy.
const SZEROKOSCI_CIEKOW = { river: 14, canal: 6, stream: 2.5 };

const naPunkty = (geometry) => geometry.map((p) => naMetry(p.lat, p.lon));

// Pętle (bez powtórzonego końca) i dziury obiektu: z zamkniętej drogi albo z relacji.
function obszary(el) {
  if (el.type === 'way') {
    if (!el.geometry) return [];
    return zlozPetle([naPunkty(el.geometry)]).map((punkty) => ({ punkty, dziury: [] }));
  }
  if (el.type !== 'relation' || !el.members) return [];
  const kawalki = (wewnetrzne) =>
    el.members
      .filter((m) => m.type === 'way' && m.geometry && (m.role === 'inner') === wewnetrzne)
      .map((m) => naPunkty(m.geometry));
  const dziury = zlozPetle(kawalki(true));
  // Dziur nie przypisujemy do konkretnej pętli: i tak sprawdzamy je wszystkie.
  return zlozPetle(kawalki(false)).map((punkty) => ({ punkty, dziury }));
}

function wysokoscBudynku(tags) {
  const zTagu = parseFloat(tags.height);
  if (zTagu > 0) return zTagu;
  const kondygnacje = parseFloat(tags['building:levels']);
  if (kondygnacje > 0) return kondygnacje * WYSOKOSC_KONDYGNACJI;
  return WYSOKOSCI[tags.building] ?? DOMYSLNA_WYSOKOSC;
}

export function krajobrazZOsm(odpowiedz) {
  const budynki = [];
  const wody = [];
  const cieki = [];
  const lasy = [];
  for (const el of odpowiedz.elements ?? []) {
    const tags = el.tags ?? {};
    if (tags.building) {
      const wysokosc = wysokoscBudynku(tags);
      for (const { punkty } of obszary(el)) budynki.push({ rodzaj: tags.building, wysokosc, punkty });
    } else if (tags.natural === 'water') {
      for (const { punkty } of obszary(el)) wody.push({ punkty });
    } else if (tags.landuse === 'forest' || tags.natural === 'wood') {
      lasy.push(...obszary(el));
    } else if (el.type === 'way' && SZEROKOSCI_CIEKOW[tags.waterway] && el.geometry?.length >= 2) {
      cieki.push({
        rodzaj: tags.waterway,
        szerokosc: SZEROKOSCI_CIEKOW[tags.waterway],
        punkty: naPunkty(el.geometry),
      });
    }
  }
  return { budynki, wody, cieki, lasy };
}
