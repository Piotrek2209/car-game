// Geometria wielokątów na płaszczyźnie mapy. Nie zależy od grafiki.
// Wielokąt: lista punktów { x, z } bez powtórzonego końca.
import { wObwodzie } from './granica.js';

export function pole(punkty) {
  let suma = 0;
  for (let i = 0, j = punkty.length - 1; i < punkty.length; j = i++) {
    suma += punkty[j].x * punkty[i].z - punkty[i].x * punkty[j].z;
  }
  return Math.abs(suma) / 2;
}

export function srodek(punkty) {
  let x = 0;
  let z = 0;
  for (const p of punkty) {
    x += p.x;
    z += p.z;
  }
  return { x: x / punkty.length, z: z / punkty.length };
}

// Ucina wielokąt jedną prostą: zostaje strona, dla której wSrodku(p) jest prawdą.
function utnij(punkty, wSrodku, naGranicy) {
  const wynik = [];
  for (let i = 0; i < punkty.length; i++) {
    const a = punkty[i];
    const b = punkty[(i + 1) % punkty.length];
    const aw = wSrodku(a);
    if (aw) wynik.push(a);
    if (aw !== wSrodku(b)) wynik.push(naGranicy(a, b));
  }
  return wynik;
}

const naX = (x) => (a, b) => ({ x, z: a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x) });
const naZ = (z) => (a, b) => ({ x: a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z), z });

// Część wielokąta leżąca w prostokącie { minX, maxX, minZ, maxZ }; pusta lista, gdy nic nie zostaje.
export function przytnijDoProstokata(punkty, { minX, maxX, minZ, maxZ }) {
  let w = punkty;
  w = utnij(w, (p) => p.x >= minX, naX(minX));
  w = utnij(w, (p) => p.x <= maxX, naX(maxX));
  w = utnij(w, (p) => p.z >= minZ, naZ(minZ));
  w = utnij(w, (p) => p.z <= maxZ, naZ(maxZ));
  return w.length >= 3 && pole(w) > 0.01 ? w : [];
}

// Najmniejszy obrócony prostokąt obejmujący wielokąt.
// Zwraca środek (x, z), kąt dłuższego boku (od osi x w stronę osi z), wymiary dl ≥ szer
// oraz wypelnienie: jaką część prostokąta zajmuje wielokąt (1 = sam jest prostokątem).
export function prostokatOtaczajacy(punkty) {
  let najlepszy = null;
  for (let i = 0; i < punkty.length; i++) {
    const a = punkty[i];
    const b = punkty[(i + 1) % punkty.length];
    const dl = Math.hypot(b.x - a.x, b.z - a.z);
    if (dl === 0) continue;
    const ux = (b.x - a.x) / dl;
    const uz = (b.z - a.z) / dl;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of punkty) {
      const u = p.x * ux + p.z * uz;
      const v = -p.x * uz + p.z * ux;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const powierzchnia = (maxU - minU) * (maxV - minV);
    if (najlepszy && powierzchnia >= najlepszy.powierzchnia) continue;
    const su = (minU + maxU) / 2;
    const sv = (minV + maxV) / 2;
    const wzdluzU = maxU - minU >= maxV - minV;
    najlepszy = {
      powierzchnia,
      x: su * ux - sv * uz,
      z: su * uz + sv * ux,
      kat: Math.atan2(uz, ux) + (wzdluzU ? 0 : Math.PI / 2),
      dl: Math.max(maxU - minU, maxV - minV),
      szer: Math.min(maxU - minU, maxV - minV),
    };
  }
  const { powierzchnia, ...prostokat } = najlepszy;
  return { ...prostokat, wypelnienie: powierzchnia > 0 ? pole(punkty) / powierzchnia : 0 };
}

// Przesuwa łamaną w bok: dodatnia odległość to prawa strona patrząc wzdłuż łamanej
// (w układzie gry: jadąc na północ, w prawo jest wschód).
export function odsunLamana(punkty, odleglosc) {
  return punkty.map((p, i) => {
    const a = punkty[Math.max(0, i - 1)];
    const b = punkty[Math.min(punkty.length - 1, i + 1)];
    const dl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: p.x - ((b.z - a.z) / dl) * odleglosc, z: p.z + ((b.x - a.x) / dl) * odleglosc };
  });
}

// Powtarzalna „losowa” liczba 0–1 dla pary liczb całkowitych.
export function los(i, j, ziarno = 0) {
  let h = (i * 374761393 + j * 668265263 + ziarno * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Punkty rozsiane w wielokącie (poza dziurami): jeden na oczko siatki o boku `odstep`,
// przesunięty w nim losowo. Siatka jest wspólna dla całej mapy, więc sąsiednie wielokąty
// nie dublują punktów. Każdy punkt ma też numery oczka (i, j).
export function rozsiejPunkty(obwod, dziury, odstep) {
  const xs = obwod.map((p) => p.x);
  const zs = obwod.map((p) => p.z);
  const wynik = [];
  for (let i = Math.floor(Math.min(...xs) / odstep); i * odstep <= Math.max(...xs); i++) {
    for (let j = Math.floor(Math.min(...zs) / odstep); j * odstep <= Math.max(...zs); j++) {
      const x = (i + los(i, j, 1)) * odstep;
      const z = (j + los(i, j, 2)) * odstep;
      if (!wObwodzie(obwod, x, z) || dziury.some((d) => wObwodzie(d, x, z))) continue;
      wynik.push({ x, z, i, j });
    }
  }
  return wynik;
}
