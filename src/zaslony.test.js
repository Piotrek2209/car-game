import { describe, expect, it } from 'vitest';
import { przeszkodyKafla, wolnaCzesc, wolnaWsrod } from './zaslony.js';

const kwadrat = [{ x: 10, z: -5 }, { x: 20, z: -5 }, { x: 20, z: 5 }, { x: 10, z: 5 }];

describe('wolnaCzesc', () => {
  it('zwraca 1, gdy odcinek omija budynek', () => {
    expect(wolnaCzesc({ x: 0, z: 20 }, { x: 30, z: 20 }, kwadrat)).toBe(1);
  });

  it('zwraca część odcinka do pierwszej ściany', () => {
    expect(wolnaCzesc({ x: 0, z: 0 }, { x: 40, z: 0 }, kwadrat)).toBeCloseTo(0.25);
  });

  it('nie liczy ściany leżącej za końcem odcinka', () => {
    expect(wolnaCzesc({ x: 0, z: 0 }, { x: 8, z: 0 }, kwadrat)).toBe(1);
  });
});

describe('wolnaWsrod', () => {
  const przeszkoda = { punkty: kwadrat, gora: 9, minX: 10, maxX: 20, minZ: -5, maxZ: 5 };

  it('skraca widok przed budynkiem wyższym niż kamera', () => {
    expect(wolnaWsrod([przeszkoda], { x: 0, z: 0 }, { x: 40, z: 0 }, 4)).toBeCloseTo(0.25);
  });

  it('nie skraca, gdy kamera jest ponad dachem', () => {
    expect(wolnaWsrod([przeszkoda], { x: 0, z: 0 }, { x: 40, z: 0 }, 12)).toBe(1);
  });
});

describe('przeszkodyKafla', () => {
  it('przelicza obrys z centymetrów od rogu kafla i dodaje wysokość dachu do terenu', () => {
    const dane = { kx: 2, kz: -1, bryly: [{ g: [1000, 2000, 2000, 2000, 2000, 3000], d: [[1000, 2000, 650, 2000, 2000, 800, 2000, 3000, 650]] }] };
    const [p] = przeszkodyKafla(dane, { wysokosc: () => 12 }, 1000);
    expect(p.punkty[0]).toEqual({ x: 2010, z: -980 });
    expect(p.gora).toBeCloseTo(20);
    expect([p.minX, p.maxX, p.minZ, p.maxZ]).toEqual([2010, 2020, -980, -970]);
  });

  it('kafel bez brył nie ma przeszkód', () => {
    expect(przeszkodyKafla({ kx: 0, kz: 0 }, { wysokosc: () => 0 }, 1000)).toEqual([]);
  });
});
