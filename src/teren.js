// Ukształtowanie terenu: siatka wysokości → wysokość i nachylenie w dowolnym punkcie.
// Nie zależy od grafiki.
//
// Dane: { x0, z0, krok, kolumny, wiersze, wysokosci }
//   x0, z0     – położenie pierwszego węzła siatki (metry od rynku)
//   krok       – odstęp między węzłami w metrach
//   wysokosci  – wiersz po wierszu (z rośnie), w wierszu x rośnie; metry względem rynku
//
// Każda komórka siatki to dwa płaskie trójkąty przedzielone przekątną od rogu (x+1, z)
// do rogu (x, z+1). Rysowany teren używa tego samego podziału, więc wysokość stąd
// zgadza się co do milimetra z tym, co widać na ekranie.
import { przod } from './fizyka.js';

const ODCINEK_POMIARU = 1; // m w każdą stronę przy liczeniu nachylenia

export function utworzTeren({ x0, z0, krok, kolumny, wiersze, wysokosci }) {
  const h = (kol, wiersz) => wysokosci[wiersz * kolumny + kol];

  function wysokosc(x, z) {
    const gx = Math.max(0, Math.min(kolumny - 1, (x - x0) / krok));
    const gz = Math.max(0, Math.min(wiersze - 1, (z - z0) / krok));
    const kol = Math.min(kolumny - 2, Math.floor(gx));
    const wiersz = Math.min(wiersze - 2, Math.floor(gz));
    const fx = gx - kol;
    const fz = gz - wiersz;
    const h10 = h(kol + 1, wiersz);
    const h01 = h(kol, wiersz + 1);
    if (fx + fz <= 1) {
      const h00 = h(kol, wiersz);
      return h00 + fx * (h10 - h00) + fz * (h01 - h00);
    }
    const h11 = h(kol + 1, wiersz + 1);
    return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
  }

  const nachylenie = (x, z, kierunek) => nachylenieTerenu(wysokosc, x, z, kierunek);

  return { x0, z0, krok, kolumny, wiersze, wysokosci, wysokosc, nachylenie };
}

// Ile metrów w górę przypada na metr jazdy w danym kierunku (0,1 = podjazd 10%).
// wysokosc: funkcja (x, z) → wysokość terenu.
export function nachylenieTerenu(wysokosc, x, z, kierunek) {
  const p = przod(kierunek);
  const dx = p.x * ODCINEK_POMIARU;
  const dz = p.z * ODCINEK_POMIARU;
  return (wysokosc(x + dx, z + dz) - wysokosc(x - dx, z - dz)) / (2 * ODCINEK_POMIARU);
}
