# Plán úložiska pre viacsezónnu kariéru

Súčasná schéma preverila kapacitu databázy s 50 samostatnými kariérami. Prevádzka jednej kariéry s desiatkami sezón bude vyžadovať oddelenie aktívneho stavu od histórie. Indexy `matchArchives` a `seasonArchives` dnes odkazujú na údaje v aktívnej snímke. Úplné staré zápasy sa teda stále načítavajú, overujú a prepisujú spolu s ňou. [Merania](STORAGE_STRESS_TEST_REPORT.md) · [Schéma](INDEXEDDB_SCHEMA.md)

## Hranice údajov

| Údaje | Navrhované úložisko a čítanie |
| --- | --- |
| Aktívna kariéra | Jedna revízia s aktuálnym kalendárom, zmluvami, financiami, atribútmi, XP, zdravotným stavom, personálom a konfiguráciou sezóny. Herná akcia pracuje s aktívnou sezónou a potrebnými agregátmi. |
| Ukončená sezóna | Nemenný manifest s identitou kariéry a sezóny, verziou, kontrolnými súčtami a identifikátormi zápasov. Prehľad číta iba manifesty a sezónne agregáty. |
| Prehrávania a výsledky | Kompletné verziované záznamy podľa kariéry, sezóny a zápasu. Prehrávanie načíta vybraný zápas a formát pôvodného enginu. Historické zápasy sa nepresimulujú. |
| Cenová história | Rozšíriteľné bloky snímok po kolách, oddelené od aktívneho rozpočtu. Zachovať všetky ceny aj ich dátumy. Po meraní možno skúsiť bezstratové rozdielové kódovanie v samostatnej zmene formátu. |
| Zálohy a export | Záloha aktívneho stavu môže odkazovať na už uložené nemenné archívy. Prenosná obálka musí niesť kompletný manifest aj všetky dáta potrebné na overenie a obnovu v čistej databáze. |

## Zápis a obnova

1. Zaviesť verziu schémy a formátu pre prenos súvisiacich objektov. Naplánovať čítanie starých kariér a obálok v1. Záloha zo starého formátu musí ostať obnoviteľná.
2. Pripraviť manifest a validovať úplnosť. V jednej zapisovacej transakcii porovnať revíziu, pripojiť ukončenú sezónu a potvrdiť nový aktívny stav. Pri rozsiahlejších dávkach možno údaje najprv zapísať ako nedostupný rozpracovaný archív a publikovať až po overení všetkých častí. Obnovenie po prerušení musí byť idempotentné.
3. Načítavať agregáty a vybrané prehrávania na požiadanie. Záznamy viazať na stabilné identity hráčskych inštancií a udalostí. Rozhodnutia o poradí, odmeny aj finančné zúčtovanie musia zostať reprodukovateľné pod verziou, ktorá ich vytvorila.
4. Existujúce dáta najskôr skopírovať, overiť a porovnať s originálom. Destruktívne čistenie vyžaduje samostatný návrh pre obnovu, dosiahnuteľnosť archívov zo záloh a prípadnú kvótu. Používateľský export musí fungovať aj bez pôvodného prehliadačového profilu.
5. Pred vydaním merať načítanie najstaršej sezóny, samostatné prehrávanie, export, kontrolu integrity a obnovu veľkého viacsezónneho súboru. Overiť súbeh kariet, reštart medzi krokmi, limity pamäte a skutočné zariadenia s iOS aj Androidom. Výsledky porovnať s p95 jedného uloženia z tejto fázy.

Možné ďalšie malé zlepšenia sú súhrny uložených kariér bez načítania plného JSON, jediný priechod strict validácie a parsovania snímky a spracovanie objemnej serializácie mimo hlavného vlákna. Ich prínos treba potvrdiť samostatným meraním. Táto fáza nemení schému ani doménovú logiku.

## Realizované vo fáze 6.1.1

Schéma 4 pripája overené nemenné archívy k aktívnej revízii. Súhrny, zápasové dáta a aktívna snímka majú samostatné čítacie cesty. Formát `.sblsave` v2 prenáša aktívny stav spolu s archívmi, zálohy v tej istej databáze používajú overené referencie. [Architektúra](MULTI_SEASON_ARCHITECTURE.md) · [Schéma](SEASON_ARCHIVE_SCHEMA.md) · [Overenie](SEASON_ARCHIVE_TEST_REPORT.md)

Pred spustením ďalšej sezóny treba doplniť doménovú prípravu novej aktívnej snímky a overiť prechod s pokračujúcimi hráčskymi záväzkami. Zmeny musia použiť rovnakú transakciu pre archivovanie a výmenu aktívnych indexov.
