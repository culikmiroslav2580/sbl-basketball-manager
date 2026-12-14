# Informačná izolácia · 8.4.4

Testovací príkaz `npm run test:database -- reads` používa izolovaný PostgreSQL 17, dve ligy, štyri účty a samostatné roly na čítanie, publikovanie oznámení, plánovanie a príkazy. Verejný prístup je overený bez účtu. Súkromný prístup sa testuje cez manažérov oboch klubov a komisára bez klubového mandátu.

| Kanál | Overenie |
| --- | --- |
| JSON a porovnanie | Povolené polia sú explicitné. Interný potenciál, skautské prílohy, seed a identita odchovanca neprechádzajú do DTO. Porovnanie používa iba dokončené odhady vlastného klubu. |
| Filtre a zoradenie | Trh filtruje podľa mena a pozície a radí podľa mena a verejnej referencie. Neznámy filter je odmietnutý. Porovnanie s referenciou cudzej ligy alebo cudzieho odchovanca je odmietnuté. |
| Ceny, mzdy a účtovníctvo | Trh poskytuje verejné popisné údaje. Vlastný klub vidí svoje uzavreté zmluvné sumy a účtovné doklady s kategóriou, dňom a sumou. Interné identifikátory dokladov zostávajú v databáze. |
| Chybové správy | Zamietnutý prístup a chýbajúci záznam majú rovnaký výsledok. Chyby pripojenia a nechcené detaily SQL sú pre volajúceho nahradené všeobecnou správou. |
| Prehrávky a oznámenia | Prehrávka sprístupňuje iba udalosti zúčtovaného zápasu s bezpečnou referenciou. Projektor má prístup iba k typu, času a interným kľúčom povolenej udalosti outboxu. |
| Klientsky balík | Produkčné statické súbory boli prehľadané na serverové názvy projekcie, SQL a identifikátor kontroly kľúča. Next.js stránky a komponenty neimportujú serverové projekcie. |

Test odmieta podvrhnuté interné ID, cudziu klubovú referenciu, zápas z inej ligy, priamy SQL prístup používateľskej roly, čítanie seedu zápasu internou čítacou rolou a čítanie payloadu projektorom. Po odobratí mandátu ďalšie rovnaké volanie odmietne súkromné údaje. Po odobratí členstva odmietne aj čítanie tej istej súkromnej ligy. Samostatný PostgREST test overuje zachované hranice existujúcej schémy `sbl_api`.

Z verejného priebehu zápasu sa dajú odhadovať schopnosti. Vlastné dohodnuté ceny a mzdy môžu dať informáciu o ocenení hráča, zvlášť v kombinácii s verejnými pravidlami ekonomiky. Budúca sieťová vrstva musí pred sprístupnením podpísateľných cenových ponúk, obchodných chýb a ďalších filtrov overiť aj tieto nepriame kanály. Offline klient obsahuje svoje lokálne herné dáta a algoritmy. Serverové seedy, kľúče a ligový stav sú oddelené.
