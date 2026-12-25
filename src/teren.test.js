import { describe, expect, it } from 'vitest';
import { utworzTeren } from './teren.js';

// Siatka 3×3 co 10 m. Teren wznosi się na wschód o 1 m na każde 10 m (10%).
const RAMPA = {
  x0: 0,
  z0: 0,
  krok: 10,
  kolumny: 3,
  wiersze: 3,
  wysokosci: [0, 1, 2, 0, 1, 2, 0, 1, 2],
};

describe('utworzTeren', () => {
  it('w węźle siatki zwraca zapisaną wysokość', () => {
    const teren = utworzTeren(RAMPA);
    expect(teren.wysokosc(10, 20)).toBeCloseTo(1);
    expect(teren.wysokosc(20, 0)).toBeCloseTo(2);
  });

  it('między węzłami wysokość zmienia się płynnie', () => {
    const teren = utworzTeren(RAMPA);
    expect(teren.wysokosc(5, 5)).toBeCloseTo(0.5);
    expect(teren.wysokosc(17, 3)).toBeCloseTo(1.7);
  });

  it('poza siatką zwraca wysokość najbliższego brzegu', () => {
    const teren = utworzTeren(RAMPA);
    expect(teren.wysokosc(-50, 5)).toBeCloseTo(0);
    expect(teren.wysokosc(500, 500)).toBeCloseTo(2);
  });

  it('nachylenie jest dodatnie pod górę, ujemne z góry i zerowe w poprzek stoku', () => {
    const teren = utworzTeren(RAMPA);
    const naWschod = Math.PI / 2;
    expect(teren.nachylenie(10, 10, naWschod)).toBeCloseTo(0.1);
    expect(teren.nachylenie(10, 10, -naWschod)).toBeCloseTo(-0.1);
    expect(teren.nachylenie(10, 10, 0)).toBeCloseTo(0);
  });

  it('na nierównej komórce wysokość zgadza się z płaskimi trójkątami siatki', () => {
    // Jeden róg komórki podniesiony: przekątna dzieli ją na dwa trójkąty.
    const teren = utworzTeren({ ...RAMPA, kolumny: 2, wiersze: 2, wysokosci: [0, 0, 0, 4] });
    expect(teren.wysokosc(5, 5)).toBeCloseTo(0); // na przekątnej łączącej dwa niskie rogi
    expect(teren.wysokosc(7.5, 7.5)).toBeCloseTo(2);
    expect(teren.wysokosc(2, 2)).toBeCloseTo(0);
  });
});
