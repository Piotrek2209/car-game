import { describe, expect, it } from 'vitest';
import { odsunLamana, pole, prostokatOtaczajacy, przytnijDoProstokata, rozsiejPunkty } from './wielokaty.js';
import { wObwodzie } from './granica.js';

// Założenia:
// - wielokąt: lista punktów { x, z } bez powtórzonego końca
// - przytnijDoProstokata zostawia część wielokąta leżącą w prostokącie (albo pustą listę)
// - prostokatOtaczajacy: najmniejszy obrócony prostokąt; dl ≥ szer; kat = kierunek dłuższego boku
// - rozsiejPunkty: punkty na siatce z losowym, ale powtarzalnym przesunięciem

const KWADRAT = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }];

describe('pole', () => {
  it('liczy pole niezależnie od kierunku obiegu', () => {
    expect(pole(KWADRAT)).toBeCloseTo(100);
    expect(pole([...KWADRAT].reverse())).toBeCloseTo(100);
  });
});

describe('przytnijDoProstokata', () => {
  it('zostawia tylko część w prostokącie', () => {
    const wynik = przytnijDoProstokata(KWADRAT, { minX: 5, maxX: 20, minZ: -5, maxZ: 20 });
    expect(pole(wynik)).toBeCloseTo(50);
    expect(Math.min(...wynik.map((p) => p.x))).toBeCloseTo(5);
  });

  it('wielokąt poza prostokątem znika, a leżący w środku zostaje cały', () => {
    expect(przytnijDoProstokata(KWADRAT, { minX: 50, maxX: 60, minZ: 0, maxZ: 10 })).toEqual([]);
    expect(pole(przytnijDoProstokata(KWADRAT, { minX: -1, maxX: 11, minZ: -1, maxZ: 11 }))).toBeCloseTo(100);
  });
});

describe('prostokatOtaczajacy', () => {
  it('dla obróconego prostokąta zwraca jego wymiary, środek i kąt', () => {
    const kat = 0.5;
    const rog = (a, b) => ({
      x: 100 + Math.cos(kat) * a - Math.sin(kat) * b,
      z: 50 + Math.sin(kat) * a + Math.cos(kat) * b,
    });
    const p = prostokatOtaczajacy([rog(-6, -4), rog(6, -4), rog(6, 4), rog(-6, 4)]);
    expect(p.dl).toBeCloseTo(12);
    expect(p.szer).toBeCloseTo(8);
    expect(p.x).toBeCloseTo(100);
    expect(p.z).toBeCloseTo(50);
    expect(Math.abs(Math.sin(p.kat - kat))).toBeCloseTo(0);
    expect(p.wypelnienie).toBeCloseTo(1);
  });

  it('kształt litery L wypełnia prostokąt tylko częściowo', () => {
    const l = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 4 }, { x: 4, z: 4 }, { x: 4, z: 10 }, { x: 0, z: 10 }];
    expect(prostokatOtaczajacy(l).wypelnienie).toBeCloseTo(0.64);
  });
});

describe('odsunLamana', () => {
  it('przesuwa prostą linię w bok o zadaną odległość', () => {
    // Jazda na północ (z maleje): prawa strona to wschód (+x).
    const wPrawo = odsunLamana([{ x: 0, z: 0 }, { x: 0, z: -50 }], 3);
    expect(wPrawo[0].x).toBeCloseTo(3);
    expect(wPrawo[1].x).toBeCloseTo(3);
    expect(wPrawo[1].z).toBeCloseTo(-50);
    expect(odsunLamana([{ x: 0, z: 0 }, { x: 0, z: -50 }], -3)[0].x).toBeCloseTo(-3);
  });
});

describe('rozsiejPunkty', () => {
  const las = [{ x: 0, z: 0 }, { x: 200, z: 0 }, { x: 200, z: 200 }, { x: 0, z: 200 }];
  const polana = [{ x: 80, z: 80 }, { x: 120, z: 80 }, { x: 120, z: 120 }, { x: 80, z: 120 }];

  it('wszystkie punkty leżą w lesie, żaden na polanie, gęstość zgadza się z odstępem', () => {
    const punkty = rozsiejPunkty(las, [polana], 10);
    expect(punkty.length).toBeGreaterThan(330);
    expect(punkty.length).toBeLessThan(420);
    for (const p of punkty) {
      expect(wObwodzie(las, p.x, p.z)).toBe(true);
      expect(wObwodzie(polana, p.x, p.z)).toBe(false);
    }
  });

  it('daje za każdym razem te same punkty i nie układa ich w równą kratkę', () => {
    const a = rozsiejPunkty(las, [], 10);
    expect(rozsiejPunkty(las, [], 10)).toEqual(a);
    expect(new Set(a.map((p) => Math.round((p.x % 10) * 10))).size).toBeGreaterThan(20);
  });
});
