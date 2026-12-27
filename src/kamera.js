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
const OD_SCIANY = 0.6; // m; tyle kamera trzyma się przed ścianą budynku
const MIN_ODLEGLOSC = 1.6; // m; bliżej auta kamera nie podjeżdża
const SZYBKOSC_ODDALANIA = 6; // m/s; po minięciu budynku kamera wraca łagodnie
// „Ciężka” kamera: przy prędkości zostaje odrobinę z tyłu, drży i poszerza pole widzenia.
const PELNA_PREDKOSC = 50; // m/s; przy tej prędkości efekty są najmocniejsze
const ZOSTAJE_W_TYLE = 1.6; // m
const DRZENIE = 0.03; // m
const POLE_WIDZENIA = 60; // stopni
const SZERZEJ_PRZY_PREDKOSCI = 7; // stopni

// wolnyWidok(a, b, wysokosc): jaka część odcinka od auta (a) do kamery (b) jest wolna od budynków.
export function utworzKamereZaAutem(kamera, stan, plotno, teren, wolnyWidok = () => 1) {
  let odleglosc = ODLEGLOSC;
  let czas = 0;
  let rozped = 0; // wygładzona prędkość 0–1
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
    // ciezka: czy kamera ma bezwładność (poziom grafiki 8).
    aktualizuj(stan, dt, wysokoscAuta, ciezka = false) {
      czas += dt;
      const cel = ciezka ? Math.min(1, Math.abs(stan.predkosc) / PELNA_PREDKOSC) : 0;
      rozped += (cel - rozped) * (1 - Math.exp(-2.5 * dt));
      const roznica = Math.atan2(Math.sin(stan.kierunek - kat), Math.cos(stan.kierunek - kat));
      kat += roznica * (1 - Math.exp(-SZYBKOSC_DOGANIANIA * dt));

      if (!przeciaga && Math.abs(stan.predkosc) > PREDKOSC_POWROTU) {
        const zostaje = Math.exp(-SZYBKOSC_POWROTU * dt);
        // Najkrótszą drogą, żeby po kilku obrotach kamera nie odkręcała się w kółko.
        obrot = Math.atan2(Math.sin(obrot), Math.cos(obrot)) * zostaje;
        pochylenie = POCHYLENIE + (pochylenie - POCHYLENIE) * zostaje;
      }

      const p = przod(kat + obrot);
      // Kamera nie wchodzi w budynki: gdy między nią a autem stoi ściana, podjeżdża bliżej auta.
      const pelnyTyl = Math.cos(pochylenie) * ODLEGLOSC;
      const wolne = wolnyWidok(
        { x: stan.x, z: stan.z },
        { x: stan.x - p.x * (pelnyTyl + OD_SCIANY), z: stan.z - p.z * (pelnyTyl + OD_SCIANY) },
        wysokoscAuta + WYSOKOSC_CELU + Math.sin(pochylenie) * ODLEGLOSC,
      );
      const dozwolona =
        wolne < 1 ? Math.max(MIN_ODLEGLOSC, ((pelnyTyl + OD_SCIANY) * wolne - OD_SCIANY) / Math.cos(pochylenie)) : ODLEGLOSC;
      // Zbliżenie jest natychmiastowe, oddalenie płynne.
      odleglosc = Math.min(dozwolona + rozped * ZOSTAJE_W_TYLE * (wolne < 1 ? 0 : 1), odleglosc + SZYBKOSC_ODDALANIA * dt);
      const wTyl = Math.cos(pochylenie) * odleglosc;
      const x = stan.x - p.x * wTyl;
      const z = stan.z - p.z * wTyl;
      const y = wysokoscAuta + WYSOKOSC_CELU + Math.sin(pochylenie) * odleglosc;
      const drzenie = rozped * rozped * DRZENIE;
      kamera.position.set(
        x + Math.sin(czas * 31) * drzenie,
        Math.max(y, teren.wysokosc(x, z) + MIN_NAD_ZIEMIA) + Math.sin(czas * 43 + 1.3) * drzenie,
        z + Math.sin(czas * 37 + 0.7) * drzenie,
      );
      const pole = POLE_WIDZENIA + rozped * SZERZEJ_PRZY_PREDKOSCI;
      if (Math.abs(kamera.fov - pole) > 0.01) {
        kamera.fov = pole;
        kamera.updateProjectionMatrix();
      }
      kamera.lookAt(stan.x, wysokoscAuta + WYSOKOSC_CELU, stan.z);
    },
  };
}
