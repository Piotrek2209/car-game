import { describe, it, expect } from 'vitest';
import { krok, nowyStan } from './fizyka.js';

// Założenia:
// - stan auta: { x, z, kierunek, predkosc, skret }; metry, radiany, m/s;
//   kierunek 0 = północ (ujemne z), rośnie przy skręcie w prawo
// - wejście: { gaz: 0..1, hamulec: 0..1, skret: -1..1 }
// - krok(stan, wejscie, dt) zwraca nowy stan i nie zmienia starego
// - ziemia płaska, sucha nawierzchnia, brak przeszkód
// - poza zakresem: nachylenie terenu, krawędzie dróg, poślizg boczny, dt większe niż 0,05 s

const DT = 1 / 60;
const KMH = 3.6;
const GAZ = { gaz: 1, hamulec: 0, skret: 0 };
const HAMULEC = { gaz: 0, hamulec: 1, skret: 0 };
const LUZ = { gaz: 0, hamulec: 0, skret: 0 };

function jedz(stan, wejscie, sekundy) {
  for (let t = 0; t < sekundy - 1e-9; t += DT) stan = krok(stan, wejscie, DT);
  return stan;
}

function zPredkoscia(kmh) {
  return { ...nowyStan({ x: 0, z: 0, kierunek: 0 }), predkosc: kmh / KMH };
}

describe('krok', () => {
  it('pełny gaz rozpędza auto do 100 km/h w 1,8–2,3 s', () => {
    let stan = nowyStan({ x: 0, z: 0, kierunek: 0 });
    let czas = 0;
    while (stan.predkosc * KMH < 100 && czas < 10) {
      stan = krok(stan, GAZ, DT);
      czas += DT;
    }
    expect(czas).toBeGreaterThanOrEqual(1.8);
    expect(czas).toBeLessThanOrEqual(2.3);
  });

  it('po 60 s pełnego gazu auto jedzie prawie 150 km/h i nigdy więcej', () => {
    let stan = nowyStan({ x: 0, z: 0, kierunek: 0 });
    let najwiecej = 0;
    for (let t = 0; t < 60; t += DT) {
      stan = krok(stan, GAZ, DT);
      najwiecej = Math.max(najwiecej, stan.predkosc * KMH);
    }
    expect(najwiecej).toBeLessThanOrEqual(150);
    expect(Math.round(stan.predkosc * KMH)).toBe(150);
  });

  it('hamowanie ze 100 km/h zatrzymuje auto po 30–40 m', () => {
    let stan = zPredkoscia(100);
    for (let i = 0; stan.predkosc > 0 && i < 6000; i++) stan = krok(stan, HAMULEC, DT);
    expect(stan.predkosc).toBe(0);
    const droga = Math.hypot(stan.x, stan.z);
    expect(droga).toBeGreaterThanOrEqual(30);
    expect(droga).toBeLessThanOrEqual(40);
  });

  it('hamulec na postoju włącza wsteczny, najwyżej 30 km/h', () => {
    const stan = jedz(nowyStan({ x: 0, z: 0, kierunek: 0 }), HAMULEC, 20);
    expect(stan.predkosc).toBeLessThan(0);
    expect(Math.round(-stan.predkosc * KMH)).toBe(30);
    expect(stan.z).toBeGreaterThan(0); // startowało przodem na północ, więc cofa na południe
  });

  it('gaz podczas cofania najpierw zatrzymuje auto, potem rusza do przodu', () => {
    const cofa = jedz(nowyStan({ x: 0, z: 0, kierunek: 0 }), HAMULEC, 5);
    const poChwili = jedz(cofa, GAZ, 3);
    expect(poChwili.predkosc).toBeGreaterThan(0);
  });

  it('po puszczeniu gazu auto toczy się, powoli zwalnia i staje', () => {
    const poSekundzie = jedz(zPredkoscia(100), LUZ, 1);
    expect(poSekundzie.predkosc * KMH).toBeLessThan(100);
    expect(poSekundzie.predkosc * KMH).toBeGreaterThan(85);
    const poDlugimCzasie = jedz(zPredkoscia(100), LUZ, 120);
    expect(poDlugimCzasie.predkosc).toBe(0);
  });

  it('skręt w prawo kieruje auto na wschód, w lewo na zachód', () => {
    const wPrawo = jedz(zPredkoscia(30), { gaz: 1, hamulec: 0, skret: 1 }, 1);
    const wLewo = jedz(zPredkoscia(30), { gaz: 1, hamulec: 0, skret: -1 }, 1);
    expect(wPrawo.kierunek).toBeGreaterThan(0);
    expect(wPrawo.x).toBeGreaterThan(0);
    expect(wLewo.kierunek).toBeLessThan(0);
    expect(wLewo.x).toBeLessThan(0);
  });

  it('stojące auto nie obraca się w miejscu', () => {
    const stan = jedz(nowyStan({ x: 0, z: 0, kierunek: 0 }), { gaz: 0, hamulec: 0, skret: 1 }, 2);
    expect(stan.kierunek).toBe(0);
  });

  it('przy stałym skręcie promień zakrętu rośnie wraz z prędkością', () => {
    const promien = (kmh) => {
      // Chwila na wychylenie kół, potem pomiar na krótkim odcinku łuku,
      // zanim auto zdąży wyraźnie zwolnić w zakręcie.
      const a = jedz(zPredkoscia(kmh), { gaz: 0, hamulec: 0, skret: 1 }, 0.2);
      const b = jedz(a, { gaz: 0, hamulec: 0, skret: 1 }, 0.1);
      return Math.hypot(b.x - a.x, b.z - a.z) / (b.kierunek - a.kierunek);
    };
    expect(promien(30)).toBeLessThan(15);
    expect(promien(80)).toBeGreaterThan(promien(30) * 1.5);
    expect(promien(140)).toBeGreaterThan(promien(80) * 1.5);
  });

  it('nie zmienia przekazanego stanu', () => {
    const stan = zPredkoscia(50);
    const kopia = { ...stan };
    krok(stan, { gaz: 1, hamulec: 0, skret: 1 }, DT);
    expect(stan).toEqual(kopia);
  });

  describe('na wzniesieniu', () => {
    const jedzPoStoku = (stan, wejscie, sekundy, nachylenie) => {
      for (let t = 0; t < sekundy - 1e-9; t += DT) stan = krok(stan, wejscie, DT, nachylenie);
      return stan;
    };
    const stoi = () => nowyStan({ x: 0, z: 0, kierunek: 0 });

    it('pod górę auto przyspiesza wolniej niż z góry', () => {
      const podGore = jedzPoStoku(stoi(), GAZ, 1, 0.1).predkosc;
      const poPlaskim = jedzPoStoku(stoi(), GAZ, 1, 0).predkosc;
      const zGory = jedzPoStoku(stoi(), GAZ, 1, -0.1).predkosc;
      expect(podGore).toBeLessThan(poPlaskim - 0.5);
      expect(zGory).toBeGreaterThan(poPlaskim + 0.5);
    });

    it('na luzie pod górę zwalnia szybciej niż po płaskim', () => {
      const podGore = jedzPoStoku(zPredkoscia(60), LUZ, 2, 0.1).predkosc;
      const poPlaskim = jedzPoStoku(zPredkoscia(60), LUZ, 2, 0).predkosc;
      expect(podGore).toBeLessThan(poPlaskim - 1);
    });

    it('zatrzymane auto stoi na stoku i nie stacza się samo', () => {
      const naStoku = jedzPoStoku(stoi(), LUZ, 5, 0.15);
      expect(naStoku.predkosc).toBe(0);
      const poWytraceniu = jedzPoStoku(zPredkoscia(20), LUZ, 30, 0.15);
      expect(poWytraceniu.predkosc).toBe(0);
    });

    it('z górki też nie przekracza 150 km/h', () => {
      let stan = stoi();
      for (let t = 0; t < 60; t += DT) {
        stan = krok(stan, GAZ, DT, -0.2);
        expect(stan.predkosc * KMH).toBeLessThanOrEqual(150 + 1e-6);
      }
    });
  });
});
