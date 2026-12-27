import { describe, expect, it } from 'vitest';
import { dopasujDrogi } from './bdot.js';

const prosta = (z, odX = 0, doX = 200) => [{ x: odX, z }, { x: doX, z }];
const kazda = () => true;

describe('dopasujDrogi', () => {
  it('przenosi zmierzoną szerokość i nawierzchnię z drogi leżącej w tym samym miejscu', () => {
    const osm = [{ rodzaj: 'residential', szerokosc: 5, punkty: prosta(0) }];
    const bdot = [{ szerokosc: 3.5, nawierzchnia: 'zwir', punkty: prosta(2) }];
    expect(dopasujDrogi(osm, bdot, kazda)).toBe(1);
    expect(osm[0]).toMatchObject({ szerokosc: 3.5, nawierzchnia: 'zwir' });
  });

  it('nie zmienia drogi, gdy w bazie nie ma nic w pobliżu', () => {
    const osm = [{ rodzaj: 'residential', szerokosc: 5, punkty: prosta(0) }];
    const bdot = [{ szerokosc: 3.5, nawierzchnia: 'zwir', punkty: prosta(40) }];
    expect(dopasujDrogi(osm, bdot, kazda)).toBe(0);
    expect(osm[0].szerokosc).toBe(5);
    expect(osm[0].nawierzchnia).toBeUndefined();
  });

  it('nie zwęża drogi poniżej 3 m i pomija przecznicę, która tylko ją przecina', () => {
    const osm = [{ rodzaj: 'residential', szerokosc: 5, punkty: prosta(0) }];
    const bdot = [
      { szerokosc: 2, nawierzchnia: 'grunt', punkty: prosta(1) },
      { szerokosc: 9, nawierzchnia: 'asfalt', punkty: [{ x: 100, z: -50 }, { x: 100, z: 50 }] },
    ];
    dopasujDrogi(osm, bdot, kazda);
    expect(osm[0]).toMatchObject({ szerokosc: 3, nawierzchnia: 'grunt' });
  });

  it('pomija drogi, których nie wskazano do dopasowania', () => {
    const osm = [{ rodzaj: 'footway', szerokosc: 3, punkty: prosta(0) }];
    const bdot = [{ szerokosc: 6, nawierzchnia: 'asfalt', punkty: prosta(0) }];
    expect(dopasujDrogi(osm, bdot, (d) => d.rodzaj !== 'footway')).toBe(0);
    expect(osm[0].szerokosc).toBe(3);
  });
});
