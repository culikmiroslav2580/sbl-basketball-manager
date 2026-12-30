# Stav projektu

SBL Basketball Manager je lokálna viacsezónna basketbalová kariéra, ktorá začína sezónou 2026/27 a výberom z 11 klubov. Nová kampaň začína s 750 000 € a prázdnou súpiskou.

- **Súpiska a trh** zahŕňajú 146 hráčov, 11 kapitánov, podpisy zmlúv, nomináciu, percentilový rating a históriu cien po kolách.
- **Taktika a zápasy** zahŕňajú päťku na palubovke, lavičku, rotácie, tímovú a hráčsku energiu, simuláciu a prehrávanie uložených zápasových udalostí.
- **Herný kalendár** zobrazuje mesačný rozpis a sedem dní na dashboarde. Kariéra začína 24. septembra 2026, príprava sa hrá v stredu a sobotu a regenerácia beží pri manuálnom posune herného dňa. [Kalendár a migrácia](GAME_CALENDAR.md).
- **Herný svet** obsahuje desať AI klubov so samostatnými tímami a manažérmi. Zápasy a tabuľka používajú herné súpisky oboch strán. [Architektúra sveta](GAME_WORLD_ARCHITECTURE.md).
- **Financie a tabuľka** zobrazujú prípravný turnaj, jeho jednorazovú odmenu a samostatné ligové zúčtovanie.
- **Individuálny tréning** na `/hra/trening` ukladá samostatné plány, XP a zmeny atribútov každej hráčskej inštancie. [Pravidlá](PLAYER_DEVELOPMENT.md) · [Audit](TRAINING_BALANCE_REPORT.md).
- **Forma a zdravie** na `/hra/zdravie` sledujú pripravenosť hráčov, morálku, simulované zranenia a návrat do rotácie. [Pravidlá](PLAYER_WELLBEING.md) · [Audit](INJURY_BALANCE_REPORT.md).
- **Trénerský personál** na `/hra/personal` spravuje šesť platených pozícií a samostatnú mzdovú rezervu. [Pravidlá](COACHING_STAFF.md) · [Audit](COACHING_BALANCE_REPORT.md).
- **Klub** má šesť centier s piatimi stupňami vylepšení a karty Star Player a Top Prospect.

Oficiálne zápisy SBA sú priradené k 134 aktuálnym a 51 minuloročným profilom. Pri chýbajúcich údajoch sa zobrazuje predbežné hodnotenie alebo prázdny stav. Herný potenciál sa zobrazuje ako simulované rozpätie podľa dostupných dokladov. Podrobnosti sú v [hráčskom systéme](player-system.md) a [prehľade chýbajúcich dát](player-data-gaps.md).

Kariéra sa ukladá lokálne v prehliadači. Od fázy 5.3.2 je primárnym úložiskom IndexedDB. Migrácia ponechá pôvodné localStorage údaje aj zálohy. Existujúce zmluvy zachovávajú dohodnuté mzdy. Týždenné požiadavky pri nových ponukách sa prepočítavajú na mesačné mzdy. Od fázy 6.0.1 výplaty spracúva virtuálny kalendár pre používateľa aj AI.

## Fáza 9.0.1 · Rozhranie kariéry

Prehľad kariéry zvýrazňuje najbližší zápas, pripravenosť mužstva a manuálny posun herného času. Nový manažér dostane pri prázdnej súpiske priamy vstup na hráčsky trh a prehľad prvých krokov. Zdieľaná herná hlavička zobrazuje sezónu, dátum, disponibilné financie, energiu a nové skautské reporty. Kompaktná navigácia zachováva všetkých 18 herných sekcií a na menších displejoch sa otvára v samostatnom menu. Zmeny fungujú s existujúcimi kariérami. [Rozsah a overenie](UI_REDESIGN_PHASE_9_0_1.md).

## Fáza 4.0 · Základná časť

Kariéra po príprave pokračuje do základnej časti 2026/27 so 165 zápasmi v 33 virtuálnych kolách. Po 22. kole sa tretia séria nasadí podľa tabuľky. Hra archivuje výsledky, ligové účtovanie a štatistiky klubových inštancií. Po sezóne vypočíta kvalifikáciu. Kvalifikované kluby pokračujú do vyraďovacej časti.

Prechod zachováva virtuálny deň, kontrakty, energiu, klubové vylepšenia aj predchádzajúce výsledky. Spustenie ligy vytvorí samostatnú zálohu. [Ligová sezóna a ukladanie](LEAGUE_SEASON.md) · [Pravidlá a zdroje](COMPETITION_RULES.md) · [Výsledky 110 simulovaných sezón](LEAGUE_SIMULATION_REPORT.md).

## Zápasový engine 0.3

Nové zápasy používajú atribúty odvodené zo zdrojovaných hráčskych zápisov a odhady označené podľa dostupnosti dát. Simulátor zohľadňuje konkrétneho strelca, rotáciu, kondíciu, taktiku a pokračovanie držania po útočnom doskoku. Staré zápasy zostávajú čitateľné v pôvodnej verzii a podpísané zmluvy zachovávajú dohodnuté ceny. Výsledky párových simulácií, porovnanie so SBA a otvorené odchýlky sú v [správe o kalibrácii](MATCH_ENGINE_CALIBRATION.md).

## Fáza 4.1 · Play-in, play-off a titul

Sekcia Play-off zobrazuje samostatný play-in, pevný pavúk, odohrané zápasy a majstra. Vyradený používateľ môže dosimulovať zvyšok sezóny. Výsledky, účtovanie a hráčske štatistiky majú oddelené súťažné prehľady. Sezónny súhrn zahŕňa titul, umiestnenie a herné ocenenia. [Play-off](PLAYOFF_SYSTEM.md) · [História](SEASON_HISTORY.md) · [Audit](PLAYOFF_SIMULATION_REPORT.md).

## Fáza 5.0 · Individuálny rozvoj

Virtuálny kalendár spracúva tréning používateľa aj AI. Odohraný zápas prideľuje samostatné XP za minutáž a výkony. OVR na profile vychádza z realizovaných rozdielov oproti podpisu a jeho vývoj zachytávajú posledné tréningové a zápasové míľniky. Staršie kariéry získavajú XP od nových udalostí.


## Fáza 5.1 · Forma, morálka a zranenia

Každá inštancia má vlastnú formu, morálku a limitovanú históriu zdravia. Hra pri posune dňa spracúva regeneráciu a návrat do záťaže. Pokiaľ zranenia rozbijú nomináciu, používateľ môže zostaviť novú rotáciu z dostupných hráčov. Pri nevyhnutnej kontumácii sa termín uzavrie aj bez odohraných minút.


## Fáza 5.2 · Personál a potenciál

Používateľ aj AI môžu zamestnať simulovaných trénerov za rovnakých finančných podmienok. Personál podporuje prípravu, tréning, regeneráciu a morálku. Fáza 6.0.1 doplnila výplaty z mzdovej rezervy. [Herný potenciál](PLAYER_POTENTIAL.md) ovplyvňuje náročnosť individuálneho rozvoja. Klubové karty rozlišujú katalógovú súpisku od zmluvných hráčov kariéry.

## Fáza 5.3.1 · Architektúra IndexedDB

Asynchrónne rozhranie pre kariéry má samostatný IndexedDB adaptér so siedmimi kolekciami, transakčnou kontrolou revízie, zálohami a overeným prenosovým formátom. Produkčná hra naďalej používa existujúce localStorage. Test v reálnom Chromium porovnal kompletnú sezónu vrátane tréningu, personálu a play-off po uložení, importe a obnove. [Audit a overenie](STORAGE_ARCHITECTURE.md) · [Schéma](INDEXEDDB_SCHEMA.md) · [Plán migrácie](STORAGE_MIGRATION_PLAN.md).

## Fáza 5.3.2 · Bezpečná migrácia kariéry

Po potvrdení zatvorenia ostatných kariet sa existujúca kariéra skopíruje a overí pred aktiváciou IndexedDB. Prerušený prechod sa dá zopakovať. Konflikt so starým klientom pozastaví zápisy a umožní samostatne exportovať obe dostupné kópie. Nové kariéry a ďalšie zmeny sa ukladajú transakčne. [Migračný protokol](STORAGE_MIGRATION_PLAN.md) · [Overenie](STORAGE_MIGRATION_REPORT.md).

## Fáza 5.3.3 · Správca kariér

Správca na `/kariery` zobrazuje samostatné uloženia. Podporuje pomenovanie, prepínanie, kopírovanie, export a overený import súborov `.sblsave`, manuálne zálohy, obnovu a potvrdené vymazanie. [Správa kariér](CAREER_MANAGER.md) · [Overenie](CAREER_MANAGER_TEST_REPORT.md).

## Fáza 5.3.4 · Záťažové overenie úložiska

Chromium overilo objem 1, 5, 10, 20 a 50 dokončených sezón uložených ako samostatné kariéry. Porovnanie indexov pri zápise odstránilo zbytočné prepisovanie nezmenených záznamov. [Merania a integrita](STORAGE_STRESS_TEST_REPORT.md) · [Plán úložiska pre viac sezón](MULTI_SEASON_STORAGE_PLAN.md).

## Fáza 6.0.1 · Účtovníctvo a výplaty

Používateľ a všetky AI kluby zúčtovávajú výplaty podľa virtuálneho kalendára. Spoločná finančná kniha prepája existujúce doklady so skutočnými platbami a zobrazuje cash flow, rezervy a dlhy. [Kniha](FINANCIAL_LEDGER.md) · [Výplaty](PAYROLL_SYSTEM.md) · [Audit](PAYROLL_BALANCE_REPORT.md).

## Fáza 6.0.2 · Sponzori, fanúšikovia a predaj

Komerčný manažment na `/hra/komercia` spravuje fiktívnych sponzorov, vstupné, hernú návštevnosť, predaj a marketing. Účtovanie je spoločné pre používateľa a AI a nadväzuje na existujúce mzdy a súťažné doklady. [Sponzori](SPONSORSHIP_SYSTEM.md) · [Komerčná ekonomika](COMMERCIAL_ECONOMY.md) · [Audit](COMMERCIAL_BALANCE_REPORT.md)

## Fáza 6.0.3 · Prestupy, kontrakty a hodnota hráčov

Prestupová kancelária na `/hra/prestupy` spravuje ponuky fiktívneho externého trhu, odchody a mzdové rokovania. Kluby vlastnia nezávislé inštancie. Pri predaji sa pôvodný kontrakt archivuje s progresom a štatistikami. Pri opätovnom podpise sa vytvorí nová generácia. Financie zobrazujú realizovanú prestupovú bilanciu a hodnotu aktívnej súpisky. [Prestupy](TRANSFER_SYSTEM.md) · [Kontrakty](CONTRACT_MANAGEMENT.md) · [Oceňovanie](PLAYER_VALUATION.md) · [Audit](TRANSFER_BALANCE_REPORT.md)

## Fáza 6.0.4 · Jednosezónna ekonomika a hodnota domácich hráčov

Nový podpis zohľadňuje strategickú hodnotu domácich hráčov. Pri prestupe dostáva väčšiu váhu skutočný rozvoj, podmienky pôvodných ponúk ostávajú zachované. Citlivosť na vstupné reaguje na formu, fanúšikov a fázu súťaže. Kalibrácia oddelila prestupovú maržu, mzdy, športový prínos a uvoľnené záväzky. [Audit](GLOBAL_ECONOMY_BALANCE_REPORT.md) · [Domáci hráči](DOMESTIC_PLAYER_VALUATION.md) · [Koeficienty](ECONOMY_CONFIGURATION.md)

## Fáza 6.1.1 · História klubu a archív sezóny

Na `/hra/historia` možno archivovať ukončený ročník a otvárať jeho súhrn, tabuľku, ocenenia, financie a zápasy. Archív má vlastné nemenné rámce, revízne chránenú zálohu a prenosný export. [Architektúra](MULTI_SEASON_ARCHITECTURE.md) · [Schéma](SEASON_ARCHIVE_SCHEMA.md) · [Záťažový test](SEASON_ARCHIVE_TEST_REPORT.md)

## Fáza 6.1.2 · Viacsezónna kariéra

Po finále môže používateľ na `/hra/sezona` skontrolovať uzávierku a potvrdiť vstup do letnej prestávky. IndexedDB v jednej revízne chránenej transakcii pripojí nemenný archív, uloží obnovovací bod a aktivuje nový ročník. Všetkých 11 klubov prenáša skutočnú hotovosť, hráčske inštancie a platné zmluvy. Počas prestávky pokračujú mzdy, spracovanie končiacich zmlúv, tréning a rokovania až do štartu simulovanej prípravy. [Prechod](SEASON_ROLLOVER.md) · [Prestávka](OFFSEASON_SYSTEM.md) · [Výsledky](MULTI_SEASON_TEST_REPORT.md)

## Fáza 6.1.3 · Starnutie a kariéra hráčov

Hráčske inštancie sa rozvíjajú a starnú vo virtuálnom kalendári. Tréningové XP, historické zmluvy a zápasy zostávajú viazané na inštancie. Profil zobrazuje zdrojovaný vek alebo simulovanú fázu a história klubu eviduje ukončené kariéry. [Krivky](PLAYER_AGING_SYSTEM.md) · [Životný cyklus](PLAYER_CAREER_LIFECYCLE.md) · [Overenie](AGING_BALANCE_REPORT.md)

## Fáza 6.1.4 · Dlhodobý audit

Audit ukončil 105 sezón, vrátane ročníka 2045/46 v záťažovej kariére. Overil 1 155 klubových uzávierok a prenos kariéry s 20 skutočnými archívmi. Oprava validátora umožnila uložiť existujúce vekovo predĺžené zranenia. Ekonomické koeficienty ostali rovnaké. Výsledky zaznamenávajú rast uloženia, postupné starnutie hráčskeho trhu a dôsledky rozdielnych manažérskych politík. [Simulácie a úložisko](LONG_TERM_SIMULATION_REPORT.md) · [Ekonomika](LONG_TERM_ECONOMY_BALANCE.md) · [Generačná obmena](PLAYER_GENERATION_REQUIREMENTS.md)

## Fáza 7.1 · Generačná obmena

Od prvého ďalšieho ročníka pripája kariéra vlastné deterministické kohorty po šiestich fiktívnych hráčoch. Trh odlišuje pôvodné identity a nové talenty. Nezávislé hráčske inštancie používajú existujúce zmluvy, tréning, starnutie a nomináciu. [Systém generovania](PLAYER_GENERATION_SYSTEM.md) · [Archetypy](GENERATED_PLAYER_ARCHETYPES.md) · [Kalibrácia](GENERATION_BALANCE_REPORT.md)

## Fáza 7.2 · Skauting

Kancelária na `/hra/skauting` spravuje 24 fiktívnych skautov, tri platené úrovne reportov a zoznam sledovaných hráčov. Trh a nábor AI používajú odhady vlastného klubu. Reporty sa dokončujú vo virtuálnom kalendári a prenášajú sa v uloženiach kariéry. Izolovaná vzorka 12 000 talentov a 45 párovaných sezón sú v kalibračnom reporte.

[Systém skautingu](SCOUTING_SYSTEM.md) · [Informačný model](SCOUTING_INFORMATION_MODEL.md) · [Kalibrácia](SCOUTING_BALANCE_REPORT.md)

## Fáza 7.3 · Mládežnícka akadémia

Akadémia na `/hra/akademia` spravuje fiktívnych odchovancov vlastného klubu, individuálne plány, časované skautské reporty, náklady a prehľad pripravenosti. Výstavba využíva doterajšie klubové vylepšenie. Prevádzka sa účtuje v existujúcej finančnej knihe.

[Pravidlá akadémie](YOUTH_ACADEMY.md) · [Kalibrácia](ACADEMY_BALANCE_REPORT.md)

## Fáza 7.4 · Postup odchovancov

Pripravený odchovanec môže z akadémie podpísať prvý profesionálny kontrakt. Zachová progres a klubovú identitu. AI používa rovnaké podmienky a akadémia sleduje podpisy, zastúpenie v A-mužstve aj priamu finančnú návratnosť.

[Pravidlá postupu](ACADEMY_GRADUATION.md) · [Integračný audit](ACADEMY_INTEGRATION_REPORT.md)

## Fáza 7.5 · Záverečný audit singleplayera

Tri desaťsezónne páry a dvadsaťsezónna záťažová kariéra uzavreli 80 ročníkov. Audit potvrdil účtovnú kontinuitu, praktické využitie odchovancov a prenos sezónnych archívov. Koeficienty sa nemenili. Otvorenými oblasťami pred multiplayerom sú vyúčtovanie kontumácií, obnova súpisiek v kríze a veľkosť prenositeľných kariér.

[Rovnováha singleplayera](FINAL_SINGLEPLAYER_BALANCE.md) · [Rozvoj mladých](YOUTH_DEVELOPMENT_BALANCE.md) · [Pripravenosť](SINGLEPLAYER_READINESS_REPORT.md)

## Fáza 8.1 · Návrh multiplayera

Audit navrhuje samostatný asynchrónny pilot nad Next.js, Supabase Auth a PostgreSQL. Server prijíma overené príkazy a publikuje autorizované projekcie. Lokálny singleplayer, mechaniky a formát uloženia ostávajú zachované. Schéma, RLS a prevádzkové čísla sú návrhy pre ďalšie fázy.

[Architektúra](MULTIPLAYER_ARCHITECTURE.md) · [Dátový model](DATABASE_SCHEMA_DESIGN.md) · [Bezpečnosť](SECURITY_THREAT_MODEL.md) · [Plán](MULTIPLAYER_ROADMAP.md) · [Náklady](INFRASTRUCTURE_COST_ESTIMATE.md)

## Fáza 8.2 · Doménová vrstva a herné príkazy

Lokálne herné zápisy prechádzajú typovanými príkazmi verzie 1 a pôvodnou transakčnou hranicou IndexedDB. Príkazy používajú existujúce pravidlá a výpočty. Explicitné projekcie oddeľujú verejnú ligu, vlastnú súpisku, financie a skautské odhady. Formát lokálnych kariér ostáva kompatibilný. Sieťová autentifikácia, serverové potvrdenky a ligový agregát pre viacerých manažérov patria do ďalších fáz.

[Doménová architektúra](DOMAIN_ARCHITECTURE.md) · [Kontrakty](GAME_COMMAND_CONTRACTS.md) · [Regresie](DOMAIN_PARITY_REPORT.md)

## Fáza 8.3 · PostgreSQL a bezpečnosť databázy

Izolovaná databázová vrstva obsahuje migrácie PostgreSQL 17, Supabase konfiguráciu, čítacie projekcie s RLS, zložené ligové referencie, celočíselnú účtovnú knihu a podmienené revízie. Lokálna hra naďalej používa IndexedDB. Nasledujúca fáza prepojí serverovú identitu, typované príkazy a databázové transakcie.

[Lokálne spustenie a staging](SUPABASE_SETUP.md) · [Dátové migrácie](DATABASE_MIGRATIONS.md) · [Overenie RLS](RLS_SECURITY_REPORT.md)

## Fáza 8.4.1 · Autoritatívne spracovanie príkazov

Interný Command Service vykonáva podpis hráča, nomináciu a tréningový plán nad pôvodnou doménou. PostgreSQL transakcia spája revíziu, snímku, účtovný zápis, potvrdenku a outbox. Pilot drží jediný riadený klub na ligu v prípravnej fáze. Spoločný ligový agregát patrí do 8.4.2.

[Command Service](SERVER_COMMAND_SERVICE.md) · [Transakčné testy](COMMAND_TRANSACTION_REPORT.md)

## Fáza 8.4.2 · Autoritatívny ligový agregát

Server inicializuje 11 klubov s prázdnymi súpiskami a samostatnými otváracími dokladmi. Kluby zdieľajú sezónu, kalendár a katalóg. Príkazy kontrolujú klubovú aj kalendárnu revíziu, vlastníctvo inštancie a aktuálny mandát. Spoločné odohrávanie zápasov ostáva ďalšou etapou.

[Agregát](LEAGUE_AGGREGATE.md) · [Inicializácia ligy](LEAGUE_INITIALIZATION.md) · [Testy integrity](LEAGUE_INTEGRITY_REPORT.md)

## Fáza 8.4.3 · Autoritatívny kalendár a zúčtovanie

Spoločný serverový kalendár spracúva denné udalosti a termíny prípravy, ligy, play-in a play-off. Pracovník používa časovo obmedzené prenájmy, uzamknuté vstupy a pôvodný zápasový engine. Výsledky, klubové účinky a tabuľka sa potvrdzujú v jednej transakcii.

[Kalendár](SERVER_GAME_CALENDAR.md) · [Plánovač](MATCH_SCHEDULER.md) · [Overenie](MATCH_SETTLEMENT_REPORT.md)

## Fáza 8.4.4 · Bezpečné serverové čítanie

Interné služby vracajú explicitné ligové a klubové DTO s nepriehľadnými identifikátormi. Každé čítanie overuje aktuálne členstvo a pri súkromných klubových údajoch aj platný mandát. Potvrdené zápasy sa sprístupňujú z autoritatívnych tabuliek a oznámenia sa dajú idempotentne obnoviť z outboxu. Verejná sieťová vrstva patrí do neskoršej fázy.

[Čítacie modely](SERVER_READ_MODELS.md) · [Informačná izolácia](INFORMATION_ISOLATION_REPORT.md) · [Konzistencia projekcií](PROJECTION_CONSISTENCY_REPORT.md)

## Fáza 8.4.5 · Integračný a bezpečnostný audit servera

V izolovanom PostgreSQL sa ukončil celý serverový ročník a súbežne prešlo kolo druhej ligy. Audit overil revokácie, jednorazové zúčtovanie, zotavenie úloh a obnovu oznámení. Opravené boli dve časové medzery pri kontrole mandátu a uzávierky. Príkazová rola má užšie práva pri čítaní citlivých tabuliek. Supabase Auth, autorizované sieťové rozhranie a serverový sezónny prechod zostávajú podmienkami pilotu.

[Integračný audit](SERVER_INTEGRATION_REPORT.md) · [Bezpečnostný audit](MULTIPLAYER_SECURITY_AUDIT.md) · [Kontrolný zoznam pilotu](ONLINE_PILOT_READINESS.md)

## Fáza 8.5.1 · Supabase Auth a online účty

Online sekcia obsahuje registráciu v schválenom testovacom prostredí, overenie e-mailu, prihlásenie, odhlásenie, obnovu hesla a profil. Serverový resolver kontroluje podpis JWT aj platnosť relácie v Supabase. Klientsky prístup k pomocným projekciám s internými identifikátormi je odobratý. Lokálny režim je dostupný bez účtu.

[Architektúra](AUTH_ARCHITECTURE.md) · [Online účty](USER_ACCOUNT_SYSTEM.md) · [Overenie](AUTH_SECURITY_REPORT.md)

## Fáza 8.5.2 · Súkromné ligové lobby

Súkromná liga začína s 11 voľnými klubmi a komisárom bez mandátu. Pozvánkou vzniká členstvo v lige. Komisár a manažéri si pred štartom vyberajú alebo menia klub za rovnakých podmienok. Súbeh rieši databázová transakcia a pri internom štarte kalendára sa neobsadené kluby zapíšu pod správu AI. Kompletné online rozhodovanie AI a automatický štart podľa harmonogramu patria do ďalšej fázy.

[Lobby](MULTIPLAYER_LOBBY.md) · [Pozvánky](LEAGUE_INVITATION_SYSTEM.md) · [Overenie](LEAGUE_MEMBERSHIP_REPORT.md)

## Singleplayer · Náborový plán a pripravenosť tímu

Na `/hra/supiska` je deterministický plán pre 5, 8 alebo 12 dostupných hráčov, ktorý rešpektuje podpisové pravidlá, celkové rezervované mzdy a limit legionárov. Nové filtre a upozornenia pomáhajú pri príprave tímu; existujúci príkaz opravy nominácie vytvorí platnú rotáciu. Bez zmien ekonomických pravidiel, formátu uloženia alebo online režimu. [Pravidlá a overenie](RECRUITMENT_READINESS.md).

Financie zobrazujú aj 30-, 60- a 90-dňový výhľad hotovosti pri už uzatvorených mzdových záväzkoch. Výhľad nezahŕňa žiadne nové príjmy ani ostatné výdavky.

## Singleplayer · Zápasový deň a manažérsky prehľad

Hlavný prehľad vedie používateľa k ďalšiemu kroku, predzápasová obrazovka porovnáva zaznamenanú formu tímov a rýchle taktické voľby používajú existujúce pravidlá únavy bez zmeny rotácie. Prehrávanie zobrazuje priebeh skóre, preskakovanie štvrtín a záverečné tímové štatistiky. [Dokumentácia a overenie](MATCHDAY_EXPERIENCE.md).

## Singleplayer · Analýza mužstva, tréning a sezónne výkony

Manažér vidí pokrytie piatich prirodzených pozícií, môže porovnať troch hráčov vrátane nákladov na zmluvy a uložiť platnú prirodzenú päťku. Sedemdňový tréningový plán pridáva odporúčanie regenerácie podľa existujúcich pravidiel záťaže. Prehľad sezóny zobrazuje bilanciu, formu, postupovú zónu aj klubové rekordy z uložených zápasov. [Pravidlá a overenie](ROSTER_INTELLIGENCE.md).

## Singleplayer · Spoločný trh a pozičné zápasy

Nové lokálne kariéry používajú výlučné vlastníctvo hráča, spoločný voľný trh s rotujúcim AI náborom, rozšírený fiktívny model hráčov a verziovaný zápasový engine 0.4-position s pozičnou penalizáciou a základnou výhodou vlastnej palubovky. Existujúce kariéry zostávajú na predchádzajúcich pravidlách; nezmenený online režim a karty. [Pravidlá, obmedzenia a reprodukcia](EXCLUSIVE_MARKET.md).

## Singleplayer · Zápasový engine 0.5-tactical

Nové lokálne kariéry používajú skutočnú päťku po jednotlivých minútach, pozične vhodné automatické rotácie, taktický matchup aktuálnych hráčov, únavu a tímové fauly. Pribudli trojbodové trestné hody, and-one a tímový bonus po štyroch fauloch. Staré kariéry zachovávajú verzie 0.3 a 0.4. [Pravidlá, obmedzenia a reprodukcia](TACTICAL_ENGINE.md).


## Singleplayer · Hadovitý úvodný draft a unikátne vlastníctvo

Nové lokálne kariéry (`generation.version: 3`) pridelia všetkým 11 klubom po 10 hráčov v spoločnom hadovitom drafte; používateľ dostane automatický káder, na spoločnom trhu zostane 36 hráčov zo 146. Rozpočtové pravidlá platia pre všetkých; register blokuje duplicity a overuje históriu, akadémiu a draft aj pri načítaní. Staré uloženia zostávajú nezmenené. [Pravidlá, obmedzenia a reprodukcia](OPENING_DRAFT.md).

## Singleplayer · Klubové prestupy a konkurenčné zmluvy

Kariéry s úvodným draftom umožňujú nákup a predaj hráčov medzi konkrétnymi klubmi s párovým účtovným dokladom, zachovaním rozvoja a kontrolou vlastníctva. AI posudzuje klubové nákupy aj konkurenčné mzdy; manažér môže ponúknuť mzdový bonus do 30 %. Katalóg 3.3 doplnil 40 pozícií na základe profilov FIBA (56/146 overených). [Pravidlá, obmedzenia a reprodukcia](CLUB_TRANSFERS.md).

## Singleplayer · Rokovanie o prestupe a spokojnosť s minutážou

Manažér môže navrhnúť prestupovú cenu, získať protinávrh a potvrdiť dohodnutú cenu. Nový zmluvný model herného času sleduje osem posledných spôsobilých zápasov, nespokojnosť ovplyvní výkon a dlhodobý nedostatok minút vytvára žiadosť o prestup. AI žiadosti zohľadňuje pri rotácii, predaji a cene. [Pravidlá, obmedzenia a reprodukcia](PLAYER_SATISFACTION.md).
