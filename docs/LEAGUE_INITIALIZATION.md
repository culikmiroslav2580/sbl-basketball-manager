# Serverová inicializácia ligy · 8.4.2

`LeagueInitializer` prijíma dôveryhodný kontext vlastníka a obálku obsahujúcu UUID `requestId` a názov. Vlastníka určí interný autentifikačný adaptér. Parametre počiatočnej hotovosti, hráčov, ratingov a lokálne uložené stavy vstup odmietne. Modul je interný a používa samostatné databázové spojenie s rolou `sbl_provisioner`.

1. V jednej transakcii rezervuje jedinečný kľúč vlastníka a požiadavky spolu s odtlačkom názvu. Opakovaná zhodná požiadavka načíta pôvodnú ligu, kariéru a identitu klubov. Iný názov pri rovnakom kľúči vyvolá konflikt.
2. Vytvorí serverovú konkurenčnú kariéru, súkromnú ligu, aktívny ročník, spoločný katalóg a členstvo vlastníka s rolou komisára.
3. Načíta aktuálne šablóny všetkých 11 klubov. Každý dostane vlastnú prázdnu súpisku, nulové mzdové záväzky a jeden otvárací doklad na 750 000 €. Počiatočné pravidlá vychádzajú z existujúcich herných modulov.
4. Výsledok vráti až po potvrdení transakcie. Zlyhanie zruší aj rezerváciu požiadavky. Mandáty manažérov pridáva dôveryhodná správa členstva.

Migrácia 004 oddeľuje klubové polia staršieho pilotného uloženia. Existujúce klubové zmluvy, revízie, účtovné doklady, potvrdenky a udalosti zostanú viazané na pôvodné ID. Migrácia zastaví nečakaný starší stav s výsledkami alebo nekonzistentnými podkladmi. Nové ligy sa zakladajú s 11 klubovými stavmi. Historické jednoklubové testovacie piloty si zachovávajú doteraz založený klub.

Lokálne overenie prebieha cez `npm run test:database -- commands`. Verejná registrácia, vystavenie iniciátora a produkčné prihlasovanie nemajú v tejto fáze obsluhu. [Ligový agregát](LEAGUE_AGGREGATE.md)
