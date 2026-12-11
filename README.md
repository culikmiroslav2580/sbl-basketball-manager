# SBL Basketball Manager

Neoficiálny slovenský basketbalový manažér: Next.js App Router, TypeScript,
Tailwind CSS. Lokálna viacsezónna kariéra so zápasovou simuláciou a ukladaním v prehliadači.
Aktuálny prehľad je v [stave projektu](docs/PROJECT_STATUS.md).

## Vývoj a kontrola

```sh
npm install
npm run dev
npm run lint
npx tsc --noEmit
npm run build
npm run test
npm run test:storage-browser
```

Po produkčnom builde: `npm run start -- --port 3100`.
Manrope sa používa cez `next/font/google` (vrátane latin-ext); pri prvom builde
je potrebné stiahnutie fontu. Prehliadač dostáva fonty z aplikácie.

## Stránky a vizuálny systém

- `/`: úvodná stránka, predstavenie vízie a dostupného dema.
- `/kampan`: geografická mapa, klávesnicou ovládateľné markery a zoznam 11 klubov.
- `/hra`: prehľad kariéry s odkazmi na súpisku, taktiku, zápasy, kalendár, tabuľku, financie a klub.
- `/hra/kalendar`: mesačný rozpis, výsledky, regenerácia a posun herného dňa.
- `/hra/tabulka`: prípravné poradie a po vstupe do ligy tabuľka, program, výsledky, hráčske a tímové štatistiky.
- `src/app/globals.css`: centrálne farebné tokeny a zdieľané triedy.
- `src/components/ui.tsx`: textový wordmark, hlavička, päta a vlastné SVG ikony.
- `src/components/court-art.tsx`: pôvodná SVG kompozícia, žiadne cudzie fotografie.

Farebnosť je návrh produktu, nie oficiálna špecifikácia TIPOS SBL. Klubové logá dodal vlastník projektu; sú uložené lokálne v `public/clubs`.
Ich použitie nevyjadruje sponzorstvo či partnerské prepojenie. Logo TIPOS sa nepoužíva.
Komponent `ClubLogo` používa pre všetky kluby rovnaké rámiky a zachováva proporcie.
Podrobnosti o pôvodných súboroch sú v `public/clubs/README.md`.

## Kluby, mapa a arény

`src/data/clubs.ts` obsahuje stabilné ID, plné názvy miest, domáce arény, odkazy
na zdroje a WGS84 súradnice centier miest. Údaje pre sezónu 2026/27 vychádzajú
zo zadania; nejde o automaticky synchronizovaný živý adresár. Pri premenovaní
klubu zachovať ID, aby zostali funkčné uložené kariéry.

Lokálna hranica Slovenska: Natural Earth v5.1.2, 1:50m, public domain.
Zdroj a spracovanie sú v `src/data/geo/README.md`. Hranica a mestá používajú
rovnakú sférickú Mercatorovu projekciu v `src/lib/slovakia-map.ts`.
Posunuté markery majú spojnicu ku skutočnému bodu mesta. Bratislavské kluby majú
samostatné markery a ovládacie prvky; súradnice nepredstavujú vstupy do arén.

## Rozpočet a spätná kompatibilita

`src/data/game-config.ts` exportuje `INITIAL_BUDGET_EUR = 750000`.
Každá **nová** kampaň používa rovnaký rozpočet, nezávisle od klubu.
Ide o hernú rovnováhu, nie o skutočné klubové financie.

- Nové uloženie: `sbl-manager:campaign:v2`, JSON s `mode: "campaign"`, verziou,
  klubom, sezónou, rozpočtom a časom vytvorenia.
- Pôvodné uloženie: `sbl-manager:demo-club:v1`, samotné ID. Načíta sa bez zápisu
  a zachová si pôvodne zobrazovaný ilustračný rozpočet.
- Nová kampaň má prednosť pred legacy záznamom. Pôvodný kľúč sa nemaže ani nemení.
- Výber na mape alebo v zozname nič neukladá. Novú kariéru vytvorí až tlačidlo
  „PREVZIAŤ KLUB“. Existujúce (aj poškodené) údaje vyžadujú výslovné potvrdenie
  nahradenia v dialógu. Zrušenie nič nemení.
- Budúci online režim musí mať vlastný stav a priestor na ukladanie. Parser
  kampane odmieta záznamy s `mode: "online"`.

## Kontrola v prehliadači

`scripts/check-ui.mjs` overuje tok úvod → mapa → klub → dashboard, všetkých 11
markerov, rozpočty, staré uloženia, potvrdenie nahradenia, chybu úložiska a šírky
320/375/390/768/1024 px. Vytvára snímky do `/tmp/sbl-ui-qa` a používa izolované
profily; nemení kariéry v používateľovom prehliadači.

Playwright nie je runtime ani projektová závislosť. Pre dočasnú QA inštaláciu:

```sh
npm install --prefix /tmp/sbl-browser-qa --no-package-lock playwright
PLAYWRIGHT_BROWSERS_PATH=/tmp/sbl-browser-qa/browsers /tmp/sbl-browser-qa/node_modules/.bin/playwright install chromium
PLAYWRIGHT_BROWSERS_PATH=/tmp/sbl-browser-qa/browsers SBL_PLAYWRIGHT_MODULE=/tmp/sbl-browser-qa/node_modules/playwright/index.mjs node scripts/check-ui.mjs
```

Preview musí byť spustené na porte 3100, prípadne nastav `SBL_PREVIEW_URL`.

## Súbory upravené alebo pridané pri redizajne

- Stránky a štýly: `src/app/page.tsx`, `src/app/kampan/page.tsx`,
  `src/app/hra/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`.
- Komponenty: `src/components/ui.tsx`, `src/components/court-art.tsx`,
  `src/components/club-map.tsx`, `src/components/club-selector.tsx`,
  `src/components/game-sidebar.tsx`, `src/components/club-logo.tsx`,
  `src/components/site-navigation.tsx`.
- Dáta: `src/data/clubs.ts`, `src/data/game-config.ts`,
  `src/data/geo/slovakia.json`, `src/data/geo/README.md`.
- Logika: `src/lib/career.ts`, `src/lib/career-state.ts`,
  `src/lib/slovakia-map.ts`, `src/lib/map-markers.ts`.
- Kontroly: `tests/campaign.test.mjs`, `scripts/check-ui.mjs`.
- Dokumentácia: `README.md`.

Existujúca zmena `AGENTS.md` nebola súčasťou redizajnu. Žiadne projektové
závislosti ani zámok balíkov sa pri tejto implementácii nemenili.


## Aktualizácia klubovej identity

Úvod používa titulok „Tvoja liga. Tvoj klub. Tvoj odkaz.“, navigáciu vrátane
mobilného menu, sekciu 11 klubových log a odkaz na `#o-hre`. Predvolené farby
sú biela, námornícka modrá #182B73 a červená #E52629.

Pridané: `public/clubs/` (11 pôvodných PNG a README),
`src/components/club-logo.tsx`, `src/components/site-navigation.tsx`.
Upravené: `src/app/page.tsx`, `src/app/kampan/page.tsx`, `src/app/globals.css`,
`src/components/ui.tsx`, `src/components/club-map.tsx`,
`src/components/club-selector.tsx`, `src/data/clubs.ts`,
`src/lib/map-markers.ts`, `tests/campaign.test.mjs`, `scripts/check-ui.mjs`,
`README.md`, `src/data/geo/README.md`. Ukladanie kariér a dashboard ostávajú funkčne nezmenené.

## Hráčska databáza, trh a súpiska

Nové kampane začínajú s 750 000 € a prázdnym tímom. `/hra/supiska` obsahuje
trh, filtre, potvrdenie podpisu, vlastné zmluvy a zápasovú nomináciu. Profily
`/hra/hraci/[id]` oddeľujú doložené štatistiky od herných atribútov a uvádzajú
zdroje. Aktívny trh obsahuje úplnú používateľom potvrdenú súpisku 146 hráčov; 134 hráčov má priradené aktuálne oficiálne zápisy SBA a 51 má vzorku z predchádzajúcej sezóny.

Schéma v3 pod existujúcim kľúčom kampane zachováva staršie zostatky. Zmluvy,
poplatky a rezervované mzdy sú lokálne pre každú kampaň. Nový parser v3
nahrádza vyššie opísaný v2 obsah; kľúč ani pôvodné legacy údaje nemení.

Podrobnosti, obmedzenia dát, vzorce, migrácia, import a kompletný zoznam
zmenených súborov sú v [docs/player-database.md](docs/player-database.md).

```sh
npm run test
node scripts/validate-player-import.mjs src/data/players/seed.json
node scripts/validate-player-import.mjs docs/player-import.csv
```

Kontrola trhu v izolovanom Chromium profile po spustení produkčného náhľadu:

```sh
PLAYWRIGHT_BROWSERS_PATH=/tmp/sbl-browser-qa/browsers SBL_PLAYWRIGHT_MODULE=/tmp/sbl-browser-qa/node_modules/playwright/index.mjs node scripts/check-squad-ui.mjs
```

Pôvodný CSV archív 146 hráčov: [pracovný import](docs/working-roster-import.md).

Aktuálny model: [hráčsky systém a ekonomika](docs/player-system.md).

Taktika a rotácie sú dostupné na `/hra/taktika`: [pravidlá a kompatibilita fázy 2.2](docs/tactics-2.2.md).

Prípravné zápasy na `/hra/zapasy` používajú engine 0.3. [Herný kalendár](docs/GAME_CALENDAR.md) začína 24. septembra 2026. Regenerácia prebieha pri posune herných dní a povinný zápas zastaví ďalší posun. Browserový scenár spustíš príkazom `node scripts/check-simulation-ui.mjs` s rovnakou konfiguráciou Playwright ako vyššie.

Jednoduchý režim taktiky a správne domáce/legionárske zaradenie: [aktualizované pravidlá](docs/simple-tactics-and-eligibility.md).

Nový herný vizuál kariéry, pôvodná grafika arény a jej prompt: [dizajn hry](docs/game-design.md).

Tabuľka prípravného turnaja na `/hra/tabulka` spája výsledky hráča a desiatich AI klubov zo spoločného herného sveta. Archívne kolá si zachovávajú pôvodný model. [AI manažéri](docs/AI_MANAGERS.md) · [Herný svet a migrácia](docs/GAME_WORLD_ARCHITECTURE.md) · [Hráčske inštancie](docs/PLAYER_INSTANCE_ARCHITECTURE.md).

## Ligová sezóna 2026/27

Po 20. prípravnom zápase môžeš vstúpiť do 33-kolovej základnej časti s existujúcim mužstvom a AI súpermi. Na vlastný klub pripadá 30 zápasov a tri voľné kolá. Liga má samostatné zúčtovanie a štatistiky. Konečné poradie určí kvalifikáciu do play-in alebo play-off. Sekcia `/hra/playoff` zobrazuje pavúka, výsledky sérií, majstra a herné ocenenia. [Ligová sezóna](docs/LEAGUE_SEASON.md) · [Pravidlá súťaže](docs/COMPETITION_RULES.md) · [Simulačný audit](docs/LEAGUE_SIMULATION_REPORT.md).

Financie a klub sú dostupné v kariérnom menu: [obsah a pravidlá prehľadov](docs/finance-and-club.md).

[Play-off a zdroje pravidiel](docs/PLAYOFF_SYSTEM.md) · [Sezónna história](docs/SEASON_HISTORY.md) · [Simulačný audit play-off](docs/PLAYOFF_SIMULATION_REPORT.md).

## Individuálny tréning a rozvoj

V kariérnom menu otvor `/hra/trening`. Plány a intenzitu môžeš uložiť jednotlivo alebo naraz. Pri posune virtuálneho dňa sa naplánované tréningy prejavia na kondícii, XP a atribútoch hráčskej inštancie. Ďalšie XP prinesie odohraná minutáž a zápasový výkon. Profil hráča zobrazuje stav pri podpise, aktuálny rozvoj a posledné zmeny OVR.

```sh
node scripts/audit-training.mjs
SBL_PLAYWRIGHT_MODULE=/tmp/sbl-browser-qa/node_modules/playwright/index.mjs node scripts/check-training-ui.mjs
```

[Pravidlá tréningu](docs/PLAYER_DEVELOPMENT.md) · [Sezónny audit](docs/TRAINING_BALANCE_REPORT.md).


## Forma, morálka a zdravie

`/hra/zdravie` zobrazuje dostupnosť hráčov, termíny návratu a očakávanú minutáž rolí. Forma, morálka a posledné známky sú na súpiske aj profile hráča. Zápasové centrum ponúka opravu nominácie a spracovanie kontumácie, ak zranenia neumožňujú zostaviť päťku.

```sh
node scripts/audit-wellbeing.mjs
SBL_PLAYWRIGHT_MODULE=/tmp/sbl-browser-qa/node_modules/playwright/index.mjs node scripts/check-wellbeing-ui.mjs
```

[Pravidlá hráčskeho stavu](docs/PLAYER_WELLBEING.md) · [Správa z kalibrácie](docs/INJURY_BALANCE_REPORT.md).


## Trénerský personál a herný potenciál

Na `/hra/personal` nájdeš 72 fiktívnych trénerov pre šesť pozícií. Podpisové poplatky sa účtujú raz a mzdy majú vlastnú rezervu. Tréning zobrazuje účinky obsadených pozícií. Hráčske profily a klubové karty zobrazujú simulované rozpätie potenciálu, ktoré ovplyvňuje náročnosť individuálneho rastu.

```sh
node scripts/audit-coaching.mjs
SBL_PLAYWRIGHT_MODULE=/tmp/sbl-browser-qa/node_modules/playwright/index.mjs node scripts/check-coaching-ui.mjs
```

[Personál](docs/COACHING_STAFF.md) · [Potenciál](docs/PLAYER_POTENTIAL.md) · [Výsledky kalibrácie](docs/COACHING_BALANCE_REPORT.md).

## Správca kariér

Na `/kariery` môžeš pomenovať, prepínať, kopírovať a zálohovať uložené kampane. Súbor `.sblsave` slúži na export a overený import medzi prehliadačmi. [Návod](docs/CAREER_MANAGER.md) · [Výsledky testov](docs/CAREER_MANAGER_TEST_REPORT.md)

## Klubové účtovníctvo

Financie na `/hra/financie` zobrazujú skutočné virtuálne výplaty, zostávajúce záväzky, mesačné výsledky a filtrovateľnú účtovnú knihu. Používateľ aj AI používajú rovnaké mzdové pravidlá. [Finančná kniha](docs/FINANCIAL_LEDGER.md) · [Výplaty](docs/PAYROLL_SYSTEM.md) · [Sezónny audit](docs/PAYROLL_BALANCE_REPORT.md)

## Komerčný manažment

Na `/hra/komercia` nastavíš vstupné, podpíšeš fiktívnych sponzorov a sleduješ herných fanúšikov, domáce tržby, merchandising aj náklady na marketing. Položky sa zobrazujú v spoločnej účtovnej knihe. [Komerčná ekonomika](docs/COMMERCIAL_ECONOMY.md) · [Kalibrácia](docs/COMMERCIAL_BALANCE_REPORT.md)

## Prestupy a hráčske kontrakty

Na `/hra/prestupy` môžeš ponúknuť hráčsku inštanciu externému trhu, rokovať o novej mzde alebo potvrdiť ukončenie. Profil zobrazuje vývoj hodnoty, zostávajúci kontrakt a prípadný odchod. Financie obsahujú prestupovú bilanciu. [Prestupy](docs/TRANSFER_SYSTEM.md) · [Kontrakty](docs/CONTRACT_MANAGEMENT.md) · [Oceňovanie](docs/PLAYER_VALUATION.md) · [Audit](docs/TRANSFER_BALANCE_REPORT.md)

## Kalibrácia jednosezónnej ekonomiky

Hodnota inštancie pri predaji výraznejšie reaguje na individuálny rozvoj. Pri domácom hráčovi sa zohľadňuje strategická hodnota nominácie. Súťažná fáza a sila dopytu ovplyvňujú vhodnú cenu vstupného. [Výsledky](docs/GLOBAL_ECONOMY_BALANCE_REPORT.md) · [Koeficienty](docs/ECONOMY_CONFIGURATION.md)

## História klubu

V sekcii `/hra/historia` možno po finále archivovať dokončený ročník. Archív poskytuje tabuľku, výsledné umiestnenie, ocenenia, finančné súhrny a jednotlivé zápasy. Správca kariér zahŕňa publikované archívy do prenosného súboru `.sblsave`. [Architektúra](docs/MULTI_SEASON_ARCHITECTURE.md) · [Merania](docs/SEASON_ARCHIVE_TEST_REPORT.md)

## Prechod do ďalšieho ročníka

Sekcia `/hra/sezona` ponúka uzávierku, pokračovanie do letnej prestávky a odpočet do prípravy. Nasledujúce ročníky majú simulované rozpisy. Kluby pokračujú so svojou hotovosťou, zmluvami a hráčmi. Počas prestávky bežia pomerné výplaty, regenerácia aj tréning. Minulé ročníky a prehrávania nájdete na `/hra/historia`. [Prechod sezóny](docs/SEASON_ROLLOVER.md) · [Letná prestávka](docs/OFFSEASON_SYSTEM.md) · [Overenie](docs/MULTI_SEASON_TEST_REPORT.md)
