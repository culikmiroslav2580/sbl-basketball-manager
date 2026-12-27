# Singleplayer · Analýza mužstva, tréning a sezónne výkony

## Analýza tímu a porovnanie hráčov

- Trh aj obrazovka /hra/supiska/analyza sprístupňujú rozdelenie podľa PG, SG, SF, PF a C. Zranení nie sú dostupní, univerzál sa do základnej päťky môže započítať len raz. Detail pozície ukazuje vlastných hráčov vrátane zranených, uloženú úlohu, kondíciu a súčet plánovaných minút.
- Presné deterministické priradenie maximalizuje počet obsadených prirodzených pozícií, potom OVR a kondíciu. Uloženie úplnej päťky vytvorí platnú nomináciu a rotáciu 200 minút cez existujúci príkaz; herný štýl zostáva zachovaný.
- Odporúčania sú tri najvyššie viditeľné OVR na zvolenej pozícii spomedzi dostupných a samostatne finančne uskutočniteľných podpisov. Nejde o návrh troch súčasných podpisov. Skauting ostáva rešpektovaný.
- Porovnanie maximálne troch hráčov zobrazuje atribúty, potenciál, mesačné mzdy, podpisové výdavky a celkové záväzky. Výber je dočasný v rámci obrazovky. Podpis vždy vyžaduje pôvodný potvrdený príkaz.

## Tréning

Sedemdňový výhľad označuje už známe zápasové termíny a voľné dni; nepredpovedá nové zápasy alebo zranenia. Odporúčanie regenerácie vychádza z aktuálnej kondície, tréningovej záťaže, zranenia a návratu po zranení. Tlačidlo nastavuje regeneráciu iba označeným hráčom a plán platí až do ďalšej zmeny.

## Sezóna

Priebeh prípravy, základnej a vyraďovacej časti, filtrovaná bilancia, domáce/vonkajšie výsledky, posledných desať zápasov a klubové rekordy sa odvodzujú z už uložených zápasov aktuálneho ročníka. Kontumácie sa započítavajú do oficiálnej bilancie a série, nie do bodových priemerov, rekordov ani grafu rozdielu skóre (označené K). Bez nového dátového formátu alebo zásahu do simulácie.

## Kontroly

Regresné testy overujú presné priradenie, rozpočet, skauting, legálnosť zostavy, tréning, bilanciu, prázdny stav, kontumácie a dáta z celej základnej a vyraďovacej časti. Multiplayer a zberateľské karty nie sú súčasťou tejto iterácie.
