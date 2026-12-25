import { describe, expect, it } from 'vitest';
import { przytnijDoObwodu, wObwodzie, zlozObwod } from './granica.js';
import { utworzSiec } from './siec.js';

// Założenia:
// - obwód: lista punktów { x, z } zamkniętego wielokąta (ostatni łączy się z pierwszym)
// - zlozObwod skleja kawałki granicy (w dowolnej kolejności i zwrocie) w jeden obwód
// - przytnijDoObwodu(punkty, obwod) → { czesci, wyjazdy }: części drogi leżące w środku
//   oraz miejsca, w których droga wychodzi poza granicę (z kierunkiem „na zewnątrz”)
// - poza zakresem: gminy z dziurami i eksklawami, droga przecinająca granicę dwa razy między sąsiednimi punktami

// Kwadrat 1000 × 1000 m ze środkiem w zerze.
const KWADRAT = [
  { x: -500, z: -500 },
  { x: 500, z: -500 },
  { x: 500, z: 500 },
  { x: -500, z: 500 },
];

describe('zlozObwod', () => {
  it('skleja kawałki podane w dowolnej kolejności i zwrocie', () => {
    const [a, b, c, d] = KWADRAT;
    const obwod = zlozObwod([[c, d], [b, a], [b, c], [d, a]]);
    expect(obwod).toHaveLength(4);
    expect(wObwodzie(obwod, 0, 0)).toBe(true);
    expect(wObwodzie(obwod, 600, 0)).toBe(false);
  });

  it('z kilku pętli wybiera najdłuższą', () => {
    const wyspa = [[{ x: 900, z: 900 }, { x: 910, z: 900 }, { x: 910, z: 910 }, { x: 900, z: 900 }]];
    const obwod = zlozObwod([[...KWADRAT, KWADRAT[0]], ...wyspa]);
    expect(wObwodzie(obwod, 0, 0)).toBe(true);
  });
});

describe('wObwodzie', () => {
  it('odróżnia punkty w środku od punktów na zewnątrz', () => {
    expect(wObwodzie(KWADRAT, 499, -499)).toBe(true);
    expect(wObwodzie(KWADRAT, 501, 0)).toBe(false);
    expect(wObwodzie(KWADRAT, 0, -2000)).toBe(false);
  });
});

describe('przytnijDoObwodu', () => {
  it('drogę leżącą w środku zostawia bez zmian i bez wyjazdów', () => {
    const punkty = [{ x: -100, z: 0 }, { x: 100, z: 0 }];
    const { czesci, wyjazdy } = przytnijDoObwodu(punkty, KWADRAT);
    expect(czesci).toEqual([punkty]);
    expect(wyjazdy).toEqual([]);
  });

  it('drogę wychodzącą na wschód ucina na granicy i zgłasza wyjazd', () => {
    const { czesci, wyjazdy } = przytnijDoObwodu(
      [{ x: 0, z: 0 }, { x: 400, z: 0 }, { x: 800, z: 0 }],
      KWADRAT,
    );
    expect(czesci).toHaveLength(1);
    const koniec = czesci[0].at(-1);
    expect(koniec.x).toBeCloseTo(500);
    expect(koniec.z).toBeCloseTo(0);
    expect(wyjazdy).toHaveLength(1);
    expect(wyjazdy[0].x).toBeCloseTo(500);
    expect(wyjazdy[0].kierunek).toBeCloseTo(Math.PI / 2); // na wschód
  });

  it('droga przelotowa ma dwa wyjazdy, a droga wracająca do gminy dwie części', () => {
    const przelot = przytnijDoObwodu(
      [{ x: -800, z: 10 }, { x: 0, z: 10 }, { x: 800, z: 10 }],
      KWADRAT,
    );
    expect(przelot.czesci).toHaveLength(1);
    expect(przelot.wyjazdy).toHaveLength(2);

    const petla = przytnijDoObwodu(
      [{ x: 400, z: -100 }, { x: 700, z: -100 }, { x: 700, z: 100 }, { x: 400, z: 100 }],
      KWADRAT,
    );
    expect(petla.czesci).toHaveLength(2);
    expect(petla.wyjazdy).toHaveLength(2);
  });

  it('droga w całości poza gminą znika', () => {
    const { czesci } = przytnijDoObwodu([{ x: 600, z: 0 }, { x: 900, z: 0 }], KWADRAT);
    expect(czesci).toEqual([]);
  });

  it('punkt na drodze tuż za granicą gminy jest ścianą', () => {
    const { czesci } = przytnijDoObwodu([{ x: 0, z: 0 }, { x: 800, z: 0 }], KWADRAT);
    const siec = utworzSiec(czesci.map((punkty) => ({ rodzaj: 'primary', szerokosc: 8, punkty })));
    expect(siec.naDrodze(495, 0)).toBe(true);
    expect(siec.naDrodze(506, 0)).toBe(false);
    expect(siec.naDrodze(600, 0)).toBe(false);
  });
});
