// Tekstury: zdjęcia z plików oraz obrazki rysowane kodem (ściana z oknem, liście).
import * as THREE from 'three';
import { los } from './wielokaty.js';

const wczytywacz = new THREE.TextureLoader();

function powtarzalna(tekstura) {
  tekstura.wrapS = tekstura.wrapT = THREE.RepeatWrapping;
  tekstura.colorSpace = THREE.SRGBColorSpace;
  tekstura.anisotropy = 8;
  return tekstura;
}

export const zPliku = (nazwa) => powtarzalna(wczytywacz.load(`/tekstury/${nazwa}.jpg`));

// Mapa wypukłości: te same ustawienia, ale bez przeliczania kolorów.
export function wypuklosci(nazwa) {
  const t = zPliku(nazwa);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Drzwi wejściowe z futryną i szybką u góry.
export function drzwi() {
  const [p, c] = plotno(128);
  c.fillStyle = '#f4f2ec';
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#5b3d2a';
  c.fillRect(10, 8, 108, 120);
  c.fillStyle = '#6d4a33';
  c.fillRect(20, 56, 88, 30);
  c.fillRect(20, 92, 88, 30);
  const szyba = c.createLinearGradient(0, 14, 0, 50);
  szyba.addColorStop(0, '#8aa3b5');
  szyba.addColorStop(1, '#33424e');
  c.fillStyle = szyba;
  c.fillRect(24, 16, 80, 32);
  c.fillStyle = '#d9c38a';
  c.fillRect(96, 76, 8, 5);
  const t = new THREE.CanvasTexture(p);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Zdjęcie lotnicze kafla; gdy pliku nie ma, obietnica zwraca null.
export function zdjecieKafla(klucz) {
  return new Promise((gotowe) => {
    wczytywacz.load(
      `/data/zdjecia/${klucz}.jpg`,
      (tekstura) => {
        tekstura.colorSpace = THREE.SRGBColorSpace;
        tekstura.anisotropy = 8;
        gotowe(tekstura);
      },
      undefined,
      () => gotowe(null),
    );
  });
}

function plotno(rozmiar) {
  const p = document.createElement('canvas');
  p.width = p.height = rozmiar;
  return [p, p.getContext('2d')];
}

// Jasny tynk z drobnym ziarnem i zaciekami. Kolor ściany nadaje potem budynek.
export function tynk() {
  const R = 256;
  const [p, c] = plotno(R);
  c.fillStyle = '#f3f1eb';
  c.fillRect(0, 0, R, R);
  for (let i = 0; i < 5200; i++) {
    const jasnosc = 212 + Math.floor(los(i, 1, 11) * 40);
    c.fillStyle = `rgb(${jasnosc},${jasnosc},${jasnosc - 5})`;
    c.fillRect(los(i, 2, 11) * R, los(i, 3, 11) * R, 2, 2);
  }
  // Delikatne pionowe zacieki, jak na prawdziwej elewacji.
  for (let i = 0; i < 9; i++) {
    c.fillStyle = `rgba(110,105,95,${0.015 + los(i, 8, 11) * 0.025})`;
    c.fillRect(los(i, 9, 11) * R, 0, 3 + los(i, 10, 11) * 9, R);
  }
  return powtarzalna(new THREE.CanvasTexture(p));
}

// Szyba okna z ramą i szprosami; odbicie nieba dokłada materiał.
export function szyba() {
  const [p, c] = plotno(128);
  const g = c.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, '#5f7688');
  g.addColorStop(0.5, '#2c3a46');
  g.addColorStop(1, '#1b242c');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  // Firanka w dolnej części.
  c.fillStyle = 'rgba(235,235,225,0.22)';
  c.fillRect(0, 58, 128, 70);
  c.fillStyle = '#f6f6f2';
  c.fillRect(0, 0, 128, 7);
  c.fillRect(0, 121, 128, 7);
  c.fillRect(0, 0, 7, 128);
  c.fillRect(121, 0, 7, 128);
  c.fillRect(60, 0, 8, 128);
  c.fillRect(0, 42, 128, 6);
  const t = new THREE.CanvasTexture(p);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Plamki liści w odcieniach szarości; kolor nadaje potem drzewo.
export function listowie() {
  const R = 128;
  const [p, c] = plotno(R);
  c.fillStyle = '#8c8c8c';
  c.fillRect(0, 0, R, R);
  for (let i = 0; i < 900; i++) {
    const jasnosc = 70 + Math.floor(los(i, 4, 12) * 185);
    c.fillStyle = `rgb(${jasnosc},${jasnosc},${jasnosc})`;
    c.beginPath();
    c.arc(los(i, 5, 12) * R, los(i, 6, 12) * R, 2 + los(i, 7, 12) * 4, 0, Math.PI * 2);
    c.fill();
  }
  return powtarzalna(new THREE.CanvasTexture(p));
}

// Pionowy gradient nieba: od błękitu w zenicie do jasnej mgiełki przy horyzoncie.
export function gradientNieba(zenit, horyzont) {
  const [p, c] = plotno(256);
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, zenit);
  g.addColorStop(0.42, '#7fb1e3');
  g.addColorStop(0.5, horyzont);
  g.addColorStop(1, horyzont);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(p);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
