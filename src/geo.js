// Lokalny układ współrzędnych gry: metry liczone od rynku w Mstowie.
// x rośnie na wschód, z rośnie na południe.

export const RYNEK = { lat: 50.8293619, lon: 19.2856723 };

const PROMIEN_ZIEMI = 6371000;
const NA_RADIANY = Math.PI / 180;
const METRY_NA_STOPIEN = PROMIEN_ZIEMI * NA_RADIANY;
const SKALA_WSCHOD = Math.cos(RYNEK.lat * NA_RADIANY);

export function naMetry(lat, lon) {
  return {
    x: (lon - RYNEK.lon) * METRY_NA_STOPIEN * SKALA_WSCHOD,
    z: -(lat - RYNEK.lat) * METRY_NA_STOPIEN,
  };
}

export function naStopnie(x, z) {
  return {
    lat: RYNEK.lat - z / METRY_NA_STOPIEN,
    lon: RYNEK.lon + x / (METRY_NA_STOPIEN * SKALA_WSCHOD),
  };
}

// Centrum Mstowa: w tym promieniu od rynku ulice mają krawężniki, chodniki i latarnie,
// a domy stoją przy samej ulicy, bez płotów.
export const PROMIEN_CENTRUM = 330; // m
export const wCentrum = (x, z) => Math.hypot(x, z) < PROMIEN_CENTRUM;
