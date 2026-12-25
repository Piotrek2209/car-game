// Atlas malowanych tekstur domów: 8 × 8 kafelków (tynk, cegła, dachówka, drewno, okna, drzwi…).
// Każdy wierzchołek mówi, z którego kafelka korzysta (info.a) i jakim odcieniem go mnoży
// (info.rgb, gdzie 220 oznacza „bez zmiany”). Współrzędne uv liczą powtórzenia kafelka.
import * as THREE from 'three';

export const KAFELKI = {
  tynk: 0, kamien: 1, tynkGladki: 2, bruk: 3, dachowka: 4, lupek: 5, drewno: 6, blacha: 7,
  okno: 9, oknoZFiranka: 10, drzwi: 12, brama: 13, deski: 18, cegla: 19, beton: 61, metal: 62, biel: 63,
};

// Materiał czytający kafelki z atlasu tekstur. Światło, cienie i mgła są takie jak w reszcie gry.
function materialDomow(atlas) {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.atlas = { value: atlas };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 info;
        varying vec3 odcien;
        varying vec2 wzor;
        flat varying float kafelek;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        odcien = info.rgb / 220.0;
        kafelek = info.a;
        wzor = uv;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D atlas;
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
        // Szyby (kafelki okien i witryn) odbijają niebo tam, gdzie atlas jest przezroczysty.
        float szyba = (k == 9.0 || k == 10.0 || k == 11.0 || k == 17.0) ? 1.0 - obraz.a : 0.0;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.42, 0.55, 0.72) * szyba * 0.55;`,
      );
  };
  return material;
}


export async function wczytajAtlasDomow() {
  const atlas = await new THREE.TextureLoader().loadAsync('/tekstury/atlas-domow.webp');
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 8;
  return materialDomow(atlas);
}
