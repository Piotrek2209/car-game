import { describe, expect, it } from 'vitest';
import { utworzSwiat } from './swiat.js';
import { kluczKafla, potnijNaKafle } from './kafle.js';

// Założenia:
// - świat składa się z kafli dokładanych i usuwanych w trakcie gry
// - świat.teren i świat.siec odpowiadają tak, jakby mapa była jedną całością
// - teren kafla ma margines (zaczyna się przed kaflem), ale pytamy zawsze kafel pod punktem
// - tam, gdzie kafla nie ma: teren ma wysokość 0, a drogi nie istnieją

const ROZMIAR = 1000;
const DROGA = [{ x: 500, z: 500 }, { x: 1500, z: 500 }];

// Płaski teren kafla na zadanej wysokości, z marginesem jednego oczka (100 m).
function plaski(kx, kz, wysokosc) {
  const kolumny = 13;
  return {
    x0: kx * ROZMIAR - 100,
    z0: kz * ROZMIAR - 100,
    krok: 100,
    kolumny,
    wiersze: kolumny,
    wysokosci: new Array(kolumny * kolumny).fill(wysokosc),
  };
}

function kafel(kx, kz, wysokosc) {
  const kawalki = potnijNaKafle(DROGA, ROZMIAR).get(kluczKafla(kx, kz)) ?? [];
  return {
    kx,
    kz,
    teren: plaski(kx, kz, wysokosc),
    drogi: kawalki.map((punkty) => ({ rodzaj: 'primary', szerokosc: 8, punkty })),
    tablice: [],
  };
}

describe('utworzSwiat', () => {
  it('wysokość bierze z kafla, nad którym leży punkt', () => {
    const swiat = utworzSwiat(ROZMIAR);
    swiat.dodajKafel(kafel(0, 0, 5));
    swiat.dodajKafel(kafel(1, 0, 9));
    expect(swiat.teren.wysokosc(400, 400)).toBeCloseTo(5);
    expect(swiat.teren.wysokosc(1400, 400)).toBeCloseTo(9);
    expect(swiat.teren.wysokosc(-3000, 0)).toBe(0);
  });

  it('droga przecięta granicą kafli jest przejezdna na styku bez zwężenia', () => {
    const swiat = utworzSwiat(ROZMIAR);
    swiat.dodajKafel(kafel(0, 0, 0));
    swiat.dodajKafel(kafel(1, 0, 0));
    for (const x of [990, 999.9, 1000, 1000.1, 1010]) {
      expect(swiat.siec.odlegloscDoKrawedzi(x, 500)).toBeCloseTo(4);
      expect(swiat.siec.odlegloscDoKrawedzi(x, 503.5)).toBeCloseTo(0.5);
      expect(swiat.siec.naDrodze(x, 505)).toBe(false);
    }
    const os = swiat.siec.najblizszaOs(1002, 502);
    expect(os.z).toBeCloseTo(500);
    expect(os.x).toBeCloseTo(1002);
  });

  it('po usunięciu kafla jego drogi i teren znikają', () => {
    const swiat = utworzSwiat(ROZMIAR);
    swiat.dodajKafel(kafel(0, 0, 5));
    swiat.dodajKafel(kafel(1, 0, 9));
    swiat.usunKafel(kluczKafla(1, 0));
    expect(swiat.maKafel(kluczKafla(1, 0))).toBe(false);
    expect(swiat.siec.naDrodze(1400, 500)).toBe(false);
    expect(swiat.siec.naDrodze(600, 500)).toBe(true);
    expect(swiat.teren.wysokosc(1400, 400)).toBe(0);
  });

  it('podaje wszystkie drogi wczytanych kafli', () => {
    const swiat = utworzSwiat(ROZMIAR);
    swiat.dodajKafel(kafel(0, 0, 0));
    swiat.dodajKafel(kafel(1, 0, 0));
    expect(swiat.drogi()).toHaveLength(2);
  });
});
