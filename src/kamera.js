// Kamera zza auta. Wygładzamy kąt, pod jakim patrzy, a nie jej pozycję,
// dzięki czemu w zakrętach obraz płynie zamiast szarpać.
// Przeciąganie myszą obraca kamerę wokół auta; podczas jazdy wraca ona sama za auto.
import { przod } from './fizyka.js';

const ODLEGLOSC = 10.5;
const WYSOKOSC_CELU = 1.2;
const POCHYLENIE = 0.29; // radiany nad poziomem; daje widok lekko z góry
const MIN_POCHYLENIE = 0.04;
const MAX_POCHYLENIE = 1.35;
const SZYBKOSC_DOGANIANIA = 4;
const CZULOSC_MYSZY = 0.006; // radiany na piksel
const SZYBKOSC_POWROTU = 1.5;
const MIN_NAD_ZIEMIA = 0.8; // m; kamera nie wchodzi pod zbocze
const PREDKOSC_POWROTU = 2; // m/s; wolniej niż to kamera zostaje tam, gdzie ją ustawiono

export function utworzKamereZaAutem(kamera, stan, plotno, teren) {
  let kat = stan.kierunek;
  let obrot = 0;
  let pochylenie = POCHYLENIE;
  let przeciaga = false;

  plotno.style.cursor = 'grab';
  plotno.addEventListener('pointerdown', (e) => {
    przeciaga = true;
    plotno.setPointerCapture(e.pointerId);
    plotno.style.cursor = 'grabbing';
  });
  plotno.addEventListener('pointermove', (e) => {
    if (!przeciaga) return;
    obrot -= e.movementX * CZULOSC_MYSZY;
    pochylenie = Math.max(
      MIN_POCHYLENIE,
      Math.min(MAX_POCHYLENIE, pochylenie + e.movementY * CZULOSC_MYSZY),
    );
  });
  const pusc = () => {
    przeciaga = false;
    plotno.style.cursor = 'grab';
  };
  plotno.addEventListener('pointerup', pusc);
  plotno.addEventListener('pointercancel', pusc);

  return {
    // wysokoscAuta: na jakiej wysokości stoi auto.
    aktualizuj(stan, dt, wysokoscAuta) {
      const roznica = Math.atan2(Math.sin(stan.kierunek - kat), Math.cos(stan.kierunek - kat));
      kat += roznica * (1 - Math.exp(-SZYBKOSC_DOGANIANIA * dt));

      if (!przeciaga && Math.abs(stan.predkosc) > PREDKOSC_POWROTU) {
        const zostaje = Math.exp(-SZYBKOSC_POWROTU * dt);
        // Najkrótszą drogą, żeby po kilku obrotach kamera nie odkręcała się w kółko.
        obrot = Math.atan2(Math.sin(obrot), Math.cos(obrot)) * zostaje;
        pochylenie = POCHYLENIE + (pochylenie - POCHYLENIE) * zostaje;
      }

      const p = przod(kat + obrot);
      const wTyl = Math.cos(pochylenie) * ODLEGLOSC;
      const x = stan.x - p.x * wTyl;
      const z = stan.z - p.z * wTyl;
      const y = wysokoscAuta + WYSOKOSC_CELU + Math.sin(pochylenie) * ODLEGLOSC;
      kamera.position.set(x, Math.max(y, teren.wysokosc(x, z) + MIN_NAD_ZIEMIA), z);
      kamera.lookAt(stan.x, wysokoscAuta + WYSOKOSC_CELU, stan.z);
    },
  };
}
