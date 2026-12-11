# Záťažové overenie úložiska

## Metóda

Jediná dokončená sezóna `sbl-storage-5.3.1` z prehliadačovej sady obsahuje 314 výsledkov, 132 inštancií a 23 záznamov o zraneniach. Pre každý objem vznikli nezávislé platné kópie so stabilnými testovacími ID v čerstvom kontexte Chromium 156. Použil sa produkčný adaptér a validátor. Ide o test kapacity databázy s 1 až 50 samostatnými jednosezónnymi kariérami. Doménový stav jednej viacsezónnej kariéry sa netestoval.

```sh
SBL_STORAGE_STRESS=1 SBL_STORAGE_BROWSER_PATH=/usr/bin/chromium npm run test:storage-browser
```

Každý scenár má dve zahrievacie a 20 meraných opakovaní. Otvorenie meria nové pripojenie k existujúcej databáze v rovnakom procese. Uloženie použije reálnu zmenu tréningového plánu cez produkčný tok. Obnova zahŕňa povinnú bezpečnostnú zálohu. Výber pri jednej kariére znovu aktivuje rovnakú identitu. Pri väčšom objeme sa aktivuje iná kariéra. Import sa vykoná do tej istej databázy pod novým ID a následne sa odstráni zo zoznamu. Zálohy sa po opakovaní odstraňujú iba z izolovanej testovacej databázy. Čas prípravy údajov a následných porovnaní sa do meranej operácie nepočíta.

Natívne IndexedDB trvanie sa meria od otvorenia alebo začiatku transakcie po potvrdenie a pri viacstupňovej operácii sa sčíta. Zahŕňa I/O, čakanie, prácu v transakčných callbackoch a aktualizáciu indexov. Validácia a serializácia snímky sa merajú samostatne v produkčných funkciách mimo čítacej transakcie. Čas operácie od začiatku po ukončenie zahŕňa aj hernú transformáciu, prípravu indexových riadkov, obálku prenosu a SHA-256 podľa konkrétnej operácie. Percentily jednotlivých častí sa nesčítavajú.

## Objem a pamäť

| Kariéry | Primárne snímky, MiB UTF-8 | Odhad IndexedDB po naplnení, MiB | JS heap po GC pred → po, MiB |
| ---: | ---: | ---: | ---: |
| 1 | 1,72 | 1,43 | 2,38 → 3,18 |
| 5 | 8,60 | 6,84 | 2,38 → 3,18 |
| 10 | 17,20 | 13,56 | 2,38 → 3,18 |
| 20 | 34,40 | 27,05 | 2,38 → 3,18 |
| 50 | 85,99 | 67,67 | 2,38 → 3,19 |

Jedna kópia v benchmarku mala **1 803 318 B UTF-8** a reprezentatívny export **2 041 796 B**. Odhad prehliadača sa týka pôvodu testovacej stránky a nie je presnou veľkosťou súborov na disku. CDP zmeralo haldu JavaScriptu po explicitnom GC pred a po scenári. Ide o snímky haldy stránky. Špička ani natívna pamäť IndexedDB sa nemerali.

## Namerané časy

Všetky bunky obsahujú **medián / p95 / maximum** v milisekundách. P95 používa metódu najbližšieho poradia.

| Kariéry | Operácia | Celá operácia | IndexedDB | Validácia a serializácia snímky |
| ---: | --- | ---: | ---: | ---: |
| 1 | Otvorenie existujúcej DB | 0,2 / 0,5 / 0,7 | 0,2 / 0,4 / 0,5 | 0,0 / 0,0 / 0,0 |
| 1 | Načítanie | 19,7 / 25,4 / 32,1 | 6,7 / 9,0 / 9,6 | 12,9 / 15,8 / 23,1 |
| 1 | Uloženie tréningového plánu | 65,5 / 89,1 / 102,9 | 32,9 / 58,9 / 63,3 | 30,3 / 33,4 / 39,2 |
| 1 | Manuálna záloha | 49,4 / 100,9 / 101,4 | 21,4 / 55,5 / 72,3 | 12,9 / 15,5 / 18,9 |
| 1 | Obnova + bezpečnostná záloha | 134,7 / 222,1 / 277,9 | 77,4 / 152,4 / 155,0 | 23,7 / 34,3 / 37,9 |
| 1 | Výber kariéry | 23,7 / 31,4 / 36,7 | 9,7 / 17,5 / 19,1 | 13,6 / 14,7 / 16,1 |
| 1 | Export | 34,8 / 42,7 / 50,0 | 6,9 / 14,1 / 16,3 | 13,8 / 19,6 / 19,7 |
| 1 | Import | 78,5 / 105,5 / 105,8 | 54,0 / 75,8 / 79,6 | 8,7 / 11,2 / 12,4 |
| 5 | Otvorenie existujúcej DB | 0,2 / 0,3 / 0,7 | 0,2 / 0,3 / 0,5 | 0,0 / 0,0 / 0,0 |
| 5 | Načítanie | 20,8 / 33,6 / 34,0 | 6,7 / 14,6 / 17,9 | 13,5 / 19,7 / 20,1 |
| 5 | Uloženie tréningového plánu | 65,5 / 93,4 / 98,9 | 34,0 / 59,9 / 61,1 | 31,0 / 34,5 / 42,1 |
| 5 | Manuálna záloha | 49,1 / 93,9 / 96,1 | 20,8 / 51,9 / 60,0 | 13,1 / 16,1 / 19,0 |
| 5 | Obnova + bezpečnostná záloha | 134,8 / 251,1 / 265,9 | 73,1 / 156,8 / 181,8 | 23,7 / 30,6 / 32,8 |
| 5 | Výber kariéry | 24,7 / 40,6 / 42,8 | 11,6 / 27,7 / 29,4 | 13,1 / 15,1 / 16,6 |
| 5 | Export | 33,1 / 60,9 / 95,3 | 6,4 / 11,8 / 14,3 | 13,0 / 14,9 / 22,1 |
| 5 | Import | 95,6 / 131,1 / 245,0 | 66,5 / 99,8 / 141,8 | 8,9 / 12,9 / 41,2 |
| 10 | Otvorenie existujúcej DB | 0,2 / 0,4 / 0,7 | 0,2 / 0,3 / 0,6 | 0,0 / 0,0 / 0,0 |
| 10 | Načítanie | 20,0 / 29,3 / 43,5 | 6,5 / 16,6 / 19,6 | 13,1 / 22,9 / 23,6 |
| 10 | Uloženie tréningového plánu | 68,4 / 94,3 / 115,3 | 33,5 / 60,4 / 73,9 | 32,5 / 45,2 / 45,3 |
| 10 | Manuálna záloha | 54,5 / 105,8 / 117,6 | 23,5 / 52,0 / 72,1 | 13,7 / 19,5 / 19,6 |
| 10 | Obnova + bezpečnostná záloha | 127,4 / 203,1 / 221,0 | 69,1 / 132,9 / 141,4 | 23,0 / 28,0 / 28,1 |
| 10 | Výber kariéry | 24,5 / 36,4 / 46,0 | 10,5 / 19,7 / 33,3 | 13,6 / 16,4 / 18,7 |
| 10 | Export | 33,6 / 59,0 / 89,7 | 6,4 / 12,9 / 16,5 | 13,3 / 18,3 / 22,3 |
| 10 | Import | 89,9 / 135,6 / 135,9 | 60,9 / 108,3 / 111,0 | 10,1 / 11,9 / 12,6 |
| 20 | Otvorenie existujúcej DB | 0,2 / 0,4 / 0,5 | 0,2 / 0,3 / 0,4 | 0,0 / 0,0 / 0,0 |
| 20 | Načítanie | 19,8 / 26,2 / 36,5 | 6,7 / 12,4 / 20,0 | 12,8 / 17,5 / 18,2 |
| 20 | Uloženie tréningového plánu | 65,4 / 88,1 / 100,6 | 33,0 / 48,4 / 61,8 | 32,5 / 41,9 / 43,2 |
| 20 | Manuálna záloha | 60,6 / 97,2 / 111,8 | 27,7 / 51,3 / 69,7 | 14,9 / 20,5 / 20,8 |
| 20 | Obnova + bezpečnostná záloha | 128,1 / 225,8 / 257,1 | 68,3 / 152,8 / 170,1 | 23,5 / 38,8 / 49,5 |
| 20 | Výber kariéry | 24,1 / 31,5 / 43,1 | 9,5 / 17,4 / 30,3 | 13,5 / 15,6 / 16,4 |
| 20 | Export | 35,6 / 63,1 / 79,8 | 6,7 / 13,3 / 35,5 | 13,2 / 17,5 / 39,3 |
| 20 | Import | 95,5 / 116,7 / 128,9 | 63,0 / 87,3 / 101,5 | 10,6 / 12,3 / 12,8 |
| 50 | Otvorenie existujúcej DB | 0,3 / 0,4 / 0,6 | 0,2 / 0,4 / 0,4 | 0,0 / 0,0 / 0,0 |
| 50 | Načítanie | 21,4 / 33,1 / 40,8 | 7,4 / 19,3 / 19,9 | 13,5 / 17,5 / 20,8 |
| 50 | Uloženie tréningového plánu | 68,8 / 115,6 / 123,0 | 34,2 / 74,8 / 90,4 | 32,4 / 40,0 / 54,4 |
| 50 | Manuálna záloha | 60,5 / 109,6 / 111,5 | 30,0 / 69,4 / 75,1 | 14,1 / 19,7 / 20,2 |
| 50 | Obnova + bezpečnostná záloha | 123,9 / 224,6 / 245,3 | 72,1 / 152,6 / 154,0 | 21,5 / 26,8 / 27,7 |
| 50 | Výber kariéry | 24,4 / 49,1 / 120,2 | 10,4 / 35,5 / 88,0 | 13,2 / 15,6 / 26,9 |
| 50 | Export | 34,4 / 57,2 / 76,3 | 7,2 / 15,3 / 18,1 | 13,1 / 15,8 / 20,8 |
| 50 | Import | 102,5 / 123,3 / 178,8 | 75,0 / 93,5 / 151,7 | 10,6 / 14,9 / 15,2 |

## Optimalizácia

Porovnanie so všetkými indexovými riadkami prepisovanými pri každom uložení. Obe merania validovali snímku mimo čítacej transakcie. Počet zahŕňa volania na pridanie, úpravu alebo zmazanie indexových záznamov.

| Kariéry | Celé uloženie pred, ms | Celé uloženie po, ms | IndexedDB pred → po, medián ms | Indexové zápisy pred → po |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 239,8 / 304,5 / 385,2 | 65,5 / 89,1 / 102,9 | 206,5 → 32,9 | 1874 → 0 |
| 50 | 237,4 / 360,2 / 371,4 | 68,8 / 115,6 / 123,0 | 205,7 → 34,2 | 1874 → 0 |

Adaptér teraz porovná existujúce riadky s vypočítanými. Nezmenené ponechá a zapíše len nové, upravené alebo odstránené záznamy. Všetky zmeny ostávajú v tej istej revízne chránenej transakcii. Overila sa aj obnova staršieho bodu s odstránením neskorších indexových záznamov. Čítacia transakcia načíta spolu metadáta a presnú snímku. Parsovanie a doménová kontrola už nedržia otvorenú transakciu.

V reprezentatívnej pôvodnej snímke zaberá prípravná simulácia približne **838 kB**, trhové snímky **327 kB**, základná časť **301 kB** a play-off **52 kB**. Prvé, tretie a štvrté číslo zahŕňajú aj výsledky a štatistiky. Záloha aj export nesú celú snímku, približne 2 MB v tomto meraní. Obnova navyše vytvára bezpečnostnú zálohu. Validátor aj serializácia naďalej pracujú s celým aktívnym JSON. Pri veľkom počte kampaní sa aj prehľad kariet skladá z načítania plných uložených stavov. [Návrh oddeleného úložiska](MULTI_SEASON_STORAGE_PLAN.md)

## Integrita a poruchové scenáre

- Vo všetkých piatich objemoch sa pri každom opakovaní porovnala celá snímka po načítaní, hernom zápise, obnove, exporte a importe. Na konci sa overil SHA-256 celej snímky každej z 86 kariér naprieč scenármi. Kontrola zahŕňala inštancie a ich progres, XP, zdravotný stav, zmluvy, financie, personál, virtuálny deň, ceny, výsledky, štatistiky a prehrávania.
- Dve samostatné karty skúšali zapísať tú istú revíziu. Uspel iba jeden zápis. Dve rôzne kariéry prijali oba nezávislé zápisy. Dokončenie pozdržanej akcie po prepnutí aktívnej kariéry sa odmietlo. Overil sa aj zastaraný zápis a natívne zrušenie transakcie.
- Simulovaná kvóta pri uložení, zálohe, kopírovaní, importe a obnove ponechala posledné platné stavy dostupné. Import sa skúšal s voľným aj kolidujúcim ID. Každé zlyhanie vrátilo slovenskú správu o nedostatku miesta. Obnova z predchádzajúcich testov overovala aj zlyhanie bezpečnostnej zálohy.
- Produkčné UI po prerušení zápisu herného dňa a obnovení stránky načítalo pôvodnú kompletnú revíziu. Následná normálna akcia sa uložila a druhá karta načítala nový stav.

## Kontroly a hranice overenia

Prešlo **123/123 testov**, ESLint, TypeScript aj prehliadačová sada úložiska. Chromium overilo UI pri **320, 375 a 430 px** a migračné scenáre pri 1440 a 375 px. Firefox ani Playwright WebKit neboli dostupné a proxy blokovala ich sťahovanie. Skutočné mobilné zariadenia ani Safari na iPhone sa netestovali. Kvóta sa vynucovala testovacou chybou bez zaplnenia disku.

Bežný produkčný build zastavilo sťahovanie Manrope a Barlow Condensed z Google Fonts cez proxy s HTTP 403. Náhradný produkčný build vygeneroval **173 stránok** s rovnakými rodinami načítanými zo súborov Fontsource cez `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`. Na náhradnom builde prebehla kontrola produkčného UI.
