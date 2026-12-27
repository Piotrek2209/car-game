"""Składa atlas tekstur polskich domów: public/tekstury/atlas-domow.webp.

Uruchamianie: python3 scripts/zbuduj-atlas.py <folder z rozpakowanymi teksturami ambientCG>
Folder ma zawierać podfoldery o nazwach tekstur (np. Plaster001) z plikiem *_Color.jpg.
Atlas to 8 × 8 kafelków po 384 px; numery kafelków są w src/atlas.js.
Okna, drzwi i brama są tu rysowane tylko zastępczo: scripts/wstaw-zdjecia-do-atlasu.py podmienia je potem na fotografie.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

ZRODLA = Path(sys.argv[1])
WYNIK = Path(__file__).resolve().parent.parent / "public" / "tekstury" / "atlas-domow.webp"
KAFEL = 384
RYSUNEK = 376  # tyle pikseli kafelka czyta gra; reszta to margines
N = 4  # rysujemy czterokrotnie większe i zmniejszamy, żeby krawędzie były gładkie

# numer kafelka: (tekstura ambientCG, rozjaśnienie, obrót o 90°)
MATERIALY = {
    0: ("Plaster001", 1.0, False),  # tynk
    1: ("Bricks076A", 1.25, False),  # kamień cokołu
    2: ("Plaster003", 1.0, False),  # tynk gładki
    3: ("PavingStones070", 1.1, False),  # bruk
    4: ("RoofingTiles012A", 1.0, False),  # dachówka ceramiczna
    5: ("RoofingTiles013A", 2.6, False),  # blachodachówka / eternit (odcień nadaje gra)
    6: ("Planks012", 1.9, True),  # deski pionowe
    7: ("Metal032", 1.15, False),  # blacha
    18: ("Planks023A", 2.0, True),  # stare deski
    19: ("Bricks059", 1.0, False),  # cegła
    61: ("Concrete034", 0.95, False),  # beton
    62: ("Metal032", 1.0, False),  # metal
}


def material(nazwa, jasnosc, obrot):
    plik = next((ZRODLA / nazwa).glob("*_Color.jpg"))
    obraz = Image.open(plik).convert("RGB").resize((RYSUNEK, RYSUNEK), Image.LANCZOS)
    if obrot:
        obraz = obraz.rotate(90)
    return ImageEnhance.Brightness(obraz).enhance(jasnosc).convert("RGBA")


def plotno():
    obraz = Image.new("RGBA", (RYSUNEK * N, RYSUNEK * N), (0, 0, 0, 0))
    return obraz, ImageDraw.Draw(obraz)


def gotowe(obraz):
    return obraz.resize((RYSUNEK, RYSUNEK), Image.LANCZOS)


def szyba(d, x0, y0, x1, y1, firanka):
    """Szyba: przezroczystość 0 oznacza w grze lustro odbijające niebo."""
    kroki = 40
    for k in range(kroki):
        t = k / (kroki - 1)
        kolor = (int(70 - 35 * t), int(86 - 40 * t), int(100 - 45 * t), 0)
        d.rectangle([x0, y0 + (y1 - y0) * k / kroki, x1, y0 + (y1 - y0) * (k + 1) / kroki + 1], fill=kolor)
    if firanka:
        # Firanka z pionowymi fałdami: jaśniejsza i mniej lustrzana.
        szer = (x1 - x0) / 14
        for k in range(14):
            jasnosc = 222 if k % 2 == 0 else 198
            d.rectangle([x0 + k * szer, y0, x0 + (k + 1) * szer + 1, y1], fill=(jasnosc, jasnosc, jasnosc - 6, 150))


def okno(firanka):
    """Białe okno plastikowe: dwa skrzydła, uszczelki, klamka."""
    obraz, d = plotno()
    R = RYSUNEK * N
    bialy = (244, 244, 241, 255)
    cien = (196, 197, 195, 255)
    d.rectangle([0, 0, R, R], fill=bialy)
    rama = int(R * 0.055)
    skrzydlo = int(R * 0.05)
    srodek = R // 2
    for x0, x1 in ((rama, srodek - rama // 3), (srodek + rama // 3, R - rama)):
        d.rectangle([x0, rama, x1, R - rama], fill=cien)  # uszczelka wokół skrzydła
        d.rectangle([x0 + 6, rama + 6, x1 - 6, R - rama - 6], fill=bialy)
        d.rectangle([x0 + skrzydlo - 5, rama + skrzydlo - 5, x1 - skrzydlo + 5, R - rama - skrzydlo + 5], fill=(60, 62, 64, 255))
        szyba(d, x0 + skrzydlo, rama + skrzydlo, x1 - skrzydlo, R - rama - skrzydlo, firanka)
    # Klamka na prawym skrzydle.
    d.rounded_rectangle([srodek + rama // 3 + 14, R * 0.47, srodek + rama // 3 + 34, R * 0.6], 8, fill=(170, 172, 174, 255))
    return gotowe(obraz)


def drzwi():
    """Drzwi wejściowe: gładkie skrzydło z wąskim przeszkleniem i pochwytem."""
    obraz, d = plotno()
    R = RYSUNEK * N
    d.rectangle([0, 0, R, R], fill=(92, 62, 44, 255))
    for y in range(0, R, 9):  # słoje drewna
        d.line([0, y, R, y], fill=(84, 56, 40, 255), width=2)
    d.rectangle([0, 0, R, R], outline=(60, 40, 28, 255), width=22)
    for y in (0.3, 0.52, 0.74):  # poziome frezy
        d.rectangle([R * 0.1, R * y, R * 0.9, R * y + 8], fill=(66, 44, 31, 255))
    # Przeszklenie.
    d.rectangle([R * 0.6, R * 0.1, R * 0.74, R * 0.8], fill=(48, 34, 26, 255))
    szyba(d, R * 0.615, R * 0.115, R * 0.725, R * 0.785, True)
    # Pochwyt ze stali i zamek.
    d.rounded_rectangle([R * 0.18, R * 0.3, R * 0.215, R * 0.72], 10, fill=(196, 198, 200, 255))
    d.ellipse([R * 0.175, R * 0.76, R * 0.22, R * 0.805], fill=(150, 152, 154, 255))
    return gotowe(obraz)


def brama():
    """Segmentowa brama garażowa: poziome panele z przetłoczeniami."""
    obraz, d = plotno()
    R = RYSUNEK * N
    d.rectangle([0, 0, R, R], fill=(226, 227, 225, 255))
    segment = R / 5
    for s in range(5):
        y = s * segment
        d.rectangle([0, y, R, y + 10], fill=(150, 152, 151, 255))
        for k in range(1, 4):
            yy = y + k * segment / 4
            d.rectangle([0, yy, R, yy + 4], fill=(205, 206, 204, 255))
    d.rounded_rectangle([R * 0.46, R * 0.86, R * 0.54, R * 0.885], 8, fill=(70, 72, 74, 255))
    return gotowe(obraz)


def jednolity(kolor):
    return Image.new("RGBA", (RYSUNEK, RYSUNEK), kolor)


kafelki = {nr: material(*opis) for nr, opis in MATERIALY.items()}
kafelki[9] = okno(False)
kafelki[10] = okno(True)
kafelki[12] = drzwi()
kafelki[13] = brama()
kafelki[63] = jednolity((246, 246, 243, 255))

atlas = Image.new("RGBA", (KAFEL * 8, KAFEL * 8), (128, 128, 128, 255))
for nr, obraz in kafelki.items():
    x = (nr % 8) * KAFEL
    y = (nr // 8) * KAFEL
    # Najpierw rozciągnięta kopia jako margines, potem właściwy rysunek w środku.
    atlas.paste(obraz.resize((KAFEL, KAFEL)), (x, y))
    atlas.paste(obraz, (x + 4, y + 4))
atlas.save(WYNIK, "WEBP", quality=90, method=6)
print(f"Zapisano {WYNIK} ({WYNIK.stat().st_size // 1024} KB, kafelków: {len(kafelki)})")
