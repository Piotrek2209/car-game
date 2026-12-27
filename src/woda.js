// Rysowanie wód: stawy i rzeki jako powierzchnie ułożone na terenie, cieki jako wstęgi.
import * as THREE from 'three';
import { zPlaskiej } from './punkty.js';
import { trojkatyWstegi } from './wstegi.js';
import { KALUZE } from './kaluze.js';

const NAD_TERENEM = 0.35; // m nad najniższym punktem okolicy; przykrywa nierówności pomiaru lustra wody
const MAX_BOK = 10; // m; większe trójkąty dzielimy, żeby woda układała się na terenie
// Gładka tafla odbijająca niebo. Odbicie (envMap) ustawia gra po przygotowaniu nieba.
export const MATERIAL_WODY = new THREE.MeshStandardMaterial({
  color: '#2c4d4f',
  roughness: 0.1,
  metalness: 0.05,
  envMapIntensity: 0.55,
  side: THREE.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
});

// Czas, który napędza fale; ustawia go gra w każdej klatce.
export const CZAS_WODY = { value: 0 };
// Mgiełka nad wodą (0 = brak, 1 = pełna); włącza ją gra od poziomu promieni słońca.
export const MGIELKA_WODY = { value: 0 };
// Woda się rusza: dwie warstwy drobnych fal o różnych kierunkach i prędkościach przechylają
// powierzchnię, więc odbicie nieba i błyski słońca wędrują po tafli.
MATERIAL_WODY.onBeforeCompile = (shader) => {
  shader.uniforms.czasWody = CZAS_WODY;
  shader.uniforms.mgielkaWody = MGIELKA_WODY;
  Object.assign(shader.uniforms, KALUZE);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 naWodzie;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nnaWodzie = position.xz;');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      '#include <common>\nuniform float czasWody;\nuniform float mgielkaWody;\nuniform float deszcz;\nuniform sampler2D odbicie;\nuniform mat4 macierzOdbicia;\nuniform float wysokoscLustra;\nvarying vec2 naWodzie;\nvec2 falaWody = vec2(0.0);',
    )
    .replace(
      '#include <opaque_fragment>',
      `// Tafla jako lustro (od poziomu kałuż): odbija drzewa, brzegi i niebo, mocniej pod płaskim
      // kątem, a fale wyginają odbicie. Lustro leży na wysokości jezdni pod autem, więc na rzece
      // położonej niżej odbicie jest przybliżone.
      if (deszcz > 0.0) {
        vec4 naLustrze = macierzOdbicia * vec4(naWodzie.x, wysokoscLustra, naWodzie.y, 1.0);
        vec3 obraz = texture2D(odbicie, naLustrze.xy / naLustrze.w + falaWody * 0.25).rgb;
        float plasko = 1.0 - abs(dot(normalize(vViewPosition), normal));
        outgoingLight = mix(outgoingLight, obraz, clamp(0.12 + 1.3 * pow(plasko, 2.5), 0.0, 0.85));
      }
      // Mgiełka leżąca na wodzie: im dalej, tym bardziej tafla rozpływa się w jasnej bieli.
      float daleko = smoothstep(12.0, 140.0, length(vViewPosition));
      outgoingLight = mix(outgoingLight, vec3(0.86, 0.87, 0.9), mgielkaWody * daleko * 0.55);
      #include <opaque_fragment>`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec2 q = naWodzie;
      float t = czasWody;
      vec2 fala = vec2(
        sin(q.x * 1.7 + t * 1.3) + sin(q.y * 2.3 - t * 1.1 + q.x * 0.6),
        cos(q.y * 1.9 + t * 0.9) + cos(q.x * 2.7 + t * 1.6 + q.y * 0.4)) * 0.03
        + vec2(sin(q.x * 6.1 - t * 2.3 + q.y * 1.3), cos(q.y * 5.3 + t * 2.0 - q.x * 0.9)) * 0.022;
      falaWody = fala;
      normal = normalize(normal + (viewMatrix * vec4(fala.x, 0.0, fala.y, 0.0)).xyz);`,
    );
};

const dlugosc = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const polowa = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });

// Dzieli trójkąt na mniejsze, aż żaden bok nie będzie dłuższy niż MAX_BOK.
function podziel(a, b, c, dodaj) {
  const ab = dlugosc(a, b);
  const bc = dlugosc(b, c);
  const ca = dlugosc(c, a);
  const najdluzszy = Math.max(ab, bc, ca);
  if (najdluzszy <= MAX_BOK) return dodaj(a, b, c);
  if (najdluzszy === ab) {
    const m = polowa(a, b);
    podziel(a, m, c, dodaj);
    podziel(m, b, c, dodaj);
  } else if (najdluzszy === bc) {
    const m = polowa(b, c);
    podziel(a, b, m, dodaj);
    podziel(a, m, c, dodaj);
  } else {
    const m = polowa(c, a);
    podziel(a, b, m, dodaj);
    podziel(m, b, c, dodaj);
  }
}

export function zbudujWode(wody, cieki, teren) {
  const pozycje = [];
  // Tafla jest pozioma: bierzemy najniższy punkt terenu w okolicy, czyli lustro wody z pomiaru.
  // Obrys z mapy zachodzi czasem na skarpę; tam woda chowa się pod brzegiem i linię brzegu
  // wyznacza sam teren.
  const poziom = (x, z) => {
    let h = teren.wysokosc(x, z);
    for (const r of [8, 16, 24]) {
      for (let k = 0; k < 8; k++) {
        const kat = (k / 8) * Math.PI * 2;
        h = Math.min(h, teren.wysokosc(x + Math.cos(kat) * r, z + Math.sin(kat) * r));
      }
    }
    return h;
  };
  const dodaj = (...rogi) => {
    for (const p of rogi) pozycje.push(p.x, poziom(p.x, p.z) + NAD_TERENEM, p.z);
  };

  for (const woda of wody) {
    const obrys = zPlaskiej(woda);
    const kontur = obrys.map((p) => new THREE.Vector2(p.x, p.z));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(kontur, [])) {
      podziel(obrys[i], obrys[j], obrys[k], dodaj);
    }
  }
  for (const ciek of cieki) trojkatyWstegi(zPlaskiej(ciek.p), ciek.s / 2, dodaj);

  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geometria.computeVertexNormals();
  const woda = new THREE.Mesh(geometria, MATERIAL_WODY);
  woda.receiveShadow = true;
  return woda;
}
