# RLS a integrita · fáza 8.3

## Rozsah prístupu

| Identita | Čítanie |
| --- | --- |
| Anonymná | Publikovaný globálny katalóg a výsledky či súhrn verejnej ligy |
| Aktívny divák ligy | Verejné údaje a publikované výsledky členskej ligy |
| Manažér s aktívnym mandátom | Tie isté údaje, vlastný profil a kariéra a projekcie vlastného klubu |
| Komisár bez mandátu | Výsledky členskej ligy a vlastné údaje. Prístup do súpisky, financií a skautingu vyžaduje mandát |
| Pracovník a plánovač | Úzke interné granty pre databázové základy príkazov a revízií, skupinové roly bez prihlasovania |

Klientské roly majú iba povolené SELECT granty. Súbory schémy výslovne odoberajú granty aj roli `service_role` pre objekty tejto fázy. Politiky kontrolujú údaje z aktuálnych riadkov členstva a mandátu pri každom dotaze. Funkcie `SECURITY DEFINER` majú prázdny `search_path`, kvalifikované odkazy a explicitného príjemcu oprávnenia. Interná schéma nemá prístupové granty pre klienta a Data API ju nevystavuje.

## Overené scenáre

PostgreSQL 17.12 vykonal obe migrácie na čistej databáze. Dve ligy a štyri syntetické účty pokryli anonymný prístup, člena, správcu klubu, komisára bez mandátu a diváka. Testy overili odobranie prístupu pri rovnakej identite JWT po revokácii členstva alebo ukončení mandátu. Zároveň zamietli priame zmeny výsledkov, atribútov, XP a hotovosti, čítanie seedov či potenciálu a vytvorenie konkurenčnej ligy z osobnej importovanej kariéry.

Databáza odmietla odchovanca v cudzom klube, ligového hráča v cudzej lige, duplicitnú aktívnu inštanciu v jednom klube a prekrývajúce sa kontrakty. Viac klubov mohlo vlastniť samostatné inštancie spoločného hráča. Výsledok vyžadoval oba uzamknuté podklady. Testy odmietli duplicitné mzdové povinnosti, dvojité účtovanie, cudzí ročník dokladu, prepísanie účtovnej knihy a výdavok nad hotovosť. Pokus zapísať náklad zlyhal atomicky aj po predchádzajúcej položke v tom istom zápise.

Samostatné spojenia potvrdili iba jeden commit pri rovnakej revízii. Počas čakania mohla druhá liga zapisovať nezávisle. Pri súbehu s revokáciou neprešiel čakajúci príkaz, keď revokácia získala zámok prvá.

## Overenie HTTP a hranica pokrytia

Samostatný PostgREST 14.3 nad PostgreSQL 17 prešiel testom povolených schém, anonymného čítania a odmietnutia zápisu. Dva podpísané testovacie JWT videli iba financie príslušnej ligy. Test používal izolovanú databázu s minimálnym rozhraním kompatibilným s `auth.uid()`.

Plný štart Supabase CLI 2.75.0 sa v Cloud prostredí nedokončil. Predvolený ECR register vrátil HTTP 403. Pri oficiálnom obraze z Docker Hubu zlyhala registrácia vrstvy v Docker VFS s `no space left on device`. Test režimu `supabase` vrátane skutočnej schémy Auth a gateway sa preto musí uskutočniť na hoste s dostupnými obrazmi a dostatočnou kapacitou Docker úložiska. Staging nebol nasadený. [Postup](SUPABASE_SETUP.md)

## Otvorené kroky pred 8.4

Budúce serverové spojenie musí overiť aktéra pred volaním privilegovanej funkcie. V databáze platí hranica medzi rolami, no pracovník je dôveryhodná interná identita s prístupom k interným údajom. Použitie potvrdeniek pre autorizovaný retry, transakčná koordinácia celého príkazu, odvodenie nepriehľadných verejných identifikátorov, plnenie projekcií a kontrola úniku cez ceny či replay patria do nasledujúcej fázy.

## Regresie offline hry

Všetkých 165 testov hry prešlo. Lint, TypeScript a regresie IndexedDB v Chromiu prešli vrátane archívov a prechodu sezóny. Priamy build zastavilo nedostupné sťahovanie fontov Barlow Condensed a Manrope. Produkčný build s lokálnymi súbormi rovnakých fontov vygeneroval všetkých 179 stránok. Kód hry a fontov sa touto fázou nemenil.
