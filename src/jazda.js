// Jazda po sieci dróg: krok fizyki plus niewidzialne ściany na krawędziach.
import { krok, nowyStan, przod } from './fizyka.js';
import { wCentrum } from './geo.js';

// Obrys auta do kolizji, odrobinę mniejszy niż karoseria (4,2 × 1,9 m),
// żeby dało się skręcać w trzymetrowe ścieżki.
const POL_DLUGOSCI = 1.9;
const POL_SZEROKOSCI = 0.85;
// Powyżej tej wartości (ok. 50° do krawędzi) uderzenie liczy się jako czołowe.
const PROG_CZOLOWEGO = 0.75;
const ODBICIE = 0.08; // jaka część prędkości zostaje po uderzeniu czołowym
const MAX_ODBICIE = 1.5; // m/s; szybciej auto nie odskoczy nawet po mocnym uderzeniu
const TARCIE_O_KRAWEDZ = 6; // 1/s; jak szybko otarcie o krawędź wytraca prędkość
const ZAPAS = 0.002; // m; tyle w głąb drogi wsuwamy róg po zderzeniu
const MAX_POPRAWEK = 12;
// Niewidzialna ściana stoi tyle za krawędzią jezdni: można zjechać na pobocze i trawę obok.
// Na mostach ściana zostaje przy samej krawędzi, tam gdzie barierki.
export const POBOCZE = 2; // m
// W centrum jezdnię ogranicza krawężnik: auto może najwyżej o niego zahaczyć.
const PRZY_KRAWEZNIKU = 0.25; // m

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
    const os = siec.najblizszaOs(rog.x, rog.z);
    if (!os || os.odleglosc === 0) continue;
    const margines = os.most ? 0 : wCentrum(rog.x, rog.z) ? PRZY_KRAWEZNIKU : POBOCZE;
    const zapas = os.polSzerokosci + margines - os.odleglosc;
    if (zapas >= 0 || (wynik && zapas >= wynik.zapas)) continue;
    wynik = {
      rx: rog.x - stan.x,
      rz: rog.z - stan.z,
      zapas,
      nx: (rog.x - os.x) / os.odleglosc,
      nz: (rog.z - os.z) / os.odleglosc,
    };
  }
  return wynik;
}

// nachylenie: stok w kierunku jazdy (patrz teren.js); 0 oznacza płaską drogę.
export function krokPoDrodze(stan, wejscie, dt, siec, nachylenie = 0) {
  let nowy = krok(stan, wejscie, dt, nachylenie);
  const uderzenie = najgorszyRog(nowy, siec);
  if (!uderzenie) return nowy;

  // Kierunek, w którym auto faktycznie się porusza (przy cofaniu: do tyłu).
  const zwrot = Math.sign(nowy.predkosc) || 1;
  const p = przod(nowy.kierunek);
  const jx = p.x * zwrot;
  const jz = p.z * zwrot;
  const wSciane = jx * uderzenie.nx + jz * uderzenie.nz;

  // Uderzenie nigdy nie obraca auta: kierunek zmienia tylko kierowca (albo klawisz R).
  if (wSciane > PROG_CZOLOWEGO) {
    const odskok = Math.min(MAX_ODBICIE, Math.abs(nowy.predkosc) * ODBICIE);
    nowy = { ...nowy, predkosc: -zwrot * odskok };
  } else if (wSciane > 0) {
    // Otarcie: auto sunie bokiem po krawędzi i wytraca prędkość, tym szybciej, im ostrzej w nią celuje.
    nowy = { ...nowy, predkosc: nowy.predkosc * Math.exp(-TARCIE_O_KRAWEDZ * wSciane * dt) };
  }

  // Wsuwamy auto z powrotem na drogę, róg po rogu, samym przesunięciem.
  for (let i = 0; i < MAX_POPRAWEK; i++) {
    const rog = najgorszyRog(nowy, siec);
    if (!rog) return nowy;
    const ile = rog.zapas - ZAPAS;
    nowy = { ...nowy, x: nowy.x + rog.nx * ile, z: nowy.z + rog.nz * ile };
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
