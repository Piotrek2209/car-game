import { describe, expect, it } from 'vitest';
import { naZmianePoziomu, podlaczKlawiszePoziomu, poziomGrafiki, ustawPoziom } from './poziom.js';

describe('poziom grafiki', () => {
  it('zaczyna od 0 i przyjmuje tylko wartości od 0 do 9', () => {
    expect(poziomGrafiki()).toBe(0);
    ustawPoziom(4);
    expect(poziomGrafiki()).toBe(4);
    ustawPoziom(25);
    expect(poziomGrafiki()).toBe(9);
    ustawPoziom(-3);
    expect(poziomGrafiki()).toBe(0);
    ustawPoziom('nie liczba');
    expect(poziomGrafiki()).toBe(0);
  });

  it('powiadamia o zmianie, ale nie o ustawieniu tej samej wartości', () => {
    const zmiany = [];
    naZmianePoziomu((p) => zmiany.push(p));
    ustawPoziom(2);
    ustawPoziom(2);
    ustawPoziom(0);
    expect(zmiany).toEqual([2, 0]);
  });

  it('klawisze 0–9 przełączają poziom', () => {
    const sluchacze = {};
    podlaczKlawiszePoziomu({ addEventListener: (nazwa, f) => (sluchacze[nazwa] = f) });
    sluchacze.keydown({ code: 'Digit7' });
    expect(poziomGrafiki()).toBe(7);
    sluchacze.keydown({ code: 'Numpad3' });
    expect(poziomGrafiki()).toBe(3);
    sluchacze.keydown({ code: 'KeyW' });
    expect(poziomGrafiki()).toBe(3);
    sluchacze.keydown({ code: 'Digit0', metaKey: true });
    expect(poziomGrafiki()).toBe(3);
    sluchacze.keydown({ code: 'Digit0' });
    expect(poziomGrafiki()).toBe(0);
  });
});
