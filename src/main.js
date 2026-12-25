import * as THREE from 'three';
import { krokPoDrodze, wrocNaDroge } from './jazda.js';
import { utworzSiec } from './siec.js';
import { punktStartowy } from './start.js';
import { podlaczKlawiature } from './sterowanie.js';
import { utworzKamereZaAutem } from './kamera.js';
import { zbudujDrogi } from './wstegi.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ustawKola, wczytajAuto } from './auto.js';

const NIEBO = '#9cc8ea';
const MAX_KROK_S = 0.05;

const plotno = document.getElementById('gra');
const komunikat = document.getElementById('komunikat');
const predkosciomierz = document.getElementById('predkosc');
const liczbaKmh = document.getElementById('predkosc-liczba');

function pokazKomunikat(tekst) {
  komunikat.textContent = tekst;
  komunikat.hidden = false;
}

async function wczytajDrogi() {
  const odp = await fetch('/data/drogi-centrum.json');
  if (!odp.ok || !odp.headers.get('content-type')?.includes('json')) {
    throw new Error('brak pliku mapy');
  }
  return (await odp.json()).drogi;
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

function start([drogi, modelAuta]) {
  const renderer = new THREE.WebGLRenderer({ canvas: plotno, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  // Łagodnie ścina najjaśniejsze miejsca, żeby biały lakier nie zlewał się w plamę.
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scena = new THREE.Scene();
  scena.background = new THREE.Color(NIEBO);
  scena.fog = new THREE.Fog(NIEBO, 400, 1800);
  scena.add(new THREE.HemisphereLight('#ffffff', '#6f8f5a', 1.6));
  const slonce = new THREE.DirectionalLight('#fff4dd', 1.8);
  slonce.position.set(300, 500, 200);
  scena.add(slonce);

  const ziemia = new THREE.Mesh(
    new THREE.PlaneGeometry(8000, 8000),
    new THREE.MeshLambertMaterial({ color: '#6f9a55' }),
  );
  ziemia.rotation.x = -Math.PI / 2;
  scena.add(ziemia, zbudujDrogi(drogi));

  const auto = modelAuta ?? zbudujKlocek();
  // Otoczenie odbija się tylko w lakierze i szybach auta, żeby nie rozjaśniać reszty sceny.
  const odbicia = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  auto.traverse((czesc) => {
    if (czesc.isMesh && czesc.material.isMeshStandardMaterial) {
      czesc.material.envMap = odbicia;
      czesc.material.envMapIntensity = 0.45;
    }
  });
  scena.add(auto);

  const kamera = new THREE.PerspectiveCamera(60, 1, 0.5, 2500);
  const siec = utworzSiec(drogi);
  let stan = punktStartowy(drogi);
  const klawiatura = podlaczKlawiature({
    naPowrot: () => {
      stan = wrocNaDroge(stan, siec);
    },
  });
  const kameraZaAutem = utworzKamereZaAutem(kamera, stan, plotno);

  function dopasujRozmiar() {
    const { clientWidth: w, clientHeight: h } = plotno;
    renderer.setSize(w, h, false);
    kamera.aspect = w / h;
    kamera.updateProjectionMatrix();
  }
  window.addEventListener('resize', dopasujRozmiar);
  dopasujRozmiar();

  predkosciomierz.hidden = false;
  let pokazywaneKmh = -1;

  const zegar = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    // Ograniczenie kroku chroni przed skokiem auta po powrocie do karty.
    const dt = Math.min(zegar.getDelta(), MAX_KROK_S);
    stan = krokPoDrodze(stan, klawiatura.odczytaj(), dt, siec);
    auto.position.set(stan.x, 0, stan.z);
    auto.rotation.y = -stan.kierunek;
    ustawKola(auto, stan, dt);
    kameraZaAutem.aktualizuj(stan, dt);
    const kmh = Math.round(Math.abs(stan.predkosc) * 3.6);
    if (kmh !== pokazywaneKmh) {
      pokazywaneKmh = kmh;
      liczbaKmh.textContent = kmh;
    }
    renderer.render(scena, kamera);
  });
}

Promise.all([wczytajDrogi(), wczytajAuto().catch(() => null)]).then(start, () =>
  pokazKomunikat('Nie ma jeszcze pliku mapy. Uruchom w terminalu „npm run mapa” i odśwież stronę.'),
);
