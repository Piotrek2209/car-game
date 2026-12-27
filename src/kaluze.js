// Kałuże po deszczu (poziom grafiki 5). W zagłębieniach jezdni i przy jej krawędziach stoi woda,
// w której odbijają się domy, auto i niebo; asfalt dookoła jest wilgotny, czyli ciemniejszy.
//
// Odbicie jest prawdziwe: scena rysuje się drugi raz, w połowie rozdzielczości, z kamery
// odbitej pod poziomem jezdni (jak w lustrze). Shader jezdni czyta potem ten obraz.
// Lustro leży na wysokości jezdni pod autem, więc najdokładniejsze jest w jego pobliżu.
import * as THREE from 'three';

export const POZIOM_KALUZ = 5;
const ZASIEG_ODBICIA = 260; // m
// Wspólne dane dla shadera jezdni.
export const KALUZE = {
  deszcz: { value: 0 },
  odbicie: { value: null },
  macierzOdbicia: { value: new THREE.Matrix4() },
  wysokoscLustra: { value: 0 },
};

export const DEKLARACJE_KALUZ = /* glsl */ `
  uniform float deszcz;
  uniform sampler2D odbicie;
  uniform mat4 macierzOdbicia;
  uniform float wysokoscLustra;
  float kaluza = 0.0;
  float mokro = 0.0;`;

// Gdzie stoi woda: w „dołkach” (nierówny szum), chętniej przy krawędziach i w koleinach.
// Brzegi kałuż są miękkie. Wilgotny asfalt ciemnieje, nigdy nie bieleje.
export const KOD_KALUZ = /* glsl */ `
  float dolki = szum(miejsce * 0.11) * 0.6 + szum(miejsce * 0.41) * 0.4;
  float przyBrzegu = smoothstep(pol * 0.5, pol * 0.95, d);
  kaluza = deszcz * smoothstep(0.64, 0.71, dolki + przyBrzegu * 0.17 + koleiny * 0.04);
  mokro = deszcz * max(kaluza, smoothstep(0.5, 0.68, dolki + przyBrzegu * 0.17));
  diffuseColor.rgb *= mix(1.0, 0.55, mokro);`;

export const POLYSK_KALUZ = /* glsl */ `
  roughnessFactor = mix(roughnessFactor, 0.4, mokro);
  roughnessFactor = mix(roughnessFactor, 0.05, kaluza);`;

// Dopisuje do shadera jezdni samo odbicie: im bardziej płasko patrzymy na wodę, tym jest
// mocniejsze (tak działa prawdziwa tafla), a drobne zmarszczki lekko je wyginają.
export function dodajOdbicieKaluz(shader) {
  Object.assign(shader.uniforms, KALUZE);
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `if (kaluza > 0.0) {
      vec4 naLustrze = macierzOdbicia * vec4(miejsce.x, wysokoscLustra, miejsce.y, 1.0);
      vec2 zmarszczki = (vec2(szum(miejsce * 6.0), szum(miejsce * 6.0 + 17.0)) - 0.5) * 0.008;
      vec3 obraz = texture2D(odbicie, naLustrze.xy / naLustrze.w + zmarszczki).rgb;
      float plasko = 1.0 - abs(dot(normalize(vViewPosition), normal));
      float moc = clamp(0.1 + 1.5 * pow(plasko, 3.0), 0.0, 0.9);
      outgoingLight = mix(outgoingLight, obraz, kaluza * moc);
    }
    #include <opaque_fragment>`,
  );
}

// Lustro: odbita kamera i obraz, do którego rysuje. rysuj() wołamy raz na klatkę przed grą.
export function utworzLustro() {
  const cel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const kameraLustra = new THREE.PerspectiveCamera();
  const NORMALNA = new THREE.Vector3(0, 1, 0);
  const naLustrze = new THREE.Vector3();
  const pozycja = new THREE.Vector3();
  const celPatrzenia = new THREE.Vector3();
  const obrot = new THREE.Matrix4();
  const odciecie = new THREE.Plane(NORMALNA.clone(), 0);
  KALUZE.odbicie.value = cel.texture;

  return {
    ustawRozmiar(szer, wys) {
      // Jedna trzecia rozdzielczości wystarcza: odbicie w wodzie i tak jest pofalowane.
      cel.setSize(Math.max(1, Math.ceil(szer / 3)), Math.max(1, Math.ceil(wys / 3)));
    },
    // wysokosc: poziom jezdni pod autem; ukryj: obiekty, których nie ma być w odbiciu.
    rysuj(renderer, scena, kamera, wysokosc) {
      naLustrze.set(kamera.position.x, wysokosc, kamera.position.z);
      // Kamera odbita względem poziomej płaszczyzny lustra (tak jak w lustrze three.js).
      pozycja.subVectors(naLustrze, kamera.position).reflect(NORMALNA).negate().add(naLustrze);
      obrot.extractRotation(kamera.matrixWorld);
      celPatrzenia.set(0, 0, -1).applyMatrix4(obrot).add(kamera.position);
      celPatrzenia.subVectors(naLustrze, celPatrzenia).reflect(NORMALNA).negate().add(naLustrze);
      kameraLustra.position.copy(pozycja);
      kameraLustra.up.set(0, 1, 0).applyMatrix4(obrot).reflect(NORMALNA);
      kameraLustra.lookAt(celPatrzenia);
      kameraLustra.near = kamera.near;
      // W kałuży i tak widać tylko najbliższe otoczenie, więc odbicie nie sięga daleko.
      kameraLustra.far = Math.min(kamera.far, ZASIEG_ODBICIA);
      kameraLustra.updateMatrixWorld();
      kameraLustra.fov = kamera.fov;
      kameraLustra.aspect = kamera.aspect;
      kameraLustra.updateProjectionMatrix();

      KALUZE.wysokoscLustra.value = wysokosc;
      KALUZE.macierzOdbicia.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(kameraLustra.projectionMatrix)
        .multiply(kameraLustra.matrixWorldInverse);

      // W odbiciu widać tylko to, co jest nad jezdnią; sam asfalt i grunt są odcięte.
      odciecie.constant = -(wysokosc + 0.04);
      const cienie = renderer.shadowMap.autoUpdate;
      const stareOdciecia = renderer.clippingPlanes;
      const deszcz = KALUZE.deszcz.value;
      KALUZE.deszcz.value = 0; // jezdnia w odbiciu nie odbija sama siebie
      // Na czas rysowania odbicia shader jezdni nie może czytać obrazu, do którego rysujemy.
      KALUZE.odbicie.value = null;
      renderer.shadowMap.autoUpdate = false;
      const ukryte = [];
      scena.traverse((czesc) => {
        if (czesc.userData.bezOdbicia && czesc.visible) {
          czesc.visible = false;
          ukryte.push(czesc);
        }
      });
      renderer.clippingPlanes = [odciecie];
      renderer.setRenderTarget(cel);
      renderer.clear();
      renderer.render(scena, kameraLustra);
      renderer.setRenderTarget(null);
      for (const czesc of ukryte) czesc.visible = true;
      renderer.clippingPlanes = stareOdciecia;
      renderer.shadowMap.autoUpdate = cienie;
      KALUZE.deszcz.value = deszcz;
      KALUZE.odbicie.value = cel.texture;
    },
  };
}
