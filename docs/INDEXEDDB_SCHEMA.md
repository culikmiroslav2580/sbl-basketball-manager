# Schéma IndexedDB

Databáza `sbl-manager` má verziu schémy **4**. Verzia schémy, verzia prenosového formátu a verzia hernej snímky sa vyvíjajú samostatne.

| Kolekcia | Primárny kľúč | Vedľajšie indexy | Obsah |
| --- | --- | --- | --- |
| `careers` | `careerId` | `byUpdatedAt` | Klub, sezóna, čas založenia a zmeny, revízia, východiskový rozpočet a príznak vymazania. |
| `activeState` | `careerId` | — | Revízia a autoritatívny JSON typu `CampaignCareer`. |
| `playerInstances` | `[careerId, seasonId, instanceId]` | `byCareer`, `byCareerSeason`, `byCareerClub` | Odkaz na zmluvu podľa tímu, inštancie a ID katalógového hráča. |
| `matchArchives` | `[careerId, seasonId, fixtureId]` | `byCareer`, `byCareerSeason`, `byFixture` | ID a fáza odohraného zápasu z prípravy, ligy alebo play-off. |
| `seasonArchives` | `[careerId, seasonId]` | `byCareer`, `byCareerSeason` | Evidenčný záznam sezóny so stavom ukončenia, počtom zápasov a majstrom. |
| `financialRecords` | `[careerId, seasonId, recordId]` | `byCareer`, `byCareerSeason`, `byCareerClub`, `byFixture` | Odkazy na podpisy, vylepšenia, prípravné doklady a odmeny či zápasy s účtovaním odvodeným z výsledku. |
| `production` | `career` | — | Záznam prechodu a identita aktívnej produkčnej kariéry. |
| `backups` | `backupId` | `byCareer`, `byCareerRevision` | Nemenná explicitná záloha s časom, revíziou a dokumentom v prenosovom formáte. |

`byCareerSeason` používa `[careerId, seasonId]`, `byCareerClub` používa `[careerId, clubId]` a `byCareerRevision` používa `[careerId, revision]`. Odkaz na spoločné súťažné účtovanie je viazaný na zápas, preto nemá samostatný klubový index. Kľúče zápasu a hráča sú kvalifikované kariérou aj sezónou. Indexy zámerne nezdvojujú štatistiky, replay, atribúty hráčov, katalóg ani peňažné sumy. V tejto fáze odkazujú do aktívnej snímky. Sezónny súhrn vrátane ocenení vypočítava existujúca funkcia `seasonHistory` z uložených zápasov.

Schéma 4 pridáva nemenný sezónny archív v troch kolekciách. Tabuľka vyššie opisuje pôvodné aktívne kolekcie. [Schéma sezónneho archívu](SEASON_ARCHIVE_SCHEMA.md)

## Transakcie a revízie

1. Adaptér pred zápisom serializuje snímku, overí ju produkčným validátorom a pripraví indexové riadky. Výpočet kontrolného súčtu zálohy alebo importu prebieha mimo zápisovej transakcie.
2. V spoločnej `readwrite` transakcii kontroluje existenciu, identitu a revíziu, zapíše `careers` a `activeState` a obnoví indexy aktuálnej sezóny. Uloženie vyžaduje presne nasledujúcu revíziu. Konkurenčný zapisovateľ musí po konflikte načítať nový stav a opätovne vyhodnotiť hernú akciu. Vymazanie odstráni všetky indexy kariéry v rovnakej transakcii ako aktívny stav.
3. Výsledok sa vráti až pri `transaction.oncomplete`. Chyba požiadavky či prerušenie transakcie vrátia typovanú chybu a zmeny transakcie sa neprejavia. Zápis žiada prísnu trvácnosť tam, kde ju prehliadač podporuje. Vymazanie údajov pôvodu, súkromný režim a chovanie pri výpadku zariadenia závisia aj od prehliadača a OS. Export a záloha riešia odlišné riziká.
4. Výpočet kontrolného súčtu môže trvať dlhšie než jedna transakcia. Vytvorenie zálohy preto znova porovná revíziu vo vlastnej zapisovacej transakcii. Obnova overí nemenný dokument pred transakciou a pri zápise porovná očakávanú živú revíziu.
5. Úspešná obnova existujúcej kariéry vytvorí novšiu revíziu. Vymazaná kariéra si ponechá evidenciu poslednej revízie. Jej neskoršie vytvorenie, import alebo obnova použijú vyššiu revíziu, aby starý súbežný zápis nemohol znovu pôsobiť ako aktuálny. Pri importe do novej databázy sa revízia zachová.

## Prenos a obnova

Textový JSON dokument má `format: "sbl-manager-career"`, `version: 1`, `algorithm: "SHA-256"`, `checksum` a `payload`. `payload` je presný serializovaný JSON aktuálnej doménovej snímky. Kontrolný súčet je 64 malých hexadecimálnych znakov zo SHA-256 nad UTF-8 bajtmi tohto textu. Zachováva sa identita a všetky údaje zo snímky vrátane inštancií, zmlúv, financií, simulovaných zdravotných udalostí, tréningu, personálu, vylepšení, virtuálneho času a podkladov sezónnej histórie. Export obnoviteľné indexy vynecháva. SHA-256 zisťuje poškodenie a nenahrádza podpis ani šifrovanie.

Import najprv skontroluje formát, verziu, kontrolný súčet a doménu. Existujúca aktívna kariéra spôsobí konflikt. Explicitná obnova používa lokálny záznam zálohy a kontrolu revízie. Ručné zálohy sa nepremazávajú. Súbor exportu treba uchovať mimo údajov pôvodu, pokiaľ má pomôcť aj po ich vymazaní.

## Aktualizácia schémy

Verzia 1 reprezentuje základné úložiská `careers`, `activeState` a `backups`. Verzia 2 k nim pridáva štyri indexové kolekcie. Aktualizácia prebehne v natívnej verzovacej transakcii bez prepisu existujúcich snímok. Pri eventuálnom prechode z prototypu v1 sa jeho indexové riadky naplnia pri nasledujúcom úspešnom zápise danej kariéry. Verzia 3 pridáva kolekciu `production`. Zápis kariéry a zmena aktívneho ukazovateľa sa dokončia v jednej transakcii. Aktivácia migrácie atomicky overí pripravený stav a zmení fázu protokolu. Pôvodné localStorage kľúče ostávajú mimo schémy. [Migračný protokol](STORAGE_MIGRATION_PLAN.md)

Otvorené pripojenia adaptéra sa pri `versionchange` zatvoria. Ak iné pripojenie upgrade zablokuje, adaptér vráti chybu `blocked` s pokynom zatvoriť ostatné karty. Pôvodnú zablokovanú žiadosť nemožno okamžite odstrániť z frontu. Ak dostane príležitosť vykonať upgrade neskôr, adaptér jej verzovaciu transakciu preruší. Ďalšie otvorenie môže aktualizáciu zopakovať. Prístup ku schéme novšej ako podporuje adaptér sa odmietne.
