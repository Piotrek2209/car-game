// Zacienienie zakątków (poziom grafiki 4). Tam, gdzie do powierzchni dociera mniej światła
// nieba (narożniki, styk ściany z ziemią, miejsce pod autem, szczeliny pod parapetami),
// obraz jest ciemniejszy. Bez tego przedmioty wyglądają, jakby unosiły się nad podłożem.
//
// Jak to działa: z głębi narysowanej klatki, w połowie rozdzielczości, dla każdego punktu sprawdzamy sąsiadów w dwóch promieniach (ok. metra dla narożników
// i miejsc pod obiektami, kilkunastu centymetrów dla szczelin) i liczymy, ile z nich
// wystaje ponad jego powierzchnię. Wynik rozmywamy tak, żeby nie przechodził przez krawędzie,
// i przyciemniamy nim obraz, najmocniej w cieniu, słabo w pełnym słońcu.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const WIERZCHOLKI = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const LICZENIE = /* glsl */ `
  uniform sampler2D glebia;
  uniform vec2 rozmiarGlebi;
  uniform mat4 rzut;
  uniform mat4 rzutOdwrotny;
  varying vec2 vUv;

  // Położenie punktu obrazu w układzie kamery (metry).
  vec3 miejsce(vec2 uv) {
    // Głębia ma pełną rozdzielczość, a liczymy w połowie: czytamy zawsze środek punktu głębi,
    // inaczej sąsiednie punkty trafiałyby raz w lewy, raz w prawy i powstawałyby prążki.
    uv = (floor(uv * rozmiarGlebi) + 0.5) / rozmiarGlebi;
    float d = texture2D(glebia, uv).x;
    vec4 p = rzutOdwrotny * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }

  float losowy(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  // Jaka część otoczenia o promieniu R wystaje ponad powierzchnię w punkcie p.
  float zasloniecie(vec3 p, vec3 n, float R, int probek, float obrot) {
    float suma = 0.0;
    for (int i = 0; i < 8; i++) {
      if (i >= probek) break;
      float kat = float(i) * 2.39996 + obrot;
      float r = sqrt((float(i) + 0.5) / float(probek)) * R;
      vec2 przesuniecie = vec2(cos(kat), sin(kat)) * r * vec2(rzut[0][0], rzut[1][1]) * 0.5 / -p.z;
      vec3 v = miejsce(vUv + przesuniecie) - p;
      float odleglosc2 = dot(v, v);
      float blisko = max(0.0, 1.0 - odleglosc2 / (R * R));
      suma += max(0.0, dot(v, n) / sqrt(odleglosc2 + 1e-5) - 0.07) * blisko;
    }
    return suma / float(probek);
  }

  void main() {
    vec3 p = miejsce(vUv);
    float d = texture2D(glebia, (floor(vUv * rozmiarGlebi) + 0.5) / rozmiarGlebi).x;
    // Niebo i bardzo dalekie punkty zostają bez zacienienia.
    if (d > 0.99995 || -p.z > 160.0) {
      gl_FragColor = vec4(0.0, -p.z, 0.0, 1.0);
      return;
    }
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    float obrot = losowy(gl_FragCoord.xy) * 6.2832;
    float duze = zasloniecie(p, n, 1.0, 8, obrot);
    float male = zasloniecie(p, n, 0.16, 5, obrot + 1.7);
    float zacienienie = clamp(duze * 10.0 + male * 6.0, 0.0, 1.0);
    zacienienie *= 1.0 - smoothstep(70.0, 150.0, -p.z);
    gl_FragColor = vec4(zacienienie, -p.z, 0.0, 1.0);
  }`;

const SKLADANIE = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D zacienienie;
  uniform vec2 punkt;
  uniform float sila;
  uniform float samoZacienienie;
  varying vec2 vUv;

  void main() {
    vec4 srodek = texture2D(zacienienie, vUv);
    // Rozmycie, które nie przechodzi przez krawędzie: sąsiad liczy się tylko wtedy,
    // gdy leży w podobnej odległości od kamery.
    float suma = 0.0;
    float wagi = 0.0;
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        vec4 s = texture2D(zacienienie, vUv + vec2(float(x), float(y)) * punkt * 1.5);
        float waga = 1.0 / (1.0 + abs(s.y - srodek.y) * 60.0 / max(srodek.y, 1.0));
        suma += s.x * waga;
        wagi += waga;
      }
    }
    float ao = suma / wagi;
    vec4 kolor = texture2D(tDiffuse, vUv);
    // Przyciemniamy światło nieba, nie słońca: w pełnym słońcu zacienienie jest dużo słabsze.
    float jasnosc = dot(kolor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float wCieniu = 1.0 - 0.6 * smoothstep(0.2, 0.75, jasnosc);
    vec3 wynik = kolor.rgb * (1.0 - ao * sila * wCieniu);
    gl_FragColor = vec4(mix(wynik, vec3(1.0 - ao), samoZacienienie), kolor.a);
  }`;

export class PrzebiegZacienienia extends Pass {
  // glebia: { value: tekstura głębi ostatnio narysowanej klatki }.
  constructor(kamera, glebia) {
    super();
    this.kamera = kamera;
    this.glebia = glebia;
    // true: zamiast gry widać samo zacienienie w czerni i bieli (do sprawdzania).
    this.pokazSamo = false;
    this.celZacienienia = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      format: THREE.RGFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.liczenie = new FullScreenQuad(
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        vertexShader: WIERZCHOLKI,
        fragmentShader: LICZENIE,
        uniforms: {
          glebia: { value: null },
          rozmiarGlebi: { value: new THREE.Vector2(1, 1) },
          rzut: { value: kamera.projectionMatrix },
          rzutOdwrotny: { value: kamera.projectionMatrixInverse },
        },
      }),
    );
    this.skladanie = new FullScreenQuad(
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        vertexShader: WIERZCHOLKI,
        fragmentShader: SKLADANIE,
        uniforms: {
          tDiffuse: { value: null },
          zacienienie: { value: this.celZacienienia.texture },
          punkt: { value: new THREE.Vector2() },
          sila: { value: 1 },
          samoZacienienie: { value: 0 },
        },
      }),
    );
  }

  setSize(szer, wys) {
    const w = Math.max(1, Math.ceil(szer / 2));
    const h = Math.max(1, Math.ceil(wys / 2));
    this.celZacienienia.setSize(w, h);
    this.skladanie.material.uniforms.punkt.value.set(1 / w, 1 / h);
  }

  render(renderer, cel, zrodlo) {
    // 1. Głębia pochodzi z właściwego rysowania gry (patrz GLEBIA_SCENY w main.js).
    this.liczenie.material.uniforms.glebia.value = this.glebia.value;
    const obraz = this.glebia.value.image;
    this.liczenie.material.uniforms.rozmiarGlebi.value.set(obraz.width, obraz.height);

    // 2. Zacienienie w połowie rozdzielczości.
    renderer.setRenderTarget(this.celZacienienia);
    this.liczenie.render(renderer);

    // 3. Rozmycie i nałożenie na obraz gry.
    const u = this.skladanie.material.uniforms;
    u.tDiffuse.value = zrodlo.texture;
    u.samoZacienienie.value = this.pokazSamo ? 1 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : cel);
    this.skladanie.render(renderer);
  }

  dispose() {
    this.celZacienienia.dispose();
    this.liczenie.dispose();
    this.skladanie.dispose();
  }
}
