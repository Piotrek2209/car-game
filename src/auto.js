// Wczytywanie modelu auta przygotowanego komendą „npm run auto”
// oraz to, czego w modelu nie ma: wnętrze, cień pod autem i ruch kół.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NAD_TERENEM } from './wstegi.js';

const MAX_SKRET_KOL = 0.42; // radiany, ok. 24°
const ODCHYLENIE_OPARCIA = 0.42; // radiany do tyłu, ok. 24°

const CIEMNE = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.85 });
const SKORUPA = new THREE.MeshStandardMaterial({ color: '#0b0c0d', roughness: 0.95, side: THREE.BackSide });
const SKORA = new THREE.MeshStandardMaterial({ color: '#e9e5dc', roughness: 0.55 });
const DREWNO = new THREE.MeshStandardMaterial({ color: '#b9966b', roughness: 0.5 });
const EKRAN = new THREE.MeshStandardMaterial({
  color: '#05070a',
  roughness: 0.15,
  emissive: '#3f6f9c',
  emissiveIntensity: 0.55,
});

function bryla(material, [szer, wys, dl], [x, y, z], pochylenie = 0, zaokraglenie = 0.04) {
  const r = Math.min(zaokraglenie, szer / 2, wys / 2, dl / 2);
  const m = new THREE.Mesh(new RoundedBoxGeometry(szer, wys, dl, 3, r), material);
  m.position.set(x, y, z);
  m.rotation.x = pochylenie;
  return m;
}

// Kubełkowy fotel ze zintegrowanym zagłówkiem: jasna skóra w ciemnej skorupie.
function fotel(x, z, skala = 1) {
  const f = new THREE.Group();
  f.add(bryla(CIEMNE, [0.5, 0.1, 0.52], [0, 0.05, 0]));
  f.add(bryla(SKORA, [0.4, 0.09, 0.46], [0, 0.11, -0.01], 0.06, 0.04));
  for (const bok of [-1, 1]) f.add(bryla(SKORA, [0.07, 0.13, 0.44], [bok * 0.22, 0.13, -0.01], 0, 0.03));

  // Oparcie obraca się wokół dolnej krawędzi, więc odchylenie nie odrywa go od siedziska.
  const oparcie = new THREE.Group();
  oparcie.add(bryla(CIEMNE, [0.48, 0.66, 0.09], [0, 0.33, 0.03]));
  oparcie.add(bryla(SKORA, [0.36, 0.5, 0.08], [0, 0.29, -0.025], 0, 0.035));
  for (const bok of [-1, 1]) oparcie.add(bryla(SKORA, [0.07, 0.44, 0.1], [bok * 0.2, 0.28, -0.03], 0, 0.03));
  oparcie.add(bryla(SKORA, [0.24, 0.17, 0.08], [0, 0.6, -0.02], 0, 0.035));
  oparcie.position.set(0, 0.1, 0.22);
  oparcie.rotation.x = ODCHYLENIE_OPARCIA;
  f.add(oparcie);

  f.position.set(x, 0.24, z);
  f.scale.setScalar(skala);
  return f;
}

// Kierownica typu „wolant”: prostokątna, spłaszczona u góry i u dołu.
function wolant() {
  const w = new THREE.Group();
  w.add(bryla(CIEMNE, [0.3, 0.035, 0.035], [0, 0.07, 0], 0, 0.015));
  w.add(bryla(CIEMNE, [0.3, 0.035, 0.035], [0, -0.07, 0], 0, 0.015));
  for (const bok of [-1, 1]) w.add(bryla(CIEMNE, [0.04, 0.175, 0.04], [bok * 0.15, 0, 0], 0, 0.018));
  w.add(bryla(CIEMNE, [0.12, 0.09, 0.05], [0, 0, 0.01], 0, 0.02));
  const kolumna = bryla(CIEMNE, [0.06, 0.06, 0.3], [0, 0, -0.16], 0, 0.02);
  w.add(kolumna);
  w.position.set(-0.37, 0.66, -0.5);
  w.rotation.x = -0.35;
  return w;
}

// Model to pusta skorupa. Żeby przez szyby nie było widać drogi na wylot,
// dokładamy ciemną wewnętrzną stronę karoserii i wnętrze w stylu Tesli:
// niska deska z listwą, duży pionowy ekran, wolant, tunel środkowy i fotele 2+2.
function zbudujWnetrze(karoseria) {
  const wnetrze = new THREE.Group();
  wnetrze.add(new THREE.Mesh(karoseria.geometry, SKORUPA));
  wnetrze.add(bryla(CIEMNE, [1.5, 0.05, 2.3], [0, 0.22, 0.05], 0, 0.02)); // podłoga
  wnetrze.add(bryla(CIEMNE, [1.42, 0.16, 0.36], [0, 0.6, -0.8], 0, 0.06)); // deska
  wnetrze.add(bryla(DREWNO, [1.38, 0.03, 0.05], [0, 0.6, -0.615], 0, 0.012)); // listwa
  wnetrze.add(bryla(CIEMNE, [0.24, 0.18, 1.55], [0, 0.33, -0.05], 0, 0.05)); // tunel
  wnetrze.add(bryla(CIEMNE, [0.27, 0.4, 0.035], [0, 0.6, -0.56], -0.5, 0.015)); // obudowa ekranu
  wnetrze.add(bryla(EKRAN, [0.24, 0.37, 0.02], [0, 0.603, -0.552], -0.5, 0.008)); // ekran
  wnetrze.add(wolant());
  for (const x of [-0.37, 0.37]) {
    wnetrze.add(fotel(x, -0.12));
    wnetrze.add(fotel(x * 0.92, 0.62, 0.78));
  }
  return wnetrze;
}

// Miękka ciemna plama pod autem, która „przykleja” je do drogi.
function zbudujCien() {
  const plotno = document.createElement('canvas');
  plotno.width = plotno.height = 128;
  const ctx = plotno.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 20, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const cien = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 5.2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(plotno),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    }),
  );
  cien.rotation.x = -Math.PI / 2;
  cien.position.y = 0.075;
  cien.name = 'cien';
  return cien;
}

export async function wczytajAuto() {
  const gltf = await new GLTFLoader().loadAsync('/modele/roadster.glb');
  const auto = gltf.scene;
  let karoseria;
  const kola = [];
  auto.traverse((czesc) => {
    if (czesc.userData.promien) {
      czesc.rotation.order = 'YXZ'; // najpierw skręt koła, potem jego toczenie
      kola.push(czesc);
    }
    if (!czesc.isMesh) return;
    czesc.castShadow = true;
    if (czesc.material.name === 'karoseria') karoseria = czesc;
    if (czesc.material.transparent) {
      // Szkło rysujemy po wnętrzu i bez zapisu głębi, żeby było przez nie widać fotele.
      czesc.material.depthWrite = false;
      czesc.renderOrder = 1;
    }
  });
  if (karoseria) auto.add(zbudujWnetrze(karoseria));
  auto.add(zbudujCien());
  auto.userData.kola = kola;
  return auto;
}

// Toczy koła zgodnie z prędkością i skręca przednie zgodnie z wychyleniem kierownicy.
export function ustawKola(auto, stan, dt) {
  for (const kolo of auto.userData.kola ?? []) {
    kolo.rotation.x -= (stan.predkosc * dt) / kolo.userData.promien;
    if (kolo.userData.skretne) kolo.rotation.y = -stan.skret * MAX_SKRET_KOL;
  }
}

// Rozstaw kół (jak w modelu): na nich auto opiera się o teren.
const OS_PRZEDNIA = 1.21; // m przed środkiem auta
const OS_TYLNA = 1.363; // m za środkiem
const POL_ROZSTAWU = 0.78;
const SZYBKOSC_UKLADANIA = 14; // jak szybko nadwozie dogania pochylenie drogi

// Stawia auto na terenie: wysokość i pochylenie biorą się z wysokości pod czterema kołami.
// Zwraca wysokość, na której stoi środek auta.
export function postawNaTerenie(auto, stan, teren, dt) {
  const sin = Math.sin(stan.kierunek);
  const cos = Math.cos(stan.kierunek);
  // doPrzodu i wPrawo w metrach, liczone od środka auta.
  const pod = (doPrzodu, wPrawo) =>
    teren.wysokosc(
      stan.x + sin * doPrzodu + cos * wPrawo,
      stan.z - cos * doPrzodu + sin * wPrawo,
    );
  const lp = pod(OS_PRZEDNIA, -POL_ROZSTAWU);
  const pp = pod(OS_PRZEDNIA, POL_ROZSTAWU);
  const lt = pod(-OS_TYLNA, -POL_ROZSTAWU);
  const pt = pod(-OS_TYLNA, POL_ROZSTAWU);
  const przod = (lp + pp) / 2;
  const tyl = (lt + pt) / 2;
  const rozstawOsi = OS_PRZEDNIA + OS_TYLNA;
  const y = tyl + ((przod - tyl) * OS_TYLNA) / rozstawOsi;
  const nos = Math.atan2(przod - tyl, rozstawOsi);
  const przechyl = Math.atan2((pp + pt - lp - lt) / 2, 2 * POL_ROZSTAWU);

  const ile = 1 - Math.exp(-SZYBKOSC_UKLADANIA * dt);
  auto.rotation.order = 'YXZ';
  auto.rotation.y = -stan.kierunek;
  auto.rotation.x += (nos - auto.rotation.x) * ile;
  auto.rotation.z += (przechyl - auto.rotation.z) * ile;
  auto.position.set(stan.x, y + NAD_TERENEM, stan.z);
  return y;
}
