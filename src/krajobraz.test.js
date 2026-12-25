import { describe, expect, it } from 'vitest';
import { krajobrazZOsm } from './krajobraz.js';
import { drogiZOsm } from './drogi.js';
import { RYNEK } from './geo.js';

// Założenia:
// - wejście: odpowiedź Overpass („out geom”) z drogami wielokątów i relacjami
// - wyjście: { budynki, wody, cieki, lasy } w metrach gry; wielokąty bez powtórzonego końca
// - wysokość budynku: tag height, potem liczba kondygnacji, potem domyślna dla rodzaju
// - relacja (multipolygon): każda zewnętrzna pętla to osobny obszar, wewnętrzne to dziury
// - poza zakresem: budynki z dziurami (dziedzińce), wyspy na wodzie

const kwadrat = (bok, przesuniecie = 0) => {
  const d = bok / 111000;
  const o = przesuniecie / 111000;
  const punkty = [
    { lat: RYNEK.lat + o, lon: RYNEK.lon },
    { lat: RYNEK.lat + o + d, lon: RYNEK.lon },
    { lat: RYNEK.lat + o + d, lon: RYNEK.lon + d },
    { lat: RYNEK.lat + o, lon: RYNEK.lon + d },
  ];
  return [...punkty, punkty[0]];
};
const way = (tags, geometry) => ({ type: 'way', id: 1, tags, geometry });

describe('krajobrazZOsm', () => {
  it('budynek dostaje obrys bez powtórzonego końca i wysokość z liczby kondygnacji', () => {
    const { budynki } = krajobrazZOsm({
      elements: [way({ building: 'house', 'building:levels': '2' }, kwadrat(10))],
    });
    expect(budynki).toHaveLength(1);
    expect(budynki[0].punkty).toHaveLength(4);
    expect(budynki[0].wysokosc).toBeCloseTo(6);
  });

  it('tag height ma pierwszeństwo, a bez danych wysokość zależy od rodzaju budynku', () => {
    const { budynki } = krajobrazZOsm({
      elements: [
        way({ building: 'yes', height: '12.5 m', 'building:levels': '1' }, kwadrat(10)),
        way({ building: 'garage' }, kwadrat(5)),
        way({ building: 'church' }, kwadrat(20)),
      ],
    });
    expect(budynki[0].wysokosc).toBeCloseTo(12.5);
    expect(budynki[1].wysokosc).toBeLessThan(budynki[2].wysokosc);
    expect(budynki[1].wysokosc).toBeLessThan(4);
  });

  it('rozpoznaje wody, lasy i cieki', () => {
    const { wody, lasy, cieki } = krajobrazZOsm({
      elements: [
        way({ natural: 'water' }, kwadrat(50)),
        way({ landuse: 'forest' }, kwadrat(300)),
        way({ natural: 'wood' }, kwadrat(300, 500)),
        way({ waterway: 'river', name: 'Warta' }, kwadrat(100).slice(0, 3)),
        way({ waterway: 'ditch' }, kwadrat(100).slice(0, 3)),
      ],
    });
    expect(wody).toHaveLength(1);
    expect(lasy).toHaveLength(2);
    expect(lasy[0].dziury).toEqual([]);
    expect(cieki).toHaveLength(1);
    expect(cieki[0].punkty).toHaveLength(3);
    expect(cieki[0].szerokosc).toBeGreaterThan(5);
  });

  it('las z relacji: pętla zewnętrzna złożona z kawałków i polana jako dziura', () => {
    const zewn = kwadrat(400);
    const { lasy } = krajobrazZOsm({
      elements: [
        {
          type: 'relation',
          id: 7,
          tags: { type: 'multipolygon', landuse: 'forest' },
          members: [
            { type: 'way', role: 'outer', geometry: zewn.slice(0, 3) },
            { type: 'way', role: 'outer', geometry: zewn.slice(2) },
            { type: 'way', role: 'inner', geometry: kwadrat(50, 100) },
          ],
        },
      ],
    });
    expect(lasy).toHaveLength(1);
    expect(lasy[0].punkty).toHaveLength(4);
    expect(lasy[0].dziury).toHaveLength(1);
  });

  it('pomija obiekty bez geometrii i niezamknięte obrysy budynków', () => {
    const { budynki } = krajobrazZOsm({
      elements: [
        { type: 'way', id: 3, tags: { building: 'yes' } },
        way({ building: 'yes' }, kwadrat(10).slice(0, 3)),
      ],
    });
    expect(budynki).toEqual([]);
  });
});

describe('drogiZOsm – mosty', () => {
  it('oznacza drogę na moście', () => {
    const geometry = kwadrat(50).slice(0, 2);
    const drogi = drogiZOsm({
      elements: [
        { type: 'way', id: 1, tags: { highway: 'secondary', bridge: 'yes' }, geometry },
        { type: 'way', id: 2, tags: { highway: 'secondary' }, geometry },
      ],
    });
    expect(drogi[0].most).toBe(true);
    expect(drogi[1].most).toBe(false);
  });
});
