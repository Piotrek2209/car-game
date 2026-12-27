// Robi zrzut ekranu gry zamrożonej w wybranym miejscu, na wybranym poziomie grafiki.
// Ten sam punkt i kierunek dają zawsze ten sam obraz, więc zrzuty z różnych poziomów
// można uczciwie porównywać.
// Uruchamianie (gra musi działać, np. „npm run dev”):
//   npm run zrzut -- --level 3 --x 0 --z 0 --kierunek 0 --plik zrzuty/poziom3.png
// Opcje: --adres (domyślnie http://localhost:5174), --szer, --wys, --bez-napisow.
import { mkdir, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const opcje = { adres: 'http://localhost:5174', level: '0', szer: '1600', wys: '900', plik: 'zrzuty/zrzut.png' };
const argumenty = process.argv.slice(2);
for (let i = 0; i < argumenty.length; i++) {
  if (!argumenty[i].startsWith('--')) continue;
  const nazwa = argumenty[i].slice(2);
  const wartosc = argumenty[i + 1];
  opcje[nazwa] = wartosc === undefined || wartosc.startsWith('--') ? true : argumenty[++i];
}

// Przeglądarka: ta, którą Playwright ma już pobraną, a gdy jej nie ma, zainstalowany Chrome.
async function znajdzPrzegladarke() {
  const schowek = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  const foldery = await readdir(schowek).catch(() => []);
  const powloka = foldery.filter((f) => f.startsWith('chromium_headless_shell-')).sort().at(-1);
  if (powloka) {
    const wnetrze = (await readdir(join(schowek, powloka))).find((f) => f.startsWith('chrome-headless-shell'));
    if (wnetrze) return { executablePath: join(schowek, powloka, wnetrze, 'chrome-headless-shell') };
  }
  return { channel: 'chrome' };
}

const parametry = new URLSearchParams({ stop: '1', level: opcje.level });
for (const nazwa of ['x', 'z', 'kierunek', 'ao']) if (opcje[nazwa] !== undefined) parametry.set(nazwa, opcje[nazwa]);

const przegladarka = await chromium.launch({
  ...(await znajdzPrzegladarke()),
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
try {
  const strona = await przegladarka.newPage({
    viewport: { width: Number(opcje.szer), height: Number(opcje.wys) },
    deviceScaleFactor: 1,
  });
  const bledy = [];
  strona.on('pageerror', (blad) => bledy.push(blad.message));
  strona.on('console', (wpis) => {
    if (wpis.type() === 'error') bledy.push(wpis.text().slice(0, 600));
  });
  await strona.goto(`${opcje.adres}/?${parametry}`);
  await strona.waitForFunction(() => window.graGotowa === true, null, { timeout: 120_000 });
  if (opcje['bez-napisow']) {
    await strona.addStyleTag({ content: '#panel, #predkosc { display: none !important; }' });
  }
  const plik = resolve(opcje.plik);
  await mkdir(dirname(plik), { recursive: true });
  await strona.screenshot({ path: plik });
  const liczby = await strona.evaluate(() => ({ detali: window.liczbaDetali, rysowan: window.rysowanNaKlatke }));
  console.log(`Zapisano ${plik} (poziom ${opcje.level}, kopii detali: ${liczby.detali}, rysowań na klatkę: ${liczby.rysowan})`);
  if (bledy.length > 0) console.warn(`Błędy na stronie: ${bledy.join(' | ')}`);
} finally {
  await przegladarka.close();
}
