import * as THREE from 'three';
import { POZIOM_MGLY } from './mgla.js';
import { PrzebiegZacienienia } from './zacienienie.js';
import { KALUZE, POZIOM_KALUZ, utworzLustro } from './kaluze.js';
import { PrzebiegPromieni } from './promienie.js';
import { zbudujPylki } from './pylki.js';
import { utworzTrawe } from './trawa.js';
import { przebiegBarw, przebiegObiektywu } from './film.js';
import { PrzebiegRozmycia } from './rozmycie.js';
import { nowyStan } from './fizyka.js';
import { krokPoDrodze, wrocNaDroge } from './jazda.js';
import { punktStartowy } from './start.js';
import { podlaczKlawiature } from './sterowanie.js';
import { utworzKamereZaAutem } from './kamera.js';
import { zbudujDrogi } from './wstegi.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { naZmianePoziomu, podlaczKlawiszePoziomu, poziomGrafiki, ustawPoziom } from './poziom.js';
import { dodajBrudAuta, odswiezRelief, PODLOZE_AUTA, ustawOtoczenie, zastosujMaterialy } from './relief.js';
import { postawNaTerenie, ustawKola, wczytajAuto } from './auto.js';
import { materialDachow, zbudujTlo, zbudujZiemie } from './ziemia.js';
import { utworzSwiat } from './swiat.js';
import { kafleWZasiegu, kluczKafla, odlegloscDoKafla } from './kafle.js';
import { zbudujTablice } from './tablice.js';
import { MATERIAL_SZYB, zbudujBudynki } from './budynki.js';
import { SWIATLO_OKIEN, wczytajAtlasDomow } from './atlas.js';
import { zbudujDomy } from './domy.js';
import { zbudujBryly } from './bryly.js';
import { CZAS_WODY, MATERIAL_WODY, MGIELKA_WODY, zbudujWode } from './woda.js';
import { zbudujDrzewa } from './drzewa.js';
import { zbudujBarierki } from './barierki.js';
import { zbudujLatarnie } from './latarnie.js';
import { zbudujDetale } from './detale.js';

// Niebo to prawdziwa fotografia (panorama HDRI). Kolor mgiełki i kierunek słońca są z niej odczytane,
// więc cienie padają tak, jak wskazuje słońce na zdjęciu.
const HORYZONT = '#b6b9c6';
const DO_SLONCA = new THREE.Vector3(0.625, 0.612, 0.485).normalize();
const ZASIEG_CIENI = 95; // m wokół auta
const ROZMIAR_MAPY_CIENI = 4096; // punktów na bok; jeden punkt to ok. 5 cm terenu
// Osie mapy cieni (prostopadłe do promieni słońca). Obszar cieni przesuwamy wzdłuż nich
// tylko o całe punkty mapy: inaczej krawędzie cieni drgają przy każdym ruchu auta.
const OS_CIENI_X = new THREE.Vector3(0, 1, 0).cross(DO_SLONCA).normalize();
const OS_CIENI_Y = DO_SLONCA.clone().cross(OS_CIENI_X);
const PUNKT_CIENIA = (2 * ZASIEG_CIENI) / ROZMIAR_MAPY_CIENI;
// Dwa poziomy jakości: niski jest dla słabszych komputerów.
const JAKOSCI = {
  wysoka: { cienie: true, mgla: 0.00095, ladowanie: 1700, piksele: 2, drzewa: 1, ostreZdjecia: true },
  niska: { cienie: false, mgla: 0.0017, ladowanie: 1000, piksele: 1, drzewa: 0.5, ostreZdjecia: false },
};
const KLUCZ_JAKOSCI = 'jakosc';
const MAX_KROK_S = 0.05;
// Mgiełka gęstnieje z odległością, więc kafle pojawiają się już mocno w niej rozmyte.
const ZASIEG_USUWANIA = 2500; // m
const CO_ILE_PORZADKI_S = 0.3;
// Drobne detale (poziom grafiki 1) widać tylko w pobliżu; dalej i tak giną w mgiełce.
const POZIOM_DETALI = 1;
const POZIOM_ZACIENIENIA = 4;
const POZIOM_PROMIENI = 7;
const POZIOM_RUCHU = 8; // pyłki, rozmycie ruchu, ciężka kamera
const POZIOM_FILMU = 9; // filmowe odwzorowanie jasności, korekcja barw, wady obiektywu
// Poświata (poziom 6): rozjaśnia się tylko to, co w buforze HDR jest jaśniejsze od bieli,
// czyli tarcza słońca, odblaski na lakierze i wodzie oraz światła auta.
const POZIOM_POSWIATY = 6;
const SWIATLA_AUTA = { swiatla_tyl: ['#ff2a1a', 6], swiatla_przod: ['#fff2d8', 8] };
const ZASIEG_DETALI = 650; // m

const plotno = document.getElementById('gra');
const komunikat = document.getElementById('komunikat');
const predkosciomierz = document.getElementById('predkosc');
const liczbaKmh = document.getElementById('predkosc-liczba');
const ladowanie = document.getElementById('ladowanie');
const postep = document.getElementById('postep');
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

// Kopuła nieba ze zdjęciem; podąża za kamerą. Plik ma samą górną połowę panoramy,
// a jego dół przechodzi w kolor mgiełki, więc styk z odległym terenem jest niewidoczny.
function zbudujNiebo() {
  const geometria = new THREE.SphereGeometry(2200, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const uv = geometria.attributes.uv;
  // Odwrócenie w poziomie ustawia zdjęcie tak samo jak odbicia w lakierze i wodzie.
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  const zdjecie = new THREE.TextureLoader().load('/tekstury/niebo.jpg');
  zdjecie.colorSpace = THREE.SRGBColorSpace;
  zdjecie.generateMipmaps = false;
  zdjecie.minFilter = THREE.LinearFilter;
  const niebo = new THREE.Mesh(
    geometria,
    new THREE.MeshBasicMaterial({ map: zdjecie, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }),
  );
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
    const miejsca = { okna: [], dachy: [] };
    const ziemia = zbudujZiemie(dane.teren, indeks.najnizej, indeks.najwyzej, klucz, ustawienia.jakosc.ostreZdjecia);
    grupa.add(ziemia);
    if (dane.drogi.length > 0) grupa.add(zbudujDrogi(dane.drogi, teren));
    for (const t of dane.tablice) grupa.add(zbudujTablice(t, teren.wysokosc(t.x, t.z)));
    if (atlasDomow && dane.bryly?.length > 0) {
      // Prawdziwe bryły z pomiaru laserowego: kształt dachu i ścian taki jak w rzeczywistości.
      grupa.add(zbudujBryly(dane, teren, atlasDomow, swiat.siec, materialDachow(ziemia), miejsca));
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
    const latarnie = zbudujLatarnie(dane.drogi, teren, swiat.siec);
    if (latarnie) grupa.add(latarnie);
    const detale = zbudujDetale(dane, teren, swiat.siec, miejsca.okna, miejsca.dachy);
    detale.visible = false; // włącza je pokazDetale, zależnie od poziomu grafiki i odległości
    grupa.userData.detale = detale;
    grupa.add(detale);
    zastosujMaterialy(grupa);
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
    // Pokazuje detale kafli w pobliżu punktu, jeśli poziom grafiki na to pozwala.
    // Zwraca liczbę widocznych kopii (do raportu).
    pokazDetale(x, z) {
      let kopii = 0;
      for (const [klucz, grupa] of narysowane) {
        const [kx, kz] = klucz.split('_').map(Number);
        const detale = grupa.userData.detale;
        detale.visible =
          poziomGrafiki() >= POZIOM_DETALI && odlegloscDoKafla(x, z, kx, kz, indeks.rozmiarKafla) < ZASIEG_DETALI;
        if (detale.visible) kopii += detale.userData.kopii;
      }
      return kopii;
    },
    // Czy wszystkie zamówione kafle są już pobrane i narysowane.
    bezczynne: () => wDrodze.size === 0 && gotowe.length === 0,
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

  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const ustawienia = {
    jakosc: JAKOSCI[localStorage.getItem(KLUCZ_JAKOSCI)] ?? JAKOSCI.wysoka,
  };

  const scena = new THREE.Scene();
  scena.background = new THREE.Color(HORYZONT);
  // Powietrze: blisko obraz jest czysty, a dalekie wzgórza bledną i sinieją jak w rzeczywistości.
  scena.fog = new THREE.FogExp2(HORYZONT, ustawienia.jakosc.mgla);
  const niebo = zbudujNiebo();
  scena.add(niebo);
  // Ciepłe słońce i chłodne światło nieba: cienie są niebieskawe, a nasłonecznione ściany złote.
  const niebosklon = new THREE.HemisphereLight('#b9cef5', '#77705c', 1.05);
  scena.add(niebosklon);
  const slonce = new THREE.DirectionalLight('#ffdfae', 3.4);
  slonce.shadow.mapSize.set(ROZMIAR_MAPY_CIENI, ROZMIAR_MAPY_CIENI);
  slonce.shadow.camera.left = slonce.shadow.camera.bottom = -ZASIEG_CIENI;
  slonce.shadow.camera.right = slonce.shadow.camera.top = ZASIEG_CIENI;
  slonce.shadow.camera.near = 10;
  slonce.shadow.camera.far = 700;
  slonce.shadow.bias = -0.0004;
  slonce.shadow.normalBias = 0.035;
  slonce.shadow.radius = 2.2; // miękka krawędź cienia
  scena.add(slonce, slonce.target, zbudujTlo(indeks.najnizej));

  const swiat = utworzSwiat(indeks.rozmiarKafla);
  const atlasDomow = await wczytajAtlasDomow().catch(() => null);
  const kafle = utworzKafleGry(indeks, swiat, scena, ustawienia, atlasDomow);

  // Pierwsze ładowanie: kafle wokół rynku i model auta, z paskiem postępu.
  // Do testów: adres z „?x=…&z=…” stawia auto na drodze najbliższej podanemu miejscu.
  const parametry = new URLSearchParams(location.search);
  // „kierunek” (radiany, 0 = północ) obraca auto, „level” ustawia poziom grafiki,
  // a „stop” zamraża grę w tej chwili: tak powstają porównywalne zrzuty ekranu.
  const miejsce = parametry.has('x')
    ? { x: Number(parametry.get('x')) || 0, z: Number(parametry.get('z')) || 0, kierunek: 0 }
    : null;
  const zamrozona = parametry.has('stop');
  let zastosujPoziom = null; // ustawiane niżej, gdy istnieją już światła i scena
  ustawPoziom(parametry.get('level') ?? 0);
  podlaczKlawiszePoziomu();
  naZmianePoziomu(() => {
    odswiezRelief();
    zastosujMaterialy(scena);
    zastosujPoziom?.();
  });
  odswiezRelief();
  let wczytujeObrazy = false;
  THREE.DefaultLoadingManager.onStart = () => {
    wczytujeObrazy = true;
  };
  THREE.DefaultLoadingManager.onLoad = () => {
    wczytujeObrazy = false;
  };
  const zadania = [
    ...kafle.zamow(miejsce?.x ?? 0, miejsce?.z ?? 0),
    new HDRLoader().loadAsync('/tekstury/niebo.hdr').catch(() => null),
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
  // W lakierze, szybach i wodzie odbija się to samo sfotografowane niebo.
  const panorama = wyniki.at(-2);
  let odbicia = null;
  if (panorama) {
    panorama.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    odbicia = pmrem.fromEquirectangular(panorama).texture;
    panorama.dispose();
    pmrem.dispose();
  }
  MATERIAL_WODY.envMap = odbicia;
  MATERIAL_SZYB.envMap = odbicia;
  ustawOtoczenie(odbicia);
  const cienPodAutem = auto.getObjectByName('cien');
  auto.traverse((czesc) => {
    if (czesc.isMesh && czesc.material.isMeshStandardMaterial) {
      czesc.material.envMap = odbicia;
      czesc.material.envMapIntensity = 0.7;
      if (!czesc.material.transparent) dodajBrudAuta(czesc.material);
    }
  });
  scena.add(auto);

  const kamera = new THREE.PerspectiveCamera(60, 1, 0.5, 2500);
  const { siec, teren } = swiat;
  let stan = miejsce ? wrocNaDroge(nowyStan(miejsce), siec) : punktStartowy(swiat.drogi());
  if (parametry.has('kierunek')) stan = { ...stan, kierunek: Number(parametry.get('kierunek')) || 0 };
  const klawiatura = podlaczKlawiature({
    naPowrot: () => {
      stan = wrocNaDroge(stan, siec);
    },
  });
  const kameraZaAutem = utworzKamereZaAutem(kamera, stan, plotno, teren, swiat.wolnyWidok);

  // Od poziomu 1 obraz powstaje w buforze HDR (liczby zmiennoprzecinkowe zamiast 8 bitów),
  // a jasność i kolory na ekran przelicza się raz, na samym końcu. Dzięki temu kolejne
  // efekty (poświata, mgła, korekcja barw) mogą pracować na prawdziwych jasnościach.
  // Poziom 0 rysuje prosto na ekran, dokładnie tak jak dotąd.
  const kompozytor = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 2,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType),
    }),
  );
  kompozytor.addPass(new RenderPass(scena, kamera));
  // Głębia właśnie narysowanej klatki, wspólna dla zacienienia, promieni i rozmycia.
  // Dzięki niej sceny nie trzeba rysować drugi raz tylko po to, żeby poznać odległości.
  const GLEBIA_SCENY = { value: null };
  const zapamietajGlebie = new Pass();
  zapamietajGlebie.needsSwap = false;
  zapamietajGlebie.render = (r, cel, zrodlo) => {
    GLEBIA_SCENY.value = zrodlo.depthTexture;
  };
  kompozytor.addPass(zapamietajGlebie);
  // Poziom 4: zacienienie zakątków. Adres z „ao” pokazuje je samo, w czerni i bieli.
  const zacienienie = new PrzebiegZacienienia(kamera, GLEBIA_SCENY);
  zacienienie.pokazSamo = parametry.has('ao');
  kompozytor.addPass(zacienienie);
  // Poziom 7: smugi światła słonecznego. Korzystają z tej samej głębi co zacienienie.
  const promienie = new PrzebiegPromieni(kamera, slonce, GLEBIA_SCENY, DO_SLONCA);
  kompozytor.addPass(promienie);
  // Poziom 8: rozmycie ruchu i cząstki w powietrzu.
  const rozmycie = new PrzebiegRozmycia(kamera, GLEBIA_SCENY);
  kompozytor.addPass(rozmycie);
  const pylki = zbudujPylki();
  scena.add(pylki);
  const trawa = utworzTrawe(swiat);
  scena.add(trawa.siatka);
  let czasPylkow = 0;
  // Łańcuch coraz mniejszych rozmyć: ciasna poświata przy samym źródle i szeroka, słaba dookoła.
  const poswiata = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.06, 0.45, 2.6);
  kompozytor.addPass(poswiata);
  // Tarcza słońca jaśniejsza od bieli: na zdjęciu nieba słońce jest obcięte do zwykłej bieli,
  // więc samo nie dałoby poświaty.
  const tarczaSlonca = new THREE.Mesh(
    new THREE.CircleGeometry(16, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(46, 40, 30), fog: false, depthWrite: false }),
  );
  tarczaSlonca.position.copy(DO_SLONCA).multiplyScalar(2150);
  tarczaSlonca.lookAt(0, 0, 0);
  niebo.add(tarczaSlonca);
  // Poziom 9: korekcja barw przed przeliczeniem jasności na ekran, wady obiektywu po nim.
  const barwy = przebiegBarw();
  kompozytor.addPass(barwy);
  kompozytor.addPass(new OutputPass());
  const obiektyw = przebiegObiektywu();
  kompozytor.addPass(obiektyw);
  const lampyAuta = [];
  auto.traverse((czesc) => {
    const opis = czesc.isMesh && SWIATLA_AUTA[czesc.material.name];
    if (opis && !lampyAuta.some((l) => l.material === czesc.material)) {
      lampyAuta.push({
        material: czesc.material,
        opis,
        kolor: czesc.material.emissive.clone(),
        moc: czesc.material.emissiveIntensity,
      });
    }
  });


  const lustro = utworzLustro();

  function dopasujRozmiar() {
    const { clientWidth: w, clientHeight: h } = plotno;
    renderer.setSize(w, h, false);
    lustro.ustawRozmiar(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    kompozytor.setPixelRatio(renderer.getPixelRatio());
    kompozytor.setSize(w, h);
    kamera.aspect = w / h;
    kamera.updateProjectionMatrix();
  }
  window.addEventListener('resize', dopasujRozmiar);
  dopasujRozmiar();

  // Poziom 3: światło jak w prawdziwy słoneczny dzień. Słońce jest mocniejsze i cieplejsze,
  // a cienie rozjaśnia już nie płaska poświata, tylko słabsze, chłodne światło nieba
  // (to samo sfotografowane niebo odbija się też w błyszczących materiałach).
  // Dzięki temu obraz ma wyraźnie jasną i wyraźnie ciemną część.
  const SWIATLA = [
    { slonce: '#ffdfae', moc: 3.4, niebo: '#b9cef5', ziemia: '#77705c', poswiata: 1.05, ekspozycja: 1, otoczenie: 0 },
    { slonce: '#ffd296', moc: 4.2, niebo: '#9dbcf5', ziemia: '#6a6253', poswiata: 0.66, ekspozycja: 1, otoczenie: 0.4 },
  ];
  zastosujPoziom = () => {
    zacienienie.enabled = poziomGrafiki() >= POZIOM_ZACIENIENIA;
    KALUZE.deszcz.value = poziomGrafiki() >= POZIOM_KALUZ ? 1 : 0;
    promienie.enabled = poziomGrafiki() >= POZIOM_PROMIENI;
    rozmycie.enabled = poziomGrafiki() >= POZIOM_RUCHU;
    rozmycie.maPoprzedni = false;
    pylki.visible = poziomGrafiki() >= POZIOM_RUCHU;
    trawa.siatka.visible = poziomGrafiki() >= POZIOM_DETALI;
    const swieci = poziomGrafiki() >= POZIOM_POSWIATY;
    poswiata.enabled = swieci;
    SWIATLO_OKIEN.value = swieci ? 1 : 0;
    MGIELKA_WODY.value = poziomGrafiki() >= POZIOM_PROMIENI ? 1 : 0;
    tarczaSlonca.visible = swieci;
    for (const lampa of lampyAuta) {
      lampa.material.emissive.set(swieci ? lampa.opis[0] : lampa.kolor);
      lampa.material.emissiveIntensity = swieci ? lampa.opis[1] : lampa.moc;
    }
    const s = SWIATLA[poziomGrafiki() >= POZIOM_MGLY ? 1 : 0];
    slonce.color.set(s.slonce);
    slonce.intensity = s.moc;
    niebosklon.color.set(s.niebo);
    niebosklon.groundColor.set(s.ziemia);
    niebosklon.intensity = s.poswiata;
    // Poziom 9 używa filmowej krzywej ACES: jasne miejsca łagodnie się wypalają zamiast
    // obcinać, a ekspozycja jest dobrana do auta i ulicy, nie do nieba.
    const film = poziomGrafiki() >= POZIOM_FILMU;
    barwy.enabled = film;
    obiektyw.enabled = film;
    renderer.toneMapping = film ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
    renderer.toneMappingExposure = film ? 0.7 : s.ekspozycja;
    scena.environment = s.otoczenie > 0 ? odbicia : null;
    scena.environmentIntensity = s.otoczenie;
    zastosujJakosc();
  };

  // Zmiana jakości działa od razu, bez przeładowania gry.
  function zastosujJakosc() {
    const j = ustawienia.jakosc;
    slonce.castShadow = j.cienie;
    // Bez prawdziwych cieni wraca prosta plama cienia pod autem.
    if (cienPodAutem) cienPodAutem.visible = !j.cienie;
    // Ujemna gęstość włącza mgłę zależną od wysokości (patrz mgla.js).
    scena.fog.density = poziomGrafiki() >= POZIOM_MGLY ? -j.mgla : j.mgla;
    // Od poziomu 1 obraz przechodzi przez kilka przebiegów, więc rysujemy go w nieco
    // mniejszej rozdzielczości: różnicy prawie nie widać, a klatek jest dużo więcej.
    const piksele =
      poziomGrafiki() >= POZIOM_ZACIENIENIA ? Math.min(j.piksele, 1.25) : poziomGrafiki() >= 1 ? Math.min(j.piksele, 1.5) : j.piksele;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, piksele));
    kafle.przerzedzDrzewa(j.drzewa);
    dopasujRozmiar();
  }
  // Na ekranie nie ma już przycisku jakości; przełącza ją klawisz Q (dla słabszych komputerów).
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyQ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const nowa = ustawienia.jakosc === JAKOSCI.wysoka ? 'niska' : 'wysoka';
    ustawienia.jakosc = JAKOSCI[nowa];
    localStorage.setItem(KLUCZ_JAKOSCI, nowa);
    zastosujJakosc();
  });
  zastosujPoziom();

  ladowanie.hidden = true;
  predkosciomierz.hidden = false;
  document.getElementById('panel').hidden = false;
  let klatki = 0;
  let czasKlatek = 0;
  let pokazywaneKmh = -1;
  let doPorzadkow = 0;
  let spokojneKlatki = 0;
  let nrKlatki = 0;

  const zegar = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    // Ograniczenie kroku chroni przed skokiem auta po powrocie do karty.
    const dt = Math.min(zegar.getDelta(), MAX_KROK_S);
    renderer.info.reset(); // licznik rysowań liczymy sami, bo klatka składa się z kilku przebiegów
    const nachylenie = teren.nachylenie(stan.x, stan.z, stan.kierunek);
    // Adres z „jedz” trzyma gaz bez klawiatury: tak mierzy się płynność w czasie jazdy.
    const wejscie = parametry.has('jedz') ? { gaz: 1, hamulec: 0, skret: 0 } : klawiatura.odczytaj();
    if (!zamrozona) stan = krokPoDrodze(stan, wejscie, dt, siec, nachylenie);
    // W zamrożonej grze auto i kamera od razu stoją w miejscu docelowym.
    const wysokoscAuta = postawNaTerenie(auto, stan, teren, zamrozona ? 10 : dt);
    ustawKola(auto, stan, zamrozona ? 0 : dt);
    kameraZaAutem.aktualizuj(stan, zamrozona ? 10 : dt, wysokoscAuta, poziomGrafiki() >= POZIOM_RUCHU);
    if (!zamrozona) czasPylkow += dt;
    CZAS_WODY.value = czasPylkow;
    trawa.czas.value = czasPylkow;
    obiektyw.uniforms.czas.value = czasPylkow;
    pylki.material.uniforms.czas.value = czasPylkow;
    pylki.material.uniforms.srodek.value.copy(kamera.position);
    pylki.material.uniforms.skala.value = renderer.domElement.height * kamera.projectionMatrix.elements[5] * 0.5;
    rozmycie.auto.set(stan.x, wysokoscAuta + 0.6, stan.z);
    niebo.position.copy(kamera.position);
    // Słońce i obszar cieni jadą razem z autem.
    PODLOZE_AUTA.value = wysokoscAuta;
    promienie.poziomZiemi = wysokoscAuta;
    const cel = slonce.target.position.set(stan.x, wysokoscAuta, stan.z);
    const wX = cel.dot(OS_CIENI_X);
    const wY = cel.dot(OS_CIENI_Y);
    cel.addScaledVector(OS_CIENI_X, Math.round(wX / PUNKT_CIENIA) * PUNKT_CIENIA - wX);
    cel.addScaledVector(OS_CIENI_Y, Math.round(wY / PUNKT_CIENIA) * PUNKT_CIENIA - wY);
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
    window.liczbaDetali = kafle.pokazDetale(stan.x, stan.z);
    if (trawa.siatka.visible) trawa.aktualizuj(stan.x, stan.z);

    const kmh = Math.round(Math.abs(stan.predkosc) * 3.6);
    if (kmh !== pokazywaneKmh) {
      pokazywaneKmh = kmh;
      liczbaKmh.textContent = kmh;
    }
    // Poziom 5: najpierw odbicie sceny dla kałuż, potem właściwy obraz.
    // Odbicie odświeżamy co drugą klatkę: w kałuży opóźnienia o jedną klatkę nie widać.
    nrKlatki++;
    if (poziomGrafiki() >= POZIOM_KALUZ && (nrKlatki % 2 === 0 || zamrozona)) {
      lustro.rysuj(renderer, scena, kamera, wysokoscAuta);
    }
    if (poziomGrafiki() === 0) renderer.render(scena, kamera);
    else kompozytor.render();

    // Znak dla skryptu zrzutów: wszystko wczytane i narysowane od kilkunastu klatek.
    spokojneKlatki = kafle.bezczynne() && !wczytujeObrazy ? spokojneKlatki + 1 : 0;
    if (spokojneKlatki === 20) {
      window.rysowanNaKlatke = renderer.info.render.calls;
      window.graGotowa = true;
    }
  });
}

start().catch((blad) => {
  console.error(blad);
  ladowanie.hidden = true;
  pokazKomunikat('Nie ma jeszcze plików mapy. Uruchom w terminalu „npm run mapa” i odśwież stronę.');
});
