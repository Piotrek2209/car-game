// Kafle zapisują łamane i wielokąty jako płaskie listy [x, z, x, z, …].
export function zPlaskiej(lista) {
  const punkty = [];
  for (let i = 0; i < lista.length; i += 2) punkty.push({ x: lista[i], z: lista[i + 1] });
  return punkty;
}
