// Sieć dróg: odpowiada, czy punkt leży na drodze i jak daleko jest do krawędzi.
// Nie zależy od grafiki.
import { MIN_SZEROKOSC } from './drogi.js';

const KRATKA = 50; // m; odcinki dróg są posortowane w kratki, żeby nie przeszukiwać całej mapy

const klucz = (kx, kz) => `${kx},${kz}`;
const kratka = (v) => Math.floor(v / KRATKA);

// Najbliższy punkt odcinka względem punktu (x, z).
function rzutNaOdcinek(o, x, z) {
  const t = Math.max(0, Math.min(1, ((x - o.ax) * o.dx + (z - o.az) * o.dz) / o.dl2));
  const px = o.ax + o.dx * t;
  const pz = o.az + o.dz * t;
  return { x: px, z: pz, odleglosc: Math.hypot(x - px, z - pz) };
}

export function utworzSiec(drogi) {
  const odcinki = [];
  const kratki = new Map();

  for (const droga of drogi) {
    const pol = Math.max(MIN_SZEROKOSC, droga.szerokosc) / 2;
    for (let i = 0; i < droga.punkty.length - 1; i++) {
      const a = droga.punkty[i];
      const b = droga.punkty[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dl2 = dx * dx + dz * dz;
      if (dl2 === 0) continue;
      const o = { ax: a.x, az: a.z, dx, dz, dl2, pol, most: Boolean(droga.most) };
      odcinki.push(o);
      for (let kx = kratka(Math.min(a.x, b.x) - pol); kx <= kratka(Math.max(a.x, b.x) + pol); kx++) {
        for (let kz = kratka(Math.min(a.z, b.z) - pol); kz <= kratka(Math.max(a.z, b.z) + pol); kz++) {
          const k = klucz(kx, kz);
          if (!kratki.has(k)) kratki.set(k, []);
          kratki.get(k).push(o);
        }
      }
    }
  }

  // Odcinek, w którego pasie punkt siedzi najgłębiej (albo do którego pasa ma najbliżej).
  function najlepszy(kandydaci, x, z) {
    let wynik = null;
    for (const o of kandydaci) {
      const rzut = rzutNaOdcinek(o, x, z);
      const zapas = o.pol - rzut.odleglosc;
      if (!wynik || zapas > wynik.zapas) wynik = { o, rzut, zapas };
    }
    return wynik;
  }

  function odlegloscDoKrawedzi(x, z) {
    const tutaj = kratki.get(klucz(kratka(x), kratka(z)));
    return tutaj ? najlepszy(tutaj, x, z).zapas : -Infinity;
  }

  function najblizszaOs(x, z) {
    const wOkolicy = [];
    for (let kx = kratka(x) - 1; kx <= kratka(x) + 1; kx++) {
      for (let kz = kratka(z) - 1; kz <= kratka(z) + 1; kz++) {
        wOkolicy.push(...(kratki.get(klucz(kx, kz)) ?? []));
      }
    }
    let n = najlepszy(wOkolicy, x, z);
    // Sąsiednie kratki gwarantują trafny wynik tylko dla dróg bliższych niż jedna kratka.
    if (!n || n.rzut.odleglosc > KRATKA) n = najlepszy(odcinki, x, z);
    if (!n) return null;
    return {
      x: n.rzut.x,
      z: n.rzut.z,
      kierunek: Math.atan2(n.o.dx, -n.o.dz),
      polSzerokosci: n.o.pol,
      most: n.o.most,
      odleglosc: n.rzut.odleglosc,
    };
  }

  return {
    najblizszaOs,
    odlegloscDoKrawedzi,
    naDrodze: (x, z) => odlegloscDoKrawedzi(x, z) >= 0,
  };
}
