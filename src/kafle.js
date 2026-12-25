// Podział mapy na kwadratowe kafle. Nie zależy od grafiki.
// Kafel (kx, kz) obejmuje x od kx·rozmiar do (kx+1)·rozmiar i tak samo z.

export const ROZMIAR_KAFLA = 1000; // m

export const kluczKafla = (kx, kz) => `${kx}_${kz}`;

export function kafelPunktu(x, z, rozmiar = ROZMIAR_KAFLA) {
  return { kx: Math.floor(x / rozmiar), kz: Math.floor(z / rozmiar) };
}

// Miejsca (ułamki 0–1 odcinka), w których współrzędna przechodzi przez linię siatki.
function ciecia(od, doo, rozmiar) {
  const wynik = [];
  if (od === doo) return wynik;
  const [min, max] = od < doo ? [od, doo] : [doo, od];
  for (let linia = Math.floor(min / rozmiar) + 1; linia * rozmiar < max; linia++) {
    if (linia * rozmiar > min) wynik.push((linia * rozmiar - od) / (doo - od));
  }
  return wynik;
}

// Dzieli łamaną na granicach kafli. Wynik: Map klucz kafla → lista kawałków (list punktów).
export function potnijNaKafle(punkty, rozmiar = ROZMIAR_KAFLA) {
  const wynik = new Map();
  let klucz = null;
  let kawalek = null;

  const dopisz = (a, b) => {
    const { kx, kz } = kafelPunktu((a.x + b.x) / 2, (a.z + b.z) / 2, rozmiar);
    const k = kluczKafla(kx, kz);
    if (k !== klucz) {
      klucz = k;
      kawalek = [a];
      if (!wynik.has(k)) wynik.set(k, []);
      wynik.get(k).push(kawalek);
    }
    kawalek.push(b);
  };

  for (let i = 0; i < punkty.length - 1; i++) {
    const a = punkty[i];
    const b = punkty[i + 1];
    const t = [...ciecia(a.x, b.x, rozmiar), ...ciecia(a.z, b.z, rozmiar)].sort((p, q) => p - q);
    let od = a;
    for (const u of t) {
      const p = { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
      if (p.x === od.x && p.z === od.z) continue;
      dopisz(od, p);
      od = p;
    }
    if (b.x !== od.x || b.z !== od.z) dopisz(od, b);
  }
  return wynik;
}

// Kafle, których najbliższy brzeg leży nie dalej niż promień od punktu.
export function kafleWZasiegu(x, z, promien, rozmiar = ROZMIAR_KAFLA) {
  const wynik = [];
  const od = kafelPunktu(x - promien, z - promien, rozmiar);
  const doo = kafelPunktu(x + promien, z + promien, rozmiar);
  for (let kx = od.kx; kx <= doo.kx; kx++) {
    for (let kz = od.kz; kz <= doo.kz; kz++) {
      if (odlegloscDoKafla(x, z, kx, kz, rozmiar) <= promien) wynik.push({ kx, kz });
    }
  }
  return wynik;
}

export function odlegloscDoKafla(x, z, kx, kz, rozmiar = ROZMIAR_KAFLA) {
  const dx = Math.max(kx * rozmiar - x, 0, x - (kx + 1) * rozmiar);
  const dz = Math.max(kz * rozmiar - z, 0, z - (kz + 1) * rozmiar);
  return Math.hypot(dx, dz);
}
