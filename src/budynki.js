// Rysowanie budynków. Prostokątne domy dostają dach dwuspadowy z dachówką, komin,
// drzwi z daszkiem i okienko na poddaszu; budynki o nieregularnym obrysie – płaski dach z attyką.
// Okna to prawdziwe elementy 3D: szyba odbijająca niebo, opaska wokół niej i parapet.
import * as THREE from 'three';
import { zPlaskiej } from './punkty.js';
import { drzwi, szyba, tynk, wypuklosci, zPliku } from './tekstury.js';
import { los, prostokatOtaczajacy, srodek } from './wielokaty.js';

const kolory = (lista) => lista.map((k) => new THREE.Color(k));
const SCIANY = kolory(['#f1ead9', '#f7f4ec', '#ead9bb', '#e2ddd3', '#f3deb4', '#d9cdb8', '#e8cfc0', '#cfd8d2']);
// Odcienie mnożą czerwoną dachówkę: ceglasta, ciemnoczerwona, brązowa i grafitowa.
const DACHY = [[1.25, 1.2, 1.2], [0.95, 0.8, 0.8], [0.8, 0.75, 0.7], [0.45, 0.55, 0.65]].map((k) => new THREE.Color(...k));
const RAMY = kolory(['#fbfbf7', '#fbfbf7', '#6b4a35', '#3b4046']);
const DACH_PLASKI = new THREE.Color('#77797c');
const KOMIN = new THREE.Color('#9a5a45');
const DESKA = new THREE.Color('#5b4a3d'); // deska czołowa pod krawędzią dachu
const COKOL = new THREE.Color('#8d8a84');
const BIALY = new THREE.Color(1, 1, 1);

const MIN_WYPELNIENIE = 0.8; // powyżej tego obrys uznajemy za prostokąt
const MAX_DLUGOSC_DOMU = 40; // m; dłuższe budynki (hale) mają płaski dach
const POD_ZIEMIA = 1; // m; ściany schodzą pod teren, żeby na stoku nie było szpar
const PRZESLO = 3; // m; szerokość ściany na jedno okno i wysokość kondygnacji
const MIN_WYSOKOSC_Z_OKNAMI = 3; // m; niższe budynki to szopy i garaże bez okien
const DACHOWKA_CO_M = 2.5;
const TYNK_CO_M = 4;
const CIEN_U_DOLU = 0.78; // ściana ciemnieje ku ziemi, jak w cieniu rozproszonym

// Szyby: jedyny błyszczący materiał budynków. Odbicie nieba (envMap) ustawia gra.
export const MATERIAL_SZYB = new THREE.MeshStandardMaterial({
  roughness: 0.08,
  metalness: 0.35,
  envMapIntensity: 0.75,
  side: THREE.DoubleSide,
});

let materialy = null;
function materialyBudynkow() {
  if (!materialy) {
    MATERIAL_SZYB.map = szyba();
    materialy = {
      sciany: new THREE.MeshLambertMaterial({ map: tynk(), vertexColors: true, side: THREE.DoubleSide }),
      dachy: new THREE.MeshLambertMaterial({
        map: zPliku('dachowka'),
        normalMap: wypuklosci('dachowka-n'),
        normalScale: new THREE.Vector2(1.6, 1.6),
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
      drzwi: new THREE.MeshLambertMaterial({ map: drzwi(), side: THREE.DoubleSide }),
      szyby: MATERIAL_SZYB,
    };
  }
  return materialy;
}

// Zbiera trójkąty jednej siatki. Wierzchołek: [x, y, z]; tekstura: tynk według położenia
// (gdy nie podano uv) albo jawne współrzędne.
function zbieracz() {
  const pozycje = [];
  const barwy = [];
  const uv = [];
  const wierzcholek = (p, kolor, t) => {
    pozycje.push(...p);
    barwy.push(kolor.r, kolor.g, kolor.b);
    uv.push(...(t ?? [(p[0] + p[2]) / TYNK_CO_M, p[1] / TYNK_CO_M]));
  };
  // Rogi a, b, c, d dookoła; kolor jeden albo [dla a i b, dla c i d]; uv opcjonalne.
  const czworokat = (kolor, a, b, c, d, t) => {
    const [dolny, gorny] = Array.isArray(kolor) ? kolor : [kolor, kolor];
    const rogi = [[a, dolny, t?.[0]], [b, dolny, t?.[1]], [c, gorny, t?.[2]], [d, gorny, t?.[3]]];
    for (const i of [0, 1, 2, 0, 2, 3]) wierzcholek(...rogi[i]);
  };
  return {
    czworokat,
    trojkat(kolor, a, b, c) {
      for (const p of [a, b, c]) wierzcholek(p, kolor);
    },
    siatka(material) {
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
      geometria.setAttribute('color', new THREE.Float32BufferAttribute(barwy, 3));
      geometria.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometria.computeVertexNormals();
      const siatka = new THREE.Mesh(geometria, material);
      siatka.castShadow = true;
      siatka.receiveShadow = true;
      return siatka;
    },
  };
}

const CALY_OBRAZEK = [[0, 0], [1, 0], [1, 1], [0, 1]];

// siec: sieć dróg; budynek, którego obrys leży na jezdni, jest pomijany.
export function zbudujBudynki(budynki, teren, siec) {
  const mury = zbieracz();
  const dachy = zbieracz();
  const wejscia = zbieracz();
  const szyby = zbieracz();

  // Okno na ścianie: s = środek dołu okna, (ux, uz) wzdłuż ściany, (nx, nz) na zewnątrz.
  const okno = (s, ux, uz, nx, nz, szer, wys, rama) => {
    const P = (wzdluz, wyzej, wysun) => [s.x + ux * wzdluz + nx * wysun, s.y + wyzej, s.z + uz * wzdluz + nz * wysun];
    const w = szer / 2;
    const o = 0.11; // szerokość opaski
    const g = 0.07; // o tyle opaska wystaje ze ściany
    szyby.czworokat(BIALY, P(-w, 0, 0.015), P(w, 0, 0.015), P(w, wys, 0.015), P(-w, wys, 0.015), CALY_OBRAZEK);
    const ciemna = rama.clone().multiplyScalar(0.62);
    // Opaska: cztery listwy od frontu i ich wewnętrzne boki (ościeża), które dają głębię.
    const listwy = [
      [-w - o, -o, w + o, 0], // dół
      [-w - o, wys, w + o, wys + o], // góra
      [-w - o, 0, -w, wys], // lewa
      [w, 0, w + o, wys], // prawa
    ];
    for (const [x1, y1, x2, y2] of listwy) {
      mury.czworokat(rama, P(x1, y1, g), P(x2, y1, g), P(x2, y2, g), P(x1, y2, g));
    }
    mury.czworokat(ciemna, P(-w, 0, 0.015), P(-w, 0, g), P(-w, wys, g), P(-w, wys, 0.015));
    mury.czworokat(ciemna, P(w, 0, 0.015), P(w, 0, g), P(w, wys, g), P(w, wys, 0.015));
    mury.czworokat(ciemna, P(-w, wys, 0.015), P(w, wys, 0.015), P(w, wys, g), P(-w, wys, g));
    // Parapet wystający przed opaskę.
    const pw = w + o + 0.06;
    mury.czworokat(rama, P(-pw, -o, 0.16), P(pw, -o, 0.16), P(pw, -o + 0.05, 0.16), P(-pw, -o + 0.05, 0.16));
    mury.czworokat(rama, P(-pw, -o + 0.05, 0), P(pw, -o + 0.05, 0), P(pw, -o + 0.05, 0.16), P(-pw, -o + 0.05, 0.16));
    mury.czworokat(ciemna, P(-pw, -o, 0), P(pw, -o, 0), P(pw, -o, 0.16), P(-pw, -o, 0.16));
  };

  // Ściany wzdłuż zamkniętego obrysu z cokołem i oknami na każdej kondygnacji.
  // bezOkna(i, k, okien): czy pominąć okno k na parterze ściany i (tam stoją drzwi).
  const sciany = (kolor, obrys, dol, parter, gora, rama, zOknami) => {
    const c = srodek(obrys);
    const ciemny = kolor.clone().multiplyScalar(CIEN_U_DOLU);
    const pietra = Math.max(1, Math.round((gora - parter) / PRZESLO));
    const wysPietra = (gora - parter) / pietra;
    for (let i = 0; i < obrys.length; i++) {
      const a = obrys[i];
      const b = obrys[(i + 1) % obrys.length];
      const dl = Math.hypot(b.x - a.x, b.z - a.z);
      if (dl < 0.05) continue;
      const ux = (b.x - a.x) / dl;
      const uz = (b.z - a.z) / dl;
      // Normalna ściany skierowana od środka budynku.
      let nx = uz;
      let nz = -ux;
      if (nx * ((a.x + b.x) / 2 - c.x) + nz * ((a.z + b.z) / 2 - c.z) < 0) {
        nx = -nx;
        nz = -nz;
      }
      mury.czworokat([ciemny, kolor], [a.x, dol, a.z], [b.x, dol, b.z], [b.x, gora, b.z], [a.x, gora, a.z]);
      // Cokół: ciemniejszy pas wysunięty przed ścianę.
      const cz = 0.05;
      const cokol = (p, y) => [p.x + nx * cz, y, p.z + nz * cz];
      mury.czworokat(COKOL, cokol(a, dol), cokol(b, dol), cokol(b, parter + 0.45), cokol(a, parter + 0.45));
      mury.czworokat(COKOL, [a.x, parter + 0.45, a.z], [b.x, parter + 0.45, b.z], cokol(b, parter + 0.45), cokol(a, parter + 0.45));

      if (!zOknami) continue;
      const okien = Math.round(dl / PRZESLO);
      const szer = Math.min(1.15, dl / Math.max(1, okien) - 0.9);
      if (okien === 0 || szer < 0.6) continue;
      const wys = Math.min(1.45, wysPietra - 1.25);
      for (let pietro = 0; pietro < pietra; pietro++) {
        for (let k = 0; k < okien; k++) {
          const wzdluz = ((k + 0.5) * dl) / okien;
          okno(
            { x: a.x + ux * wzdluz, y: parter + pietro * wysPietra + 0.95, z: a.z + uz * wzdluz },
            ux, uz, nx, nz, szer, wys, rama,
          );
        }
      }
    }
  };

  for (const b of budynki) {
    const obrys = zPlaskiej(b.p);
    if (obrys.length < 3) continue;
    if (siec && obrys.some((q) => siec.odlegloscDoKrawedzi(q.x, q.z) > 0.4)) continue;
    const wysokosci = obrys.map((p) => teren.wysokosc(p.x, p.z));
    const dol = Math.min(...wysokosci) - POD_ZIEMIA;
    const parter = Math.max(...wysokosci);
    const gora = parter + b.h;
    const ziarnoX = Math.round(obrys[0].x);
    const ziarnoZ = Math.round(obrys[0].z);
    const wybierz = (lista, ziarno) => lista[Math.floor(los(ziarnoX, ziarnoZ, ziarno) * lista.length)];
    const sciana = wybierz(SCIANY, 3);
    const dach = wybierz(DACHY, 4);
    const rama = wybierz(RAMY, 15);
    const zOknami = b.h >= MIN_WYSOKOSC_Z_OKNAMI;

    const p = prostokatOtaczajacy(obrys);
    if (p.wypelnienie >= MIN_WYPELNIENIE && p.szer >= 2.5 && p.dl <= MAX_DLUGOSC_DOMU) {
      // Dom: prostokąt z kalenicą wzdłuż dłuższego boku.
      const ux = Math.cos(p.kat);
      const uz = Math.sin(p.kat);
      const rog = (wzdluz, wPoprzek) => ({
        x: p.x + (ux * wzdluz * p.dl) / 2 - (uz * wPoprzek * p.szer) / 2,
        z: p.z + (uz * wzdluz * p.dl) / 2 + (ux * wPoprzek * p.szer) / 2,
      });
      const [a, bb, c, d] = [rog(-1, -1), rog(1, -1), rog(1, 1), rog(-1, 1)];
      sciany(sciana, [a, bb, c, d], dol, parter, gora, rama, zOknami);

      const wzniesienie = Math.min(p.szer * 0.4, 4);
      const kalenica = gora + wzniesienie;
      const okap = 0.45; // dach wystaje poza ściany boczne
      const wysieg = 0.3; // i poza ściany szczytowe
      const grubosc = 0.16;
      // Punkt dachu: wzdluz -1…1 (z wysięgiem), wPoprzek 0 = kalenica, ±1 = okap.
      const naDachu = (wzdluz, wPoprzek, nizej = 0) => {
        const wz = (wzdluz * p.dl) / 2 + wzdluz * wysieg;
        const wp = wPoprzek * (p.szer / 2 + okap);
        const spadek = (wzniesienie / (p.szer / 2)) * Math.abs(wp);
        return [p.x + ux * wz - uz * wp, kalenica - spadek - nizej, p.z + uz * wz + ux * wp];
      };
      const wzdluz = (p.dl + 2 * wysieg) / DACHOWKA_CO_M;
      const poSpadku = Math.hypot(p.szer / 2 + okap, wzniesienie) / DACHOWKA_CO_M;
      for (const s of [-1, 1]) {
        dachy.czworokat(
          dach,
          naDachu(-1, s), naDachu(1, s), naDachu(1, 0), naDachu(-1, 0),
          [[0, 0], [wzdluz, 0], [wzdluz, poSpadku], [0, poSpadku]],
        );
        // Grubość dachu: deska wzdłuż okapu i wzdłuż obu skośnych krawędzi.
        mury.czworokat(DESKA, naDachu(-1, s), naDachu(1, s), naDachu(1, s, grubosc), naDachu(-1, s, grubosc));
        for (const koniec of [-1, 1]) {
          mury.czworokat(DESKA, naDachu(koniec, s), naDachu(koniec, 0), naDachu(koniec, 0, grubosc), naDachu(koniec, s, grubosc));
        }
      }

      // Trójkątne szczyty w kolorze ścian, z okienkiem poddasza.
      for (const koniec of [-1, 1]) {
        const [r1, r2, k] = koniec < 0 ? [a, d, rog(-1, 0)] : [bb, c, rog(1, 0)];
        mury.trojkat(sciana, [r1.x, gora, r1.z], [r2.x, gora, r2.z], [k.x, kalenica, k.z]);
        if (zOknami && wzniesienie >= 2.4) {
          okno({ x: k.x, y: gora + 0.35, z: k.z }, -uz, ux, ux * koniec, uz * koniec, 0.8, 0.9, rama);
        }
      }

      // Komin: słupek z cegły wystający ponad kalenicę.
      if (p.szer >= 5) {
        const strona = los(ziarnoX, ziarnoZ, 13) < 0.5 ? -1 : 1;
        const kx = p.x + ux * strona * p.dl * 0.22 - uz * p.szer * 0.12;
        const kz = p.z + uz * strona * p.dl * 0.22 + ux * p.szer * 0.12;
        const r = 0.32;
        const obrysKomina = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([dx, dz]) => ({
          x: kx + ux * dx - uz * dz,
          z: kz + uz * dx + ux * dz,
        }));
        const szczyt = kalenica + 0.9;
        for (let i = 0; i < 4; i++) {
          const m = obrysKomina[i];
          const n = obrysKomina[(i + 1) % 4];
          mury.czworokat(KOMIN, [m.x, gora, m.z], [n.x, gora, n.z], [n.x, szczyt, n.z], [m.x, szczyt, m.z]);
        }
        mury.czworokat(DESKA, ...obrysKomina.map((m) => [m.x, szczyt, m.z]));
      }

      // Drzwi na dłuższej ścianie, między oknami, z daszkiem na dwóch słupkach.
      if (zOknami && p.dl >= 6) {
        const strona = los(ziarnoX, ziarnoZ, 14) < 0.5 ? -1 : 1;
        const okien = Math.round(p.dl / PRZESLO);
        // Przy parzystej liczbie okien środek ściany wypada między nimi; przy nieparzystej przesuwamy o pół przęsła.
        const przesun = okien % 2 === 0 ? 0 : p.dl / okien / 2;
        const naScianie = (wzdluzM, y, odSciany) => [
          p.x + ux * (przesun + wzdluzM) - uz * strona * (p.szer / 2 + odSciany),
          y,
          p.z + uz * (przesun + wzdluzM) + ux * strona * (p.szer / 2 + odSciany),
        ];
        const prog = Math.max(...[-0.5, 0.5].map((m) => {
          const [x, , z] = naScianie(m, 0, 0.06);
          return teren.wysokosc(x, z);
        })) + 0.12;
        wejscia.czworokat(
          BIALY,
          naScianie(-0.5, prog, 0.07), naScianie(0.5, prog, 0.07), naScianie(0.5, prog + 2.1, 0.07), naScianie(-0.5, prog + 2.1, 0.07),
          CALY_OBRAZEK,
        );
        // Stopień przed drzwiami.
        mury.czworokat(COKOL, naScianie(-0.8, prog, 0), naScianie(0.8, prog, 0), naScianie(0.8, prog, 0.9), naScianie(-0.8, prog, 0.9));
        mury.czworokat(COKOL, naScianie(-0.8, prog - 1, 0.9), naScianie(0.8, prog - 1, 0.9), naScianie(0.8, prog, 0.9), naScianie(-0.8, prog, 0.9));
        // Daszek.
        dachy.czworokat(
          dach,
          naScianie(-0.95, prog + 2.25, 1.15), naScianie(0.95, prog + 2.25, 1.15), naScianie(0.95, prog + 2.7, 0), naScianie(-0.95, prog + 2.7, 0),
          [[0, 0], [0.8, 0], [0.8, 0.5], [0, 0.5]],
        );
        for (const bok of [-0.85, 0.85]) {
          mury.czworokat(DESKA, naScianie(bok - 0.04, prog, 1.0), naScianie(bok + 0.04, prog, 1.0), naScianie(bok + 0.04, prog + 2.3, 1.0), naScianie(bok - 0.04, prog + 2.3, 1.0));
          mury.czworokat(DESKA, naScianie(bok, prog, 0.96), naScianie(bok, prog, 1.04), naScianie(bok, prog + 2.3, 1.04), naScianie(bok, prog + 2.3, 0.96));
        }
      }
    } else {
      if (p.dl <= MAX_DLUGOSC_DOMU) {
        // Nieregularny obrys: dach kopertowy zbiegający się nad środkiem budynku.
        sciany(sciana, obrys, dol, parter, gora, rama, zOknami);
        const c = srodek(obrys);
        const szczyt = [c.x, gora + Math.min(p.szer * 0.32, 3.5), c.z];
        // Okap: obrys powiększony od środka o ok. 0,45 m.
        const okap = obrys.map((q) => {
          const odl = Math.hypot(q.x - c.x, q.z - c.z) || 1;
          return [q.x + ((q.x - c.x) / odl) * 0.45, gora - 0.12, q.z + ((q.z - c.z) / odl) * 0.45];
        });
        for (let i = 0; i < okap.length; i++) {
          const m = okap[i];
          const n = okap[(i + 1) % okap.length];
          const dl = Math.hypot(n[0] - m[0], n[2] - m[2]) / DACHOWKA_CO_M;
          dachy.czworokat(dach, m, n, szczyt, szczyt, [[0, 0], [dl, 0], [dl / 2, 1.6], [dl / 2, 1.6]]);
          mury.czworokat(DESKA, [m[0], m[1] - 0.16, m[2]], [n[0], n[1] - 0.16, n[2]], n, m);
        }
      } else {
        // Hala: płaski dach schowany za niską attyką.
        const attyka = gora + 0.35;
        sciany(sciana, obrys, dol, parter, attyka, rama, zOknami);
        const kontur = obrys.map((q) => new THREE.Vector2(q.x, q.z));
        for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(kontur, [])) {
          mury.trojkat(
            DACH_PLASKI,
            [obrys[i].x, gora, obrys[i].z],
            [obrys[j].x, gora, obrys[j].z],
            [obrys[k].x, gora, obrys[k].z],
          );
        }
      }
    }
  }

  const m = materialyBudynkow();
  const grupa = new THREE.Group();
  grupa.add(mury.siatka(m.sciany), dachy.siatka(m.dachy), wejscia.siatka(m.drzwi), szyby.siatka(m.szyby));
  return grupa;
}
