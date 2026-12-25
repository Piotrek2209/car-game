// Stan klawiatury: które kierunki są teraz wciśnięte.
const KLAWISZE = {
  ArrowUp: 'gaz',
  KeyW: 'gaz',
  ArrowDown: 'hamulec',
  KeyS: 'hamulec',
  ArrowLeft: 'lewo',
  KeyA: 'lewo',
  ArrowRight: 'prawo',
  KeyD: 'prawo',
};

const KLAWISZ_POWROTU = 'KeyR';

// naPowrot: funkcja wywoływana po wciśnięciu R (powrót auta na drogę).
export function podlaczKlawiature({ cel = window, naPowrot } = {}) {
  const wcisniete = new Set();

  cel.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === KLAWISZ_POWROTU) {
      if (!e.repeat) naPowrot?.();
      return;
    }
    const akcja = KLAWISZE[e.code];
    if (!akcja) return;
    e.preventDefault();
    wcisniete.add(e.code);
  });
  cel.addEventListener('keyup', (e) => wcisniete.delete(e.code));
  // Po przełączeniu okna przeglądarka nie wysyła keyup, więc puszczamy wszystko.
  cel.addEventListener('blur', () => wcisniete.clear());

  const trzyma = (akcja) => [...wcisniete].some((kod) => KLAWISZE[kod] === akcja);

  return {
    odczytaj() {
      return {
        gaz: trzyma('gaz') ? 1 : 0,
        hamulec: trzyma('hamulec') ? 1 : 0,
        skret: (trzyma('prawo') ? 1 : 0) - (trzyma('lewo') ? 1 : 0),
      };
    },
  };
}
