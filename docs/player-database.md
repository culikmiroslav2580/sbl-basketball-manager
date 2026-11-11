# Hráčska databáza a férová kampaň

Aktuálne herné zaradenie domácich hráčov a jednoduchý režim taktiky: [oprava a pravidlá](simple-tactics-and-eligibility.md).

Aktuálny katalóg: 146 hráčov a 11 kapitánov. Aktuálne vzorce a označovanie dát sú v [modeli 2.1](ratings-economy-2.1.md); opis úvodnej vzorky nižšie dokumentuje verejne doloženú časť.

## Rozsah

Každá nová kampaň má 750 000 €, prázdnu súpisku, nulové zmluvné záväzky a rovnaký
katalóg. Značka, logo, mesto a aréna nepridávajú hráčov, peniaze ani atribúty.
Reálny klub hráča je iba údaj o pôvode. Dostupnosť na hernom trhu neznamená,
že je skutočný športovec voľným hráčom.

Dostupné stránky: `/hra/supiska`, `/hra/hraci/[id]`. Podpisy, hotovosť,
rezervované mzdy, vlastná súpiska a potvrdená nominácia sa ukladajú iba do
aktívnej kampane. Čas, výplaty, tréning, zranenia počas hry, predaje, príjmy,
vypršanie zmlúv a zápasová simulácia ešte nie sú implementované.

## Ručne overená úvodná vzorka

`src/data/players/seed.json` obsahuje šesť hráčov doložených súpiskou Nitra Blue
Wings 2026/27. Ide o verejne doloženú časť katalógu. Úplný trh dopĺňa používateľom potvrdený CSV bez vymýšľania štatistík.
Žiadny klub tým nezískava výhodu: všetky kampane používajú ten istý katalóg.

- Klubové mená, klub, sezóna, výška tam, kde je bez rozporu, a mapovanie pozícií:
  https://www.nitrabw.com/team
- Lukáš Bolek, Dale Bonner a Michael Fusek: ručne prepísané verejné údaje dvoch
  zápasov 30. 9. a 3. 10. 2026, s presnými odkazmi v každom zázname. Údaje nie sú
  kompletnou sezónou a nepovažujú sa za živé štatistiky.
- Bolek a Bonner: súčty zo zobrazeného prehľadu Eurobasket. Fusek: ručný súčet
  dvoch uvedených zápasových riadkov. Publikované minúty sú zaokrúhlené, preto sú
  aj odvodené prepočty približné.
- Dátum narodenia/národnosť sú doplnené len tam, kde ich podporujú uvedené zdroje.
  Bonnerova národnosť sa neodvodzuje z miesta narodenia. Rozpory pri Fusekovom
  dátume narodenia a výške a pri Bolekovej výške zostávajú nevyriešené (`null`).
- Klubové označenie „krídlo“ sa mapuje na SF, „kombinovaný gard“ na PG/SG a
  „silné krídlo“ na PF. Mapovanie je uvedené v poznámkach.
- Ligová legionárska spôsobilosť nie je pri vzorke overená. Je `unknown` a nie je
  automaticky určená podľa štátnej príslušnosti.

Údaje boli manuálne kontrolované 11. 11. 2026. Importer nič nesťahuje ani
nescrapuje. Žiadne portréty, články, celé tabuľky súťaže ani platené databázy sa
nepreberajú automaticky. Pred rozšírením treba skontrolovať zdroje aj podmienky
použitia; validátor overuje schému a konzistenciu, nie pravdivosť tvrdení.

## Formát JSON

Referenčný import: `src/data/players/seed.json`.

Obal: `schemaVersion: 1`, `catalogVersion: string`, `players: RawPlayer[]`.
`RawPlayer` a všetky zoznamy polí sú v `src/lib/players/types.ts`.

Povinné identifikačné polia: stabilné `id`, `fullName`, `season`, `positions`
(pole PG/SG/SF/PF/C, prázdne pri neoverenej pozícii), `sourceReferences`.
`birthDate` je ISO YYYY-MM-DD alebo null. `nationality` je ISO alpha-3 alebo null.
`heightCm` a `realWorldClubId` sú doložená hodnota alebo null.

`foreignPlayerStatus`: objekt `status` = domestic/foreign/unknown a
`sourceReferenceId` = ID samostatného zdroja ligovej spôsobilosti alebo null.
Známy status musí mať zodpovedajúcu referenciu. Národnosť ho nenahrádza.

`stats` obsahuje **súčty**, nikdy priemery. Podporované polia:
`games`, `minutes`, `points`, `twoPointMade`, `twoPointAttempted`,
`threePointMade`, `threePointAttempted`, `freeThrowMade`, `freeThrowAttempted`,
`offensiveRebounds`, `defensiveRebounds`, `assists`, `turnovers`, `steals`,
`blocks`, `fouls`. Chýbajúce údaje sú null. Overená nula je 0. Minúty môžu byť
desatinné (napr. 18:24 = 18.4), ostatné počty sú celé nezáporné čísla.

`statsContext` je null bez vzorky; inak obsahuje `competition`, `throughDate`,
`sample` (rozsah vzorky) a `minutesPrecision: exact | rounded`. Nekombinovať
nesúvisiace súťaže ani sezóny do jedného súčtu.

Každá referencia obsahuje `id`, `title`, HTTPS `url`, ISO `accessedAt` a `fields`.
Zoznam `fields` musí pokrývať každé doložené osobné pole a každé nenulové
štatistické pole. `stats` pokrýva celú štatistickú vzorku, prípadne použi presné
`stats.points`, `stats.assists` atď. Aj overená hodnota 0 potrebuje zdroj.
Poznámky o neistote patria do `notes: string[]`.

Importer odmieta duplicity ID, neplatné dátumy/pozície/URL, záporné počty,
viac zásahov než pokusov, nesúlad bodov so zásahmi, štatistiky bez kontextu a
známe tvrdenia bez uvedeného zdroja. Zdroj sám osebe negarantuje správnosť údaja;
hodnoty musí skontrolovať človek.

## Formát CSV a lokálny postup

Referenčný CSV: `docs/player-import.csv` — jeden skutočný hráč s neoverenými
štatistikami. UTF-8, čiarkový oddeľovač, hlavička, štandardné zdvojené úvodzovky.
Prázdna bunka znamená null, reťazec `0` znamená overenú nulu.

Stĺpce osobných údajov majú rovnaké názvy ako JSON. `positions` používa oddeľovač
`|`. `sourceReferences`, `foreignPlayerStatus`, `notes` a `statsContext` obsahujú
JSON zapísaný do jednej CSV bunky. Štatistiky používajú stĺpce `stats.games`,
`stats.minutes`, `stats.points` atď. Príklady neobsahujú vymyslené reálne osoby.

```sh
node scripts/validate-player-import.mjs src/data/players/seed.json
node scripts/validate-player-import.mjs docs/player-import.csv
npm run test
npm run lint
npm run build
```

Validátor nikdy neprepisuje zdrojové súbory. Na doplnenie katalógu priprav lokálny
JSON/CSV, ručne over fakty a práva, spusti validáciu a po revízii uprav
`seed.json` alebo pripoj ďalší overený JSON cez rovnaký importer. Zvýš
`catalogVersion`, zachovaj stabilné ID a zopakuj testy. Odvodené atribúty a ceny
sa nedovážajú ako skutočné štatistiky; vypočíta ich herný model.

## Hodnotenia

Aktuálne vzorce sbl-ratings-2.1 a sbl-economy-2.1: [dokumentácia modelu](ratings-economy-2.1.md).

## Ekonomika

Aktuálne vzorce, kapitánske násobiče a jedinečné ponuky dokumentuje [model sbl-economy-2.1](ratings-economy-2.1.md). Podpísané kontrakty zachovávajú cenový snapshot staršej verzie.

## Zápasová nominácia

Pravidlo maximálne šiestich legionárov platí pre nomináciu, nie vlastníctvo.
`validateForeignSlots` je nezávislý od klubu a vlastníctva. Národnosť a ligový
status sú samostatné polia. Neoverený status rezervuje miesto ako konzervatívne
pravidlo dema; nevyhlasuje hráča za oficiálneho legionára.

`validateMatchday` navyše kontroluje 5–12 hráčov, duplicity, vlastníctvo,
dostupnosť v katalógu a herné zranenie. Pri prekročení šiestich miest je
potvrdenie neaktívne. Päť/šesť hráčov s neovereným statusom možno bezpečne
nominovať, pretože ani v najhoršom prípade neprekročia šesť legionárov.

## Ukladanie a kompatibilita

Kľúč `sbl-manager:campaign:v2` sa zachováva; nový obsah má `version: 3`.
Identifikácia hráčov a zdrojové štatistiky sú oddelené od `OwnedContract`.
Zmluva drží dohodnutú cenu/mzdu a verzie modelov, takže neskoršia aktualizácia
katalógu neprecení existujúce záväzky. Zostatok a transakcie majú kontrolu
konzistencie. Hráč mimo aktualizovaného katalógu zostáva v zmluvách aj financiách.

Starý v2 záznam aj pôvodný v1 identifikátor sa adaptujú iba v pamäti; pôvodný
zostatok ostáva zachovaný. Prvý výslovne potvrdený podpis/nominácia uloží nový
obsah. Legacy kľúč sa nemení. Poškodené uloženia sa automaticky neprepisujú.
Nová kampaň stále vyžaduje potvrdenie nahradenia existujúcej kariéry.

Každá zmena opäť načíta aktuálnu kariéru, kontroluje `careerId` a `revision` a
zapíše celý nový stav jedným `localStorage.setItem`. Web Locks serializujú zápisy
medzi oknami; bez podpory ostáva optimistická kontrola revízie. Lokálne uloženie
nie je ochrana proti zámerným úpravám údajov v prehliadači.

Budúci Online musí mať samostatný model sveta a autoritatívne spoločné
vlastníctvo hráčov. Katalóg hráčov ani lokálne kontrakty teraz nie sú online
vlastníctvom. Parser odmieta záznamy s `mode: online`; žiadny backend nevznikol.

## Zmenené súbory

Pridané:
- `src/lib/players/types.ts`, `ratings.ts`, `economy.ts`, `roster.ts`, `import.ts`,
  `search.ts`, `campaign-actions.ts`, `labels.ts`.
- `src/data/players/seed.json`, `src/data/players/catalog.ts`.
- `src/components/career-screen.tsx`, `signing-control.tsx`, `squad-builder.tsx`,
  `player-profile.tsx`.
- `src/app/hra/supiska/page.tsx`, `src/app/hra/hraci/[id]/page.tsx`.
- `tests/players.test.mjs`, `scripts/validate-player-import.mjs`,
  `scripts/check-squad-ui.mjs`, `docs/player-import.csv`, `docs/player-database.md`.

Upravené:
- `src/lib/career-state.ts`, `src/lib/career.ts`.
- `src/components/game-sidebar.tsx`, `src/components/club-selector.tsx`.
- `src/app/hra/page.tsx`, `src/app/page.tsx` (stav dostupnosti súpisky).
- `tests/campaign.test.mjs`, `scripts/check-ui.mjs`, `package.json` (testovací príkaz), `README.md`.

Ďalší krok: ručne doplniť overený ligový katalóg 2026/27, vyriešiť rozpory v
osobných údajoch a samostatne doložiť ligovú spôsobilosť. Potom kalibrovať
ratingové a ekonomické koeficienty na širšej vzorke. Match engine nie je
súčasťou tohto prírastku.
