// Rozmycie ruchu (poziom grafiki 8). Dla każdego punktu obrazu liczymy, gdzie był on klatkę
// wcześniej (z głębi i poprzedniego ustawienia kamery), i rozmywamy obraz wzdłuż tej drogi.
// Przy dużej prędkości pobocze i jezdnia zlewają się w smugi, a auto i dal zostają ostre.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D glebia;
  uniform mat4 rzutOdwrotny;
  uniform mat4 naSwiat;
  uniform mat4 poprzedniWidok;
  uniform vec3 auto;
  uniform float sila;
  varying vec2 vUv;
  const int PROBKI = 9;

  void main() {
    float d = texture2D(glebia, vUv).x;
    vec4 wKamerze = rzutOdwrotny * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    wKamerze /= wKamerze.w;
    vec3 naMapie = (naSwiat * vec4(wKamerze.xyz, 1.0)).xyz;
    vec4 wczesniej = poprzedniWidok * vec4(naMapie, 1.0);
    vec2 droga = (vUv - (wczesniej.xy / wczesniej.w * 0.5 + 0.5)) * sila;
    // Dal i niebo zostają ostre, a auto, które jedzie razem z kamerą, też.
    droga *= 1.0 - smoothstep(200.0, 500.0, length(wKamerze.xyz));
    droga *= smoothstep(2.4, 4.0, distance(naMapie, auto));
    float dlugosc = length(droga);
    if (dlugosc > 0.028) droga *= 0.028 / dlugosc;
    vec3 suma = vec3(0.0);
    for (int i = 0; i < PROBKI; i++) {
      suma += texture2D(tDiffuse, vUv - droga * (float(i) / float(PROBKI - 1) - 0.5)).rgb;
    }
    gl_FragColor = vec4(suma / float(PROBKI), 1.0);
  }`;

export class PrzebiegRozmycia extends Pass {
  // glebia: tekstura głębi sceny (ta sama, z której korzysta zacienienie).
  constructor(kamera, glebia) {
    super();
    this.glebia = glebia; // { value: tekstura głębi ostatnio narysowanej klatki }
    this.kamera = kamera;
    // Położenie auta na mapie; ustawia gra w każdej klatce.
    this.auto = new THREE.Vector3();
    this.poprzedniWidok = new THREE.Matrix4();
    this.maPoprzedni = false;
    this.plotno = new FullScreenQuad(
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: SHADER,
        uniforms: {
          tDiffuse: { value: null },
          glebia: { value: null },
          rzutOdwrotny: { value: kamera.projectionMatrixInverse },
          naSwiat: { value: kamera.matrixWorld },
          poprzedniWidok: { value: this.poprzedniWidok },
          auto: { value: this.auto },
          sila: { value: 0 },
        },
      }),
    );
  }

  render(renderer, cel, zrodlo) {
    const u = this.plotno.material.uniforms;
    u.tDiffuse.value = zrodlo.texture;
    u.glebia.value = this.glebia.value;
    // Pierwsza klatka nie ma jeszcze „poprzedniej”, więc zostaje ostra.
    u.sila.value = this.maPoprzedni ? 0.55 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : cel);
    this.plotno.render(renderer);
    this.poprzedniWidok.multiplyMatrices(this.kamera.projectionMatrix, this.kamera.matrixWorldInverse);
    this.maPoprzedni = true;
  }

  dispose() {
    this.plotno.dispose();
  }
}
