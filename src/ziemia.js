// Rysowanie terenu: siatka wysokości kafla jako pofałdowana zielona powierzchnia.
import * as THREE from 'three';
import { zdjecieKafla, zPliku } from './tekstury.js';

const DOLINA = new THREE.Color('#5d8f4c');
const WZGORZE = new THREE.Color('#8fae62');
const ROZMIAR_KAFLA_M = 1000;
const POWTORZEN_TRAWY = 250; // na kafel: wzór trawy powtarza się co 4 m
// Średnia jasność tekstury trawy; dzielimy przez nią, żeby została sama faktura.
const JASNOSC_TRAWY = '0.136';

let trawa = null;

// Materiał terenu jednego kafla. Zaczyna jako zieleń zależna od wysokości;
// gdy dotrze zdjęcie lotnicze, zastępuje ją, a drobna tekstura trawy dodaje ziarno z bliska.
function materialTerenu(klucz) {
  trawa ??= zPliku('trawa');
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detal = { value: trawa };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D detal;\nconst vec3 JASNOSC = vec3(0.2126, 0.7152, 0.0722);')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        #ifdef USE_MAP
          // Blisko auta zdjęcie lotnicze jest za mało ostre, więc bierzemy z niego tylko
          // ogólny kolor okolicy (mocno rozmyty), a ostry rysunek daje tekstura trawy.
          vec3 odcien = texture2D(map, vMapUv, 4.5).rgb;
          float zdzbla = dot(texture2D(detal, vMapUv * ${POWTORZEN_TRAWY}.0).rgb, JASNOSC) / ${JASNOSC_TRAWY};
          // Druga, rzadsza warstwa ukrywa powtarzanie się wzoru.
          float laty = dot(texture2D(detal, vMapUv * 23.0).rgb, JASNOSC) / ${JASNOSC_TRAWY};
          vec3 zBliska = odcien * zdzbla * mix(0.85, 1.15, clamp(laty - 0.5, 0.0, 1.0));
          float blisko = 1.0 - smoothstep(60.0, 260.0, length(vViewPosition));
          diffuseColor.rgb = mix(diffuseColor.rgb, zBliska * diffuse, blisko);
        #endif`,
      );
  };
  zdjecieKafla(klucz).then((zdjecie) => {
    if (!zdjecie) return;
    if (material.userData.zwolniony) return zdjecie.dispose();
    material.map = zdjecie;
    // Zdjęcia lotnicze są ciemnawe, więc lekko je rozjaśniamy.
    material.color.setRGB(1.35, 1.35, 1.3);
    material.vertexColors = false;
    material.needsUpdate = true;
  });
  return material;
}

// teren: dane kafla z marginesem jednego oczka z każdej strony (patrz scripts/pobierz-mape.js).
// najnizej, najwyzej: skrajne wysokości całej mapy, żeby kolory zgadzały się między kaflami.
export function zbudujZiemie(teren, najnizej, najwyzej, klucz) {
  const { x0, z0, krok, kolumny, wiersze, wysokosci } = teren;
  const rozpietosc = najwyzej - najnizej || 1;

  const pozycje = new Float32Array(kolumny * wiersze * 3);
  const kolory = new Float32Array(kolumny * wiersze * 3);
  const uv = new Float32Array(kolumny * wiersze * 2);
  // Siatka zaczyna się jedno oczko przed kaflem (margines), a zdjęcie pokrywa sam kafel.
  const kafelX = x0 + krok;
  const kafelZ = z0 + krok;
  const kolor = new THREE.Color();
  for (let w = 0; w < wiersze; w++) {
    for (let k = 0; k < kolumny; k++) {
      const i = w * kolumny + k;
      pozycje.set([x0 + k * krok, wysokosci[i], z0 + w * krok], i * 3);
      // Doliny są ciemniejsze, wzgórza jaśniejsze: rzeźbę widać także z daleka.
      kolor.lerpColors(DOLINA, WZGORZE, (wysokosci[i] - najnizej) / rozpietosc);
      kolory.set([kolor.r, kolor.g, kolor.b], i * 3);
      // Góra zdjęcia to północ, czyli najmniejsze z.
      uv.set([(x0 + k * krok - kafelX) / ROZMIAR_KAFLA_M, 1 - (z0 + w * krok - kafelZ) / ROZMIAR_KAFLA_M], i * 2);
    }
  }

  // Ten sam podział komórki na dwa trójkąty, którego używa teren.js.
  // margines: ile skrajnych rzędów komórek pominąć.
  const komorki = (margines) => {
    const indeksy = [];
    for (let w = margines; w < wiersze - 1 - margines; w++) {
      for (let k = margines; k < kolumny - 1 - margines; k++) {
        const a = w * kolumny + k;
        const b = a + kolumny;
        indeksy.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    return indeksy;
  };

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.BufferAttribute(pozycje, 3));
  geometria.setAttribute('color', new THREE.BufferAttribute(kolory, 3));
  geometria.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // Cieniowanie liczymy razem z marginesem, żeby na stykach kafli nie było widać szwów,
  // a rysujemy już tylko sam kafel.
  geometria.setIndex(komorki(0));
  geometria.computeVertexNormals();
  geometria.setIndex(komorki(1));
  const ziemia = new THREE.Mesh(geometria, materialTerenu(klucz));
  ziemia.receiveShadow = true;
  ziemia.userData.wlasnyMaterial = true;
  return ziemia;
}

// Płaskie tło pod całą mapą, żeby za krawędzią terenu nie było widać pustki.
export function zbudujTlo(najnizej) {
  const tlo = new THREE.Mesh(
    new THREE.PlaneGeometry(60000, 60000),
    new THREE.MeshLambertMaterial({ color: DOLINA }),
  );
  tlo.rotation.x = -Math.PI / 2;
  tlo.position.y = najnizej - 2;
  return tlo;
}
