// Kępy trawy wokół auta: kilka źdźbeł w jednej siatce, powielonych tysiące razy.
// Kępy stoją na stałej siatce świata, więc zawsze rosną w tych samych miejscach;
// przestawiamy je tylko wtedy, gdy auto odjedzie kawałek. Rosną tylko tam, gdzie zdjęcie
// lotnicze jest zielone (łąka, trawnik), nigdy na drogach, w wodzie ani pod domami.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wCentrum } from './geo.js';
import { los } from './wielokaty.js';

const OCZKO = 0.4; // m między kępami
const PROMIEN = 20; // m wokół auta
const PIKSELI_ZDJECIA = 256; // tyle punktów na bok kafla wystarcza, żeby odróżnić łąkę od piasku
const PRZESTAW_CO = 4; // m; tyle auto musi przejechać, żeby przestawić kępy
const NA_BOK = Math.ceil(PROMIEN / OCZKO);
const RZEDOW_NA_KLATKE = 6; // z ok. stu rzędów siatki; całość zajmuje kilkanaście klatek
const ILE = (2 * NA_BOK + 1) ** 2;

// Jedna kępa: dziewięć niskich, zaostrzonych źdźbeł, ciemnych u dołu i jasnych na końcach.
function kepa() {
  const zdzbla = [];
  for (let i = 0; i < 9; i++) {
    const kat = los(i, 1, 91) * Math.PI * 2;
    const wys = 0.09 + los(i, 2, 91) * 0.13;
    const g = new THREE.BufferGeometry();
    const odchyl = 0.03 + los(i, 3, 91) * 0.07;
    const sx = Math.cos(kat);
    const sz = Math.sin(kat);
    const r = los(i, 4, 91) * 0.16;
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [r * sx - sz * 0.014, 0, r * sz + sx * 0.014, r * sx + sz * 0.014, 0, r * sz - sx * 0.014, (r + odchyl) * sx, wys, (r + odchyl) * sz],
        3,
      ),
    );
    const jasnosc = 0.8 + los(i, 5, 91) * 0.4;
    g.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        [0.12, 0.2, 0.06, 0.12, 0.2, 0.06, 0.34 * jasnosc, 0.5 * jasnosc, 0.17 * jasnosc],
        3,
      ),
    );
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    zdzbla.push(g);
  }
  return mergeGeometries(zdzbla);
}

// Zdjęcia lotnicze kafli w małej rozdzielczości, czytane punkt po punkcie.
const zdjecia = new Map(); // klucz kafla → piksele | 'laduje' | null (brak pliku)
function wczytajZdjecie(klucz, gotowe) {
  zdjecia.set(klucz, 'laduje');
  const obraz = new Image();
  obraz.onload = () => {
    const plotno = document.createElement('canvas');
    plotno.width = plotno.height = PIKSELI_ZDJECIA;
    const c = plotno.getContext('2d', { willReadFrequently: true });
    c.drawImage(obraz, 0, 0, PIKSELI_ZDJECIA, PIKSELI_ZDJECIA);
    zdjecia.set(klucz, c.getImageData(0, 0, PIKSELI_ZDJECIA, PIKSELI_ZDJECIA).data);
    gotowe();
  };
  obraz.onerror = () => zdjecia.set(klucz, null);
  obraz.src = `/data/zdjecia/${klucz}.jpg`;
}

// swiat: teren, sieć dróg i przeszkody (budynki).
export function utworzTrawe(swiat) {
  // Wiatr: końce źdźbeł kołyszą się, a fala przechodzi po łące (faza zależy od miejsca kępy).
  const czas = { value: 0 };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.czasTrawy = czas;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float czasTrawy;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 gdzie = instanceMatrix[3].xz;
        float podmuch = sin(czasTrawy * 1.7 + gdzie.x * 0.35 + gdzie.y * 0.22) + 0.5 * sin(czasTrawy * 3.1 + gdzie.x * 1.3);
        transformed.x += podmuch * 0.28 * transformed.y;
        transformed.z += cos(czasTrawy * 1.3 + gdzie.y * 0.4) * 0.16 * transformed.y;`,
      );
  };
  const trawa = new THREE.InstancedMesh(kepa(), material, ILE);
  trawa.frustumCulled = false;
  trawa.receiveShadow = true;
  trawa.count = 0;
  trawa.userData.bezOdbicia = true;
  window.kepyTrawy = () => trawa.count; // do sprawdzania w konsoli, ile kęp jest narysowanych
  const ustawienie = new THREE.Object3D();
  let ostatnieX = Infinity;
  let ostatnieZ = Infinity;
  let praca = null; // trwające przestawianie: { x, z, i0, j0, di, n }
  const nowyUklad = new Float32Array(ILE * 16);
  // Jak bardzo zielony jest jeden punkt zdjęcia (0–1). Zieleń na zdjęciach lotniczych
  // jest chłodna, prawie sina, więc progi są łagodne.
  const zielenPunktu = (piksele, k, w) => {
    const i = (Math.min(PIKSELI_ZDJECIA - 1, Math.max(0, w)) * PIKSELI_ZDJECIA + Math.min(PIKSELI_ZDJECIA - 1, Math.max(0, k))) * 4;
    const [r, g, b] = [piksele[i], piksele[i + 1], piksele[i + 2]];
    if (g < 50) return 0;
    return Math.min(1, Math.max(0, (g - r - 1) / 7)) * Math.min(1, Math.max(0, (g - b + 9) / 8));
  };
  // Zieleń w dowolnym miejscu mapy (0–1), wygładzona między punktami zdjęcia, dzięki czemu
  // łąka nie kończy się ostrą, kanciastą krawędzią (góra zdjęcia to północ).
  const zielen = (x, z) => {
    const kx = Math.floor(x / 1000);
    const kz = Math.floor(z / 1000);
    const klucz = `${kx}_${kz}`;
    const piksele = zdjecia.get(klucz);
    if (piksele === undefined) {
      // Po wczytaniu zdjęcia kępy przestawią się przy najbliższej okazji.
      wczytajZdjecie(klucz, () => {
        ostatnieX = Infinity;
      });
      return 0;
    }
    if (!piksele || piksele === 'laduje') return 0;
    const fk = ((x - kx * 1000) / 1000) * PIKSELI_ZDJECIA - 0.5;
    const fw = ((z - kz * 1000) / 1000) * PIKSELI_ZDJECIA - 0.5;
    const k = Math.floor(fk);
    const w = Math.floor(fw);
    const tk = fk - k;
    const tw = fw - w;
    return (
      (zielenPunktu(piksele, k, w) * (1 - tk) + zielenPunktu(piksele, k + 1, w) * tk) * (1 - tw) +
      (zielenPunktu(piksele, k, w + 1) * (1 - tk) + zielenPunktu(piksele, k + 1, w + 1) * tk) * tw
    );
  };

  return {
    siatka: trawa,
    czas, // { value }: czas napędzający wiatr; ustawia gra
    // Przestawia kępy, gdy auto odjedzie od poprzedniego miejsca. Praca jest rozłożona na
    // wiele klatek (po kilkaset kęp naraz), żeby gra się nie zacinała; nowy układ pojawia się
    // dopiero, gdy jest gotowy w całości.
    aktualizuj(x, z) {
      if (!praca) {
        if (Math.hypot(x - ostatnieX, z - ostatnieZ) < PRZESTAW_CO) return;
        ostatnieX = x;
        ostatnieZ = z;
        praca = { x, z, i0: Math.round(x / OCZKO), j0: Math.round(z / OCZKO), di: -NA_BOK, n: 0 };
      }
      const p = praca;
      for (let rzad = 0; rzad < RZEDOW_NA_KLATKE && p.di <= NA_BOK; rzad++, p.di++) {
        for (let dj = -NA_BOK; dj <= NA_BOK; dj++) {
          const i = p.i0 + p.di;
          const j = p.j0 + dj;
          const px = (i + los(i, j, 93) - 0.5) * OCZKO;
          const pz = (j + los(i, j, 94) - 0.5) * OCZKO;
          const odAuta = Math.hypot(px - p.x, pz - p.z);
          if (odAuta > PROMIEN || wCentrum(px, pz)) continue;
          // Na brzegu łąki kęp jest coraz mniej i są coraz niższe: płat kończy się miękko.
          const ileZieleni = zielen(px, pz);
          if (ileZieleni < 0.15 || los(i, j, 92) > ileZieleni * 1.25) continue;
          if (swiat.siec.odlegloscDoKrawedzi(px, pz) > -0.9) continue;
          if (swiat.wBudynku(px, pz) || swiat.wWodzie(px, pz)) continue;
          // Na brzegu kępy maleją, żeby nie pojawiały się nagle.
          const skala = (0.7 + los(i, j, 95) * 0.8) * (0.55 + 0.45 * ileZieleni) * Math.min(1, (PROMIEN - odAuta) / 6);
          ustawienie.position.set(px, swiat.teren.wysokosc(px, pz) - 0.02, pz);
          ustawienie.rotation.y = los(i, j, 96) * Math.PI * 2;
          ustawienie.scale.set(skala, skala, skala);
          ustawienie.updateMatrix();
          ustawienie.matrix.toArray(nowyUklad, p.n++ * 16);
        }
      }
      if (p.di <= NA_BOK) return; // ciąg dalszy w następnej klatce
      trawa.instanceMatrix.array.set(nowyUklad.subarray(0, p.n * 16));
      trawa.count = p.n;
      trawa.instanceMatrix.needsUpdate = true;
      praca = null;
    },
  };
}
