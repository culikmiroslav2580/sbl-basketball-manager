# Audit AI sveta · fáza 3.6

```sh
node scripts/audit-game-world.mjs > /tmp/sbl-ai-world.json
```

Audit použil **1 001 deterministických inicializácií**, 91 za každý z 11 používateľských klubov. Všetkých **10 010 AI súpisiek** malo 12 hráčov, platné podpisy, maximálne šesť legionárskych miest a 200 minút. Vzniklo **6 467 rôznych súpisiek** podľa množiny hráčov. Overenie načítalo každý uložený svet, porovnalo opakované inicializácie a potvrdilo nezávislé podpisy jedného katalógového hráča vo všetkých 11 kluboch.

Audit odohral **5 005 neutrálnych zápasov AI–AI**, **1 200 zrkadlových duelov** a **900 párových variantov** arény, únavy a taktiky. To je **7 105 meraných simulácií**. Úplný 110-zápasový turnaj sa odohral navyše pri meraní veľkosti uloženia. Prvých 501 a ďalších 500 svetov sú samostatné skupiny seedov. Výsledky sa vykazujú pre obe skupiny.

## Manažérske výsledky

Hotovosť je zostatok po podpisoch. Voľné peniaze odpočítavajú od hotovosti mzdy na celú zmluvu a prevádzkovú rezervu 120 000 €. OVR je nevážený priemer 12 hráčov, v zátvorke P10 až P90.

| Stratégia | Rôzne súpisky | Výhry % | Skupiny % | Body | Rozdiel | OVR | Hotovosť € | Podpisy € | Mzdy € | Voľné € |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Staviteľ hviezd | 534 | 66,7 | 67,2 / 66,2 | 87,6 | 5,5 | 68,50 (68,2–69,0) | 528 227 | 221 773 | 239 663 | 168 565 |
| Dátový analytik | 1 108 | 51,2 | 51,0 / 51,4 | 84,7 | 0,4 | 71,36 (69,2–73,4) | 525 642 | 224 358 | 239 489 | 166 153 |
| Rozvoj mladých | 827 | 37,3 | 36,7 / 37,9 | 81,3 | −4,3 | 70,11 (69,1–71,4) | 527 183 | 222 817 | 239 638 | 167 546 |
| Defenzívny tréner | 542 | 59,6 | 60,8 / 58,5 | 79,8 | 3,6 | 70,62 (69,1–71,8) | 526 731 | 223 269 | 239 575 | 167 157 |
| Ofenzívny tréner | 1 064 | 44,4 | 41,9 / 47,0 | 88,4 | −2,3 | 71,16 (69,5–72,9) | 525 635 | 224 365 | 239 522 | 166 113 |
| Vyvážený | 1 330 | 48,8 | 51,3 / 46,4 | 84,6 | −0,4 | 71,73 (70,0–73,6) | 522 329 | 227 671 | 239 534 | 162 795 |
| Strážca rozpočtu | 1 344 | 41,9 | 41,1 / 42,6 | 82,5 | −2,6 | 71,21 (70,2–72,2) | 545 551 | 204 449 | 214 575 | 210 975 |

Priemer skóre bol **84,12 bodu** na stranu. P10–P90 priemerného skóre oboch strán v jednom zápase bolo **71–97,5**. Priemerný absolútny rozdiel bol **11,31 bodu**, P10–P90 bolo **2–23**. Staviteľ hviezd vyhral najviac v oboch skupinách napriek nižšiemu neváženému OVR. Stratégia zoskupuje kvalitu do vyťaženej päťky, čo je dôležité pri existujúcom minútovom vážení. Strážca rozpočtu si udržal približne **211 tis. €** voľnej hotovosti a vyhral 41,9 %. Rozvoj mladých používa pri súčasnom katalógu náhradné pravidlá, pretože žiadny hráč nemá doložený herný potenciál.

## Rovnosť strán a taktika

Rovnaké zostavy, kondícia, taktika a neutrálna hala dali prvej strane 52,5 % výhier a **+0,66 bodu**. Výsledok leží v približnom 95 % intervale očakávaného výsledku vyrovnaného binomického pokusu pri 1 200 zápasoch (47,2–52,8 %). Simulácia používa ten istý výpočet na oboch stranách, so samostatným tokom náhody. Meranie nevylučuje malé rozdiely.

Pri 300 spárovaných seedoch dala domáca aréna stupňa 3 priemernú zmenu **+3,07 bodu**. Tím s energiou 45 a hráčmi na 52 namiesto čerstvej zostavy stratil **19,08 bodu** v rozdiele skóre. Zmena jednej strany na rýchle tempo a trojkový útok zvýšila jej podiel trojok priemerne o **20,3 percentuálneho bodu** oproti jej pôvodnému taktickému nastaveniu.

## Persistence a výkon

| Meranie v Node na vývojovom stroji | Medián / P90 |
| --- | ---: |
| Inicializácia sveta (ms) | 4,62 / 5,24 |
| Spracovanie dňa (ms) | 2,03 / 2,36 |
| Načítanie a validácia nového uloženia (ms) | 0,56 / 0,69 |
| Nové uloženie (UTF-8 B) | 88 876 / 88 936 |

Dokončený skúšobný turnaj zabral **1 310 924 B UTF-8** s plnými zápismi používateľa a kompaktnými AI duelmi. Najväčšiu časť tvoria záznamy prehrávania a trhových kôl. Kvóta lokálneho úložiska závisí od prehliadača a zahŕňa tiež zálohy. Pri viacerých sezónach bude potrebné zmerať rast, obmedziť redundantné trhové snímky alebo oddeliť archív zápasov. Pre túto fázu ostáva existujúce localStorage.

Regresie overujú nezávislosť atribútových rozdielov, kondície aj zápasových udalostí pri rovnakom hráčovi na oboch stranách. Staršia kariéra dopĺňa svet bez prepočtu uložených zápasov, mzdy aj financie sa zachovajú. Test celej série kontroluje 110 výsledkov, jednotné priznané odmeny a opätovné načítanie.

## Otvorené riziká

- Rozdiely úspešnosti archetypov závisia od aktuálnej kalibrácie atribútov, dostupného katalógu a predvolených rotácií. Najvyššiu hodnotu má momentálne kvalita základnej päťky.
- Úplne prázdna alebo neskôr zraneniami zredukovaná AI zostava môže vyžadovať robustnejšie doplnenie pri budúcom prestupovom trhu. Táto fáza neaktivuje zranenia, predaje ani uvoľňovanie hráčov.
- Staršie, už odohrané kolá ostanú v tabuľke ako pôvodné výsledky. AI rozohraná po migrácii preto nemá účtovné doklady ani individuálne výkony za staré modelové zápasy.
