# Singleplayer · Zápasový deň a manažérsky prehľad

## Použiteľnosť

- Hlavný prehľad odvodzuje zo stavu uloženej kariéry ďalšiu akciu: nábor, opravu nominácie a rotácie, posun na termín, zápas, voľné ligové kolo a prechody medzi fázami.
- Nábor má funkčnú priamu adresu `/hra/supiska/nabor`. Podpis jednotlivých zmlúv vyžaduje pôvodné potvrdenie; nevznikajú automatické nákupy ani ďalšia herná mena.
- Predzápasová obrazovka rozlišuje domáci/vonkajší duel, termín, halu a pripravenosť. Rýchle taktické voľby upravujú výlučne existujúce nastavenia tempa, útoku, obrany a intenzity. Päťka, nominácia a minúty ostávajú rovnaké. Odhad spotreby energie používa existujúcu funkciu enginu pre 40 minút a bonus klubu; predĺženie môže spotrebu zvýšiť.
- Forma oboch klubov, priemerné nastrieľané a inkasované body, vzájomné zápasy a ligové poradie vychádzajú zo zaznamenaných stretnutí aktuálnej súťaže. Prípravné výsledky dopočítané modelom pre historické úložiská sa nepoužívajú. Pred prvým zápasom neexistujúca vzorka je označená pomlčkou. Poradie pri play-off zostáva poradím základnej časti.
- Samostatný režim prehrávania zápasu nezobrazuje porovnanie ďalšieho súpera ani históriu s konečným skóre. Záznam má štyri rýchlosti, pozastavenie, posun držaní a skok na koniec štvrtiny. Pred koncom analýza čerpá výlučne z odhalených udalostí; záverečná tabuľka sa ukáže až po dokončení alebo preskočení na výsledok. Globálny stav kariéry sa po odohraní už aktualizuje.
- Konečné štatistiky používajú súčty pokusov a zásahov, nie priemer hráčskych percent. Bez uložených udalostí sa staršie zápasy neprepočítavajú.

## Hranice

Všetky zápisy využívajú existujúce revízne chránené singleplayer príkazy. Hrateľnosť, energia, rozpočet, logika súťaží a uložený formát sa nemenia. Záznam je prehrávanie vopred vypočítaného výsledku, nie živý výpočet a nie taktika zmeniteľná počas zápasu. Bez zmien multiplayeru a zberateľských kariet.

## Overenie

- `npm run build` a `npm run lint`.
- `tests/matchday-experience.test.mjs`: nová kariéra cez prvý zápas, uložené výsledky, prefixové štatistiky, skok na štvrtinu, súčty a taktické voľby.
- Rozšírené testy ligy a play-off: voľné kolo, príprava, ukončenie základnej časti a sezóny.
- Lokálny prehliadač: nová kariéra Handlovej, nábor, päťka, termín, prehrávanie, konečný výsledok a opätovné načítanie, šírky 1440 a 390 px.
