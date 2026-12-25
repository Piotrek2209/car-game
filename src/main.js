import * as THREE from 'three';
import { nowyStan } from './fizyka.js';
import { krokPoDrodze, wrocNaDroge } from './jazda.js';
import { punktStartowy } from './start.js';
import { podlaczKlawiature } from './sterowanie.js';
import { utworzKamereZaAutem } from './kamera.js';
import { zbudujDrogi } from './wstegi.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { postawNaTerenie, ustawKola, wczytajAuto } from './auto.js';
import { zbudujTlo, zbudujZiemie } from './ziemia.js';
import { utworzSwiat } from './swiat.js';
import { kafleWZasiegu, kluczKafla, odlegloscDoKafla } from './kafle.js';
import { zbudujTablice } from './tablice.js';
import { MATERIAL_SZYB, zbudujBudynki } from './budynki.js';
import { wczytajAtlasDomow } from './atlas.js';
import { zbudujDomy } from './domy.js';
import { zbudujBryly } from './bryly.js';
import { MATERIAL_WODY, zbudujWode } from './woda.js';
import { gradientNieba } from './tekstury.js';
import { zbudujDrzewa } from './drzewa.js';
import { zbudujBarierki } from './barierki.js';

const ZENIT = '#2f6fc0';
const HORYZONT = '#cfe1ee';
// Kierunek, z którego świeci słońce (wysoko, od południowego wschodu).
const DO_SLONCA = new THREE.Vector3(0.45, 0.72, 0.53).normalize();
const ZASIEG_CIENI = 110; // m wokół auta
// Dwa poziomy jakości: niski jest dla słabszych komputerów.
const JAKOSCI = {
  wysoka: { cienie: true, mgla: 1500, ladowanie: 1700, piksele: 2, drzewa: 1 },
  niska: { cienie: false, mgla: 800, ladowanie: 1000, piksele: 1, drzewa: 0.5 },
};
const KLUCZ_JAKOSCI = 'jakosc';
const MAX_KROK_S = 0.05;
// Mgła kończy się na 1500 m, więc kafle pojawiają się, zanim będzie je widać.
const ZASIEG_USUWANIA = 2500; // m
const CO_ILE_PORZADKI_S = 0.3;

const plotno = document.getElementById('gra');
const komunikat = document.getElementById('komunikat');
const predkosciomierz = document.getElementById('predkosc');
const liczbaKmh = document.getElementById('predkosc-liczba');
const ladowanie = document.getElementById('ladowanie');
const postep = document.getElementById('postep');
const przyciskJakosci = document.getElementById('jakosc');
const licznikKlatek = document.getElementById('klatki');

function pokazKomunikat(tekst) {
  komunikat.textContent = tekst;
  komunikat.hidden = false;
}

async function wczytajJson(adres) {
  const odp = await fetch(adres);
  if (!odp.ok || !odp.headers.get('content-type')?.includes('json')) {
    throw new Error(`brak pliku ${adres}`);
  }
  return odp.json();
}

// Zastępcze auto, gdy nie ma jeszcze pliku modelu (przed „npm run auto”).
function zbudujKlocek() {
  const auto = new THREE.Group();
  const nadwozie = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.7, 4.2),
    new THREE.MeshLambertMaterial({ color: '#8f1622' }),
  );
  nadwozie.position.y = 0.65;
  const kabina = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.5, 1.8),
    new THREE.MeshLambertMaterial({ color: '#15181c' }),
  );
  kabina.position.set(0, 1.2, 0.3);
  auto.add(nadwozie, kabina);
  return auto;
}

function przerzedzDrzewa(grupa, udzial) {
  grupa.traverse((czesc) => {
    if (czesc.userData.wszystkie) czesc.count = Math.ceil(czesc.userData.wszystkie * udzial);
  });
}

// Kopuła nieba z gradientem i tarczą słońca; podąża za kamerą.
function zbudujNiebo() {
  const niebo = new THREE.Group();
  niebo.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(2200, 24, 16),
      new THREE.MeshBasicMaterial({
        map: gradientNieba(ZENIT, HORYZONT),
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    ),
  );
  const tarcza = new THREE.Mesh(
    new THREE.CircleGeometry(70, 24),
    new THREE.MeshBasicMaterial({ color: '#fff6d8', fog: false, depthWrite: false }),
  );
  tarcza.position.copy(DO_SLONCA).multiplyScalar(2100);
  tarcza.lookAt(0, 0, 0);
  niebo.add(tarcza);
  niebo.renderOrder = -1;
  return niebo;
}

// Kafle mapy: dogrywa te wokół auta, usuwa odległe i rysuje je w scenie.
function utworzKafleGry(indeks, swiat, scena, ustawienia, atlasDomow) {
  const dostepne = new Set(indeks.kafle);
  const narysowane = new Map(); // klucz → grupa w scenie
  const wDrodze = new Set();
  const gotowe = []; // pobrane, czekają na narysowanie

  function wstaw(dane) {
    const klucz = kluczKafla(dane.kx, dane.kz);
    const teren = swiat.dodajKafel(dane);
    const grupa = new THREE.Group();
    grupa.add(zbudujZiemie(dane.teren, indeks.najnizej, indeks.najwyzej, klucz));
    if (dane.drogi.length > 0) grupa.add(zbudujDrogi(dane.drogi, teren));
    for (const t of dane.tablice) grupa.add(zbudujTablice(t, teren.wysokosc(t.x, t.z)));
    if (atlasDomow && dane.bryly?.length > 0) {
      // Prawdziwe bryły z pomiaru laserowego: kształt dachu i ścian taki jak w rzeczywistości.
      grupa.add(zbudujBryly(dane, teren, atlasDomow));
    } else if (dane.budynki.length > 0) {
      // Zapas, gdy nie ma danych z pomiaru: domy zgadywane z obrysu na mapie.
      let reszta = dane.budynki;
      if (atlasDomow) {
        const domy = zbudujDomy(dane.budynki, teren, swiat.siec, atlasDomow);
        grupa.add(domy.siatka);
        reszta = domy.reszta;
      }
      if (reszta.length > 0) grupa.add(zbudujBudynki(reszta, teren, swiat.siec));
    }
    if (dane.wody.length + dane.cieki.length > 0) grupa.add(zbudujWode(dane.wody, dane.cieki, teren));
    if (dane.drzewa.length > 0) {
      const drzewa = zbudujDrzewa(dane.drzewa, teren);
      przerzedzDrzewa(drzewa, ustawienia.jakosc.drzewa);
      grupa.add(drzewa);
    }
    if (dane.barierki.length > 0) grupa.add(zbudujBarierki(dane.barierki, teren));
    scena.add(grupa);
    narysowane.set(klucz, grupa);
  }

  function usun(klucz) {
    const grupa = narysowane.get(klucz);
    scena.remove(grupa);
    // Materiały i siatki drzew są wspólne dla wszystkich kafli; zwalniamy resztę.
    grupa.traverse((czesc) => {
      if (czesc.isInstancedMesh) czesc.dispose();
      else czesc.geometry?.dispose();
      if (czesc.userData.wlasnyMaterial) {
        czesc.material.userData.zwolniony = true;
        czesc.material.map?.dispose();
        czesc.material.dispose();
      }
    });
    narysowane.delete(klucz);
    swiat.usunKafel(klucz);
  }

  // Zamawia brakujące kafle wokół punktu. Zwraca obietnicę spełnioną, gdy wszystkie dotrą.
  function zamow(x, z) {
    const pobierane = [];
    for (const { kx, kz } of kafleWZasiegu(x, z, ustawienia.jakosc.ladowanie, indeks.rozmiarKafla)) {
      const klucz = kluczKafla(kx, kz);
      if (!dostepne.has(klucz) || narysowane.has(klucz) || wDrodze.has(klucz)) continue;
      wDrodze.add(klucz);
      pobierane.push(
        wczytajJson(`/data/kafle/${klucz}.json`)
          .then((dane) => gotowe.push(dane))
          .finally(() => wDrodze.delete(klucz)),
      );
    }
    return pobierane;
  }

  return {
    zamow,
    // Rysuje pobrane kafle: w trakcie jazdy po jednym na klatkę, żeby gra się nie zacinała.
    wstawGotowe(ile = 1) {
      for (let i = 0; i < ile && gotowe.length > 0; i++) wstaw(gotowe.shift());
    },
    // Po zmianie jakości: pokazuje wszystkie drzewa albo co drugie.
    przerzedzDrzewa(udzial) {
      for (const grupa of narysowane.values()) przerzedzDrzewa(grupa, udzial);
    },
    usunOdlegle(x, z) {
      for (const klucz of narysowane.keys()) {
        const [kx, kz] = klucz.split('_').map(Number);
        if (odlegloscDoKafla(x, z, kx, kz, indeks.rozmiarKafla) > ZASIEG_USUWANIA) usun(klucz);
      }
    },
  };
}

async function start() {
  const indeks = await wczytajJson('/data/gmina.json');

  const renderer = new THREE.WebGLRenderer({ canvas: plotno, antialias: true });
  // Łagodnie ścina najjaśniejsze miejsca, żeby biały lakier nie zlewał się w plamę.
  renderer.toneMapping = THREE.NeutralToneMapping;

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const ustawienia = {
    jakosc: JAKOSCI[localStorage.getItem(KLUCZ_JAKOSCI)] ?? JAKOSCI.wysoka,
  };

  const scena = new THREE.Scene();
  scena.background = new THREE.Color(HORYZONT);
  scena.fog = new THREE.Fog(HORYZONT, 250, ustawienia.jakosc.mgla);
  const niebo = zbudujNiebo();
  scena.add(niebo);
  scena.add(new THREE.HemisphereLight('#cfe2ff', '#8a8468', 1.25));
  const slonce = new THREE.DirectionalLight('#fff1d6', 2.9);
  slonce.shadow.mapSize.set(2048, 2048);
  slonce.shadow.camera.left = slonce.shadow.camera.bottom = -ZASIEG_CIENI;
  slonce.shadow.camera.right = slonce.shadow.camera.top = ZASIEG_CIENI;
  slonce.shadow.camera.near = 10;
  slonce.shadow.camera.far = 700;
  slonce.shadow.bias = -0.0004;
  slonce.shadow.normalBias = 0.06;
  scena.add(slonce, slonce.target, zbudujTlo(indeks.najnizej));

  const swiat = utworzSwiat(indeks.rozmiarKafla);
  const atlasDomow = await wczytajAtlasDomow().catch(() => null);
  const kafle = utworzKafleGry(indeks, swiat, scena, ustawienia, atlasDomow);

  // Pierwsze ładowanie: kafle wokół rynku i model auta, z paskiem postępu.
  // Do testów: adres z „?x=…&z=…” stawia auto na drodze najbliższej podanemu miejscu.
  const parametry = new URLSearchParams(location.search);
  const miejsce = parametry.has('x')
    ? { x: Number(parametry.get('x')) || 0, z: Number(parametry.get('z')) || 0, kierunek: 0 }
    : null;
  const zadania = [
    ...kafle.zamow(miejsce?.x ?? 0, miejsce?.z ?? 0),
    wczytajAuto().catch(() => null),
  ];
  let zrobione = 0;
  for (const zadanie of zadania) {
    zadanie.then(() => {
      zrobione++;
      postep.value = zrobione / zadania.length;
    });
  }
  const wyniki = await Promise.all(zadania);
  kafle.wstawGotowe(Infinity);

  const auto = wyniki.at(-1) ?? zbudujKlocek();
  // Otoczenie odbija się tylko w lakierze i szybach auta, żeby nie rozjaśniać reszty sceny.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const odbicia = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  // Woda odbija samo niebo.
  const scenaNieba = new THREE.Scene();
  scenaNieba.add(zbudujNiebo());
  MATERIAL_WODY.envMap = pmrem.fromScene(scenaNieba, 0, 1, 3000).texture;
  MATERIAL_SZYB.envMap = MATERIAL_WODY.envMap;
  const cienPodAutem = auto.getObjectByName('cien');
  auto.traverse((czesc) => {
    if (czesc.isMesh && czesc.material.isMeshStandardMaterial) {
      czesc.material.envMap = odbicia;
      czesc.material.envMapIntensity = 0.45;
    }
  });
  scena.add(auto);

  const kamera = new THREE.PerspectiveCamera(60, 1, 0.5, 2500);
  const { siec, teren } = swiat;
  let stan = miejsce ? wrocNaDroge(nowyStan(miejsce), siec) : punktStartowy(swiat.drogi());
  const klawiatura = podlaczKlawiature({
    naPowrot: () => {
      stan = wrocNaDroge(stan, siec);
    },
  });
  const kameraZaAutem = utworzKamereZaAutem(kamera, stan, plotno, teren);

  function dopasujRozmiar() {
    const { clientWidth: w, clientHeight: h } = plotno;
    renderer.setSize(w, h, false);
    kamera.aspect = w / h;
    kamera.updateProjectionMatrix();
  }
  window.addEventListener('resize', dopasujRozmiar);
  dopasujRozmiar();

  // Przełącznik jakości działa od razu, bez przeładowania gry.
  function zastosujJakosc() {
    const j = ustawienia.jakosc;
    slonce.castShadow = j.cienie;
    // Bez prawdziwych cieni wraca prosta plama cienia pod autem.
    if (cienPodAutem) cienPodAutem.visible = !j.cienie;
    scena.fog.far = j.mgla;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, j.piksele));
    kafle.przerzedzDrzewa(j.drzewa);
    dopasujRozmiar();
    const wysoka = j === JAKOSCI.wysoka;
    przyciskJakosci.textContent = wysoka ? 'Jakość: wysoka' : 'Jakość: niska';
    przyciskJakosci.setAttribute('aria-pressed', String(wysoka));
  }
  przyciskJakosci.addEventListener('click', () => {
    const nowa = ustawienia.jakosc === JAKOSCI.wysoka ? 'niska' : 'wysoka';
    ustawienia.jakosc = JAKOSCI[nowa];
    localStorage.setItem(KLUCZ_JAKOSCI, nowa);
    zastosujJakosc();
    przyciskJakosci.blur(); // żeby spacja i strzałki nie klikały przycisku podczas jazdy
  });
  zastosujJakosc();

  ladowanie.hidden = true;
  predkosciomierz.hidden = false;
  document.getElementById('panel').hidden = false;
  let klatki = 0;
  let czasKlatek = 0;
  let pokazywaneKmh = -1;
  let doPorzadkow = 0;

  const zegar = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    // Ograniczenie kroku chroni przed skokiem auta po powrocie do karty.
    const dt = Math.min(zegar.getDelta(), MAX_KROK_S);
    const nachylenie = teren.nachylenie(stan.x, stan.z, stan.kierunek);
    stan = krokPoDrodze(stan, klawiatura.odczytaj(), dt, siec, nachylenie);
    const wysokoscAuta = postawNaTerenie(auto, stan, teren, dt);
    ustawKola(auto, stan, dt);
    kameraZaAutem.aktualizuj(stan, dt, wysokoscAuta);
    niebo.position.copy(kamera.position);
    // Słońce i obszar cieni jadą razem z autem.
    slonce.target.position.set(stan.x, wysokoscAuta, stan.z);
    slonce.position.copy(slonce.target.position).addScaledVector(DO_SLONCA, 350);

    klatki++;
    czasKlatek += dt;
    if (czasKlatek >= 0.5) {
      licznikKlatek.textContent = `${Math.round(klatki / czasKlatek)} kl./s`;
      klatki = 0;
      czasKlatek = 0;
    }

    doPorzadkow -= dt;
    if (doPorzadkow <= 0) {
      doPorzadkow = CO_ILE_PORZADKI_S;
      kafle.zamow(stan.x, stan.z);
      kafle.usunOdlegle(stan.x, stan.z);
    }
    kafle.wstawGotowe();

    const kmh = Math.round(Math.abs(stan.predkosc) * 3.6);
    if (kmh !== pokazywaneKmh) {
      pokazywaneKmh = kmh;
      liczbaKmh.textContent = kmh;
    }
    renderer.render(scena, kamera);
  });
}

start().catch((blad) => {
  console.error(blad);
  ladowanie.hidden = true;
  pokazKomunikat('Nie ma jeszcze plików mapy. Uruchom w terminalu „npm run mapa” i odśwież stronę.');
});
