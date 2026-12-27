// Rysowanie terenu: siatka wysokości kafla jako pofałdowana zielona powierzchnia.
import * as THREE from 'three';
import { zdjecieKafla, zPliku } from './tekstury.js';
import { dodajRelief } from './relief.js';

const DOLINA = new THREE.Color('#5d8f4c');
const WZGORZE = new THREE.Color('#8fae62');
const ROZMIAR_KAFLA_M = 1000;
const POWTORZEN_TRAWY = 250; // na kafel: wzór trawy powtarza się co 4 m
// Średnia jasność tekstury trawy; dzielimy przez nią, żeby została sama faktura.
const JASNOSC_TRAWY = '0.142';
const JASNOSC_GLEBY = '0.066';

let trawa = null;
let gleba = null;

// Materiał terenu jednego kafla. Zaczyna jako zieleń zależna od wysokości;
// gdy dotrze zdjęcie lotnicze, zastępuje ją, a drobna tekstura trawy dodaje ziarno z bliska.
function materialTerenu(klucz, ostre) {
  trawa ??= zPliku('trawa');
  gleba ??= zPliku('ziemia');
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detal = { value: trawa };
    shader.uniforms.gleba = { value: gleba };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D detal;\nuniform sampler2D gleba;\nconst vec3 JASNOSC = vec3(0.2126, 0.7152, 0.0722);')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        #ifdef USE_MAP
          // Zdjęcie lotnicze daje kolor i rysunek pól, ścieżek i podwórek, ale z bliska jest
          // nieostre. Dlatego przy aucie bierzemy z niego tylko kolor okolicy, a ostry rysunek
          // dają zdjęcia z ziemi: na zieleni trawa, wszędzie indziej grudki ziemi i kamyki.
          vec3 foto = diffuseColor.rgb;
          foto = mix(vec3(dot(foto, JASNOSC)), foto, 1.2); // zdjęcia są wyblakłe, lekko nasycamy
          vec3 okolica = texture2D(map, vMapUv, 2.0).rgb * diffuse;
          float jasnosc = dot(okolica, JASNOSC);
          vec3 zdzbla = texture2D(detal, vMapUv * ${POWTORZEN_TRAWY}.0).rgb / ${JASNOSC_TRAWY};
          // Druga, rzadsza warstwa każdej faktury ukrywa powtarzanie się wzoru.
          float laty = dot(texture2D(detal, vMapUv * 23.0).rgb, JASNOSC) / ${JASNOSC_TRAWY};
          vec3 trawa = mix(okolica * dot(zdzbla, JASNOSC), jasnosc * zdzbla * vec3(0.95, 1.0, 0.85), 0.5)
            * mix(0.85, 1.15, clamp(laty - 0.5, 0.0, 1.0));
          float grudki = dot(texture2D(gleba, vMapUv * 190.0).rgb, JASNOSC) / ${JASNOSC_GLEBY};
          float bryly = dot(texture2D(gleba, vMapUv * 31.0).rgb, JASNOSC) / ${JASNOSC_GLEBY};
          // Poza zielenią zostaje samo zdjęcie (bruk rynku, podjazdy, podwórka) z delikatnym ziarnem.
          vec3 ziemia = foto * mix(1.0, clamp(grudki, 0.6, 1.5), 0.3)
            * mix(0.92, 1.08, clamp(bryly - 0.5, 0.0, 1.0));
          float zielen = smoothstep(0.0, 0.035, okolica.g - max(okolica.r, okolica.b));
          float blisko = 1.0 - smoothstep(25.0, 150.0, length(vViewPosition));
          diffuseColor.rgb = mix(foto, mix(ziemia, trawa, zielen), blisko);
          // Strome zbocza Jury to wapień: tam, gdzie teren jest stromy, spod trawy wychodzi
          // jasna, warstwowa skała, a na jej łagodniejszych brzegach rośnie mech.
          float stromo = 1.0 - dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
          float warstwy = dot(texture2D(gleba, vec2(vMapUv.x * 37.0, vMapUv.y * 90.0)).rgb, JASNOSC) / ${JASNOSC_GLEBY};
          float spekania = dot(texture2D(gleba, vMapUv * 70.0).rgb, JASNOSC) / ${JASNOSC_GLEBY};
          vec3 skala = vec3(0.5, 0.48, 0.43) * (0.7 + 0.16 * clamp(warstwy, 0.0, 2.0) + 0.16 * clamp(spekania, 0.0, 2.0));
          vec3 mech = vec3(0.16, 0.24, 0.08) * (0.7 + 0.4 * clamp(spekania, 0.0, 2.0));
          skala = mix(mech, skala, smoothstep(0.1, 0.17, stromo + (spekania - 1.0) * 0.02));
          diffuseColor.rgb = mix(diffuseColor.rgb, skala, 0.85 * smoothstep(0.075, 0.13, stromo));
        #endif`,
      );
  };
  // Tę samą fotografię dostają potem dachy domów (patrz materialDachow).
  material.userData.zdjecie = zdjecieKafla(klucz, ostre);
  material.userData.zdjecie.then((zdjecie) => {
    if (!zdjecie) return;
    if (material.userData.zwolniony) return zdjecie.dispose();
    material.map = zdjecie;
    // Zdjęcia lotnicze są ciemnawe, więc lekko je rozjaśniamy.
    material.color.setRGB(1.0, 1.0, 0.97);
    material.vertexColors = false;
    material.needsUpdate = true;
  });
  return material;
}

// Materiał dachów jednego kafla: to samo zdjęcie lotnicze co na ziemi, więc każdy dach ma
// swój prawdziwy kolor, panele słoneczne i łaty. Zanim zdjęcie dotrze, dachy są szarobrązowe.
export function materialDachow(ziemia) {
  const material = new THREE.MeshLambertMaterial({ color: '#7d6f66', side: THREE.DoubleSide });
  // Zdjęcie dachu ma piksel 25–50 cm, więc wypukłość oddaje tylko większe rzeczy:
  // krawędzie paneli, łaty i kalenice.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n#ifdef USE_MAP\nwysokoscFaktury = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 0.22;\n#endif',
    );
    dodajRelief(shader);
  };
  ziemia.material.userData.zdjecie.then((zdjecie) => {
    if (!zdjecie || material.userData.zwolniony || ziemia.material.userData.zwolniony) return;
    material.map = zdjecie;
    material.color.setRGB(1.15, 1.15, 1.12);
    material.needsUpdate = true;
  });
  return material;
}

// teren: dane kafla z marginesem jednego oczka z każdej strony (patrz scripts/pobierz-mape.js).
// najnizej, najwyzej: skrajne wysokości całej mapy, żeby kolory zgadzały się między kaflami.
export function zbudujZiemie(teren, najnizej, najwyzej, klucz, ostre) {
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
  const ziemia = new THREE.Mesh(geometria, materialTerenu(klucz, ostre));
  ziemia.receiveShadow = true;
  // Wzgórza i skarpy zasłaniają słońce temu, co pod nimi. Do mapy cieni trafia spód terenu,
  // dzięki czemu oświetlone zbocze nie rzuca cienia samo na siebie.
  ziemia.castShadow = true;
  ziemia.material.shadowSide = THREE.BackSide;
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
