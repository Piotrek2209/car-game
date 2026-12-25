# PRD: Roadster po gminie Mstów

## Problem Statement

Chcę pojeździć Teslą Roadster po swojej okolicy — gminie Mstów koło Częstochowy — w grze, która wygląda jak prawdziwe miejsce: te same drogi, wzgórza Jury, Warta, klasztor i rynek. Gotowe gry wyścigowe nie mają tej okolicy, a ja przy okazji chcę się nauczyć, jak taka gra powstaje. Nie chcę wydawać pieniędzy ani zakładać kont.

## Solution

Gra 3D uruchamiana lokalnie w przeglądarce na komputerze. Gracz startuje na rynku w Mstowie i klawiaturą prowadzi czerwoną Teslę Roadster po prawdziwej sieci dróg całej gminy, po terenie o prawdziwym ukształtowaniu. Nie ma celu ani punktów — to swobodna jazda i zwiedzanie. Auto trzyma się dróg, przyspiesza jak elektryk i rozpędza się do 150 km/h. Na ekranie widać prędkościomierz i minimapę.

## User Stories

1. Jako gracz chcę uruchomić grę jedną komendą i otworzyć ją w przeglądarce, żeby nie instalować niczego poza projektem.
2. Jako gracz chcę, żeby gra działała bez internetu po jednorazowym przygotowaniu danych, żeby nie zależeć od zewnętrznych usług i kluczy API.
3. Jako gracz chcę zaczynać jazdę na rynku w Mstowie, żeby od razu być w rozpoznawalnym miejscu.
4. Jako gracz chcę sterować autem klawiaturą (gaz, hamulec/wsteczny, skręt w lewo i prawo), żeby prowadzić bez dodatkowego sprzętu.
5. Jako gracz chcę, żeby auto przyspieszało od 0 do 100 km/h w około 2 sekundy, żeby czuć osiągi elektrycznego Roadstera.
6. Jako gracz chcę, żeby prędkość maksymalna wynosiła 150 km/h, żeby dało się opanować auto na wiejskich drogach.
7. Jako gracz chcę czuć bezwładność i ograniczoną przyczepność (auto wynosi przy zbyt szybkim wejściu w zakręt, hamowanie trwa), żeby jazda była realistyczna, a nie zręcznościowa.
8. Jako gracz chcę, żeby auto hamowało i mogło jechać do tyłu, żeby wycofać się po uderzeniu w krawędź.
9. Jako gracz chcę jeździć po prawdziwym układzie dróg całej gminy Mstów, żeby rozpoznawać trasy, które znam.
10. Jako gracz chcę móc wjechać na każdą drogę z mapy — asfaltową, polną, leśną i ścieżkę — żeby dotrzeć w każdy zakątek gminy.
11. Jako gracz chcę, żeby wąskie ścieżki miały co najmniej 3 m szerokości, żeby auto się na nich mieściło.
12. Jako gracz chcę, żeby auto nie mogło zjechać z drogi, żeby nie utknąć w polu ani w lesie.
13. Jako gracz chcę, żeby uderzenie w krawędź drogi zatrzymywało lub odbijało auto, żeby błąd miał konsekwencję, ale nie kończył jazdy.
14. Jako gracz chcę widzieć stalowe barierki tam, gdzie są naprawdę (mosty, wybrane zakręty), żeby droga wyglądała naturalnie, a nie jak tor.
15. Jako gracz chcę, żeby na granicy gminy drogę zamykała niewidzialna ściana z tablicą z nazwą gminy, żeby wiedzieć, że to koniec mapy.
16. Jako gracz chcę, żeby teren miał prawdziwe wzniesienia i doliny, żeby podjazdy i zjazdy były tam, gdzie w rzeczywistości.
17. Jako gracz chcę, żeby drogi leżały na terenie (nie wisiały nad nim i nie znikały pod nim), żeby jazda była płynna.
18. Jako gracz chcę widzieć budynki jako bryły w ich prawdziwych miejscach, żeby rozpoznawać miejscowości.
19. Jako gracz chcę widzieć Wartę i inne wody, żeby orientować się w terenie.
20. Jako gracz chcę widzieć lasy i drzewa tam, gdzie rosną naprawdę, żeby krajobraz przypominał Jurę.
21. Jako gracz chcę, żeby klasztor w Mstowie był wykonany staranniej niż zwykłe budynki, żeby był rozpoznawalny z daleka.
22. Jako gracz chcę, żeby rynek w Mstowie był wykonany staranniej, żeby miejsce startu wyglądało jak rynek, a nie pusty plac.
23. Jako gracz chcę widzieć auto w fabrycznym ciemnoczerwonym metaliku z ciemnymi szybami i kołami, żeby wyglądało jak prawdziwy Roadster.
24. Jako gracz chcę, żeby model auta ładował się szybko, żeby nie czekać na 41 MB przy każdym uruchomieniu.
25. Jako gracz chcę widoku z kamery za autem, która płynnie za nim podąża, żeby widzieć drogę przed sobą.
26. Jako gracz chcę słonecznego dnia z niebem i cieniami, żeby świat wyglądał realistycznie.
27. Jako gracz chcę widzieć tekstury trawy i asfaltu oraz połysk lakieru, żeby grafika nie była płaska.
28. Jako gracz chcę widzieć prędkościomierz w km/h, żeby znać swoją prędkość.
29. Jako gracz chcę widzieć minimapę z drogami i pozycją oraz kierunkiem auta, żeby się nie zgubić.
30. Jako gracz chcę, żeby gra działała płynnie na Macu z Apple M1, żeby jazda nie przycinała.
31. Jako gracz chcę przełącznika jakości grafiki, żeby gra dała się uruchomić także na słabszym Dellu z Windowsem.
32. Jako gracz chcę, żeby świat doładowywał się wokół auta bez zatrzymywania gry, żeby przejechać całą gminę bez ekranów ładowania.
33. Jako gracz chcę klawisza, który odstawia auto na drogę, gdyby się zaklinowało, żeby nie restartować gry.
34. Jako gracz chcę widzieć ekran ładowania z postępem przy starcie, żeby wiedzieć, że gra się wczytuje.
35. Jako twórca chcę jedną komendą pobrać i przetworzyć dane mapy gminy, żeby móc je odświeżyć bez ręcznej pracy.
36. Jako twórca chcę jedną komendą zamienić plik STL na lekki model auta, żeby móc powtórzyć konwersję po poprawkach.
37. Jako twórca chcę automatycznych testów fizyki auta i sieci dróg, żeby zmiany w strojeniu nie psuły osiągów ani krawędzi dróg.

## Implementation Decisions

**Części systemu**

1. **Przygotowanie mapy** — skrypt uruchamiany raz. Pobiera drogi, budynki, wody, lasy i granicę gminy z OpenStreetMap oraz numeryczny model terenu, przycina do granic gminy, przelicza na lokalny układ w metrach i zapisuje gotowe pliki danych w projekcie.
2. **Przygotowanie auta** — skrypt uruchamiany raz. Upraszcza siatkę STL, nadaje materiały (lakier, szyby, koła) i zapisuje lekki model. Oryginalny plik STL zostaje nietknięty.
3. **Teren** — odpowiada na pytanie o wysokość ziemi w dowolnym punkcie.
4. **Sieć dróg** — zna przebieg i szerokość dróg; odpowiada, czy punkt leży na drodze i jak daleko jest do krawędzi; pilnuje granicy gminy; dostarcza dane minimapie.
5. **Fizyka auta** — własny model jazdy: na podstawie klawiszy i upływu czasu wylicza nową pozycję, obrót i prędkość. Korzysta z terenu (wysokość, nachylenie) i sieci dróg (krawędzie). Nie zależy od grafiki.
6. **Świat 3D** — rysuje teren, drogi, budynki, wodę, drzewa, niebo i cienie. Dzieli gminę na kafle i trzyma w pamięci tylko okolicę auta.
7. **Miejsca specjalne** — staranniejsze modele klasztoru i rynku, podmieniające zwykłe bryły.
8. **Ekran** — prędkościomierz, minimapa, przełącznik jakości, ekran ładowania.

**Decyzje**

- Gra działa w przeglądarce w technologii three.js (potwierdzone przez użytkownika), uruchamiana lokalnie, bez serwera, kont i hostingu.
- Wszystkie dane (mapa, wysokości, model auta) są plikami w projekcie; w trakcie gry nie ma zapytań do internetu.
- Fizyka to własny model jazdy, bez zewnętrznego silnika fizyki.
- Zakaz zjazdu z drogi realizują niewidzialne ściany na krawędziach; widoczne barierki pojawiają się tylko tam, gdzie OpenStreetMap je oznacza lub na mostach.
- Przejezdne są wszystkie drogi i ścieżki z OpenStreetMap; minimalna szerokość 3 m.
- Parametry jazdy: 0–100 km/h w ok. 2 s, prędkość maksymalna 150 km/h.
- Kamera wyłącznie zza auta. Stały słoneczny dzień. Brak dźwięku, ruchu ulicznego i innych pojazdów.
- Dwa poziomy jakości grafiki (wysoki i niski: krótszy zasięg rysowania, mniej drzew, bez cieni).
- Sterowanie tylko klawiaturą.

## Assumptions

- Dane OpenStreetMap dla gminy Mstów są na tyle kompletne (drogi, budynki, wody, lasy), że świat będzie rozpoznawalny.
- Bezpłatny numeryczny model terenu obejmuje całą gminę i ma wystarczającą rozdzielczość; w razie problemów z pobraniem wystarczą otwarte dane o niższej rozdzielczości.
- Plik STL przedstawia najnowszą wersję Roadstera i da się go uprościć do kilku MB bez widocznej utraty kształtu.
- Koła w STL mogą być zlane z karoserią; wtedy nie obracają się ani nie skręcają, dopóki nie zostaną wydzielone.
- „Realistyczna grafika" oznacza cienie, niebo, tekstury trawy i asfaltu oraz połysk lakieru — nie fotorealizm.
- Cała gmina (ok. 120 km²) zmieści się w pamięci i będzie płynna na Apple M1 dzięki ładowaniu kafli wokół auta.
- Dell z Windowsem ma nieznaną kartę graficzną; zakładamy, że niski poziom jakości wystarczy do płynnej gry.
- Projekt jest prywatny i niekomercyjny, więc nazwa i wygląd Tesli mogą zostać.
- Licencja danych OpenStreetMap (ODbL) wymaga podania źródła; przy użytku prywatnym wystarczy wzmianka w README.
- Termin „dziś" jest celem, nie twardym wymogiem — użytkownik akceptuje, że pełny zakres może zająć dłużej.

## Tradeoffs Considered

- **Widok 2D z góry** — odrzucony, bo użytkownik chce 3D z prawdziwym terenem.
- **Najpierw płaski teren, wzgórza później** — odrzucone przez użytkownika; chce pełny zakres od razu.
- **Tylko Mstów i okolica zamiast całej gminy** — odrzucone przez użytkownika.
- **Silnik fizyki Rapier** — odrzucony, bo auto nie opuszcza dróg i nie ma innych obiektów; kolizja całej gminy obciążałaby komputer bez korzyści.
- **Kafelki mapy z usług online (MapTiler, Stadia)** — odrzucone, bo gra ma działać lokalnie bez kluczy API; dane pobieramy raz.
- **Widoczne barierki wzdłuż wszystkich dróg** — odrzucone, bo wyglądają nienaturalnie i mnożą geometrię.
- **Swobodna jazda poza drogą** — odrzucona przez użytkownika.
- **Użycie STL bez konwersji** — odrzucone, bo 41 MB bez materiałów ładuje się długo i nie ma kolorów.
- **Osiągi z zapowiedzi producenta (ponad 400 km/h)** — odrzucone; na wiejskich drogach auto byłoby nie do opanowania.
- **Kamera z kokpitu, zmienna pora dnia, dźwięk, ruch uliczny** — odłożone, żeby zmieścić zakres.
- **Hosting w internecie** — odrzucony; gra jest tylko dla jednej osoby.

## Validation Strategy

**Testy automatyczne (fizyka auta i sieć dróg)**

- Historie 5, 6: test symuluje pełny gaz na płaskiej prostej; 100 km/h osiągane w 1,8–2,3 s; po 60 s prędkość nie przekracza 150 km/h.
- Historie 7, 8: test — przy stałym skręcie i rosnącej prędkości promień zakrętu rośnie (podsterowność); hamowanie ze 100 km/h do zera mieści się w ustalonym dystansie; wsteczny daje ujemną prędkość.
- Historie 12, 13: test — auto skierowane w krawędź drogi po 10 s symulacji nadal znajduje się na drodze, a jego prędkość po uderzeniu spada.
- Historie 10, 11: test — każdy odcinek sieci ma szerokość co najmniej 3 m; punkty na osi polnej drogi i ścieżki są rozpoznawane jako „na drodze", punkt 50 m od najbliższej drogi jako „poza drogą".
- Historia 15: test — punkt na drodze tuż za granicą gminy jest traktowany jak ściana.
- Historia 37: komenda testów kończy się bez błędów.

**Obserwacja w grze**

- Historie 1, 2: po jednorazowym przygotowaniu gra uruchamia się jedną komendą i działa przy wyłączonym Wi-Fi; w narzędziach przeglądarki nie ma zapytań do zewnętrznych adresów.
- Historie 3, 22: po starcie auto stoi na rynku w Mstowie; widać staranniejszy model rynku.
- Historia 4: strzałki / WASD ruszają i skręcają autem.
- Historia 9: przejazd z rynku w Mstowie do Wancerzowa i Siedlca odbywa się tymi samymi drogami co na mapie OpenStreetMap.
- Historia 14: na moście na Warcie widać barierki; na zwykłej ulicy ich nie ma.
- Historie 16, 17: przejazd 5 km różnymi drogami — auto nigdy nie unosi się nad terenem ani nie zapada; widoczne są podjazdy.
- Historie 18, 19, 20: z rynku widać bryły budynków; z mostu widać Wartę; przy drodze do lasu widać drzewa.
- Historia 21: klasztor jest rozpoznawalny z odległości co najmniej 300 m.
- Historie 23, 24: auto jest ciemnoczerwone z ciemnymi szybami; plik modelu ma mniej niż 5 MB.
- Historia 25: kamera podąża za autem bez szarpnięć w zakrętach.
- Historie 26, 27: widać niebo, cień auta na asfalcie, teksturę trawy i drogi, połysk lakieru.
- Historia 28: prędkościomierz pokazuje 0 na postoju i 150 przy maksymalnej prędkości.
- Historia 29: strzałka na minimapie przesuwa się i obraca zgodnie z jazdą.
- Historia 30: na Apple M1 w wysokiej jakości licznik klatek pokazuje co najmniej 50 kl./s podczas jazdy 150 km/h.
- Historia 31: przełączenie na niską jakość wyłącza cienie i skraca zasięg; na Dellu gra osiąga co najmniej 30 kl./s.
- Historia 32: przejazd przez całą gminę bez zatrzymania gry dłuższego niż 0,5 s.
- Historia 33: klawisz resetu ustawia auto na osi najbliższej drogi z prędkością 0.
- Historia 34: przy starcie widać pasek postępu do momentu pojawienia się auta.
- Historia 35: komenda przygotowania mapy tworzy pliki danych; raport wypisuje liczbę dróg, budynków, wód i lasów (każda większa od zera).
- Historia 36: komenda przygotowania auta tworzy plik modelu; oryginalny STL ma niezmienioną sumę kontrolną.

**Kiedy część jest gotowa**

- Przygotowanie mapy i auta: komendy kończą się bez błędów i dają pliki opisane wyżej.
- Teren, sieć dróg, fizyka: testy automatyczne przechodzą.
- Świat 3D, miejsca specjalne, ekran: wszystkie obserwacje z listy potwierdzone ręcznie.

## Out of Scope

- Telefon, dotyk, pad, kierownica.
- Multiplayer, konta, tabele wyników, zapisywanie postępu.
- Misje, wyścigi, zbieranie przedmiotów.
- Dźwięk.
- Ruch uliczny, piesi, zaparkowane auta.
- Zmienna pora dnia i pogoda.
- Kamera z kokpitu i swobodna.
- Uszkodzenia auta.
- Jazda poza drogą.
- Publikacja w internecie i użycie komercyjne.
- Staranne modele miejsc innych niż klasztor i rynek.

## Further Notes

- Repozytorium zawiera plik STL o rozmiarze 41 MB; lekki model powstaje obok niego.
- Ryzyko największe: dopasowanie dróg do terenu i wydajność całej gminy. Warto zacząć od cienkiego przekroju przez wszystkie części (mały fragment mapy, jeżdżące auto), a potem rozszerzać na całą gminę.
- Sprzęt docelowy: Mac z Apple M1 i 16 GB pamięci; Dell z Windowsem o nieznanej specyfikacji.
