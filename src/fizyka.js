// Model jazdy auta: klawisze + czas → nowy stan. Nie zależy od grafiki.
//
// Stan auta: { x, z, kierunek, predkosc, skret }
//   x, z      – metry od rynku (x na wschód, z na południe)
//   kierunek  – radiany; 0 = północ, rośnie przy skręcie w prawo
//   predkosc  – m/s; ujemna oznacza jazdę do tyłu
//   skret     – aktualne wychylenie kół, od -1 (lewo) do 1 (prawo)

const KMH = 1 / 3.6;
export const MAX_PREDKOSC = 150 * KMH;
const PRZYSPIESZENIE = 14; // m/s², daje 100 km/h w ok. 2 s
// Powyżej tej prędkości silnik słabnie, aż przy 150 km/h nie przyspiesza wcale.
const POCZATEK_SLABNIECIA = 100 * KMH;
const HAMOWANIE = 11; // m/s², ze 100 km/h do zera na ok. 35 m
const MAX_WSTECZ = 30 * KMH;
const PRZYSPIESZENIE_WSTECZ = 5;
const OPOR_TOCZENIA = 0.8; // m/s²
const OPOR_POWIETRZA = 0.0012; // 1/m, mnożone przez kwadrat prędkości
const SZYBKOSC_KIEROWNICY = 8; // ile pełnych wychyleń kół na sekundę
const MIN_PROMIEN = 6.5; // m, najciaśniejszy zakręt przy wolnej jeździe
// Największe przyspieszenie boczne, jakie utrzymają opony. Im szybciej jedzie auto,
// tym szerszy łuk musi zatoczyć, żeby go nie przekroczyć.
const PRZYCZEPNOSC = 27; // m/s²
// Jaka część siły bocznej w zakręcie zamienia się w hamowanie (opony trą o asfalt).
const OPOR_W_ZAKRECIE = 0.15;
const GRAWITACJA = 9.81; // m/s²

function ciag(v) {
  const zapas = (MAX_PREDKOSC - v) / (MAX_PREDKOSC - POCZATEK_SLABNIECIA);
  return PRZYSPIESZENIE * Math.max(0, Math.min(1, zapas));
}

export function nowyStan({ x, z, kierunek }) {
  return { x, z, kierunek, predkosc: 0, skret: 0 };
}

export function przod(kierunek) {
  return { x: Math.sin(kierunek), z: -Math.cos(kierunek) };
}

function nowaPredkosc(v, wejscie, dt) {
  if (wejscie.hamulec) {
    // Jadąc do przodu hamujemy; na postoju i przy cofaniu ten sam klawisz to wsteczny.
    if (v > 0) return Math.max(0, v - HAMOWANIE * dt);
    return Math.max(-MAX_WSTECZ, v - PRZYSPIESZENIE_WSTECZ * dt);
  }
  if (wejscie.gaz) {
    if (v < 0) return Math.min(0, v + HAMOWANIE * dt);
    return Math.min(MAX_PREDKOSC, v + ciag(v) * dt);
  }
  const spadek = (OPOR_TOCZENIA + OPOR_POWIETRZA * v * v) * dt;
  return Math.abs(v) <= spadek ? 0 : v - Math.sign(v) * spadek;
}

// Stok ciągnie auto w dół: pod górę odbiera prędkość, z góry jej dodaje.
// Zatrzymane auto stoi w miejscu (jak z włączonym „Hold”), więc samo się nie stoczy.
function zeStokiem(v, nachylenie, dt) {
  if (v === 0 || nachylenie === 0) return v;
  const nowa = v - (GRAWITACJA * nachylenie * dt) / Math.hypot(1, nachylenie);
  if (Math.sign(nowa) !== Math.sign(v)) return 0;
  return Math.max(-MAX_WSTECZ, Math.min(MAX_PREDKOSC, nowa));
}

function zblizDo(wartosc, cel, maxZmiana) {
  return wartosc + Math.max(-maxZmiana, Math.min(maxZmiana, cel - wartosc));
}

// nachylenie: ile metrów w górę na metr jazdy w kierunku, w którym patrzy auto.
export function krok(stan, wejscie, dt, nachylenie = 0) {
  const skret = zblizDo(stan.skret, wejscie.skret, SZYBKOSC_KIEROWNICY * dt);
  let v = zeStokiem(nowaPredkosc(stan.predkosc, wejscie, dt), nachylenie, dt);
  const promien = Math.max(MIN_PROMIEN, (v * v) / PRZYCZEPNOSC);
  const tarcie = ((v * v) / promien) * Math.abs(skret) * OPOR_W_ZAKRECIE * dt;
  v = Math.abs(v) <= tarcie ? 0 : v - Math.sign(v) * tarcie;
  // Ujemna prędkość odwraca obrót, więc przy cofaniu auto skręca jak prawdziwe.
  const kierunek = stan.kierunek + ((v * skret) / promien) * dt;
  const p = przod(kierunek);
  return { x: stan.x + p.x * v * dt, z: stan.z + p.z * v * dt, kierunek, predkosc: v, skret };
}
