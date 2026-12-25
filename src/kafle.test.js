import { describe, expect, it } from 'vitest';
import { kafleWZasiegu, kluczKafla, potnijNaKafle } from './kafle.js';

// Założenia:
// - kafel (kx, kz) obejmuje x od kx·rozmiar do (kx+1)·rozmiar, tak samo z
// - potnijNaKafle dzieli łamaną na granicach kafli; każdy kawałek leży w jednym kaflu
// - kafleWZasiegu zwraca kafle, których najbliższy brzeg jest nie dalej niż promień

const dlugosc = (pts) =>
  pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);

describe('potnijNaKafle', () => {
  it('droga w jednym kaflu zostaje w całości', () => {
    const punkty = [{ x: 100, z: 100 }, { x: 300, z: 200 }, { x: 500, z: 100 }];
    const wynik = potnijNaKafle(punkty, 1000);
    expect([...wynik.keys()]).toEqual([kluczKafla(0, 0)]);
    expect(wynik.get(kluczKafla(0, 0))).toEqual([punkty]);
  });

  it('droga przez granicę kafli dzieli się w miejscu granicy i nie gubi długości', () => {
    const punkty = [{ x: 600, z: 500 }, { x: 1400, z: 500 }, { x: 1400, z: -300 }];
    const wynik = potnijNaKafle(punkty, 1000);
    expect([...wynik.keys()].sort()).toEqual(
      [kluczKafla(0, 0), kluczKafla(1, 0), kluczKafla(1, -1)].sort(),
    );
    const lewy = wynik.get(kluczKafla(0, 0))[0];
    expect(lewy.at(-1)).toEqual({ x: 1000, z: 500 });
    const srodkowy = wynik.get(kluczKafla(1, 0))[0];
    expect(srodkowy[0]).toEqual({ x: 1000, z: 500 });
    expect(srodkowy.at(-1)).toEqual({ x: 1400, z: 0 });
    const razem = [...wynik.values()].flat().reduce((s, c) => s + dlugosc(c), 0);
    expect(razem).toBeCloseTo(dlugosc(punkty));
  });

  it('droga wracająca do tego samego kafla daje w nim dwa osobne kawałki', () => {
    const wynik = potnijNaKafle(
      [{ x: 900, z: 100 }, { x: 1100, z: 100 }, { x: 1100, z: 300 }, { x: 900, z: 300 }],
      1000,
    );
    expect(wynik.get(kluczKafla(0, 0))).toHaveLength(2);
    expect(wynik.get(kluczKafla(1, 0))).toHaveLength(1);
  });
});

describe('kafleWZasiegu', () => {
  it('zwraca kafel pod punktem i sąsiadów bliższych niż promień', () => {
    const klucze = kafleWZasiegu(100, 500, 300, 1000).map((k) => kluczKafla(k.kx, k.kz));
    expect(klucze.sort()).toEqual([kluczKafla(0, 0), kluczKafla(-1, 0)].sort());
  });

  it('przy dużym promieniu obejmuje koło, a nie cały kwadrat', () => {
    const kafle = kafleWZasiegu(500, 500, 1600, 1000);
    expect(kafle.length).toBeGreaterThan(9);
    expect(kafle.length).toBeLessThan(25);
  });
});
