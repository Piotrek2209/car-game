// Jazda po sieci dróg: krok fizyki plus niewidzialne ściany na krawędziach.
import { krok, nowyStan, przod } from './fizyka.js';

// Obrys auta do kolizji, odrobinę mniejszy niż karoseria (4,2 × 1,9 m),
// żeby dało się skręcać w trzymetrowe ścieżki.
const POL_DLUGOSCI = 1.9;
const POL_SZEROKOSCI = 0.85;
// Powyżej tej wartości (ok. 50° do krawędzi) uderzenie liczy się jako czołowe.
const PROG_CZOLOWEGO = 0.75;
const ODBICIE = 0.25; // jaka część prędkości zostaje po uderzeniu czołowym
const STRATA_PRZY_OTARCIU = 0.8;
const PREDKOSC_PRZEPYCHANIA = 3; // m/s; wolniej niż to auto nie odbija się, tylko obraca
const OBROT_PRZY_PRZEPYCHANIU = 1.6; // rad/s
const ZAPAS = 0.002; // m; tyle w głąb drogi wsuwamy róg po zderzeniu
const MAX_POPRAWEK = 12;
const UDZIAL_OBROTU = 0.5; // jaką część poprawki załatwia obrót auta zamiast przesunięcia

// Cztery rogi auta w układzie gry.
export function obrysAuta(stan) {
  const p = przod(stan.kierunek);
  // Wektor w prawo od kierunku jazdy.
  const bx = -p.z;
  const bz = p.x;
  const rogi = [];
  for (const wzdluz of [POL_DLUGOSCI, -POL_DLUGOSCI]) {
    for (const wBok of [POL_SZEROKOSCI, -POL_SZEROKOSCI]) {
      rogi.push({ x: stan.x + p.x * wzdluz + bx * wBok, z: stan.z + p.z * wzdluz + bz * wBok });
    }
  }
  return rogi;
}

// Róg, który najbardziej wystaje poza drogę, razem z kierunkiem „w ścianę”.
function najgorszyRog(stan, siec) {
  let wynik = null;
  for (const rog of obrysAuta(stan)) {
    const zapas = siec.odlegloscDoKrawedzi(rog.x, rog.z);
    if (zapas >= 0 || (wynik && zapas >= wynik.zapas)) continue;
    const os = siec.najblizszaOs(rog.x, rog.z);
    if (!os || os.odleglosc === 0) continue;
    wynik = {
      rx: rog.x - stan.x,
      rz: rog.z - stan.z,
      zapas: os.polSzerokosci - os.odleglosc,
      nx: (rog.x - os.x) / os.odleglosc,
      nz: (rog.z - os.z) / os.odleglosc,
    };
  }
  return wynik;
}

export function krokPoDrodze(stan, wejscie, dt, siec) {
  let nowy = krok(stan, wejscie, dt);
  const uderzenie = najgorszyRog(nowy, siec);
  if (!uderzenie) return nowy;

  // Kierunek, w którym auto faktycznie się porusza (przy cofaniu: do tyłu).
  const zwrot = Math.sign(nowy.predkosc) || 1;
  const p = przod(nowy.kierunek);
  const jx = p.x * zwrot;
  const jz = p.z * zwrot;
  const wSciane = jx * uderzenie.nx + jz * uderzenie.nz;

  if (wSciane > PROG_CZOLOWEGO && Math.abs(nowy.predkosc) < PREDKOSC_PRZEPYCHANIA) {
    // Auto stoi nosem w krawędzi i napiera: zamiast odbijać się w kółko,
    // powoli obraca się wzdłuż krawędzi, tak jak przy przepychaniu po ścianie.
    const sx = jx - wSciane * uderzenie.nx;
    const sz = jz - wSciane * uderzenie.nz;
    const wPrawo = (sx * -p.z + sz * p.x) * zwrot;
    const strona = Math.abs(wPrawo) > 0.02 ? Math.sign(wPrawo) : wejscie.skret || 1;
    nowy = { ...nowy, kierunek: nowy.kierunek + strona * OBROT_PRZY_PRZEPYCHANIU * dt };
  } else if (wSciane > PROG_CZOLOWEGO) {
    nowy = { ...nowy, predkosc: -nowy.predkosc * ODBICIE };
  } else if (wSciane > 0) {
    // Otarcie: zostaje tylko ruch wzdłuż krawędzi, a auto ustawia się równolegle do niej.
    const sx = jx - wSciane * uderzenie.nx;
    const sz = jz - wSciane * uderzenie.nz;
    nowy = {
      ...nowy,
      kierunek: Math.atan2(sx * zwrot, -sz * zwrot),
      predkosc: nowy.predkosc * (1 - STRATA_PRZY_OTARCIU * wSciane),
    };
  }

  // Wsuwamy auto z powrotem na drogę, róg po rogu. Część poprawki to przesunięcie,
  // a część obrót wokół środka auta, dzięki czemu wyślizguje się ono z ciasnych miejsc.
  for (let i = 0; i < MAX_POPRAWEK; i++) {
    const rog = najgorszyRog(nowy, siec);
    if (!rog) return nowy;
    const ile = rog.zapas - ZAPAS;
    const dx = rog.nx * ile;
    const dz = rog.nz * ile;
    // Tak przesuwa się ten róg, gdy auto obraca się o jeden radian w prawo.
    const tx = -rog.rz;
    const tz = rog.rx;
    const obrot = ((dx * tx + dz * tz) / (tx * tx + tz * tz)) * UDZIAL_OBROTU;
    nowy = {
      ...nowy,
      x: nowy.x + dx * (1 - UDZIAL_OBROTU * 0.5),
      z: nowy.z + dz * (1 - UDZIAL_OBROTU * 0.5),
      kierunek: nowy.kierunek + obrot,
    };
  }
  if (!najgorszyRog(nowy, siec)) return nowy;
  // Ciasny kąt, z którego nie da się wsunąć: auto zostaje tam, gdzie stało.
  return { ...stan, predkosc: 0, skret: nowy.skret };
}

// Odstawia auto na oś najbliższej drogi: stoi, koła prosto, przodem w dotychczasową stronę.
export function wrocNaDroge(stan, siec) {
  const os = siec.najblizszaOs(stan.x, stan.z);
  if (!os) return stan;
  const zgodnie = Math.cos(stan.kierunek - os.kierunek) >= 0;
  return nowyStan({ x: os.x, z: os.z, kierunek: zgodnie ? os.kierunek : os.kierunek + Math.PI });
}
