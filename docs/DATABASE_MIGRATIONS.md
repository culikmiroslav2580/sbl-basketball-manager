# Migrácie PostgreSQL · fáza 8.3

Migrácie sú v `supabase/migrations` a vykonávajú sa v poradí timestampov. Každá sa vykonáva v jednej transakcii.

| Migrácia | Obsah |
| --- | --- |
| `20261213000100_game_schema.sql` | Profily a pôvod kariér, ligy, členstvá a mandáty, katalóg, inštancie, akadémia, skauting, kontrakty, prestupy, účtovníctvo, kolá, nominácie, výsledky, archívy, potvrdenky, plánovanie a audit |
| `20261213000200_access_and_transactions.sql` | Čítacie projekcie, RLS a granty, podmienený posun revízií, účtovanie hotovosti z prírastkových dokladov |

- `sbl_api` obsahuje vlastný profil a kariéru a zúžené projekcie verejného katalógu, ligových výsledkov, klubovej súpisky, financií a skautingu. `sbl_private` obsahuje autoritatívne herné tabuľky, ratingy, seedy, nominácie, doklady, manifesty a fronty. Bezpečné projekcie tvorí zoznam stĺpcov s kontrolou RLS. Plnenie projekcií z herných príkazov patrí do 8.4.
- Každá referencia medzi ligovými entitami obsahuje `league_id`. Klubové referencie pridávajú `club_id` a zápasové `season_id`. Globálny katalóg môže použiť viac klubov. Ligový talent zostáva v jednej lige a odchovanec v jedinom klube. História má vlastnú generáciu inštancie bez zmeny identity zápasových štatistík.
- Konkurenčná liga vyžaduje kariéru s dvojicou `competitive/server` v cudzom kľúči. Osobná kariéra s pôvodom `local-import` môže existovať, no nedá sa priradiť do ligy. Klient nemá práva vytvoriť alebo preklasifikovať kariéru.
- Prekrývanie mandátov a zmluvných období blokujú GiST vylučovacie obmedzenia. Virtuálne dátumy používajú celé čísla a intervaly `[od, do)`. Zmena manažéra uzavrie starý interval a pridá nový. Publikovanie a ukladanie objektov archívov patrí do ďalšej fázy.
- Suma dokladu používa `bigint` v eurocentoch so znamienkom. Trojica klub, identita udalosti a poradové číslo položky je unikátna v lige. Po úspešnom vložení položky aktualizuje trigger hotovosť v tej istej transakcii. Konflikt dokladu, chybná referencia či záporná hotovosť nemenia zostatok. Účtovná kniha odmieta prepísanie aj vymazanie. Rezervy, dlhy a vyplácanie povinností bude pri príkazoch riadiť serverová vrstva.
- Klubový posun revízie overí aktuálne členstvo a aktívny mandát pod zámkom. Potom porovná očakávanú revíziu pri zápise. Posun kalendára má vlastnú revíziu a rolu plánovača. Potvrdenka rezervuje ID požiadavky aj výslednú klubovú revíziu. Serverová transakcia v 8.4 musí spojiť výpočet, účinky, potvrdenku a outbox. Pri opakovaní už potvrdenej požiadavky najskôr overí mandát, potom hash pôvodného vstupu.

Pri zmene schémy pridaj novú migráciu. Použi explicitné granty a RLS v tej istej transakcii, v ktorej vznikne vystavený objekt. Pred stagingom skontroluj dry run. Obnova z chybnej migrácie používa opravný SQL súbor alebo overenú databázovú zálohu. Lokálne exporty a IndexedDB sa do PostgreSQL neprenášajú.
