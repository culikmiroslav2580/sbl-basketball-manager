# Plánovač zápasov a vysporiadanie · 8.4.3

Interný serverový pracovník používa `sbl_scheduler`. `scheduled_jobs` má zloženú identitu liga, sezóna a druh úlohy s virtuálnym dňom alebo ID kola. PostgreSQL vyberá splatné úlohy pomocou `FOR UPDATE SKIP LOCKED`. Pri prevzatí uloží nový náhodný token, čas vypršania a počet pokusov. Po chybe môže vlastník úlohu znovu zaradiť s exponenciálnym odkladom do 60 sekúnd. Po vypršaní ju môže prevziať iný pracovník. Databáza overuje token a platnosť prenájmu pri uzamknutí aj pri potvrdení. Zlyhanie počas potvrdenia zruší celú transakciu.

## Uzávierka a vstupy

`rounds.locks_at` určuje absolútnu hranicu. Klubový príkaz kontroluje čas databázy pod zámkom ligy a klubu pred výpočtom a tesne pred uložením. Presné opakovanie už potvrdeného príkazu ďalej používa existujúcu potvrdenku a overuje mandát.

Kolo po uzávierke pripne oba vstupy každého zápasu. Pri neplatnej nominácii použije bežnú doménovú opravu vrátane zdravotných obmedzení a limitu šiestich zahraničných miest. Uzamknutý riadok rozlišuje opravu, zdravotnú nedostupnosť a nedostatok spôsobilých hráčov. Kontumácie používa pôvodná funkcia `resolveFixture`.

Snapshot obsahuje vybraných hráčov, nomináciu, taktiku, kondíciu a príslušné podklady. Kanonické SHA-256 kontroluje konzistenciu snapshotu pri každom pokuse. Seed je HMAC-SHA-256 nad digestom a súťažným kontextom s privátnym sezónnym kľúčom. Zápas používa pôvodný `sbl-match-0.3` a uloží verziu, digest, seed a priebeh. Výpočet beží mimo publikujúcej transakcie a ďalší pracovník používa rovnaké uzamknuté vstupy.

## Transakcia zúčtovania

V jednej transakcii sa vložia výsledky kola a hráčske štatistiky, vypočítajú XP, stav hráčov, klubové doklady a tabuľka. Transakcia zároveň aktualizuje revízie, pridá outbox, pripraví nasledujúcu úlohu a ukončí aktuálnu. Tabuľka je projekcia z výsledkov. Referencie štatistík uchovávajú stabilnú klubovú identitu historickej inštancie. Živý hráčsky stav ostáva v klubovom agregáte a doklady v účtovnej knihe.

Prevádzkový dohľad nad opakovane zlyhávajúcimi úlohami a doručovanie outboxu budú potrebné pred nasadením. Po dlhšom výpadku môžu zostať nominácie na dobiehajúce kolo uzamknuté podľa pôvodného UTC termínu. Pracovník zatiaľ vyhodnocuje jeden celý blok kola a spracúva kluby pod spoločným zámkom. [Integračné overenie](MATCH_SETTLEMENT_REPORT.md)
