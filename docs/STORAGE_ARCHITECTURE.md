# Úložisko kariéry

Produkčný tok od fázy **5.3.2** ukladá aktívnu a nové kariéry cez asynchrónny `CareerRepository` do IndexedDB. Pôvodný localStorage slúži počas migrácie ako zdroj a po prechode zostáva zachovaný na obnovu. `useCareer` odoberá stav z klientského úložiska Reactu. Hra rozlišuje inicializáciu, načítavanie, migráciu, pripravený stav, ukladanie, konflikt a chybu.

## Audit pôvodného localStorage

| Kľúč | Použitie |
| --- | --- |
| `sbl-manager:campaign:v2` | Jeden aktívny serializovaný stav. Prípona kľúča zostala rovnaká, samotný `CampaignCareer` má verziu 3. |
| `sbl-manager:demo-club:v1` | Starý výber klubu, ktorý `legacyCampaign` preloží na pôvodné ID, klub a zostatok. |
| `sbl-manager:backup:game-world-v1:<careerId>` | Pôvodný stav pred zavedením herného sveta. |
| `sbl-manager:backup:game-calendar-v1:<careerId>` | Pôvodný stav pred doplnením kalendára. |
| `sbl-manager:backup:player-system-v1:<careerId>` | Prvá záloha hráčskeho systému danej kariéry. |
| `sbl-manager:backup:league-v1:<careerId>` | Stav pred základnou časťou. |
| `sbl-manager:backup:postseason-v1:<careerId>` | Stav pred play-off. |

`parseCampaign` overuje identity, vlastníctvo a zmluvy, nomináciu, plán zápasov a výsledky, konzistenciu sveta, kalendár, nové herné polia a rozpočet vrátane rezerv. Podporuje staršie obálky v2 a doplnenie chýbajúceho kalendára. `initializeWorld` dopĺňa herný svet a chýbajúce hráčske inštancie samostatne. Export IndexedDB v1 vyžaduje už validný stav v3 s kalendárom a zachová jeho údaje bez tejto inicializácie.

Pôvodný `useCareer` čítal synchronnú textovú snímku cez `useSyncExternalStore`. Pripravenosť pri hydratácii, ochrana poškodeného uloženia, výber klubu, obal kariérnych stránok a následné herné akcie závisia od tohto toku. Zmena sa oznamovala cez `storage` v cudzích kartách a `sbl-career-change` v aktuálnej karte. Pôvodný `mutateCareer` pred zápisom znova načítal stav, porovnal ID a revíziu a pripravil zálohy. Web Lock `sbl-manager:campaign-write` serializuje spolupracujúce karty tam, kde je podporovaný. Bez neho kontrola revízie a následný `setItem` netvoria spoločnú transakciu. Zálohy sa zapisujú po jednej, takže vytvorená záloha môže zostať aj po zlyhaní zápisu nového aktívneho stavu. Pri zlyhaní zálohy alebo aktívneho zápisu sa pôvodný stav ponechá.

## Dátový objem

Jediná reprezentatívna dokončená sezóna so seedom `sbl-storage-5.3.1` má **1 830 475 B UTF-8**. Meranie zahŕňa vlastné aj AI kluby, personál, individuálny tréning a celé play-off. Veľkosť položky je samostatný výsledok `JSON.stringify` bez názvu poľa v nadradenom objekte.

| Položka | Bajty UTF-8 | Obsah |
| --- | ---: | --- |
| `simulation` | 837 809 | Prípravné zápasy používateľa, box score, udalosti a záznamy držaní lopty pre prehrávanie. |
| `playerMarket` | 327 395 | Historické snímky cien. Opakujú ID hráčov a niektoré nezmenené hodnoty medzi kolami. |
| `league` | 300 580 | Kompaktné ligové skóre, štatistiky a záznamy pre prehrávanie používateľských zápasov. |
| `world` | 287 695 | AI kluby, ich súpisky, financie a kompaktné prípravné výsledky. |
| `postseason` | 52 161 | Výsledky, štatistiky a záznamy vyraďovacích zápasov. |
| `contracts` | 18 648 | Zmluvy a vlastné inštancie hráčov vrátane tréningu, XP, profilu a obmedzených záznamov zdravia. AI inštancie sú zahrnuté v `world`. |
| `economy` + `transactions` | 4 367 | Zúčtovania a príjmy z prípravy, odmena za umiestnenie a doklady o podpise. Ligové a play-off príjmy sa odvodzujú z výsledkov. |
| `calendar` | 175 | Virtuálny deň a stav regenerácie. |
| `staff` | 69 | Vlastné kontrakty trénerov s ID, cenou a rezervovanou mzdou. AI kontrakty sú v `world`. |

Štruktúry v zápasoch sa čiastočne prekrývajú so súhrnmi, no zachovávajú štatistiky a reprodukciu prehrávania. Zmluvné hodnoty a doklady sa prekrývajú kvôli overeniu účtovania. Stabilné ID viažu hráča a trénera na spoločný katalóg. Doložené údaje a herný potenciál sa odvodzujú z katalógu a modelu. Počiatočný profil hráčskej inštancie je zmluvný historický údaj, ktorý snímka musí zachovať spolu s progresom. Najväčšiu redundanciu pri raste kariéry vytvárajú úplné zálohy s rovnakými staršími zápasmi a kolami trhu.

Audit tréningu nameral priemer **109 903 B** rozvojových polí a maximum **111 234 B**. Audit zranení zaznamenal maximum aktívneho stavu **1 844 704 B UTF-8** a súčet s tromi zálohami **5 192 218 B UTF-8**. Audit personálu nameral aktívne maximum **1 842 066 B UTF-8** a maximum s tromi zálohami **5 148 974 jednotiek UTF-16**. Samostatná kontrola v Chromium podľa toho istého auditu namerala **5 158 509 jednotiek UTF-16** vrátane kľúčov. Ide o rôzne vzorky a merné jednotky. [Tréning](TRAINING_BALANCE_REPORT.md) · [Zdravie](INJURY_BALANCE_REPORT.md) · [Personál](COACHING_BALANCE_REPORT.md)

## Produkčná autorita

Kolekcia `production` označuje jedinú aktívnu kariéru. Nová kampaň a jej výber sa zapisujú spolu. Predošlá kariéra si ponechá vlastné ID, stav a zálohy. Pri hernej zmene sa kontroluje vybrané ID aj revízia v tej istej transakcii, ktorá ukladá stav a indexy. `BroadcastChannel` oznamuje potvrdený zápis a karta pri návrate overuje uložený stav. Web Lock používa existujúci názov pre spolupracujúce karty.

Pôvodné kľúče sú po celý čas iba na čítanie. Samostatný jednobajtový príznak prechodu umožňuje odhaliť situáciu, keď IndexedDB zmizla a v prehliadači zostalo staršie uloženie. Jeho zápis prebehne pred aktiváciou. Ak stará karta zmení uloženie, kontrola odtlačku odhalí rozpor a hra pozastaví nové zápisy. [Protokol a obnova](STORAGE_MIGRATION_PLAN.md)

## Hranice adaptéra

- Herné akcie ďalej pracujú s `CampaignCareer`. Asynchrónny kontrakt definuje vytvorenie, načítanie, uloženie, zoznam, vymazanie, zálohovanie, obnovu, export a import. Serverový adaptér môže zaviesť rovnaké operácie nad vlastným transakčným úložiskom.
- Adaptér prijíma hotovú doménovú snímku. Validácia ostáva v `career-state.ts`. Predvolená databáza je `sbl-manager`. Test môže zadať vlastný názov bez kontaktu s produkčnou databázou.
- Metaúdaje a indexy odkazujú na jediný autoritatívny stav. Starší zápis odmietne transakčná kontrola revízie. Pri vymazaní sa odstráni aktívny stav a jeho indexy, zostáva minimálny záznam identity a revízie aj ručné zálohy.
- Budúce zrýchlenie sa môže zamerať prednostne na uzavreté zápasy, časové série cien a ukončené sezóny. Dovtedy čítanie a validácia celej snímky aj porovnanie indexových záznamov ostávajú úmerné veľkosti aktívnej sezóny. Zapisujú sa iba zmenené indexové riadky. [Záťažové merania](STORAGE_STRESS_TEST_REPORT.md)

## Prehliadače a overenie

Adaptér používa natívne IndexedDB s obsluhou požiadaviek v rámci aktívnej transakcie. Rozhranie záloh a prenosu využíva Web Crypto SHA-256 v bezpečnom kontexte. `checkAvailability()` skúsi databázu reálne otvoriť. Produkčné rozhranie zobrazuje typované slovenské chyby a podľa stavu ponúka opakovanie alebo export dostupných údajov. Pri nedostupnej databáze nevzniká automatický náhradný zápis. `estimateCareerStorage()` vráti odhad pre celý pôvod webu alebo `null`. `requestCareerPersistence()` rozlišuje schválenie, odmietnutie a nedostupnosť. Politiku kvót, vypratávania a trvalého uloženia určuje prehliadač. Rovnaké rozhranie je navrhnuté pre Chromium, Firefox a Safari vrátane iOS. Natívny test prebehol v Chromium 156. Firefox a Safari vrátane súkromného režimu iOS zostávajú na manuálne overenie.

`npm run test:storage-browser` používa Playwright dostupný v prostredí cez `SBL_PLAYWRIGHT_MODULE` alebo rozlíšiteľný ako `playwright`. `SBL_STORAGE_BROWSER` volí `chromium`, `firefox` alebo `webkit`. Pre systémový prehliadač slúži `SBL_STORAGE_BROWSER_PATH`. Test vytvára náhodne pomenované databázy v izolovanom kontexte na loopback pôvode. Prehráva jedinú sezónu a porovnáva celý stav aj odvodenú sezónnu históriu. Snímka obsahovala 314 zápasov, 132 inštancií a 490 finančných odkazov. Export mal **2 068 945 B UTF-8**. Test overuje aj poškodený stav a zálohu, konverziu schémy, blokovanie iným pripojením, preteky dvoch zápisov, zastaranú revíziu a rollback pri prerušení či simulovanej chybe kvóty v natívnej transakcii. Odpoveď pri skutočnom zaplnení disku nebola overená. Chromium poskytlo odhad úložiska a v izolovanom kontexte odmietlo trvalé uloženie.

Existujúcich 123 doménových testov prešlo. Bežný produkčný build zastavilo sťahovanie fontov Manrope a Barlow Condensed cez proxy s HTTP 403. Náhradný produkčný build prešiel a vygeneroval všetkých 172 stránok. Použil testovací mechanizmus Next.js `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` a tie isté rodiny WOFF2 z dočasnej lokálnej kópie Fontsource. Aplikácia ani jej závislosti sa kvôli tomu neupravovali.

Výsledky produkčnej migrácie, vrátane obnovenia stránky počas prechodu, sú v [migračnej správe](STORAGE_MIGRATION_REPORT.md).
