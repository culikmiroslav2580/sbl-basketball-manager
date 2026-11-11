# Fáza 2.2 – Taktika a rotácie

Aktuálne herné zaradenie domácich hráčov a jednoduchý režim taktiky: [oprava a pravidlá](simple-tactics-and-eligibility.md).

Aktualizácia: uložené taktiky teraz využíva [prípravná simulácia](match-simulation.md); pôvodný rozsah fázy 2.2 nižšie opisuje samostatný editor.

Stránka `/hra/taktika` používa existujúci `CareerScreen`, navigáciu a bielo-modro-červené vizuálne tokeny. Odkaz Taktika je aktívny aj v mobilnom menu; zo sekcie Zápasová nominácia vedie odkaz do editora.

## Jeden zdroj nominácie

Taktika používa výlučne `career.confirmedMatchday`. Hráčov vyberaj a nomináciu potvrdzuj v existujúcej súpiske; editor nevytvára druhú nomináciu. Používa rovnaký validátor vlastníctva, zranení, dostupnosti v katalógu a 5–12 hráčov s maximálne šiestimi legionárskymi miestami. Neoverená spôsobilosť naďalej konzervatívne rezervuje miesto; národnosť nenahrádza ligový status.

## Plán a pravidlá

`src/lib/tactics.ts` obsahuje typy, predvolené nastavenia, štrukturálny validátor, kontextovú kontrolu a čistú funkciu `saveTactics`.

- `starters`: presne päť herných miest PG/SG/SF/PF/C, päť rôznych nominovaných hráčov.
- `rotation`: unikátny riadok hráča a päť celočíselných hodnôt 0–40 minút.
- Každé miesto musí mať spolu 40 minút, tím 200. Jednotlivý hráč najviac 40 naprieč všetkými miestami. Samotný celkový súčet 200 nestačí.
- Každý člen základnej päťky musí mať kladnú minutáž na svojom začiatočnom mieste. Lavička môže zostať na nule a hráč môže pokrývať viac miest.
- Neznáme pozície ostávajú neznáme; výber herného miesta neprepisuje faktickú pozíciu ani nepridáva penalizácie.
- Predvolené tempo a útok sú vyvážené, obrana osobná a intenzita štandardná. Alternatívy: pomalé/rýchle tempo, útok pod kôš/trojky, zónová obrana, šetriaca/vysoká intenzita.

Herné štýly sú uložené voľby bez aktuálneho simulovaného účinku. Ide o agregovaný minútový plán, nie časový rozpis jednotlivých striedaní. Zápasový engine, únava, time-outy a pokyny na konkrétneho súpera nie sú súčasťou tejto fázy.

## Ukladanie a staršie kariéry

Voliteľné `career.tactics` má vlastnú `version: 1`. Existujúci kľúč localStorage aj verzia kariéry 3 ostávajú. Pri čítaní starých v3/v2/legacy kariér sa nič nezapisuje ani nedopĺňa; editor zobrazí prázdny plán. Neplatný formát taktiky parser odmietne bez prepisu pôvodných dát.

Úspešné uloženie mení iba taktiku a zvyšuje revision o 1. Nominácia, kontrakty, kapitáni, ceny, rozpočet a transakcie zostávajú zachované. Návrh plánu sa skopíruje, aby následná editácia nemenila uložený snapshot. Uloženie používa existujúci Web Lock a kontrolu očakávanej identity/revízie. Chyba localStorage nehlási úspešné uloženie.

Zmena nominácie taktiku nevymaže. Pri ďalšom otvorení sa plán overí proti aktuálnej nominácii. Odobratý hráč zostane v rotácii viditeľný s označením a tlačidlom na odstránenie; chýbajúce miesta/minúty sa upravujú explicitne. Zmena kariéry v inom okne ponechá neuložené úpravy na obrazovke a zablokuje uloženie zastaranej revízie. „Vrátiť neuložené zmeny“ načíta aktuálny uložený plán, prípadne prázdny.

## Overenie

`tests/tactics.test.mjs`: platná päťka, viac miest na hráča, nulová lavička, samostatné pokrytie miest, duplicity, cudzie ID, neplatné minúty/nastavenia, vlastníctvo, zdravie, legionársky limit, zachovanie financií, kompatibilita uloženia a zmena nominácie.

`scripts/check-tactics-ui.mjs`: izolovaný prehliadač, prázdne/staré kariéry, editácia a obnova plánu, ukladanie, nominácia, súbežné okná, zlyhanie úložiska, mobilné rozloženie. Testovacie kariéry sú oddelené od používateľovho prehliadača.
