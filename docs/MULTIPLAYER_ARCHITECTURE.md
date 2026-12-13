# Architektúra multiplayera · fáza 8.1

## Audit existujúceho projektu

| Oblasť | Dnešný zdroj pravdy a hranica | Rozhodnutie pre server |
|---|---|---|
| Next.js 16.4.6 | `src/lib/career.ts` vytvára IndexedDB repository, spravuje lokálny výber kariéry a spúšťa `mutateCareer` s klientským transformačným callbackom. | Lokálny tok ostáva na `/hra`. Online rozhranie dostane samostatné adaptéry a priestor `/online`. |
| IndexedDB a CareerRepository | Schéma 4 drží revízne chránenú snímku, indexy, zálohy a zapečatené archívy. `saveCareer` prijíma celý klientsky stav. | Rozhranie ostáva lokálnym kontraktom. Online služba prijíma typované herné príkazy a vracia projekcie. |
| Stav hry | `CampaignCareer` obsahuje používateľský klub a `world.clubs` ako AI. Denný cyklus, príprava a prechod sezóny závisia aj od používateľského klubu. | Serverová liga má jednu autoritatívnu časovú os a rovnocenné kluby. Extrahovať výpočty a pravidlá z orchestrácie používateľ verzus AI. |
| Engine a tréning | `simulation/engine.ts` má verziu `sbl-match-0.3`. `simulation/campaign.ts` odvodzuje seed z ID kariéry a zápasu. `daily-events.ts` vykonáva výplaty, tréning a stav sveta. | Zdieľať deterministické doménové jadro. Server načíta vstupy, zamkne nominácie a súkromne pridelí seed. Výstupy aj verzie sa zaznamenajú. |
| Ekonomika | `financial-ledger.ts` skladá účtovnú knihu z podpisov, výplat, zápasov a ďalších podkladov. `payroll.ts` vedie herný deň výplat. | Zapísať účinky príkazu do nemennej účtovnej knihy s unikátnym zdrojom. Zostatok a rezervy aktualizovať v tej istej transakcii. |
| Archívy | `season-archive.ts` pečatí manifest a rámce. Lokálne exporty v2 obsahujú stav aj celé archívy a SHA-256. | Normalizovať aktívnu časť. Historické zápasy, zmluvy a finančné zápisy sa načítavajú po častiach. Veľké prehrávania ukladať ako súkromné objekty. |

Jadro sa najprv oddeľuje cez testy zhody. Lokálna hra naďalej funguje offline vrátane importu, obnovy, vlastnej časovej osi a existujúceho formátu. Online odhlásenie alebo chyba služby nemení lokálny IndexedDB. Rozpočet 750 000 €, mzdové stropy, pravidlá vlastníctva a šesť legionárskych miest ostávajú vstupnými pravidlami návrhu. Špecifiká zabezpečenia nemajú meniť výsledky lokálnych kariér.

## Navrhovaný tok

1. **Supabase Auth** spravuje účty a vydáva relácie. Next.js overí reláciu serverom a pred operáciou overí aktívne členstvo v lige a mandát ku klubu.
2. **Next.js Route Handlers s Node runtime** prijímajú príkazy, napríklad `signPlayer`, `submitLineup`, `startScouting` a `acceptOffer`. Povolené vstupy sú voľba hráča, ponuky či plánu, očakávaná revízia a identifikátor požiadavky. Odpoveď obsahuje iba povolené údaje a serverovú revíziu.
3. **PostgreSQL** drží časovú os, súpisky, stav tréningu, financie a výsledky. Krátke príkazy prejdú jednou transakciou. Cez pooler beží obmedzený SQL účet. Bežný webový proces nemá úlohu vlastníka DB.
4. **Plánovač a pracovníci** dávkujú virtuálne dni a kolá. Plánovač zaradí jedinečnú úlohu. Pracovník vezme časovo obmedzený prenájom úlohy, vypočíta výsledok z uzamknutých vstupov mimo dlhej transakcie a zapíše ho až po kontrole revízie, stavu a tokenu prenájmu. Nasadenie môže využiť Supabase Cron na zaradenie úloh a oddelený Node proces na simuláciu.
5. **Čítací model** poskytuje tabuľku, výsledky, vlastnú súpisku a skautské odhady. Aktualizácie cez polling alebo súkromné oznámenia nesú identifikátor a revíziu. Klient si potom načíta autorizované údaje. Súkromný Supabase Storage slúži na archivované prehrávania.

## Multiplayerové režimy

| Kritérium | Asynchrónna liga s termínmi | Synchronizovaná súkromná liga |
|---|---|---|
| Kalendár | Server zverejní termíny v UTC s miestnym zobrazením. Kolo sa uzamkne v termíne. | Hostiteľ naplánuje spoločný blok. Stav prejde do simulácie po pripravenosti všetkých alebo po termíne. |
| Dostupnosť ľudí | Členovia zadávajú pokyny v priebehu okna. Krátka neaktivita používa uloženú taktiku. | Spoločný termín skracuje čakanie, no odpojenie potrebuje ochranný čas, pozastavenie medzi kolami alebo náhradu. |
| Prevádzka | Rozložiť termíny medzi ligy. Žiadna povinná trvalá relácia. | Špičky zápasov a pripojení. Po opätovnom pripojení klient načíta stav podľa revízie. |
| Rozhodnutie | Prvý online pilot s pozvánkami a pevným harmonogramom. | Druhá etapa až po overení obnovy, zastupovania a záťaže. |

Pred uzávierkou server prevezme poslednú platnú nomináciu. Pri zranení alebo neplatnej zostave použije transparentnú automatickú nomináciu podľa rovnakých pravidiel, vrátane limitu legionárov. Bez legálnej päťky sa uplatní pravidlo kontumácie. Navrhovaná tolerancia je dve zmeškané uzávierky pred dočasným prevzatím klubu AI. Po návrate sa človeku vráti mandát od najbližšieho otvoreného kola a klub si zachová stav. Hostiteľ môže navrhnúť zmenu budúceho termínu podľa pravidiel ligy. Už uzavreté kolo je nemenné.

Pilot zachová neexkluzívny nábor a existujúci externý prestupový trh. Ponuky sa zúčtujú iba v stanovených oknách. Priame obchody medzi ľuďmi vyžadujú samostatné pravidlá súhlasu, zúčtovania a prevencie kolúzie. Lokálna kariéra sa môže v budúcnosti zálohovať do oddeleného súkromného priestoru. Vstup do konkurenčnej ligy vytvorí nový serverový stav od schválenej počiatočnej konfigurácie.

[Dátový model](DATABASE_SCHEMA_DESIGN.md) · [Bezpečnosť](SECURITY_THREAT_MODEL.md) · [Implementačný plán](MULTIPLAYER_ROADMAP.md)
