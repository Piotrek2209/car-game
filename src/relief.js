// Wypukłość faktur (poziom grafiki 2). Wysokość powierzchni odczytujemy z jasności jej
// zdjęcia: fugi, szczeliny i dołki są ciemniejsze niż to, co wystaje. Z tej wysokości shader
// wylicza, jak nachylony jest każdy punkt, i według tego pada na niego światło słońca.
// Dzięki temu kostka ma fugi, asfalt ziarno, a dachówka rzędy, choć siatki zostają płaskie.
import { poziomGrafiki } from './poziom.js';

export const POZIOM_RELIEFU = 2;
// Wspólny przełącznik dla wszystkich materiałów: 0 = płasko, 1 = z wypukłością.
export const RELIEF = { value: 0 };

export function odswiezRelief() {
  RELIEF.value = poziomGrafiki() >= POZIOM_RELIEFU ? 1 : 0;
}

// Dopisuje wypukłość do shadera materiału. Kod materiału ma ustawić zmienną
// „wysokoscFaktury” (w metrach) w miejscu, w którym czyta swoją teksturę.
export function dodajRelief(shader) {
  shader.uniforms.relief = RELIEF;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float relief;\nfloat wysokoscFaktury = 0.0;')
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      if (relief > 0.0) {
        // Z daleka pojedyncze fugi zlewają się w szum, więc wypukłość stopniowo zanika.
        float sila = relief * (1.0 - smoothstep(30.0, 90.0, length(vViewPosition)));
        vec2 spadek = vec2(dFdx(wysokoscFaktury), dFdy(wysokoscFaktury)) * sila;
        vec3 wPrawo = dFdx(-vViewPosition);
        vec3 wGore = dFdy(-vViewPosition);
        vec3 r1 = cross(wGore, normal);
        vec3 r2 = cross(normal, wPrawo);
        float wyznacznik = dot(wPrawo, r1);
        normal = normalize(abs(wyznacznik) * normal - sign(wyznacznik) * (spadek.x * r1 + spadek.y * r2));
      }`,
    );
}

// Materiały fizyczne (PBR). Zwykły materiał gry dostaje bogatszy odpowiednik z mapą wypukłości
// i połysku; od poziomu 2 siatki przełączają się na niego, a poniżej wracają do zwykłego.
const fizyczne = [];
let otoczenie = null;

export function wariantPBR(zwykly, fizyczny) {
  zwykly.userData.pbr = fizyczny;
  fizyczne.push(fizyczny);
  if (otoczenie) fizyczny.envMap = otoczenie;
  return zwykly;
}

// Niebo, które odbija się w błyszczących powierzchniach (mokry asfalt, szyby, blacha).
export function ustawOtoczenie(tekstura) {
  otoczenie = tekstura;
  for (const m of fizyczne) {
    m.envMap = tekstura;
    m.needsUpdate = true;
  }
}

// Ustawia wszystkim siatkom w obiekcie materiał właściwy dla bieżącego poziomu grafiki.
export function zastosujMaterialy(obiekt) {
  const fizycznie = poziomGrafiki() >= POZIOM_RELIEFU;
  obiekt.traverse((czesc) => {
    if (!czesc.isMesh || Array.isArray(czesc.material)) return;
    czesc.userData.zwyklyMaterial ??= czesc.material;
    const zwykly = czesc.userData.zwyklyMaterial;
    czesc.material = fizycznie && zwykly.userData.pbr ? zwykly.userData.pbr : zwykly;
  });
}

// Brud na aucie: dół karoserii i koła są przykurzone i matowe, z nierówną górną granicą.
// Wysokość liczymy od jezdni pod autem (PODLOZE_AUTA ustawia gra w każdej klatce).
export const PODLOZE_AUTA = { value: 0 };
export function dodajBrudAuta(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.relief = RELIEF;
    shader.uniforms.podlozeAuta = PODLOZE_AUTA;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float wysokoscNaSwiecie;\nvarying vec3 miejsceNaAucie;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwysokoscNaSwiecie = (modelMatrix * vec4(transformed, 1.0)).y;\nmiejsceNaAucie = position;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float relief;
        uniform float podlozeAuta;
        varying float wysokoscNaSwiecie;
        varying vec3 miejsceNaAucie;
        float brudAuta = 0.0;
        float losAuta(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float plamki = losAuta(floor(miejsceNaAucie * 60.0)) * 0.5 + losAuta(floor(miejsceNaAucie * 14.0)) * 0.5;
        brudAuta = relief * (1.0 - smoothstep(0.1, 0.42 + 0.22 * plamki, wysokoscNaSwiecie - podlozeAuta));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.175, 0.14), brudAuta * 0.6);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, brudAuta);',
      );
  };
  material.needsUpdate = true;
}
