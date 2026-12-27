"""Składa tekstury gałązek drzew z prawdziwych fotografii liści i igieł (ambientCG, CC0).

Każda gałązka to kilkaset wyciętych ze zdjęcia liści ułożonych na przezroczystym tle.
Lewy dolny róg jest pełny i ma kolor kory ze zdjęcia: z niego bierze kolor pień.
Prawy dolny róg to ciemna zieleń wnętrza korony.
Źródła (LeafSet026, PineNeedles001, Bark012 w wersji 1K-JPG) leżą w zrodla/tekstury.
Uruchamianie: python3 scripts/zbuduj-galazki.py
"""
import random
from pathlib import Path

import numpy as np
from PIL import Image

KORZEN = Path(__file__).resolve().parent.parent
ZRODLA = KORZEN / "zrodla" / "tekstury"
WYNIK = KORZEN / "public" / "tekstury"
R = 512


def wycinki(nazwa, kolumny, wiersze, zielen=None):
    kolor = Image.open(ZRODLA / f"{nazwa}_1K-JPG_Color.jpg").convert("RGB")
    krycie = Image.open(ZRODLA / f"{nazwa}_1K-JPG_Opacity.jpg").convert("L")
    if zielen:
        # Suche igły ze zdjęcia są brązowe; zostawiamy ich rysunek, a kolor zmieniamy na żywy.
        szary = np.asarray(kolor.convert("L")).astype(np.float32) / 255
        kolor = Image.fromarray((np.clip(szary[..., None] * 2.2, 0, 1) * np.array(zielen)).astype(np.uint8))
    obraz = Image.merge("RGBA", (*kolor.split(), krycie))
    w, h = obraz.size
    czesci = []
    for i in range(kolumny):
        for j in range(wiersze):
            czesc = obraz.crop((i * w // kolumny, j * h // wiersze, (i + 1) * w // kolumny, (j + 1) * h // wiersze))
            ramka = czesc.getbbox()
            if ramka:
                czesci.append(czesc.crop(ramka))
    return czesci


def galazka(czesci, ile, rozmiar, ziarno):
    los = random.Random(ziarno)
    plotno = Image.new("RGBA", (R, R), (0, 0, 0, 0))
    for nr in range(ile):
        lisc = los.choice(czesci)
        skala = rozmiar * los.uniform(0.75, 1.25) / max(lisc.size)
        lisc = lisc.resize((max(2, int(lisc.width * skala)), max(2, int(lisc.height * skala))), Image.LANCZOS)
        # Liście z głębi korony są ciemniejsze, wierzchnie jaśniejsze: gałązka ma głębię.
        jasnosc = 0.55 + 0.6 * nr / ile
        piksele = np.asarray(lisc).astype(np.float32)
        piksele[..., :3] = np.clip(piksele[..., :3] * jasnosc * los.uniform(0.9, 1.1), 0, 255)
        lisc = Image.fromarray(piksele.astype(np.uint8)).rotate(los.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        # Zagęszczenie ku środkowi daje nieregularny, postrzępiony brzeg.
        kat = los.uniform(0, 6.2832)
        r = (los.random() ** 0.5) * R * 0.43
        x = int(R / 2 + np.cos(kat) * r - lisc.width / 2)
        y = int(R / 2 + np.sin(kat) * r - lisc.height / 2)
        plotno.alpha_composite(lisc, (max(0, min(R - lisc.width, x)), max(0, min(R - lisc.height, y))))
    kora = Image.open(ZRODLA / "Bark012_1K-JPG_Color.jpg").convert("RGB").resize((20, 20))
    plotno.paste(kora.convert("RGBA"), (0, R - 20))
    # Prawy dolny róg: ciemna zieleń wnętrza korony.
    plotno.paste((34, 58, 30, 255), (R - 20, R - 20, R, R))
    return plotno


galazka(wycinki("LeafSet026", 3, 2), 420, 46, 1).save(WYNIK / "galazka-lisciasta.png", optimize=True)
galazka(wycinki("PineNeedles001", 2, 4, zielen=(70, 110, 62)), 1300, 120, 2).save(WYNIK / "galazka-iglasta.png", optimize=True)
print("Zapisano gałązki w", WYNIK)
