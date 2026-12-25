import { describe, it, expect } from 'vitest';
import { drogiZOsm, MIN_SZEROKOSC } from './drogi.js';
import { RYNEK } from './geo.js';

// Założenia:
// - wejście: odpowiedź Overpass w JSON (elements: way z tags i geometry [{lat, lon}])
// - wyjście: lista dróg { id, nazwa, rodzaj, szerokosc, punkty: [{x, z}] } w metrach od rynku
// - szerokość zależy od rodzaju drogi, nigdy mniej niż 3 m
// - pomijane: elementy inne niż way, bez tagu highway, z mniej niż 2 punktami
// - poza zakresem: łączenie dróg w skrzyżowania, wysokości, mosty

const way = (id, tags, geometry) => ({ type: 'way', id, tags, geometry });
const A = { lat: RYNEK.lat, lon: RYNEK.lon };
const B = { lat: RYNEK.lat + 0.001, lon: RYNEK.lon };

describe('drogiZOsm', () => {
  it('zamienia drogę z OSM na drogę w metrach od rynku', () => {
    const drogi = drogiZOsm({
      elements: [way(7, { highway: 'residential', name: 'Kilińskiego' }, [A, B])],
    });
    expect(drogi).toHaveLength(1);
    expect(drogi[0]).toMatchObject({ id: 7, nazwa: 'Kilińskiego', rodzaj: 'residential' });
    expect(drogi[0].punkty).toHaveLength(2);
    expect(drogi[0].punkty[0].x).toBeCloseTo(0, 6);
    expect(drogi[0].punkty[1].z).toBeLessThan(-100);
  });

  it('ścieżka dostaje szerokość minimalną 3 m, a droga główna jest szersza', () => {
    const [sciezka, glowna] = drogiZOsm({
      elements: [way(1, { highway: 'path' }, [A, B]), way(2, { highway: 'secondary' }, [A, B])],
    });
    expect(MIN_SZEROKOSC).toBe(3);
    expect(sciezka.szerokosc).toBe(3);
    expect(glowna.szerokosc).toBeGreaterThan(sciezka.szerokosc);
  });

  it('pomija elementy, które nie są drogami albo mają za mało punktów', () => {
    const drogi = drogiZOsm({
      elements: [
        { type: 'node', id: 1, lat: A.lat, lon: A.lon },
        way(2, { building: 'yes' }, [A, B]),
        way(3, { highway: 'service' }, [A]),
      ],
    });
    expect(drogi).toEqual([]);
  });
});
