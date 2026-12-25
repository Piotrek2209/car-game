import { describe, it, expect } from 'vitest';
import { RYNEK, naMetry, naStopnie } from './geo.js';

// Założenia:
// - wejście: szerokość i długość geograficzna w stopniach (WGS84), okolice Mstowa
// - wyjście: { x, z } w metrach od rynku; x rośnie na wschód, z rośnie na południe
//   (tak jak osie w three.js, gdy patrzymy z góry z północą u góry)
// - dokładność: przybliżenie płaskie, wystarczające w promieniu ok. 15 km
// - poza zakresem: wysokość terenu, punkty daleko od gminy

describe('naMetry', () => {
  it('rynek leży w punkcie zero', () => {
    const p = naMetry(RYNEK.lat, RYNEK.lon);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(0, 6);
  });

  it('punkt 0,01 stopnia na północ leży ok. 1112 m w stronę ujemnego z', () => {
    const p = naMetry(RYNEK.lat + 0.01, RYNEK.lon);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeGreaterThan(-1115);
    expect(p.z).toBeLessThan(-1109);
  });

  it('punkt 0,01 stopnia na wschód leży ok. 703 m w stronę dodatniego x', () => {
    const p = naMetry(RYNEK.lat, RYNEK.lon + 0.01);
    expect(p.z).toBeCloseTo(0, 6);
    expect(p.x).toBeGreaterThan(699);
    expect(p.x).toBeLessThan(707);
  });
});

describe('naStopnie', () => {
  it('odwraca naMetry', () => {
    const { lat, lon } = naStopnie(1234.5, -987.6);
    const p = naMetry(lat, lon);
    expect(p.x).toBeCloseTo(1234.5, 6);
    expect(p.z).toBeCloseTo(-987.6, 6);
  });
});
