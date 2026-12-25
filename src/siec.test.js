import { describe, it, expect } from 'vitest';
import { utworzSiec } from './siec.js';

// Założenia:
// - wejście: lista dróg { rodzaj, szerokosc, punkty: [{x, z}] } w metrach od rynku
// - droga to pas o stałej szerokości wokół osi, z zaokrąglonymi końcami i zakrętami
// - odlegloscDoKrawedzi(x, z): dodatnia na drodze (metry do najbliższej krawędzi),
//   ujemna poza drogą; gdy w okolicy nie ma żadnej drogi, wynik to -Infinity
// - najblizszaOs(x, z): punkt na osi najbliższej drogi i kierunek tej drogi
// - poza zakresem: wysokość, mosty i tunele (drogi na różnych poziomach traktujemy jak skrzyżowanie)

const droga = (rodzaj, szerokosc, ...punkty) => ({
  rodzaj,
  szerokosc,
  punkty: punkty.map(([x, z]) => ({ x, z })),
});

// Ulica z południa na północ, polna droga na wschód od niej i ścieżka na zachód.
const ULICA = droga('residential', 6, [0, 100], [0, 0], [0, -100]);
const POLNA = droga('track', 3, [0, 0], [200, 0]);
const SCIEZKA = droga('path', 3, [0, -50], [-150, -50]);

describe('utworzSiec', () => {
  it('punkt na osi ulicy, drogi polnej i ścieżki jest na drodze', () => {
    const siec = utworzSiec([ULICA, POLNA, SCIEZKA]);
    expect(siec.naDrodze(0, 40)).toBe(true);
    expect(siec.naDrodze(120, 0)).toBe(true);
    expect(siec.naDrodze(-80, -50)).toBe(true);
  });

  it('punkt 50 m od najbliższej drogi jest poza drogą', () => {
    const siec = utworzSiec([ULICA, POLNA, SCIEZKA]);
    expect(siec.naDrodze(50, 50)).toBe(false);
    expect(siec.naDrodze(-50, 30)).toBe(false);
    expect(siec.naDrodze(1000, 1000)).toBe(false);
  });

  it('odległość do krawędzi maleje od osi do brzegu i jest ujemna poza drogą', () => {
    const siec = utworzSiec([ULICA]);
    expect(siec.odlegloscDoKrawedzi(0, 40)).toBeCloseTo(3, 6);
    expect(siec.odlegloscDoKrawedzi(2, 40)).toBeCloseTo(1, 6);
    expect(siec.odlegloscDoKrawedzi(4, 40)).toBeCloseTo(-1, 6);
  });

  it('każdy odcinek ma co najmniej 3 m szerokości, nawet gdy dane podają mniej', () => {
    const siec = utworzSiec([droga('path', 1, [0, 0], [0, -100])]);
    expect(siec.naDrodze(1.4, -50)).toBe(true);
    expect(siec.naDrodze(1.6, -50)).toBe(false);
  });

  it('na skrzyżowaniu da się przejść z jednej drogi na drugą bez opuszczania sieci', () => {
    const siec = utworzSiec([ULICA, POLNA]);
    for (let x = 0; x <= 20; x += 0.25) expect(siec.naDrodze(x, 0)).toBe(true);
  });

  it('najbliższa oś to punkt na środku najbliższej drogi i jej kierunek', () => {
    const siec = utworzSiec([ULICA, POLNA]);
    const os = siec.najblizszaOs(60, 2);
    expect(os.x).toBeCloseTo(60, 6);
    expect(os.z).toBeCloseTo(0, 6);
    expect(os.polSzerokosci).toBe(1.5);
    // Polna biegnie na wschód: kierunek to ćwierć obrotu w prawo od północy.
    expect(os.kierunek).toBeCloseTo(Math.PI / 2, 6);
  });

  it('najbliższa oś znajduje się także z miejsca daleko od wszystkich dróg', () => {
    const siec = utworzSiec([ULICA]);
    const os = siec.najblizszaOs(900, -40);
    expect(os.x).toBeCloseTo(0, 6);
    expect(os.z).toBeCloseTo(-40, 6);
  });

  it('sieć bez dróg nie ma najbliższej osi', () => {
    expect(utworzSiec([]).najblizszaOs(0, 0)).toBeNull();
  });
});
