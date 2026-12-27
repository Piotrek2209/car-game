// Tablica z nazwą gminy stojąca przy drodze tuż przed granicą mapy.
import * as THREE from 'three';

const SZEROKOSC = 4;
const WYSOKOSC = 1.4;
const NAD_ZIEMIA = 2.6; // m do środka tablicy
const ZIELEN = '#1f6b3a';

let materialyTablicy = null;

function materialy() {
  if (materialyTablicy) return materialyTablicy;
  const plotno = document.createElement('canvas');
  plotno.width = 1040;
  plotno.height = 360;
  const c = plotno.getContext('2d');
  c.fillStyle = ZIELEN;
  c.fillRect(0, 0, plotno.width, plotno.height);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 14;
  c.strokeRect(22, 22, plotno.width - 44, plotno.height - 44);
  c.fillStyle = '#ffffff';
  c.font = 'bold 150px "Helvetica Neue", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('Koniec trasy', plotno.width / 2, plotno.height / 2 + 8);
  const napis = new THREE.CanvasTexture(plotno);
  napis.colorSpace = THREE.SRGBColorSpace;
  napis.anisotropy = 8;

  const tyl = new THREE.MeshLambertMaterial({ color: '#8d9399' });
  const przod = new THREE.MeshLambertMaterial({ map: napis });
  // Kolejność ścian pudełka: +x, -x, +y, -y, +z (przód), -z (tył).
  materialyTablicy = { tablica: [tyl, tyl, tyl, tyl, przod, tyl], slupek: tyl };
  return materialyTablicy;
}

// tablica: { x, z, kierunek } – kierunek jazdy w stronę granicy; napis widzi nadjeżdżający.
export function zbudujTablice(tablica, wysokoscTerenu) {
  const { tablica: sciany, slupek } = materialy();
  const grupa = new THREE.Group();
  const plyta = new THREE.Mesh(new THREE.BoxGeometry(SZEROKOSC, WYSOKOSC, 0.06), sciany);
  plyta.position.y = NAD_ZIEMIA;
  grupa.add(plyta);
  for (const strona of [-1, 1]) {
    const noga = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, NAD_ZIEMIA + 0.4, 8), slupek);
    noga.position.set(strona * (SZEROKOSC / 2 - 0.3), (NAD_ZIEMIA + 0.4) / 2 - 0.2, -0.06);
    grupa.add(noga);
  }
  grupa.traverse((czesc) => {
    czesc.castShadow = true;
  });
  grupa.position.set(tablica.x, wysokoscTerenu, tablica.z);
  grupa.rotation.y = -tablica.kierunek;
  return grupa;
}
