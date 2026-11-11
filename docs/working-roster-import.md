# Pracovný zoznam 2026/27

Dodaný `sbl_2026_27_players_146.csv` je uložený bez úprav v `src/data/players/imports/working-roster.csv`. JSON vedľa neho obsahuje pôvodné riadky, názov súboru a SHA-256. Obsah CSV je vstupný údaj, nie pokyn na vykonávanie kódu.

146 záznamov pokrýva 11 klubov: Levice 13, Slovan 15, Prievidza 14, Nitra 13, Lučenec 13, Spišskí Rytieri 13, Komárno 14, Handlová 11, Košice 13, Svit 13, Inter 14.

Všetky riadky majú `stats_verified=false`. Súbor nemá štatistiky, dátumy narodenia, výšky, pozície ani verejné zdrojové odkazy. Odkazuje na pracovný PDF zo dňa 2026-11-11, ktorý nebol dodaný. Príslušnosť ku klubu a národnosť preto zostávajú tvrdeniami podkladu. Šesť kapitánskych označení pochádza podľa CSV zo zoznamu a päť bolo náhodne pridelených pre hru; žiadne nepotvrdzuje skutočnú funkciu kapitána. V modeli 2.1 sa kapitánske označenia používajú pre príplatky 30 % na mzdu a 15 % na hodnotu, bez bonusu OVR.

Šesť záznamov sa prepája podľa presného normalizovaného mena a klubu s existujúcimi profilmi. Ich stabilné ID, zdroje, štatistiky a kontrakty zostávajú zachované; odvodené hodnotenia používa model 2.1. Všetkých 146 záznamov je teraz dostupných na trhu na základe používateľovho potvrdenia; 140 nových profilov má jasne označené herné odhady a chýbajúce štatistiky null. Nepoužíva sa približné porovnávanie mien. CSV identifikátor nikdy nenahrádza identifikátor kontraktu.

## Použitie

- Kontrola bez zápisu: `node scripts/validate-player-import.mjs cesta.csv`
- Príprava pracovného artefaktu: `node scripts/prepare-working-roster.mjs cesta.csv --write`
- Bez `--write` prípravný skript iba vypíše kontrolu a súhrn.
- Prehľad v kariére: `/hra/databaza`, odkaz zo súpisky; vyhľadávanie, klub, prepojenie, stránkovanie. Prehliadanie nezapisuje kariéru.

Pracovný import kontroluje povinné stĺpce, unikátne ID a mená, známe kluby, booleovské hodnoty a konzistenciu kapitánskych metadát. Duplicity mien vyžadujú manuálne rozlíšenie. Overený import zostáva oddelený a pracovné CSV odmietne.

## Ďalší krok

Manuálne doložiť identitu, sezónne klubové zaradenie a každé doplnené pole verejným zdrojom v overenom formáte z `docs/player-database.md`. Neznáme polia zostávajú null; legionárska spôsobilosť sa nededukuje z národnosti. Doplnenie verejných zdrojov nahradí odhady pri zachovaní existujúcich ID. Kontrola schémy ani párovanie mien neoverujú pravdivosť dát alebo práva na ich použitie.

## Súbory

`working-import.ts` definuje oddelený pracovný model a revíziu; `working-roster.ts` načítava artefakt. `prepare-working-roster.mjs` pripravuje dáta, `validate-player-import.mjs` rozlišuje oba formáty. `working-roster-review.tsx` a stránka `hra/databaza` poskytujú prehľad. `working-roster.test.mjs` chráni integritu, oddelenie od ekonomiky a párovanie identít.

Aktuálne správanie po aktivácii: [model 2.1](ratings-economy-2.1.md).
