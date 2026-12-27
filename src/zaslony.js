// Budynki jako przeszkody dla kamery: sprawdzanie, czy między autem a kamerą stoi ściana.
// Nie zależy od grafiki.

// Jaka część odcinka a→b (0–1) jest wolna, zanim przetnie on obrys wielokąta. 1 = nic nie stoi.
export function wolnaCzesc(a, b, punkty) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let najblizej = 1;
  for (let i = 0; i < punkty.length; i++) {
    const p = punkty[i];
    const q = punkty[(i + 1) % punkty.length];
    const ex = q.x - p.x;
    const ez = q.z - p.z;
    const mianownik = dx * ez - dz * ex;
    if (Math.abs(mianownik) < 1e-9) continue; // równoległe
    const t = ((p.x - a.x) * ez - (p.z - a.z) * ex) / mianownik;
    const u = ((p.x - a.x) * dz - (p.z - a.z) * dx) / mianownik;
    if (t >= 0 && t < najblizej && u >= 0 && u <= 1) najblizej = t;
  }
  return najblizej;
}

// Zamienia bryły kafla (obrys i dach w centymetrach od rogu kafla) na przeszkody:
// obrys w metrach świata, prostokąt otaczający i wysokość szczytu dachu nad poziomem morza gry.
export function przeszkodyKafla(dane, teren, rozmiar) {
  const x0 = dane.kx * rozmiar;
  const z0 = dane.kz * rozmiar;
  return (dane.bryly ?? []).map((b) => {
    const punkty = [];
    let podstawa = -Infinity;
    for (let i = 0; i < b.g.length; i += 2) {
      const p = { x: x0 + b.g[i] / 100, z: z0 + b.g[i + 1] / 100 };
      punkty.push(p);
      podstawa = Math.max(podstawa, teren.wysokosc(p.x, p.z));
    }
    let dach = 0;
    for (const polac of b.d) for (let i = 2; i < polac.length; i += 3) dach = Math.max(dach, polac[i] / 100);
    const xs = punkty.map((p) => p.x);
    const zs = punkty.map((p) => p.z);
    return {
      punkty,
      gora: podstawa + dach,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  });
}

// Wolna część odcinka a→b wśród przeszkód. Budynki niższe niż `wysokosc` nie zasłaniają
// (kamera patrzy ponad ich dachem).
export function wolnaWsrod(przeszkody, a, b, wysokosc) {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minZ = Math.min(a.z, b.z);
  const maxZ = Math.max(a.z, b.z);
  let wolne = 1;
  for (const p of przeszkody) {
    if (p.maxX < minX || p.minX > maxX || p.maxZ < minZ || p.minZ > maxZ || p.gora < wysokosc) continue;
    wolne = Math.min(wolne, wolnaCzesc(a, b, p.punkty));
  }
  return wolne;
}
