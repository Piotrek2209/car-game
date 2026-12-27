// Rysowanie drzew: dwa gatunki (sosna i drzewo liściaste). Korona to kilkadziesiąt gałązek
// z liśćmi ustawionych pod różnymi kątami, więc ma postrzępiony brzeg i prześwity jak prawdziwa.
// Każdy gatunek to jedna siatka powielana w wielu miejscach, dzięki czemu tysiące drzew
// nie spowalniają gry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { los } from './wielokaty.js';

const PIEN = [1, 1, 1];
// Odcienie zieleni, którymi różnią się pojedyncze drzewa.
// Liście i igły mają już kolor ze zdjęć; drzewa różnią się tylko lekkim odcieniem.
const ZIELENIE_SOSEN = ['#ffffff', '#dfe8dc', '#f3f0d8'].map((k) => new THREE.Color(k));
const ZIELENIE_LISCI = ['#ffffff', '#e2e8d2', '#f6f1cf', '#d9e6d9'].map((k) => new THREE.Color(k));
// Pełne miejsca tekstury: kora w lewym dolnym rogu, ciemna zieleń w prawym.
const ROG_KORY = [0.02, 0.02];
const ROG_ZIELENI = [0.98, 0.02];

// Nadaje części drzewa jeden kolor i jedno miejsce tekstury.
function jednolita(geometria, kolor, rog) {
  const g = geometria.toNonIndexed();
  const ile = g.attributes.position.count;
  const kolory = new Float32Array(ile * 3);
  const uv = new Float32Array(ile * 2);
  for (let i = 0; i < ile; i++) {
    kolory.set(kolor, i * 3);
    uv.set(rog, i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(kolory, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

const pien = (wysokosc, promien) =>
  jednolita(new THREE.CylinderGeometry(promien * 0.55, promien, wysokosc, 7, 1, true).translate(0, wysokosc / 2, 0), PIEN, ROG_KORY);

// Korona: gałązki rozłożone w elipsoidzie o środku (0, y, 0) i promieniach rx (w bok), ry (w górę).
// Każda gałązka jest widoczna z obu stron, a cieniowanie liczymy od środka korony,
// więc cała korona ma jasną stronę od słońca i ciemną od spodu.
function korona(ile, y, rx, ry, rozmiar, ziarno) {
  const pozycje = [];
  const normalne = [];
  const kolory = [];
  const uv = [];
  const srodek = new THREE.Vector3();
  const os = new THREE.Vector3();
  const wBok = new THREE.Vector3();
  const wGore = new THREE.Vector3();
  const rog = new THREE.Vector3();
  const NAROZNIKI = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < ile; i++) {
    // Równomiernie po kuli (spirala), z losowym odsunięciem od środka.
    const wys = 1 - (2 * (i + 0.5)) / ile;
    const promien = Math.sqrt(1 - wys * wys);
    const kat = i * 2.39996 + los(i, 1, ziarno);
    const glebia = 0.5 + los(i, 2, ziarno) * 0.5;
    os.set(Math.cos(kat) * promien, wys, Math.sin(kat) * promien);
    srodek.set(os.x * rx * glebia, y + os.y * ry * glebia, os.z * rx * glebia);
    // Płaszczyzna gałązki: mniej więcej prostopadła do kierunku od środka, losowo przechylona.
    os.x += (los(i, 3, ziarno) - 0.5) * 0.9;
    os.y += (los(i, 4, ziarno) - 0.5) * 0.9;
    os.z += (los(i, 5, ziarno) - 0.5) * 0.9;
    os.normalize();
    wBok.set(-os.z, 0, os.x);
    if (wBok.lengthSq() < 0.01) wBok.set(1, 0, 0);
    wBok.normalize();
    wGore.crossVectors(os, wBok);
    const pol = (rozmiar * (0.8 + los(i, 6, ziarno) * 0.5)) / 2;
    const punkty = NAROZNIKI.map(([a, b]) => {
      rog.copy(srodek).addScaledVector(wBok, a * pol).addScaledVector(wGore, b * pol);
      return [rog.x, rog.y, rog.z];
    });
    // Dół korony jest ciemniejszy, jakby zacieniony przez górę.
    const cien = 0.62 + 0.38 * Math.min(1, Math.max(0, (srodek.y - (y - ry)) / (2 * ry)));
    // Dwa trójkąty z przodu i dwa z tyłu.
    for (const nr of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) {
      const p = punkty[nr];
      pozycje.push(...p);
      rog.set(p[0], (p[1] - y) * (rx / ry) + ry * 0.35, p[2]).normalize();
      normalne.push(rog.x, rog.y, rog.z);
      kolory.push(cien, cien, cien);
      uv.push(NAROZNIKI[nr][0] * 0.46 + 0.5, NAROZNIKI[nr][1] * 0.45 + 0.52);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normalne, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(kolory, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// Ciemne wnętrze korony: zasłania to, co za drzewem, żeby korona nie była przezroczysta na wylot.
const wnetrze = (y, rx, ry) =>
  jednolita(new THREE.IcosahedronGeometry(1, 1).scale(rx * 0.62, ry * 0.62, rx * 0.62).translate(0, y, 0), [0.75, 0.75, 0.75], ROG_ZIELENI);

// Liście przepuszczają światło: patrząc na koronę pod słońce, widać ją rozświetloną
// od środka na żółtozielono, a nie czarną.
function przeswietlany(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#if NUM_DIR_LIGHTS > 0
        float podSwiatlo = pow(clamp(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0, 1.0), 3.0);
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.95, 0.55) * directionalLights[0].color * podSwiatlo * 0.2;
      #endif
      #include <opaque_fragment>`,
    );
  };
  return material;
}

function gatunek(czesci, iglasty, zielenie) {
  // Gałązki są złożone z prawdziwych zdjęć liści i igieł (scripts/zbuduj-galazki.py).
  const tekstura = new THREE.TextureLoader().load(`/tekstury/galazka-${iglasty ? 'iglasta' : 'lisciasta'}.png`);
  tekstura.colorSpace = THREE.SRGBColorSpace;
  tekstura.anisotropy = 4;
  return {
    geometria: mergeGeometries(czesci),
    material: przeswietlany(new THREE.MeshLambertMaterial({ map: tekstura, vertexColors: true, alphaTest: 0.45 })),
    // Cień drzewa ma kształt liści, nie prostokątnych gałązek.
    materialCienia: new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tekstura,
      alphaTest: 0.45,
    }),
    zielenie,
  };
}

let gatunki = null;
function przygotuj() {
  gatunki ??= [
    // Sosna: wysoki goły pień i wydłużona korona u góry.
    gatunek([pien(9, 0.3), wnetrze(9.6, 2.3, 3.2), korona(34, 9.6, 2.8, 3.8, 2.7, 31)], true, ZIELENIE_SOSEN),
    // Drzewo liściaste: krótszy pień i szeroka, kulista korona.
    gatunek([pien(4.2, 0.36), wnetrze(6.6, 3.2, 3.0), korona(34, 6.6, 3.6, 3.3, 3.1, 32)], false, ZIELENIE_LISCI),
  ];
  return gatunki;
}

// pozycje: płaska lista trójek [x, z, gatunek, …]; gatunek 0 to sosna, 1 to drzewo liściaste.
export function zbudujDrzewa(pozycje, teren) {
  const grupa = new THREE.Group();
  const miejsca = [[], []];
  for (let i = 0; i < pozycje.length; i += 3) {
    miejsca[pozycje[i + 2] === 0 ? 0 : 1].push({ x: pozycje[i], z: pozycje[i + 1] });
  }
  const ustawienie = new THREE.Object3D();
  przygotuj().forEach(({ geometria, material, materialCienia, zielenie }, nr) => {
    if (miejsca[nr].length === 0) return;
    const drzewa = new THREE.InstancedMesh(geometria, material, miejsca[nr].length);
    drzewa.customDepthMaterial = materialCienia;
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
