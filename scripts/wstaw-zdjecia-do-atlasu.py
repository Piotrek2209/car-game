"""Podmienia w atlasie domów rysowane okna, drzwi i bramę na wycinki prawdziwych fotografii.

Zdjęcia (wersje o szerokości 1280 px z Wikimedia Commons, autorzy i licencje w
public/tekstury/ZRODLA.md) leżą w zrodla/tekstury/wiki.
Uruchamianie: python3 scripts/wstaw-zdjecia-do-atlasu.py
"""
from pathlib import Path

from PIL import Image

KORZEN = Path(__file__).resolve().parent.parent
ZDJECIA = KORZEN / "zrodla" / "tekstury" / "wiki"
ATLAS = KORZEN / "public" / "tekstury" / "atlas-domow.webp"
KAFEL = 384
RYSUNEK = 376

# numer kafelka (patrz src/atlas.js): (plik, wycinek lewo-góra-prawo-dół)
WYCINKI = {
    9: ("okno-ladek.jpg", (448, 919, 820, 1550)),
    10: ("okno-tokarnia.jpg", (436, 124, 714, 492)),
    11: ("okno-walbrzych.jpg", (549, 228, 728, 562)),
    12: ("drzwi-dzialoszyce.jpg", (270, 203, 1000, 1938)),
    13: ("brama-budziszewko.jpg", (276, 335, 822, 755)),
}

atlas = Image.open(ATLAS).convert("RGBA")
for nr, (plik, wycinek) in WYCINKI.items():
    obraz = Image.open(ZDJECIA / plik).convert("RGBA").crop(wycinek).resize((RYSUNEK, RYSUNEK), Image.LANCZOS)
    x = (nr % 8) * KAFEL
    y = (nr // 8) * KAFEL
    # Najpierw rozciągnięta kopia jako margines, potem właściwy obraz w środku.
    atlas.paste(obraz.resize((KAFEL, KAFEL)), (x, y))
    atlas.paste(obraz, (x + 4, y + 4))
atlas.save(ATLAS, "WEBP", quality=90, method=6)
print(f"Podmieniono {len(WYCINKI)} kafelków w {ATLAS}")
