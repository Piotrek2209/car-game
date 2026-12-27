// Świat gry złożony z kafli dokładanych i usuwanych podczas jazdy.
// Teren i sieć dróg odpowiadają tak, jakby mapa była jedną całością. Nie zależy od grafiki.
import { kafelPunktu, kluczKafla, ROZMIAR_KAFLA } from './kafle.js';
import { utworzSiec } from './siec.js';
import { nachylenieTerenu, utworzTeren } from './teren.js';
import { przeszkodyKafla, wolnaWsrod } from './zaslony.js';

// Tak blisko brzegu kafla pytamy o drogi także sąsiada (najszersza droga ma 10 m).
const MARGINES = 12; // m

export function utworzSwiat(rozmiar = ROZMIAR_KAFLA) {
  const kafle = new Map(); // klucz → { dane, teren, siec }

  const podPunktem = (x, z) => {
    const { kx, kz } = kafelPunktu(x, z, rozmiar);
    return kafle.get(kluczKafla(kx, kz));
  };

  // Kafle, których drogi mogą sięgać do punktu: jego własny i sąsiedzi tuż za brzegiem.
  function wPoblizu(x, z) {
    const wynik = new Set();
    for (const dx of [-MARGINES, MARGINES]) {
      for (const dz of [-MARGINES, MARGINES]) {
        const kafel = podPunktem(x + dx, z + dz);
        if (kafel) wynik.add(kafel);
      }
    }
    return wynik;
  }

  const wysokosc = (x, z) => podPunktem(x, z)?.teren.wysokosc(x, z) ?? 0;

  function odlegloscDoKrawedzi(x, z) {
    let najlepiej = -Infinity;
    for (const kafel of wPoblizu(x, z)) {
      najlepiej = Math.max(najlepiej, kafel.siec.odlegloscDoKrawedzi(x, z));
    }
    return najlepiej;
  }

  function najblizszaOs(x, z) {
    let najlepsza = null;
    for (const kafel of wPoblizu(x, z)) {
      const os = kafel.siec.najblizszaOs(x, z);
      if (!os) continue;
      const zapas = os.polSzerokosci - os.odleglosc;
      if (!najlepsza || zapas > najlepsza.polSzerokosci - najlepsza.odleglosc) najlepsza = os;
    }
    return najlepsza;
  }

  return {
    // Zwraca teren dodanego kafla (przydaje się przy rysowaniu).
    dodajKafel(dane) {
      const teren = utworzTeren(dane.teren);
      kafle.set(kluczKafla(dane.kx, dane.kz), {
        dane,
        teren,
        siec: utworzSiec(dane.drogi),
        przeszkody: przeszkodyKafla(dane, teren, rozmiar),
        // Prostokąty otaczające wody: szybkie odrzucenie punktów, które na pewno są na lądzie.
        ramkiWod: [...(dane.wody ?? []), ...(dane.cieki ?? []).map((c) => c.p)].map((p) => {
          let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
          for (let i = 0; i < p.length; i += 2) {
            minX = Math.min(minX, p[i]);
            maxX = Math.max(maxX, p[i]);
            minZ = Math.min(minZ, p[i + 1]);
            maxZ = Math.max(maxZ, p[i + 1]);
          }
          return { minX: minX - 6, maxX: maxX + 6, minZ: minZ - 6, maxZ: maxZ + 6 };
        }),
      });
      return teren;
    },
    usunKafel: (klucz) => kafle.delete(klucz),
    maKafel: (klucz) => kafle.has(klucz),
    klucze: () => [...kafle.keys()],
    drogi: () => [...kafle.values()].flatMap((k) => k.dane.drogi),
    teren: {
      wysokosc,
      nachylenie: (x, z, kierunek) => nachylenieTerenu(wysokosc, x, z, kierunek),
    },
    // Czy punkt leży w wodzie: w stawie lub rzece (wielokąt) albo w cieku (wstęga).
    wWodzie(x, z) {
      const kafel = podPunktem(x, z);
      if (!kafel) return false;
      if (!kafel.ramkiWod.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)) return false;
      const dane = kafel.dane;
      for (const w of dane.wody ?? []) {
        let wSrodku = false;
        for (let i = 0, j = w.length - 2; i < w.length; j = i, i += 2) {
          if (w[i + 1] > z !== w[j + 1] > z && x < w[i] + ((z - w[i + 1]) / (w[j + 1] - w[i + 1])) * (w[j] - w[i])) wSrodku = !wSrodku;
        }
        if (wSrodku) return true;
      }
      for (const c of dane.cieki ?? []) {
        for (let i = 0; i < c.p.length - 2; i += 2) {
          const dx = c.p[i + 2] - c.p[i];
          const dz = c.p[i + 3] - c.p[i + 1];
          const t = Math.min(1, Math.max(0, ((x - c.p[i]) * dx + (z - c.p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
          if (Math.hypot(x - c.p[i] - dx * t, z - c.p[i + 1] - dz * t) < c.s / 2 + 1) return true;
        }
      }
      return false;
    },
    // Czy punkt leży w prostokącie otaczającym któryś budynek (z metrowym zapasem).
    wBudynku(x, z) {
      for (const p of podPunktem(x, z)?.przeszkody ?? []) {
        if (x > p.minX - 1 && x < p.maxX + 1 && z > p.minZ - 1 && z < p.maxZ + 1) return true;
      }
      return false;
    },
    // Jaka część odcinka od a do b (0–1) jest wolna od budynków wyższych niż `wysokosc`.
    wolnyWidok(a, b, wysokosc) {
      let wolne = 1;
      for (const kafel of kafle.values()) wolne = Math.min(wolne, wolnaWsrod(kafel.przeszkody, a, b, wysokosc));
      return wolne;
    },
    siec: {
      najblizszaOs,
      odlegloscDoKrawedzi,
      naDrodze: (x, z) => odlegloscDoKrawedzi(x, z) >= 0,
    },
  };
}
