# Prechod do ďalšej sezóny

Po dohraní finále sa na `/hra/sezona` zobrazí konečné umiestnenie, celková bilancia zápasov, majster, ocenenia, lídri, progres, prestupová bilancia, hospodársky výsledok a vývoj fanúšikov. Používateľ môže zostať pri ukončenom ročníku a až potom potvrdiť pokračovanie. Na `/hra/historia` je aktuálny ročník oddelený od archívov. Každý archív sprístupňuje súhrn, tabuľku, výsledky a uložené prehrávania.

## Identita a súťaž

Existujúca sezóna má pôvodné ID `2026/27` a pôvodné výsledky. Každý nový ročník má poradové číslo, vlastné ID, rok začiatku a konca a dátum otvorenia prípravy. Prechod zvyšuje poradové číslo aj oba roky o jeden. Rozpis ďalšieho ročníka je simulovaný. Používa 11 klubov, prípravný turnaj, 33 ligových kôl so 165 zápasmi a s 30 zápasmi na klub a doterajší play-in a play-off. Prípravné zápasy majú trvalé odkazy kvalifikované sezónou. Ligové a vyraďovacie identifikátory už zahŕňajú ID súťaže.

Aktívna súpiska zachováva ID, základný profil, získané atribúty, OVR, XP, potenciál, formu, morálku, zdravie, ocenenie na trhu a zmluvné podmienky. Platné ponuky majú pôvodnú cenu a dátum expirácie. Zmluvy a histórie opätovných podpisov sa ďalej viažu na správnu generáciu. Nový ročník začína s prázdnymi výsledkami a štatistikami. Historické zápasy používajú pôvodný uložený obsah.

## Transakcia a obnova

1. Repozitár načíta autoritatívny stav pri požadovanej revízii a overí ukončenie finále.
2. Pripraví archív alebo overí existujúci manifest, kontrolné súčty a obsah. Ak sa po manuálnej archivácii zmenili financie alebo súpiska, môže vytvoriť uzávierku s novým kontrolným súčtom iba pri rovnakých športových výsledkoch. Zálohy s pôvodnou verziou na ňu naďalej odkazujú.
3. Pripraví živý stav, spracuje prvý deň prestávky a overí stav podľa produkčného validátora a otváracie zostatky všetkých jedenástich klubov podľa predchodcu.
4. V jednej transakcii IndexedDB znova skontroluje revíziu, pripojí archív, uloží obnovovací bod a aktivuje nový stav s indexmi. Úspech potvrdí až dokončená transakcia. Opakovaná požiadavka s tou istou revíziou bez ďalšej zmeny vráti už aktivovaný ročník. Zastarané revízie po ďalších zmenách vyvolajú konflikt.

Prenosný `.sblsave` používa formát v2 s aktívnym stavom a nemennými archívmi. Pri importe sa kontrolujú kontrolné súčty, nadväznosť období a otváracie zostatky. Existujúce exporty v1 pre jednu sezónu a zálohy fungujú ďalej. Správca kariér kopíruje aj historické identity a dokáže obnoviť uloženie pred prechodom. Pri staršej kariére sa prvý ročník spracúva podľa doterajších pravidiel. Bezpečnostný bod vznikne pri jej prvom potvrdenom prechode.

[Letná prestávka](OFFSEASON_SYSTEM.md) · [Schéma archívu](SEASON_ARCHIVE_SCHEMA.md) · [Overenie](MULTI_SEASON_TEST_REPORT.md)

Pri prechode sa vykoná ročné hodnotenie hráčskych inštancií. Staršia kariéra pri prvom spustení pravidiel zaznamená východiskové OVR. [Aktivácia životného cyklu](PLAYER_CAREER_LIFECYCLE.md).

Vo fáze 7.1 rollover v rovnakej transakcii rozšíri kariérny katalóg o nový ročník fiktívnych talentov. Katalógový rozsah je súčasťou exportu, kópie aj archívu. [Generovanie hráčov](PLAYER_GENERATION_SYSTEM.md).
