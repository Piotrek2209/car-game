// Świat gry złożony z kafli dokładanych i usuwanych podczas jazdy.
// Teren i sieć dróg odpowiadają tak, jakby mapa była jedną całością. Nie zależy od grafiki.
import { kafelPunktu, kluczKafla, ROZMIAR_KAFLA } from './kafle.js';
import { utworzSiec } from './siec.js';
import { nachylenieTerenu, utworzTeren } from './teren.js';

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
      kafle.set(kluczKafla(dane.kx, dane.kz), { dane, teren, siec: utworzSiec(dane.drogi) });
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
    siec: {
      najblizszaOs,
      odlegloscDoKrawedzi,
      naDrodze: (x, z) => odlegloscDoKrawedzi(x, z) >= 0,
    },
  };
}
