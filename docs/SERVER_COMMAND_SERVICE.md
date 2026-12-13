# Autoritatívne herné príkazy · fáza 8.4.1

Aktuálnu správu viacerých klubov popisuje dokumentácia fázy 8.4.2. [Ligový agregát](LEAGUE_AGGREGATE.md)

`CommandService` a `PostgresCommandStore` sú interné serverové moduly. Podporujú `signPlayer`, `submitLineup` a `setTrainingPlan` z obálky verzie 1. Identitu aktéra vráti adaptér dôveryhodného serverového kontextu. Testy používajú neprenosné referencie objektov z vlastnej `WeakMap`. Liga a klub sú cieľom požiadavky a vyžadujú živé členstvo a aktívny mandát. Kód nemá sieťovú trasu ani pripojené produkčné účty. [Kontrakty domény](GAME_COMMAND_CONTRACTS.md)

## Hranica pilotu

`CampaignCareer` obsahuje jeden riadený klub a svet AI. Súkromná tabuľka `club_command_states` preto povoľuje jediný pilotný klub na ligu. Nové príkazy vyžadujú prípravnú fázu a aktívny ročník. Doménový snapshot musí mať rovnaký virtuálny deň a ročník ako SQL. Testovací nástroj vytvára počiatočné snímky z existujúcej serverovej inicializácie. Príkazy nemajú cestu na nahranie snímky klientom. Kontrakty, nominácia, tréning a XP pilotného klubu majú jeden zdroj v snímke. Normalizované ligové tabuľky hráčov, kontraktov a zápasov budú napojené po zavedení spoločného agregátu.

## Jedna transakcia

1. Over vstup a získaj identitu. PostgreSQL uzamkne ligu, členstvo, mandát a klub v tomto poradí. Revokácia a zápis sa tým zoradia.
2. Vyhľadaj potvrdenku podľa ligy, aktéra a `requestId`. Porovnaj SHA-256 kanonickej obálky s cieľovým klubom. Poradie vlastností objektu sa ignoruje, poradie prvkov poľa sa zachová. Identický autorizovaný retry vráti pôvodnú revíziu aj po zatvorení fázy. Odlišný obsah vráti konflikt.
3. Pri novom príkaze načítaj a validuj aktuálny stav, over fázu a očakávanú revíziu, potom zavolaj `executeGameCommand`. Pravidlá podpisu, miezd, nominácie a tréningu používa existujúca doména.
4. Odvodzuj nové účtovné položky z existujúcej finančnej knihy a porovnaj ich s rozdielom hotovosti. Ulož revíziu, doklady v eurocentoch, záväzky, snímku, potvrdenku a udalosti do outboxu. Doklad je dohľadateľný z potvrdenky. Odložené cudzie kľúče vyžadujú zhodu hotovosti a revízie pri commite.
5. Úspech sprístupni po commite. Pri prerušení sa zmeny vrátia. Ak výsledok commitu nie je známy, zopakuj rovnaký príkaz so zhodnou obálkou. Výstup obsahuje iba výsledok a revíziu, prípadne všeobecný kód odmietnutia. Snímka a interné udalosti ostávajú na serveri.

## Spustenie

`npm run test:database -- commands` vytvorí jednorazový PostgreSQL 17 na náhodnom lokálnom porte s dočasnými prihlasovacími údajmi. Nainštaluje migrácie a spustí Command Service pod účelovým účtom s rolou `sbl_worker`. Testovacie účty a údaje zostávajú v tomto kontajneri.

Fáza 8.4.2 potrebuje spoločný ligový stav a serverové zavádzanie ligy. Pred verejným rozhraním treba pripojiť overenie relácií, mapovanie externých referencií a doručovanie outboxu. Pracovník má prístup k internému stavu a pripojenie patrí výlučne serveru. Offline singleplayer sa ďalej ukladá do IndexedDB.
