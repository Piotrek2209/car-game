// Strona pomocnicza: oglądanie modelu auta z każdej strony.
// Adres /podglad.html?kat=45&wys=20 ustawia kamerę pod podanym kątem (w stopniach).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { wczytajAuto } from './auto.js';

const plotno = document.getElementById('gra');
const renderer = new THREE.WebGLRenderer({ canvas: plotno, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;

const scena = new THREE.Scene();
scena.background = new THREE.Color('#9cc8ea');
scena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scena.environmentIntensity = 0.6;
const slonce = new THREE.DirectionalLight('#fff4dd', 2);
slonce.position.set(3, 6, 2);
scena.add(slonce);

const ziemia = new THREE.Mesh(
  new THREE.CircleGeometry(12, 48),
  new THREE.MeshStandardMaterial({ color: '#3b3f45', roughness: 0.9 }),
);
ziemia.rotation.x = -Math.PI / 2;
scena.add(ziemia);

// Strzałka pokazuje, gdzie gra uważa, że jest przód auta.
const strzalka = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0.02, -2.4), 1.2, '#ffffff', 0.4, 0.3);
scena.add(strzalka);

const parametry = new URLSearchParams(location.search);
const kat = (Number(parametry.get('kat') ?? 35) * Math.PI) / 180;
const wys = (Number(parametry.get('wys') ?? 18) * Math.PI) / 180;
const odl = Number(parametry.get('odl') ?? 6.5);
const kamera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
kamera.position.set(Math.sin(kat) * Math.cos(wys) * odl, Math.sin(wys) * odl + 0.5, Math.cos(kat) * Math.cos(wys) * odl);
const myszka = new OrbitControls(kamera, plotno);
myszka.target.set(0, 0.5, 0);
myszka.maxPolarAngle = Math.PI / 2 - 0.02;

function dopasujRozmiar() {
  const { clientWidth: w, clientHeight: h } = plotno;
  renderer.setSize(w, h, false);
  kamera.aspect = w / h;
  kamera.updateProjectionMatrix();
}
window.addEventListener('resize', dopasujRozmiar);
dopasujRozmiar();

const model = await wczytajAuto();
scena.add(model);

// Widok techniczny do dopasowywania części: ?orto=bok, gora, przod albo tyl.
// Kadr ma zawsze 5 m szerokości, a kolory pokazują nachylenie powierzchni.
let kameraWidoku = kamera;
const orto = parametry.get('orto');
if (orto) {
  model.traverse((o) => {
    if (o.isMesh) o.material = new THREE.MeshNormalMaterial();
  });
  ziemia.visible = false;
  strzalka.visible = false;
  const pol = 2.5;
  const proporcje = plotno.clientHeight / plotno.clientWidth;
  kameraWidoku = new THREE.OrthographicCamera(-pol, pol, pol * proporcje, -pol * proporcje, 0.1, 50);
  if (orto === 'gora') {
    kameraWidoku.position.set(0, 10, 0);
    kameraWidoku.up.set(1, 0, 0);
    kameraWidoku.lookAt(0, 0, 0);
  } else if (orto === 'przod' || orto === 'tyl') {
    kameraWidoku.position.set(0, 0.5, orto === 'przod' ? -10 : 10);
    kameraWidoku.lookAt(0, 0.5, 0);
  } else {
    kameraWidoku.position.set(10, 0.5, 0);
    kameraWidoku.lookAt(0, 0.5, 0);
  }
  myszka.enabled = false;
}

renderer.setAnimationLoop(() => {
  if (myszka.enabled) myszka.update();
  renderer.render(scena, kameraWidoku);
});
