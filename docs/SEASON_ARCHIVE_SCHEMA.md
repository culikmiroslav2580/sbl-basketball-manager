# Schéma nemenného sezónneho archívu

IndexedDB `sbl-manager` používa schému **4**. Existujúce `playerInstances`, `matchArchives`, `seasonArchives` a `financialRecords` sú indexy aktuálnej snímky. Nové kolekcie ukladajú skutočný archív.

| Kolekcia alebo údaj | Kľúč | Obsah |
|---|---|---|
| `careers.archives` | `careerId` | Zoznam pripnutých dvojíc `seasonId`, `digest` |
| `sealedSeasons` | `[careerId, seasonId, digest]` | Manifest v1 a malý sezónny súhrn |
| `seasonDirectories` | Rovnaký kľúč | Konečná ligová tabuľka, poradie po play-off, série, ocenenia, finančné súhrny klubov, štatistiky, historické mená a index zápasových rámcov |
| `seasonFrames` | Rovnaký kľúč | Jeden `Blob` s UTF-8 jadrom sezóny a samostatnými rámcami pôvodných zápasových riadkov |
| `backups.archiveRefs` | `backupId` | Množina referencií podľa revízie zálohy s vlastným SHA-256 |

Jadro drží všetky dostupné historické súpisky a zmluvy, vrátane odchodov, transferov, vývoja hráčov, cien, stavu zázemia, reputácie, fanúšikov, výplat a legálnych účtovných podkladov. Zápasové kolekcie sú uložené v poradí príprava, AI príprava, liga a play-off. Kompaktný rámec uchováva pôvodné riadky aj replay, pokiaľ je súčasťou zdroja. Index uchováva súťažnú fázu, dátum, tímy, skóre, rozsah bajtov a SHA-256 každého rámca. Katalóg sa do archívu nekopíruje.

Manifest nesie identitu kariéry a sezóny, revíziu zdroja, počet zápasov, dĺžky a kontrolné súčty. Jeho vlastný SHA-256 pokrýva jeho obsah bez poľa `digest`. Pri čítaní najstaršieho zápasu sa overí manifest, index a vybraný rozsah z `Blob.slice`. Pri kompaktnom prehrávaní s historickou generáciou sa pridá jadro zmlúv. Iné zápasy sa v oboch prípadoch neparsujú. Úplné načítanie spojí jadro s pôvodnými zápasovými poľami v ich poradí a overí doménovú snímku.

Zapisovacia transakcia obsahuje hlavičku, aktívnu snímku, indexy, tri archívne kolekcie a checkpoint. Udalosť `oncomplete` potvrdí operáciu. Telá sú adresované obsahom a zapisujú sa pridaním. História dostupná z aktuálnej hlavičky sa môže zmeniť explicitnou obnovou zálohy. Staršie verzie zostávajú dosiahnuteľné z existujúcich záloh. Mechanizmus automatického čistenia odpojených archívov vyžaduje samostatný návrh.

## Prenosový formát

V1 používa pôvodný JSON s aktívnou snímkou a jej SHA-256, aby existujúce exporty a opakovanie starých checkpointov fungovali aj po aktualizácii. V2 obsahuje rovnaký aktívny `payload`, zoznam kompletných archívov s manifestom, priečinkom a rámcami a `archiveChecksum` z aktívneho súčtu a zoradeného zoznamu referencií. Import overí jednotlivé súčty, kariéru, klub a sezónu, unikátnosť identity a poradového čísla a úplnosť doménovej rekonštrukcie. Pri súčasnej verzii sa overí aj zhoda odvodených projekcií. Všetky publikované dáta sa zapíšu v jednej transakcii. SHA-256 slúži na zistenie poškodenia a nepreukazuje pôvod súboru.

Zálohy sa držia v existujúcom úložisku a ich referencie sú viazané na SHA-256 aktívnej snímky. Blob archívu je zdieľaný medzi existujúcimi zálohami tej istej kariéry. Kópia kariéry má vlastné archívne kľúče a prepísané inštančné referencie. Export zahŕňa samotné dáta, takže ho možno obnoviť bez pôvodného profilu.

[Migračná hranica](MULTI_SEASON_ARCHITECTURE.md) · [Záťažové merania](SEASON_ARCHIVE_TEST_REPORT.md)
