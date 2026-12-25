# Plan: Roadster po gminie Mstów

> Source PRD: plans/prd-mstow-roadster.md (issue Piotrek2209/car-game#1)

## Architectural decisions

Decyzje obowiązujące we wszystkich etapach:

- **Styl architektury**: gra działająca w całości w przeglądarce (three.js), uruchamiana lokalnie jedną komendą. Bez serwera aplikacji, kont i hostingu.
- **Dane**: mapa, wysokości terenu i model auta to pliki statyczne w projekcie, wytwarzane wcześniej skryptami przygotowującymi. W trakcie gry nie ma zapytań do internetu.
- **Układ współrzędnych**: lokalny, w metrach, ze środkiem na rynku w Mstowie.
- **Kluczowe pojęcia**:
  - *droga* — oś (ciąg punktów), szerokość (min. 3 m), rodzaj nawierzchni;
  - *kafel świata* — kwadratowy fragment gminy z terenem i obiektami, ładowany wokół auta;
  - *stan auta* — pozycja, obrót, prędkość.
- **Granice modułów**: teren („jaka wysokość w punkcie?"), sieć dróg („czy punkt jest na drodze, jak daleko do krawędzi?") i fizyka auta („klawisze + czas → nowy stan") nie zależą od grafiki.
- **Fizyka**: własny model jazdy, bez zewnętrznego silnika fizyki.
- **Testy**: automatyczne dla fizyki auta i sieci dróg; pozostałe części sprawdzane obserwacją w grze.
- **Źródła danych**: OpenStreetMap (drogi, budynki, wody, lasy, granica gminy) i bezpłatny numeryczny model terenu.
- **Sprzęt docelowy**: Mac z Apple M1 (wysoka jakość, min. 50 kl./s), Dell z Windowsem (niska jakość, min. 30 kl./s).
- **Budżet**: 0 zł — tylko darmowe dane i narzędzia.

---

## Phase 1: Pierwszy przejazd

**User stories**: 1, 3, 4, 25, częściowo 9 i 35

### What to build

Najcieńszy działający przekrój: skrypt pobiera drogi z OpenStreetMap dla ok. 1 km wokół rynku w Mstowie i zapisuje je w projekcie; gra rysuje je jako płaskie wstęgi na płaskiej ziemi; prosty klocek w roli auta startuje na rynku, reaguje na klawiaturę i jest śledzony przez kamerę zza auta. Ruch może być jeszcze uproszczony.

### Assumptions carried in

- Na komputerze jest Node.js i przeglądarka z WebGL.
- OpenStreetMap ma dane dróg dla centrum Mstowa.

### Out of scope for this phase

- Realistyczna fizyka, kolizje z krawędziami, teren, model Tesli, budynki, prędkościomierz i minimapa.
- Obszar poza centrum Mstowa.

### Acceptance criteria

- [ ] Jedna komenda uruchamia grę i podaje adres do otwarcia w przeglądarce — [command: komenda startowa działa bez błędów]
- [ ] Komenda przygotowania mapy tworzy plik z drogami centrum Mstowa i wypisuje ich liczbę (większą od zera) — [command]
- [ ] Po otwarciu gry auto-klocek stoi na rynku w Mstowie — [observable]
- [ ] Strzałki / WASD ruszają autem do przodu, do tyłu i skręcają — [observable]
- [ ] Układ ulic wokół rynku zgadza się z mapą OpenStreetMap — [observable: porównanie z openstreetmap.org]
- [ ] Kamera podąża za autem bez szarpnięć w zakrętach — [observable]

---

## Phase 2: Fizyka elektryka

**User stories**: 5, 6, 7, 8, 28, częściowo 37

### What to build

Własny model jazdy zastępuje uproszczony ruch: mocne przyspieszenie elektryka, limit prędkości, bezwładność, ograniczona przyczepność w zakrętach, hamowanie i wsteczny. Na ekranie pojawia się prędkościomierz w km/h. Model ma testy automatyczne.

### Assumptions carried in

- Sterowanie klawiaturą, kamera i drogi z etapu 1 działają.
- Ziemia jest nadal płaska.

### Out of scope for this phase

- Kolizje z krawędziami dróg (etap 3).
- Wpływ nachylenia terenu na jazdę (etap 5).

### Acceptance criteria

- [ ] Pełny gaz na płaskiej prostej: 100 km/h osiągane w 1,8–2,3 s — [test: fizyka auta]
- [ ] Po 60 s pełnego gazu prędkość nie przekracza 150 km/h — [test: fizyka auta]
- [ ] Przy stałym skręcie promień zakrętu rośnie wraz z prędkością — [test: fizyka auta]
- [ ] Hamowanie ze 100 km/h zatrzymuje auto w ustalonym dystansie; wsteczny daje ujemną prędkość — [test: fizyka auta]
- [ ] Komenda testów kończy się bez błędów — [command]
- [ ] Prędkościomierz pokazuje 0 na postoju i 150 przy maksymalnej prędkości — [observable]

---

## Phase 3: Auto trzyma się dróg

**User stories**: 10, 11, 12, 13, 33, 37

### What to build

Sieć dróg odpowiada, czy punkt leży na drodze i jak daleko jest do krawędzi. Wszystkie drogi i ścieżki z OpenStreetMap są przejezdne i mają co najmniej 3 m szerokości. Krawędzie działają jak niewidzialne ściany: uderzenie odbija lub zatrzymuje auto. Klawisz resetu odstawia auto na oś najbliższej drogi.

### Assumptions carried in

- Model jazdy z etapu 2 i dane dróg z etapu 1.

### Out of scope for this phase

- Widoczne barierki (etap 7).
- Ściana na granicy gminy (etap 6).

### Acceptance criteria

- [ ] Każdy odcinek sieci ma szerokość co najmniej 3 m — [test: sieć dróg]
- [ ] Punkt na osi ulicy, drogi polnej i ścieżki jest „na drodze"; punkt 50 m od najbliższej drogi jest „poza drogą" — [test: sieć dróg]
- [ ] Auto skierowane w krawędź po 10 s symulacji nadal jest na drodze, a jego prędkość po uderzeniu spadła — [test: fizyka + sieć dróg]
- [ ] Na skrzyżowaniach da się skręcić w każdą odchodzącą drogę — [observable]
- [ ] Klawisz resetu ustawia auto na osi najbliższej drogi z prędkością 0 — [observable]

---

## Phase 4: Prawdziwa Tesla

**User stories**: 23, 24, 36

### What to build

Skrypt zamienia plik STL na lekki model z materiałami (ciemnoczerwony metalik, ciemne szyby i koła). Gra pokazuje go zamiast klocka, we właściwej skali i ustawieniu. Oryginalny STL pozostaje bez zmian.

### Assumptions carried in

- STL przedstawia najnowszego Roadstera i da się go uprościć bez widocznej utraty kształtu.
- Koła mogą być zlane z karoserią — wtedy się nie obracają.

### Out of scope for this phase

- Obracające się i skręcające koła, jeśli wymagają ręcznego wydzielania z siatki.
- Wnętrze auta, światła.

### Acceptance criteria

- [ ] Komenda przygotowania auta tworzy plik modelu mniejszy niż 5 MB — [command]
- [ ] Suma kontrolna oryginalnego STL jest taka sama przed i po — [command]
- [ ] W grze widać ciemnoczerwonego Roadstera z ciemnymi szybami, przodem w kierunku jazdy, kołami na ziemi — [observable]
- [ ] Rozmiar auta pasuje do szerokości drogi (długość ok. 4–4,5 m) — [observable]

---

## Phase 5: Wzgórza

**User stories**: 16, 17

### What to build

Skrypt przygotowania mapy pobiera wysokości terenu dla dotychczasowego obszaru. Gra rysuje teren z prawdziwymi wzniesieniami, drogi są na nim ułożone, a auto podąża za wysokością i nachyleniem drogi; nachylenie wpływa na jazdę.

### Assumptions carried in

- Bezpłatny model terenu jest dostępny dla okolic Mstowa.
- Sieć dróg i fizyka z etapów 2–3.

### Out of scope for this phase

- Obszar poza centrum Mstowa (etap 6).
- Tekstury terenu (etap 8).

### Acceptance criteria

- [ ] Teren wokół Mstowa ma widoczne wzniesienia i dolinę Warty — [observable]
- [ ] Przejazd wszystkimi drogami obszaru: auto nigdzie nie unosi się nad drogą ani się w nią nie zapada — [observable]
- [ ] Droga nigdzie nie wisi nad terenem ani nie znika pod nim — [observable]
- [ ] Pod górę auto przyspiesza wolniej niż z góry — [test: fizyka auta z nachyleniem]

---

## Phase 6: Cała gmina

**User stories**: 2, 9, 15, 32, 34, 35

### What to build

Skrypt przygotowania mapy obejmuje całą gminę Mstów (drogi, wysokości, granica) i dzieli ją na kafle. Gra ładuje kafle wokół auta i zwalnia odległe, bez zatrzymywania jazdy. Przy starcie widać ekran ładowania z postępem. Drogi wychodzące poza gminę kończą się niewidzialną ścianą z tablicą z nazwą gminy. Gra działa bez internetu.

### Assumptions carried in

- Teren, drogi i fizyka z etapów 1–5 działają na małym obszarze.
- Cała gmina zmieści się w pamięci dzięki kaflom.

### Out of scope for this phase

- Budynki, wody, lasy (etap 7).
- Przełącznik jakości (etap 8).

### Acceptance criteria

- [ ] Komenda przygotowania mapy tworzy kafle całej gminy i wypisuje liczbę dróg oraz kafli — [command]
- [ ] Punkt na drodze tuż za granicą gminy jest traktowany jak ściana — [test: sieć dróg]
- [ ] Przejazd z rynku do Wancerzowa i Siedlca odbywa się tymi samymi drogami co na mapie OpenStreetMap — [observable]
- [ ] Przejazd przez całą gminę bez zatrzymania gry dłuższego niż 0,5 s — [observable]
- [ ] Na granicy gminy widać tablicę, a auto nie przejeżdża dalej — [observable]
- [ ] Przy starcie widać pasek postępu do pojawienia się auta — [observable]
- [ ] Gra działa przy wyłączonym Wi-Fi; w narzędziach przeglądarki brak zapytań do zewnętrznych adresów — [observable]

---

## Phase 7: Krajobraz

**User stories**: 14, 18, 19, 20

### What to build

Skrypt przygotowania mapy dodaje do kafli budynki, wody, lasy i barierki. Gra rysuje budynki jako bryły w prawdziwych miejscach, Wartę i inne wody, drzewa na obszarach leśnych oraz stalowe barierki na mostach i tam, gdzie oznacza je OpenStreetMap.

### Assumptions carried in

- Kafle i ładowanie wokół auta z etapu 6.
- OpenStreetMap ma budynki, wody i lasy dla gminy.

### Out of scope for this phase

- Staranne modele klasztoru i rynku (etap 10).
- Kolizje z budynkami — auto i tak nie opuszcza dróg.

### Acceptance criteria

- [ ] Raport przygotowania mapy wypisuje liczbę budynków, wód i lasów, każdą większą od zera — [command]
- [ ] Z rynku widać bryły budynków w układzie zgodnym z mapą — [observable]
- [ ] Z mostu w Mstowie widać Wartę — [observable]
- [ ] Przy drodze przez las widać drzewa po obu stronach — [observable]
- [ ] Na moście na Warcie są barierki; na zwykłej ulicy ich nie ma — [observable]
- [ ] Płynność na Apple M1 nie spada poniżej 50 kl./s — [observable: licznik klatek]

---

## Phase 8: Realistyczny wygląd

**User stories**: 26, 27, 30, 31

### What to build

Słoneczny dzień: niebo, światło słońca i cienie. Tekstury trawy i asfaltu, połysk lakieru auta. Przełącznik jakości z dwoma poziomami — niski wyłącza cienie, skraca zasięg rysowania i zmniejsza liczbę drzew.

### Assumptions carried in

- Cały świat z etapów 6–7 jest narysowany.
- „Realistycznie" oznacza cienie, niebo, tekstury i połysk, nie fotorealizm.

### Out of scope for this phase

- Zmienna pora dnia, pogoda, noc.

### Acceptance criteria

- [ ] Widać niebo, cień auta na asfalcie oraz teksturę trawy i drogi — [observable]
- [ ] Lakier auta odbija światło — [observable]
- [ ] Na Apple M1 w wysokiej jakości co najmniej 50 kl./s przy 150 km/h — [observable: licznik klatek]
- [ ] Przełączenie na niską jakość wyłącza cienie i skraca zasięg bez przeładowania gry — [observable]
- [ ] Na Dellu w niskiej jakości co najmniej 30 kl./s — [observable: licznik klatek]

---

## Phase 9: Minimapa

**User stories**: 29

### What to build

W rogu ekranu mapka z drogami okolicy i strzałką pokazującą pozycję oraz kierunek auta.

### Assumptions carried in

- Sieć dróg całej gminy z etapu 6.

### Out of scope for this phase

- Powiększanie, przesuwanie, pełnoekranowa mapa, nazwy miejscowości.

### Acceptance criteria

- [ ] Minimapa pokazuje drogi wokół auta w układzie zgodnym ze światem — [observable]
- [ ] Strzałka przesuwa się i obraca zgodnie z jazdą — [observable]
- [ ] Minimapa nie obniża płynności poniżej progów z etapu 8 — [observable: licznik klatek]

---

## Phase 10: Klasztor i rynek

**User stories**: 21, 22

### What to build

Staranniejsze modele klasztoru i rynku w Mstowie zastępują w tych dwóch miejscach zwykłe bryły budynków.

### Assumptions carried in

- Budynki z etapu 7 i wygląd z etapu 8.

### Out of scope for this phase

- Inne charakterystyczne miejsca (Skała Miłości, most).
- Wnętrza budynków.

### Acceptance criteria

- [ ] Klasztor jest rozpoznawalny z odległości co najmniej 300 m (wieże, mur) — [observable]
- [ ] Rynek ma nawierzchnię i zabudowę odróżniającą go od zwykłego placu — [observable]
- [ ] Zwykłe bryły w tych miejscach nie nakładają się na nowe modele — [observable]
- [ ] Płynność na rynku nie spada poniżej progów z etapu 8 — [observable: licznik klatek]
