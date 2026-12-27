// Poziom grafiki od 0 do 9. Poziom 0 to gra bez dodatków; każdy wyższy włącza kolejne
// ulepszenie obrazu. Klawisze 0–9 przełączają go w trakcie gry, więc łatwo porównać,
// co dany krok zmienia i ile kosztuje klatek.
export const MAX_POZIOM = 9;

let poziom = 0;
const sluchacze = [];

export const poziomGrafiki = () => poziom;

export function ustawPoziom(nowy) {
  const n = Math.max(0, Math.min(MAX_POZIOM, Math.round(Number(nowy)) || 0));
  if (n === poziom) return;
  poziom = n;
  for (const f of sluchacze) f(poziom);
}

// f(poziom) jest wołana po każdej zmianie poziomu.
export function naZmianePoziomu(f) {
  sluchacze.push(f);
}

export function podlaczKlawiszePoziomu(cel = window) {
  cel.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const cyfra = e.code.match(/^(?:Digit|Numpad)(\d)$/)?.[1];
    if (cyfra !== undefined) ustawPoziom(Number(cyfra));
  });
}
