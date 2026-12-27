// Ruch w powietrzu (poziom grafiki 8): drobne pyłki świecące w słońcu i pojedyncze liście
// niesione wiatrem. Wszystkie cząstki to jedna siatka punktów poruszana w shaderze,
// zamknięta w pudle wokół kamery: gdy cząstka wyleci jedną ścianą, wraca drugą.
import * as THREE from 'three';
import { los } from './wielokaty.js';

const ILE = 2600;
const UDZIAL_LISCI = 0.045;

export function zbudujPylki() {
  const ziarna = new Float32Array(ILE * 3);
  const rodzaje = new Float32Array(ILE);
  for (let i = 0; i < ILE; i++) {
    ziarna.set([los(i, 1, 71), los(i, 2, 71), los(i, 3, 71)], i * 3);
    rodzaje[i] = los(i, 4, 71) < UDZIAL_LISCI ? 1 : 0;
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.BufferAttribute(ziarna, 3));
  geometria.setAttribute('rodzaj', new THREE.BufferAttribute(rodzaje, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { czas: { value: 0 }, srodek: { value: new THREE.Vector3() }, skala: { value: 1000 } },
    vertexShader: /* glsl */ `
      attribute float rodzaj;
      uniform float czas;
      uniform vec3 srodek;
      uniform float skala;
      varying float widocznosc;
      varying float lisc;
      varying float odcien;
      const vec3 PUDLO = vec3(56.0, 20.0, 56.0);
      void main() {
        lisc = rodzaj;
        odcien = position.x;
        // Wiatr niesie wszystko w bok; liście dodatkowo opadają i kołyszą się.
        vec3 wiatr = vec3(1.3, -0.05 - rodzaj * 0.9, 0.6);
        vec3 p = position * PUDLO + wiatr * czas;
        p.x += sin(czas * 0.9 + position.y * 40.0) * (0.25 + rodzaj * 0.5);
        p.y += cos(czas * 0.6 + position.z * 31.0) * 0.2;
        p = mod(p - srodek, PUDLO) - PUDLO * 0.5 + srodek;
        vec4 wKamerze = viewMatrix * vec4(p, 1.0);
        float odleglosc = -wKamerze.z;
        gl_Position = projectionMatrix * wKamerze;
        gl_PointSize = (rodzaj > 0.5 ? 0.11 : 0.024) * skala / max(odleglosc, 0.5);
        // Tuż przy kamerze i na brzegu pudła cząstki zanikają, żeby nie pojawiały się nagle.
        widocznosc = smoothstep(1.2, 3.5, odleglosc) * (1.0 - smoothstep(20.0, 27.0, odleglosc));
      }`,
    fragmentShader: /* glsl */ `
      varying float widocznosc;
      varying float lisc;
      varying float odcien;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        // Pyłek jest okrągły i miękki, liść podłużny.
        float ksztalt = lisc > 0.5 ? 1.0 - smoothstep(0.2, 0.25, length(q * vec2(1.0, 2.1))) : 1.0 - smoothstep(0.1, 0.5, length(q));
        vec3 kolor = lisc > 0.5 ? mix(vec3(0.75, 0.42, 0.1), vec3(0.42, 0.5, 0.14), odcien) : vec3(1.5, 1.4, 1.15);
        gl_FragColor = vec4(kolor, ksztalt * widocznosc * (lisc > 0.5 ? 0.9 : 0.3));
      }`,
  });
  const pylki = new THREE.Points(geometria, material);
  pylki.frustumCulled = false;
  // Cząstki nie biorą udziału w liczeniu głębi dla zacienienia i rozmycia.
  pylki.userData.bezOdbicia = true;
  return pylki;
}
