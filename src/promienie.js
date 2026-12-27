// Promienie słońca w powietrzu (poziom grafiki 7). W lekkiej mgiełce światło słońca staje się
// widoczne: między domami i pod koronami drzew powstają jasne smugi przerywane cieniem.
//
// Dla każdego punktu obrazu idziemy od kamery w głąb sceny w 12 krokach (w połowie
// rozdzielczości) i w każdym kroku pytamy mapę cieni słońca, czy to miejsce jest oświetlone.
// Marsz kończy się na pierwszej przeszkodzie (z bufora głębi), więc smugi chowają się za
// obiektami. Początek marszu jest losowo przesunięty, a wynik rozmyty z poszanowaniem
// krawędzi, żeby nie było widać pojedynczych kroków. Mgiełka jest gęstsza przy ziemi.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const WIERZCHOLKI = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const MARSZ = /* glsl */ `
  uniform sampler2D glebia;
  uniform sampler2DShadow mapaCieni;
  uniform mat4 rzutOdwrotny;
  uniform mat4 naSwiat;
  uniform mat4 naCien;
  uniform vec3 doSlonca;
  uniform float poziomZiemi;
  varying vec2 vUv;
  const int KROKI = 12;
  const float ZASIEG = 85.0;

  float losowy(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  void main() {
    float d = texture2D(glebia, vUv).x;
    vec4 wKamerze = rzutOdwrotny * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    wKamerze /= wKamerze.w;
    float odleglosc = length(wKamerze.xyz);
    vec3 kierunek = (naSwiat * vec4(wKamerze.xyz / odleglosc, 0.0)).xyz;
    vec3 start = (naSwiat * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float dlugosc = min(odleglosc, ZASIEG);
    float krok = dlugosc / float(KROKI);
    float t = krok * losowy(gl_FragCoord.xy);
    float suma = 0.0;
    for (int i = 0; i < KROKI; i++) {
      vec3 p = start + kierunek * t;
      vec4 c = naCien * vec4(p, 1.0);
      c.xyz /= c.w;
      float wSloncu = 1.0;
      if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0 && c.z < 1.0) {
        wSloncu = texture(mapaCieni, vec3(c.xy, c.z - 0.0015));
      }
      // Mgiełka jest najgęstsza przy ziemi i rzednie z wysokością.
      float gestosc = exp(-max(p.y - poziomZiemi, 0.0) / 9.0);
      suma += wSloncu * gestosc * krok;
      t += krok;
    }
    // Patrząc w stronę słońca, widzimy smugi dużo mocniej niż patrząc od słońca.
    float podSlonce = max(dot(kierunek, doSlonca), 0.0);
    float rozproszenie = 0.3 + 1.7 * pow(podSlonce, 5.0);
    gl_FragColor = vec4(suma / ZASIEG * rozproszenie, min(odleglosc, 1000.0), 0.0, 1.0);
  }`;

const SKLADANIE = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D smugi;
  uniform vec2 punkt;
  uniform vec3 kolor;
  uniform float sila;
  varying vec2 vUv;

  void main() {
    vec4 srodek = texture2D(smugi, vUv);
    float suma = 0.0;
    float wagi = 0.0;
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        vec4 s = texture2D(smugi, vUv + vec2(float(x), float(y)) * punkt * 1.5);
        float waga = 1.0 / (1.0 + abs(s.y - srodek.y) * 8.0 / max(srodek.y, 1.0));
        suma += s.x * waga;
        wagi += waga;
      }
    }
    vec4 obraz = texture2D(tDiffuse, vUv);
    gl_FragColor = vec4(obraz.rgb + kolor * (suma / wagi) * sila, obraz.a);
  }`;

export class PrzebiegPromieni extends Pass {
  // glebia: tekstura głębi sceny (ta sama, z której korzysta zacienienie); slonce: światło z cieniami.
  constructor(kamera, slonce, glebia, doSlonca) {
    super();
    this.glebia = glebia; // { value: tekstura głębi ostatnio narysowanej klatki }
    this.kamera = kamera;
    this.slonce = slonce;
    // Wysokość jezdni pod autem; od niej mgiełka rzednie w górę. Ustawia gra w każdej klatce.
    this.poziomZiemi = 0;
    this.cel = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      format: THREE.RGFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.marsz = new FullScreenQuad(
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        vertexShader: WIERZCHOLKI,
        fragmentShader: MARSZ,
        uniforms: {
          glebia: { value: null },
          mapaCieni: { value: null },
          rzutOdwrotny: { value: kamera.projectionMatrixInverse },
          naSwiat: { value: kamera.matrixWorld },
          naCien: { value: slonce.shadow.matrix },
          doSlonca: { value: doSlonca },
          poziomZiemi: { value: 0 },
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
          smugi: { value: this.cel.texture },
          punkt: { value: new THREE.Vector2() },
          kolor: { value: new THREE.Color('#ffe2b0') },
          sila: { value: 0.6 },
        },
      }),
    );
  }

  setSize(szer, wys) {
    const w = Math.max(1, Math.ceil(szer / 2));
    const h = Math.max(1, Math.ceil(wys / 2));
    this.cel.setSize(w, h);
    this.skladanie.material.uniforms.punkt.value.set(1 / w, 1 / h);
  }

  render(renderer, cel, zrodlo) {
    const mapa = this.slonce.shadow.map?.depthTexture;
    const u = this.skladanie.material.uniforms;
    u.tDiffuse.value = zrodlo.texture;
    if (mapa) {
      this.marsz.material.uniforms.glebia.value = this.glebia.value;
      this.marsz.material.uniforms.mapaCieni.value = mapa;
      this.marsz.material.uniforms.poziomZiemi.value = this.poziomZiemi;
      renderer.setRenderTarget(this.cel);
      this.marsz.render(renderer);
    }
    // Bez mapy cieni (niska jakość) smug nie ma: obraz przechodzi bez zmian.
    u.sila.value = mapa ? 0.6 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : cel);
    this.skladanie.render(renderer);
  }

  dispose() {
    this.cel.dispose();
    this.marsz.dispose();
    this.skladanie.dispose();
  }
}
