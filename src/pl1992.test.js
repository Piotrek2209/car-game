import { describe, expect, it } from 'vitest';
import { naPL1992, zPL1992 } from './pl1992.js';
import { RYNEK } from './geo.js';

// Założenia:
// - PL-1992 (EPSG:2180): e rośnie na wschód, n na północ, w metrach
// - na południku 19°E współrzędna e wynosi dokładnie 500 000 m
// - punkty kontrolne poniżej policzono niezależnie (znane wartości dla Polski)

describe('PL-1992', () => {
  it('południk środkowy 19°E ma e = 500 000 m', () => {
    expect(naPL1992(52, 19).e).toBeCloseTo(500000, 3);
    expect(zPL1992(500000, 400000).lon).toBeCloseTo(19, 9);
  });

  it('punkt 52°N 19°E leży ok. 460,3 km na północ od początku układu', () => {
    // Długość południka od równika do 52°N na GRS80 to 5 763 343,5 m; razy skala 0,9993, minus 5 300 000.
    expect(naPL1992(52, 19).n).toBeCloseTo(5763343.55 * 0.9993 - 5300000, 0);
  });

  it('rynek w Mstowie wypada tam, gdzie pokazują go dane GUGiK', () => {
    const p = naPL1992(RYNEK.lat, RYNEK.lon);
    expect(p.e).toBeGreaterThan(520000);
    expect(p.e).toBeLessThan(520300);
    expect(p.n).toBeGreaterThan(329000);
    expect(p.n).toBeLessThan(329400);
  });

  it('przeliczenie tam i z powrotem wraca w to samo miejsce', () => {
    for (const [lat, lon] of [[50.83, 19.29], [50.78, 19.19], [50.87, 19.45], [54.5, 14.2], [49.1, 24]]) {
      const p = naPL1992(lat, lon);
      const z = zPL1992(p.e, p.n);
      expect(z.lat).toBeCloseTo(lat, 7);
      expect(z.lon).toBeCloseTo(lon, 7);
    }
  });
});
