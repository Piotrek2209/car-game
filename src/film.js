// Wygląd „jak z kamery” (poziom grafiki 9). Dwa końcowe przebiegi obrazu:
// 1. Korekcja barw na prawdziwych jasnościach, jeszcze przed przeliczeniem na ekran:
//    cienie lekko w stronę morskiego błękitu, światła w stronę bursztynu, odrobinę mniej koloru.
// 2. Wady obiektywu na gotowym obrazie: miękka winieta, drobne ziarno zmieniające się
//    co klatkę i minimalne rozszczepienie barw w samych rogach.
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const WIERZCHOLKI = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function przebiegBarw() {
  const przebieg = new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: WIERZCHOLKI,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      varying vec2 vUv;
      void main() {
        vec4 obraz = texture2D(tDiffuse, vUv);
        vec3 c = obraz.rgb;
        float jasnosc = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // Nieco mniej nasycenia; biel auta i tak nie ma koloru, więc się nie zmienia.
        c = mix(vec3(jasnosc), c, 0.96);
        float wCieniu = 1.0 - smoothstep(0.02, 0.3, jasnosc);
        float wSwietle = smoothstep(0.45, 1.4, jasnosc);
        c *= mix(vec3(1.0), vec3(0.88, 1.0, 1.1), wCieniu * 0.7);
        c *= mix(vec3(1.0), vec3(1.08, 1.0, 0.88), wSwietle * 0.7);
        gl_FragColor = vec4(c, obraz.a);
      }`,
  });
  przebieg.material.depthTest = false;
  przebieg.material.depthWrite = false;
  return przebieg;
}

export function przebiegObiektywu() {
  const przebieg = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, czas: { value: 0 } },
    vertexShader: WIERZCHOLKI,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float czas;
      varying vec2 vUv;
      float losowy(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      }
      void main() {
        vec2 odSrodka = vUv - 0.5;
        float r2 = dot(odSrodka, odSrodka);
        // Rozszczepienie barw rośnie ku rogom; w środku kadru go nie ma.
        vec2 przesuniecie = odSrodka * smoothstep(0.12, 0.5, r2) * 0.006;
        vec3 c = vec3(
          texture2D(tDiffuse, vUv + przesuniecie).r,
          texture2D(tDiffuse, vUv).g,
          texture2D(tDiffuse, vUv - przesuniecie).b);
        // Krzywa kontrastu w kształcie litery S: ciemne ciemniejsze, jasne jaśniejsze.
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.55);
        c *= 1.0 - 0.32 * smoothstep(0.1, 0.55, r2);
        c += (losowy(gl_FragCoord.xy + fract(czas) * 317.0) - 0.5) * 0.028;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  przebieg.material.depthTest = false;
  przebieg.material.depthWrite = false;
  return przebieg;
}
