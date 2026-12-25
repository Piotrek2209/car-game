// Rysowanie drzew: dwa gatunki (sosna i drzewo liściaste), każdy jako jedna siatka
// powielana w wielu miejscach, dzięki czemu tysiące drzew nie spowalniają gry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { listowie } from './tekstury.js';
import { los } from './wielokaty.js';

const UDZIAL_SOSEN = 0.55;
const PIEN = new THREE.Color('#6a5340');
// Odcienie zieleni, którymi różnią się pojedyncze drzewa.
const ZIELENIE_SOSEN = ['#3c6b45', '#2f5a3b', '#456f44'].map((k) => new THREE.Color(k));
const ZIELENIE_LISCI = ['#5f9440', '#4c8038', '#75a04a', '#688a3a'].map((k) => new THREE.Color(k));

// Przygotowuje część drzewa do sklejenia: kolor (biały = przyjmie odcień drzewa)
// i zaokrąglone cieniowanie liczone od środka korony.
function czesc(geometria, kolor, srodekKorony) {
  const g = geometria.toNonIndexed();
  const pozycje = g.attributes.position;
  const kolory = new Float32Array(pozycje.count * 3);
  const normalne = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pozycje.count; i++) {
    // Dół korony jest ciemniejszy, jakby zacieniony przez górę.
    const cien = srodekKorony ? 0.72 + 0.28 * Math.min(1, Math.max(0, (pozycje.getY(i) - srodekKorony.y + 2) / 4)) : 1;
    kolory.set([kolor.r * cien, kolor.g * cien, kolor.b * cien], i * 3);
    if (srodekKorony) {
      v.fromBufferAttribute(pozycje, i).sub(srodekKorony).normalize();
      normalne.setXYZ(i, v.x, v.y, v.z);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(kolory, 3));
  return g;
}

const BIALY = new THREE.Color(1, 1, 1);
const pien = (wysokosc, promien) =>
  czesc(new THREE.CylinderGeometry(promien * 0.6, promien, wysokosc, 6, 1, true).translate(0, wysokosc / 2, 0), PIEN);
const kepa = (promien, x, y, z, splaszczenie = 1) =>
  czesc(
    new THREE.IcosahedronGeometry(promien, 0).scale(1, splaszczenie, 1).translate(x, y, z),
    BIALY,
    new THREE.Vector3(x * 0.3, y, z * 0.3),
  );
const stozek = (promien, wysokosc, y) =>
  czesc(new THREE.ConeGeometry(promien, wysokosc, 8, 1, true).translate(0, y, 0), BIALY, new THREE.Vector3(0, y - wysokosc, 0));

let gatunki = null;
function przygotuj() {
  if (gatunki) return gatunki;
  const material = new THREE.MeshLambertMaterial({ map: listowie(), vertexColors: true });
  gatunki = [
    {
      // Sosna: wysoki goły pień i korona u góry.
      geometria: mergeGeometries([pien(9, 0.28), stozek(2.6, 4.2, 9.2), stozek(2.0, 3.6, 11.4), stozek(1.2, 2.6, 13.2)]),
      zielenie: ZIELENIE_SOSEN,
    },
    {
      // Drzewo liściaste: krótszy pień i korona z trzech kęp.
      geometria: mergeGeometries([pien(4, 0.3), kepa(2.9, 0, 6.2, 0, 0.9), kepa(2.1, 1.7, 5.2, 0.6, 0.85), kepa(2.0, -1.4, 5.5, -1.0, 0.85)]),
      zielenie: ZIELENIE_LISCI,
    },
  ].map((g) => ({ ...g, material }));
  return gatunki;
}

// pozycje: płaska lista [x, z, x, z, …].
export function zbudujDrzewa(pozycje, teren) {
  const grupa = new THREE.Group();
  const miejsca = [[], []];
  for (let i = 0; i < pozycje.length; i += 2) {
    const x = pozycje[i];
    const z = pozycje[i + 1];
    miejsca[los(Math.round(x), Math.round(z), 5) < UDZIAL_SOSEN ? 0 : 1].push({ x, z });
  }
  const ustawienie = new THREE.Object3D();
  przygotuj().forEach(({ geometria, material, zielenie }, nr) => {
    if (miejsca[nr].length === 0) return;
    const drzewa = new THREE.InstancedMesh(geometria, material, miejsca[nr].length);
    miejsca[nr].forEach(({ x, z }, i) => {
      const ix = Math.round(x);
      const iz = Math.round(z);
      const skala = 0.8 + los(ix, iz, 6) * 0.55;
      ustawienie.position.set(x, teren.wysokosc(x, z) - 0.15, z);
      ustawienie.rotation.y = los(ix, iz, 7) * Math.PI * 2;
      ustawienie.scale.set(skala, skala * (0.9 + los(ix, iz, 8) * 0.3), skala);
      ustawienie.updateMatrix();
      drzewa.setMatrixAt(i, ustawienie.matrix);
      drzewa.setColorAt(i, zielenie[Math.floor(los(ix, iz, 9) * zielenie.length)]);
    });
    drzewa.instanceMatrix.needsUpdate = true;
    drzewa.instanceColor.needsUpdate = true;
    drzewa.castShadow = true;
    drzewa.receiveShadow = true;
    // Do przełącznika jakości: w niskiej jakości rysujemy co drugie drzewo.
    drzewa.userData.wszystkie = miejsca[nr].length;
    grupa.add(drzewa);
  });
  return grupa;
}
