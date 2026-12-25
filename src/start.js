// Wybór miejsca, w którym auto zaczyna grę.
import { nowyStan } from './fizyka.js';

export const DLA_AUT = new Set([
  'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service',
]);

// Miejsce startu: punkt na ulicy dla aut leżący najbliżej środka rynku.
export function punktStartowy(drogi) {
  let najlepszy = nowyStan({ x: 0, z: 0, kierunek: 0 });
  let najblizej = Infinity;
  for (const droga of drogi) {
    if (!DLA_AUT.has(droga.rodzaj)) continue;
    for (let i = 0; i < droga.punkty.length - 1; i++) {
      const a = droga.punkty[i];
      const b = droga.punkty[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dl2 = dx * dx + dz * dz;
      if (dl2 === 0) continue;
      const t = Math.max(0.2, Math.min(0.8, -(a.x * dx + a.z * dz) / dl2));
      const x = a.x + dx * t;
      const z = a.z + dz * t;
      const odleglosc = Math.hypot(x, z);
      if (odleglosc < najblizej) {
        najblizej = odleglosc;
        najlepszy = nowyStan({ x, z, kierunek: Math.atan2(dx, -dz) });
      }
    }
  }
  return najlepszy;
}
