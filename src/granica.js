// Granica gminy: sklejanie obwodu, sprawdzanie „w środku czy na zewnątrz”
// i przycinanie dróg do granicy. Nie zależy od grafiki.

const TEN_SAM_PUNKT = 0.01; // m

const tenSam = (a, b) => Math.abs(a.x - b.x) < TEN_SAM_PUNKT && Math.abs(a.z - b.z) < TEN_SAM_PUNKT;

function dlugosc(punkty) {
  let suma = 0;
  for (let i = 0; i < punkty.length - 1; i++) {
    suma += Math.hypot(punkty[i + 1].x - punkty[i].x, punkty[i + 1].z - punkty[i].z);
  }
  return suma;
}

// Skleja kawałki (w dowolnej kolejności i zwrocie) w zamknięte pętle.
// Każda pętla to lista punktów bez powtórzonego końca; niedomknięte resztki są pomijane.
export function zlozPetle(kawalki) {
  const wolne = kawalki.filter((k) => k.length >= 2).map((k) => [...k]);
  const petle = [];
  while (wolne.length > 0) {
    const petla = wolne.pop();
    let dolaczono = true;
    while (dolaczono && !tenSam(petla[0], petla.at(-1))) {
      dolaczono = false;
      for (let i = 0; i < wolne.length; i++) {
        const k = wolne[i];
        if (tenSam(k[0], petla.at(-1))) petla.push(...k.slice(1));
        else if (tenSam(k.at(-1), petla.at(-1))) petla.push(...k.reverse().slice(1));
        else continue;
        wolne.splice(i, 1);
        dolaczono = true;
        break;
      }
    }
    if (petla.length >= 4 && tenSam(petla[0], petla.at(-1))) petle.push(petla.slice(0, -1));
  }
  return petle;
}

// Skleja kawałki granicy i zwraca najdłuższą pętlę.
export function zlozObwod(kawalki) {
  const petle = zlozPetle(kawalki);
  petle.sort((a, b) => dlugosc(b) - dlugosc(a));
  return petle[0] ?? [];
}

// Czy punkt leży wewnątrz obwodu (promień w prawo, liczenie przecięć).
export function wObwodzie(obwod, x, z) {
  let wSrodku = false;
  for (let i = 0, j = obwod.length - 1; i < obwod.length; j = i++) {
    const a = obwod[i];
    const b = obwod[j];
    if (a.z > z !== b.z > z && x < a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x)) {
      wSrodku = !wSrodku;
    }
  }
  return wSrodku;
}

// Miejsce, w którym odcinek a→b przecina obwód, najbliżej punktu a (jako ułamek 0–1 odcinka).
function przeciecie(a, b, obwod) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let najblizej = null;
  for (let i = 0, j = obwod.length - 1; i < obwod.length; j = i++) {
    const c = obwod[j];
    const ex = obwod[i].x - c.x;
    const ez = obwod[i].z - c.z;
    const wyznacznik = dx * ez - dz * ex;
    if (wyznacznik === 0) continue;
    const t = ((c.x - a.x) * ez - (c.z - a.z) * ex) / wyznacznik;
    const u = ((c.x - a.x) * dz - (c.z - a.z) * dx) / wyznacznik;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    if (najblizej === null || t < najblizej) najblizej = t;
  }
  const t = najblizej ?? 0.5;
  return { x: a.x + dx * t, z: a.z + dz * t };
}

// Zostawia z drogi tylko to, co leży wewnątrz obwodu.
// wyjazdy: punkty na granicy z kierunkiem jazdy „na zewnątrz” (0 = północ, jak w fizyce).
export function przytnijDoObwodu(punkty, obwod) {
  const czesci = [];
  const wyjazdy = [];
  let biezaca = null;
  let poprzedni = null;
  let poprzedniWSrodku = false;

  for (const p of punkty) {
    const wSrodku = wObwodzie(obwod, p.x, p.z);
    if (poprzedni && wSrodku !== poprzedniWSrodku) {
      const [zeSrodka, naZewnatrz] = wSrodku ? [p, poprzedni] : [poprzedni, p];
      const g = przeciecie(zeSrodka, naZewnatrz, obwod);
      wyjazdy.push({
        x: g.x,
        z: g.z,
        kierunek: Math.atan2(naZewnatrz.x - zeSrodka.x, -(naZewnatrz.z - zeSrodka.z)),
      });
      if (wSrodku) {
        biezaca = [g];
      } else {
        biezaca.push(g);
        czesci.push(biezaca);
        biezaca = null;
      }
    }
    if (wSrodku) {
      biezaca ??= [];
      biezaca.push(p);
    }
    poprzedni = p;
    poprzedniWSrodku = wSrodku;
  }
  if (biezaca && biezaca.length >= 2) czesci.push(biezaca);
  return { czesci: czesci.filter((c) => c.length >= 2), wyjazdy };
}
