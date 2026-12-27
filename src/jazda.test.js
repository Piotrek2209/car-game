import { describe, it, expect } from 'vitest';
import { krokPoDrodze, obrysAuta, POBOCZE, wrocNaDroge } from './jazda.js';
import { nowyStan } from './fizyka.js';
import { utworzSiec } from './siec.js';

// Założenia:
// - krokPoDrodze(stan, wejscie, dt, siec) = krok fizyki + niewidzialne ściany na krawędziach dróg
// - auto to prostokąt; obrysAuta(stan) zwraca jego cztery rogi i żaden nie może wyjść poza drogę
// - otarcie pod małym kątem: auto zwalnia i sunie wzdłuż krawędzi
// - żadne uderzenie nie obraca auta; prostuje je tylko wrocNaDroge (klawisz R)
// - uderzenie czołowe: auto odbija się, czyli jego prędkość zmienia znak i mocno maleje
// - wrocNaDroge(stan, siec): auto staje na osi najbliższej drogi, przodem w tę samą stronę co wcześniej
// - poza zakresem: obrażenia, zderzenia z budynkami, nachylenie terenu

const DT = 1 / 60;
const GAZ = { gaz: 1, hamulec: 0, skret: 0 };
// Prosta ulica na północ, 6 m szerokości, ślepo zakończona po 300 m.
const siec = utworzSiec([
  { rodzaj: 'residential', szerokosc: 6, punkty: [{ x: 0, z: 0 }, { x: 0, z: -300 }] },
]);

function oczekujCalegoAutaNaDrodze(stan) {
  for (const rog of obrysAuta(stan)) {
    // Auto może wyjechać za krawędź jezdni najwyżej na szerokość pobocza.
    expect(siec.odlegloscDoKrawedzi(rog.x, rog.z)).toBeGreaterThanOrEqual(-POBOCZE - 1e-6);
  }
}

describe('krokPoDrodze', () => {
  it('obrys auta to cztery rogi prostokąta ustawionego zgodnie z kierunkiem jazdy', () => {
    const rogi = obrysAuta(nowyStan({ x: 10, z: 20, kierunek: Math.PI / 2 }));
    expect(rogi).toHaveLength(4);
    // Auto jedzie na wschód, więc jest dłuższe wzdłuż x niż wzdłuż z.
    const xs = rogi.map((r) => r.x);
    const zs = rogi.map((r) => r.z);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(3);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(2);
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(10, 6);
  });

  it('auto skierowane skosem w krawędź po 10 s nadal jest na drodze, a otarcie je spowalnia', () => {
    let stan = nowyStan({ x: 0, z: -10, kierunek: Math.PI / 6 });
    for (let t = 0; t < 10; t += DT) {
      stan = krokPoDrodze(stan, GAZ, DT, siec);
      oczekujCalegoAutaNaDrodze(stan);
    }
    // Bez krawędzi auto po 10 s gazu jechałoby ponad 40 m/s.
    expect(stan.predkosc).toBeGreaterThan(0);
    expect(stan.predkosc).toBeLessThan(10);
  });

  it('uderzenie w krawędź nie obraca auta: bez skrętu kierunek zostaje taki sam', () => {
    for (const kat of [Math.PI / 12, Math.PI / 6, Math.PI / 3, Math.PI / 2]) {
      let stan = nowyStan({ x: 0, z: -10, kierunek: kat });
      for (let t = 0; t < 6; t += DT) stan = krokPoDrodze(stan, GAZ, DT, siec);
      expect(stan.kierunek).toBeCloseTo(kat, 9);
      oczekujCalegoAutaNaDrodze(stan);
    }
  });

  it('auto jadące prosto w koniec ślepej ulicy odbija się i zostaje na drodze', () => {
    let stan = nowyStan({ x: 0, z: -200, kierunek: 0 });
    let odbilo = false;
    for (let t = 0; t < 10; t += DT) {
      const przed = stan.predkosc;
      stan = krokPoDrodze(stan, GAZ, DT, siec);
      oczekujCalegoAutaNaDrodze(stan);
      if (przed > 10 && stan.predkosc < 0) odbilo = true;
    }
    expect(odbilo).toBe(true);
  });

  it('cofanie w krawędź też zatrzymuje auto na drodze', () => {
    let stan = nowyStan({ x: 0, z: -100, kierunek: Math.PI / 2 });
    for (let t = 0; t < 10; t += DT) {
      stan = krokPoDrodze(stan, { gaz: 0, hamulec: 1, skret: 0 }, DT, siec);
      oczekujCalegoAutaNaDrodze(stan);
    }
  });

  it('jazda środkiem drogi nie różni się od zwykłej fizyki', () => {
    let stan = nowyStan({ x: 0, z: -10, kierunek: 0 });
    for (let t = 0; t < 3; t += DT) stan = krokPoDrodze(stan, GAZ, DT, siec);
    expect(stan.x).toBeCloseTo(0, 6);
    expect(stan.predkosc * 3.6).toBeGreaterThan(100);
  });
});

describe('wrocNaDroge', () => {
  it('stawia auto na osi najbliższej drogi z prędkością 0', () => {
    const jadace = { ...nowyStan({ x: 2, z: -50, kierunek: 0.3 }), predkosc: 20, skret: 1 };
    const stan = wrocNaDroge(jadace, siec);
    expect(stan.x).toBeCloseTo(0, 6);
    expect(stan.z).toBeCloseTo(-50, 6);
    expect(stan.predkosc).toBe(0);
    expect(stan.skret).toBe(0);
  });

  it('ustawia auto wzdłuż drogi, przodem w tę stronę, w którą było zwrócone', () => {
    const naPolnoc = wrocNaDroge(nowyStan({ x: 2, z: -50, kierunek: 0.3 }), siec);
    const naPoludnie = wrocNaDroge(nowyStan({ x: 2, z: -50, kierunek: Math.PI - 0.3 }), siec);
    expect(Math.cos(naPolnoc.kierunek)).toBeCloseTo(1, 6);
    expect(Math.cos(naPoludnie.kierunek)).toBeCloseTo(-1, 6);
  });
});

describe('krokPoDrodze na moście', () => {
  const most = utworzSiec([
    { rodzaj: 'residential', szerokosc: 6, most: true, punkty: [{ x: 0, z: 0 }, { x: 0, z: -300 }] },
  ]);

  it('na moście ściana stoi przy samej krawędzi jezdni, bez pobocza', () => {
    let stan = nowyStan({ x: 0, z: -100, kierunek: Math.PI / 6 });
    for (let i = 0; i < 600; i++) stan = krokPoDrodze(stan, { gaz: 1, hamulec: 0, skret: 0 }, 1 / 60, most);
    for (const rog of obrysAuta(stan)) {
      expect(most.odlegloscDoKrawedzi(rog.x, rog.z)).toBeGreaterThanOrEqual(-1e-6);
    }
  });
});
