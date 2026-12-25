// Pobiera wysokości terenu z bezpłatnych kafelków „Terrarium” (Mapzen / AWS Open Data)
// i układa je w równą siatkę w lokalnych metrach gry.
import { PNG } from 'pngjs';
import { naStopnie } from '../src/geo.js';

const ZOOM = 13; // piksel kafelka to tutaj ok. 12 m
const ROZMIAR = 256;
const ADRES = (x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`;
const PRZEBIEGI_WYGLADZANIA = 2;

// Stopnie → położenie w pikselach mozaiki całego świata.
function naPiksele({ lat, lon }) {
  const n = 2 ** ZOOM * ROZMIAR;
  const fi = (lat * Math.PI) / 180;
  return {
    px: ((lon + 180) / 360) * n,
    py: ((1 - Math.log(Math.tan(fi) + 1 / Math.cos(fi)) / Math.PI) / 2) * n,
  };
}

async function pobierzKafelek(x, y) {
  let ostatniBlad;
  for (let proba = 0; proba < 3; proba++) {
    try {
      const odp = await fetch(ADRES(x, y), { signal: AbortSignal.timeout(30_000) });
      if (!odp.ok) throw new Error(`serwer wysokości odpowiedział kodem ${odp.status}`);
      return PNG.sync.read(Buffer.from(await odp.arrayBuffer()));
    } catch (blad) {
      ostatniBlad = blad;
    }
  }
  throw ostatniBlad;
}

// Źródłowe wysokości mają schodki co metr; uśrednienie z sąsiadami je wygładza.
function wygladz(h, kolumny, wiersze) {
  const wynik = new Float64Array(h.length);
  for (let w = 0; w < wiersze; w++) {
    for (let k = 0; k < kolumny; k++) {
      let suma = 0;
      let ile = 0;
      for (let dw = -1; dw <= 1; dw++) {
        for (let dk = -1; dk <= 1; dk++) {
          const ww = w + dw;
          const kk = k + dk;
          if (ww < 0 || kk < 0 || ww >= wiersze || kk >= kolumny) continue;
          suma += h[ww * kolumny + kk];
          ile++;
        }
      }
      wynik[w * kolumny + k] = suma / ile;
    }
  }
  return wynik;
}

// obszar: { minX, maxX, minZ, maxZ } w metrach od rynku; krok: odstęp siatki w metrach.
// Wysokości w wyniku są liczone względem rynku (rynek = 0).
export async function pobierzWysokosci(obszar, krok) {
  const x0 = Math.floor(obszar.minX / krok) * krok;
  const z0 = Math.floor(obszar.minZ / krok) * krok;
  const kolumny = Math.ceil((obszar.maxX - x0) / krok) + 1;
  const wiersze = Math.ceil((obszar.maxZ - z0) / krok) + 1;

  const kafelki = new Map();
  async function kafelek(tx, ty) {
    const klucz = `${tx}/${ty}`;
    if (!kafelki.has(klucz)) kafelki.set(klucz, pobierzKafelek(tx, ty));
    return kafelki.get(klucz);
  }
  async function piksel(px, py) {
    const png = await kafelek(Math.floor(px / ROZMIAR), Math.floor(py / ROZMIAR));
    const i = ((py % ROZMIAR) * ROZMIAR + (px % ROZMIAR)) * 4;
    return png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256 - 32768;
  }
  async function wysokoscW(x, z) {
    const { px, py } = naPiksele(naStopnie(x, z));
    const ix = Math.floor(px - 0.5);
    const iy = Math.floor(py - 0.5);
    const fx = px - 0.5 - ix;
    const fy = py - 0.5 - iy;
    const [a, b, c, d] = await Promise.all([
      piksel(ix, iy),
      piksel(ix + 1, iy),
      piksel(ix, iy + 1),
      piksel(ix + 1, iy + 1),
    ]);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }

  let h = new Float64Array(kolumny * wiersze);
  for (let w = 0; w < wiersze; w++) {
    for (let k = 0; k < kolumny; k++) {
      h[w * kolumny + k] = await wysokoscW(x0 + k * krok, z0 + w * krok);
    }
  }
  for (let i = 0; i < PRZEBIEGI_WYGLADZANIA; i++) h = wygladz(h, kolumny, wiersze);

  const teren = { x0, z0, krok, kolumny, wiersze };
  const kolRynku = Math.round(-x0 / krok);
  const wierszRynku = Math.round(-z0 / krok);
  const rynekNpm = h[wierszRynku * kolumny + kolRynku];
  return {
    ...teren,
    rynekNpm: Math.round(rynekNpm * 10) / 10,
    wysokosci: Array.from(h, (v) => Math.round((v - rynekNpm) * 100) / 100),
  };
}
