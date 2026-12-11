# Overenie sezónnych archívov · 6.1.1

Chromium **156.0.8078.79** overil pôvodnú sezónu s 314 zápasmi, uloženým prehrávaním a individuálnymi záznamami. Produkčný validátor porovnal zrekonštruovaný stav s pôvodnou úplnou snímkou. Nato sme použili syntetické archívne kópie rovnakých dát v rozsahu 1, 5, 10, 20 a 50 sezón jednej kariéry. Testovacie kópie majú odlíšené ročníkové ID a poradové čísla. Výsledky, čas jednotlivých zápasov a ostatný obsah vychádzajú z jedného odohraného ročníka.

```sh
SBL_ARCHIVE_STRESS=1 SBL_STORAGE_BROWSER_PATH=/usr/bin/chromium npm run test:storage-browser
```

Dve zahrievacie a 20 meraných opakovaní používali normálnu produkčnú zmenu tréningového plánu, načítanie súhrnov a prístup k najstaršiemu zápasu. Export, import do samostatnej prázdnej DB a obnova s bezpečnostnou zálohou mali tri opakovania. Pri troch meraniach P95 predstavuje maximum. Samostatná databáza pre každý objem zabránila započítaniu ostatných kariér. Merali sa celé operácie, vrátane kontroly SHA-256 a doménovej validácie tam, kde patria do operácie. Meranie prebiehalo v cloudovom prostredí spolu s kontrolami aplikácie.

## Výsledky

Časy sú **medián / P95 / maximum** v milisekundách. Objem archívu je súčet rámcov, indexov a manifestov. Odhad IndexedDB hlási prehliadač pre testovací pôvod. Aktívna snímka mala **1 833 434 B** pri každom objeme.

| Sezóny | Archívy (MiB UTF-8) | Export (MiB) | Odhad DB (MiB) | Aktívny zápis | Súhrny | Najstarší zápas |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 2,03 | 4,28 | 5,56 | 106,1 / 161,3 / 320,4 | 1 / 2,9 / 28,4 | 6,6 / 12,9 / 67,4 |
| 5 | 10,16 | 13,50 | 12,91 | 109,9 / 241 / 246,7 | 1,3 / 1,9 / 2,1 | 6,1 / 8 / 9,1 |
| 10 | 20,32 | 25,02 | 22,10 | 119,9 / 135,3 / 141 | 1,9 / 2,8 / 5,4 | 5,9 / 6,5 / 6,8 |
| 20 | 40,64 | 48,06 | 40,48 | 89,6 / 137,2 / 206,7 | 2,8 / 6,1 / 28,7 | 6 / 11,5 / 11,8 |
| 50 | 101,59 | 117,18 | 95,61 | 138,1 / 179,3 / 201,4 | 6,6 / 11,1 / 21,2 | 6,6 / 15,4 / 15,7 |

| Sezóny | Export | Import do prázdnej DB | Obnova so zálohou |
|---:|---:|---:|---:|
| 1 | 171,1 / 191,4 / 191,4 | 190,6 / 194,2 / 194,2 | 292,2 / 430,5 / 430,5 |
| 5 | 697,5 / 809,1 / 809,1 | 498 / 611,7 / 611,7 | 831,7 / 858,3 / 858,3 |
| 10 | 1 337,3 / 1 392,1 / 1 392,1 | 1 048,8 / 1 131,8 / 1 131,8 | 1 381,4 / 1 418,5 / 1 418,5 |
| 20 | 3 031,6 / 4 334,5 / 4 334,5 | 1 941,5 / 2 279,3 / 2 279,3 | 3 948,7 / 4 243,5 / 4 243,5 |
| 50 | 9 812,2 / 17 510,7 / 17 510,7 | 6 367,9 / 8 668,5 / 8 668,5 | 13 166,7 / 16 843,2 / 16 843,2 |

V schéme z fázy 5.3.4 bol medián zápisu pri jednej až päťdesiatich **samostatných kariérach** 65,4–68,8 ms. Teraz bol pri jednej kariére s archívmi 89,6–138,1 ms. Výsledky majú odlišný obsah aktívneho stavu a zaťaženie prostredia. Nepreukazujú zrýchlenie zápisu. Instrumentácia však pri všetkých meraných zápisoch potvrdila, že aktívna transakcia neotvorila žiadnu z troch archívnych kolekcií. Otvorenie jedného zápasu sa držalo približne na 6 ms v mediáne. Starý export prenášal jednu sezónu približne za 35 ms pri veľkosti okolo 2 MB. Nový export pri 50 sezónach za 9,8 s preniesol 117,18 MiB a validovaný import ho obnovil v čistej databáze. [Porovnávací audit 5.3.4](STORAGE_STRESS_TEST_REPORT.md)

## Migrácia a integrita

- Schéma sa otvorila so starými kariérami počas prípravy, ligy, play-off aj po finále. Fixtures zahŕňali aj existujúce v2, v3 bez kalendára a demo uloženia z localStorage. Po úspešnej migrácii používateľ spustil archivovanie až po finále.
- Po chybe kvóty alebo natívnom prerušení v rozpracovanom zápise ostali pôvodná revízia, počet archívov aj počet záloh zhodné. Dve natívne spojenia sa pokúsili archivovať rovnakú revíziu. Publikoval sa jeden súhrn a jedna kontrolná záloha.
- Poškodený rámec v databáze aj v prenosnom súbore sa odmietol. Validovaný import v nezávislej databáze zachoval úplný archív. Kópia prepísala identifikátory kariéry v zápasoch a inštanciách. Záloha obnovila aj zmazaný slot a jeho archívne referencie.
- Chromium overil históriu na 1440, 320, 375 a 430 px. Pri 320 px sa overil prázdny stav rozpracovanej sezóny. Pri ostatných šírkach sa overilo archivovanie, ligová tabuľka, financie a otvorenie zápasu. Safari, Firefox a fyzické zariadenia v tomto kroku neboli overené.

## Riziká

Veľký export je textový JSON spracúvaný v pamäti. Pri 50 sezónach môže zabrať niekoľko sekúnd aj na rýchlom zariadení. Celkový životný cyklus a pamäťové špičky na mobiloch ostávajú neznáme. Čistenie odpojených archívov vyžaduje kontrolu referencií všetkých záloh. Nasledujúca fáza musí samostatne overiť výmenu aktívnej sezóny a pokračujúce zmluvy.

Štandardný build v cloudovom prostredí zastavilo nedostupné sťahovanie Manrope a Barlow Condensed z Google Fonts. Zostavenie s dočasnými lokálnymi súbormi rovnakých písem vytvorilo 176 stránok a slúžilo produkčnému overeniu v Chromium.
