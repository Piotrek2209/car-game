// Atlas malowanych tekstur domów: 8 × 8 kafelków (tynk, cegła, dachówka, drewno, okna, drzwi…).
// Każdy wierzchołek mówi, z którego kafelka korzysta (info.a) i jakim odcieniem go mnoży
// (info.rgb, gdzie 220 oznacza „bez zmiany”). Współrzędne uv liczą powtórzenia kafelka.
import * as THREE from 'three';
import { dodajRelief, wariantPBR } from './relief.js';

// Światło w oknach (0 = zgaszone, 1 = zapalone w części okien); włącza je poziom poświaty.
export const SWIATLO_OKIEN = { value: 0 };

export const KAFELKI = {
  tynk: 0, kamien: 1, tynkGladki: 2, bruk: 3, dachowka: 4, lupek: 5, drewno: 6, blacha: 7,
  okno: 9, oknoZFiranka: 10, oknoZZaslona: 11, drzwi: 12, brama: 13, deski: 18, cegla: 19, beton: 61, metal: 62, biel: 63,
};

// Materiał czytający kafelki z atlasu tekstur. Światło, cienie i mgła są takie jak w reszcie gry.
// Klasa: zwykły materiał (Lambert) albo fizyczny (Standard), który dodatkowo zna połysk
// każdego kafelka: szyby i blacha błyszczą, tynk i cegła są matowe.
function materialDomow(atlas, Klasa = THREE.MeshLambertMaterial, opcje = {}) {
  const material = new Klasa({ side: THREE.DoubleSide, ...opcje });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.atlas = { value: atlas };
    shader.uniforms.swiatloOkien = SWIATLO_OKIEN;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 info;
        attribute float wys;
        varying float nadGruntem;
        varying vec3 miejsce;
        varying vec3 odcien;
        varying vec2 wzor;
        flat varying float kafelek;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        odcien = info.rgb / 220.0;
        kafelek = info.a;
        wzor = uv;
        nadGruntem = wys;
        miejsce = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D atlas;
        uniform float swiatloOkien;
        varying float nadGruntem;
        varying vec3 miejsce;
        // Gładki szum 0–1 z trzech współrzędnych: nierówne plamy zabrudzeń i zacieków.
        float los3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float szum(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(los3(i), los3(i + vec3(1, 0, 0)), f.x), mix(los3(i + vec3(0, 1, 0)), los3(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(los3(i + vec3(0, 0, 1)), los3(i + vec3(1, 0, 1)), f.x), mix(los3(i + vec3(0, 1, 1)), los3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        varying vec3 odcien;
        varying vec2 wzor;
        flat varying float kafelek;`,
      )
      .replace(
        '#include <map_fragment>',
        `float k = kafelek;
        // Włoskie szyldy sklepów zastępujemy zwykłym tynkiem.
        if ((k > 23.5 && k < 42.5) || (k > 43.5 && k < 45.5)) k = 0.0;
        vec2 rog = vec2(mod(k, 8.0), 7.0 - floor(k * 0.125)) * 0.125;
        vec2 dx = dFdx(wzor);
        vec2 dy = dFdy(wzor);
        // Z daleka zawężamy próbkę, żeby nie zahaczać o sąsiednie kafelki atlasu.
        float margines = min(0.065, 0.416 * max(length(dx), length(dy)));
        vec2 f = clamp(fract(wzor), vec2(margines), vec2(1.0 - margines));
        vec4 obraz = textureGrad(atlas, rog + (f * 376.0 + 4.0) / 3072.0,
          clamp(dx, -0.133, 0.133) * 0.1224, clamp(dy, -0.133, 0.133) * 0.1224);
        diffuseColor.rgb *= obraz.rgb * (k == 14.0 ? mix(vec3(1.0), odcien, 1.0 - obraz.a) : odcien);
        // Wypukłość: dachówka i cegła mają głębokie rzędy i fugi, tynk drobne ziarno,
        // a okna i drzwi ze zdjęć lekko zaznaczone ramy.
        float glebokosc = 0.0;
        if (k > 3.5 && k < 5.5) glebokosc = 0.045;
        else if (k == 1.0 || k == 19.0 || k == 3.0) glebokosc = 0.03;
        else if (k == 6.0 || k == 18.0) glebokosc = 0.02;
        else if (k < 2.5) glebokosc = 0.02;
        else if (k > 8.5 && k < 13.5) glebokosc = 0.02;
        wysokoscFaktury = dot(obraz.rgb, vec3(0.3, 0.6, 0.1)) * glebokosc;
        // Ściany nie są jednolite: duże plamy wyblakłego i ciemniejszego tynku, pionowe zacieki
        // i brud od rozchlapywanego deszczu przy samej ziemi (ciemniejszy, o nierównej górnej granicy).
        if (k < 2.5 || k == 6.0 || k == 19.0 || k == 61.0) {
          float plamy = szum(miejsce * 0.45) * 0.6 + szum(miejsce * 1.7) * 0.4;
          float zacieki = szum(vec3(miejsce.x * 3.1, miejsce.y * 0.22, miejsce.z * 3.1));
          diffuseColor.rgb *= 0.86 + 0.2 * plamy - 0.1 * smoothstep(0.62, 0.9, zacieki);
          float granica = 0.35 + 0.9 * szum(vec3(miejsce.x * 0.9, 0.0, miejsce.z * 0.9));
          float brud = 1.0 - smoothstep(0.0, granica, nadGruntem);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.58, 0.5), brud * 0.75);
        }
        // Szyby (kafelki okien i witryn) odbijają niebo tam, gdzie atlas jest przezroczysty.
        float szyba = (k == 9.0 || k == 10.0 || k == 11.0 || k == 17.0) ? 1.0 - obraz.a : 0.0;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.42, 0.55, 0.72) * szyba * 0.55;
        // W co szóstym oknie pali się światło: ciepły blask jaśniejszy od bieli, wokół którego
        // powstaje poświata. Świeci tylko szyba (ciemna część zdjęcia), nie biała rama.
        if (swiatloOkien > 0.0 && k > 8.5 && k < 11.5) {
          float zapalone = step(0.83, los3(floor(miejsce / vec3(3.3, 2.8, 3.3))));
          float naSzybie = 1.0 - smoothstep(0.25, 0.5, dot(obraz.rgb, vec3(0.3, 0.6, 0.1)));
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * 4.2 * zapalone * naSzybie * swiatloOkien;
        }`,
      );
  };
  const poprzednia = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    poprzednia(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      if (k > 8.5 && k < 11.5) roughnessFactor = 0.1;
      else if (k > 11.5 && k < 13.5) roughnessFactor = 0.5;
      else if (k > 3.5 && k < 5.5) roughnessFactor = 0.6;
      else if (k == 7.0 || k == 62.0) roughnessFactor = 0.38;
      else if (k == 63.0) roughnessFactor = 0.55;
      else roughnessFactor = 0.93;`,
    );
    dodajRelief(shader);
  };
  return material;
}


export async function wczytajAtlasDomow() {
  const atlas = await new THREE.TextureLoader().loadAsync('/tekstury/atlas-domow.webp');
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 8;
  return wariantPBR(
    materialDomow(atlas),
    materialDomow(atlas, THREE.MeshStandardMaterial, { metalness: 0, roughness: 0.9, envMapIntensity: 0.14 }),
  );
}
