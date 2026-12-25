// Państwowy układ współrzędnych PL-1992 (EPSG:2180), w którym GUGiK podaje swoje dane.
// To odwzorowanie Gaussa-Krügera elipsoidy GRS80: południk środkowy 19°E, skala 0,9993.
// Wzory: szeregi Krügera (dokładność lepsza niż milimetr).

const A = 6378137; // półoś elipsoidy GRS80
const F = 1 / 298.257222101;
const POLUDNIK = (19 * Math.PI) / 180;
const SKALA = 0.9993;
const PRZESUNIECIE_E = 500000;
const PRZESUNIECIE_N = -5300000;

const n = F / (2 - F);
const PROMIEN = (A / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64) * SKALA;
const ALFA = [n / 2 - (2 * n ** 2) / 3 + (5 * n ** 3) / 16, (13 * n ** 2) / 48 - (3 * n ** 3) / 5, (61 * n ** 3) / 240];
const BETA = [n / 2 - (2 * n ** 2) / 3 + (37 * n ** 3) / 96, n ** 2 / 48 + n ** 3 / 15, (17 * n ** 3) / 480];
const DELTA = [2 * n - (2 * n ** 2) / 3 - 2 * n ** 3, (7 * n ** 2) / 3 - (8 * n ** 3) / 5, (56 * n ** 3) / 15];
const NA_RADIANY = Math.PI / 180;

// Stopnie → metry PL-1992: { e (na wschód), n (na północ) }.
export function naPL1992(lat, lon) {
  const fi = lat * NA_RADIANY;
  const dl = lon * NA_RADIANY - POLUDNIK;
  const c = (2 * Math.sqrt(n)) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(fi)) - c * Math.atanh(c * Math.sin(fi)));
  const ksi0 = Math.atan2(t, Math.cos(dl));
  const eta0 = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let ksi = ksi0;
  let eta = eta0;
  ALFA.forEach((a, i) => {
    const j = 2 * (i + 1);
    ksi += a * Math.sin(j * ksi0) * Math.cosh(j * eta0);
    eta += a * Math.cos(j * ksi0) * Math.sinh(j * eta0);
  });
  return { e: PRZESUNIECIE_E + PROMIEN * eta, n: PRZESUNIECIE_N + PROMIEN * ksi };
}

// Metry PL-1992 → stopnie: { lat, lon }.
export function zPL1992(e, nn) {
  const ksi = (nn - PRZESUNIECIE_N) / PROMIEN;
  const eta = (e - PRZESUNIECIE_E) / PROMIEN;
  let ksi0 = ksi;
  let eta0 = eta;
  BETA.forEach((b, i) => {
    const j = 2 * (i + 1);
    ksi0 -= b * Math.sin(j * ksi) * Math.cosh(j * eta);
    eta0 -= b * Math.cos(j * ksi) * Math.sinh(j * eta);
  });
  const chi = Math.asin(Math.sin(ksi0) / Math.cosh(eta0));
  let fi = chi;
  DELTA.forEach((d, i) => {
    fi += d * Math.sin(2 * (i + 1) * chi);
  });
  return { lat: fi / NA_RADIANY, lon: (POLUDNIK + Math.atan2(Math.sinh(eta0), Math.cos(ksi0))) / NA_RADIANY };
}
