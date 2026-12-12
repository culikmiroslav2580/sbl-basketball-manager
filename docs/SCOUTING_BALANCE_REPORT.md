# Kalibrácia skautingu · fáza 7.2

Izolovaný audit použil 12 000 talentov z 2 000 seedov. V tabuľke je priemerná absolútna chyba a podiel intervalov pokrývajúcich skutočný interný strop. Označenie výnimočného rastu používa odhadovaný odstup potenciálu od OVR aspoň 12 bodov. Vo vzorke bolo 1 182 hráčov s interným výnimočným potenciálom.

| Skaut a report | Čas | Cena | Chyba OVR | Chyba potenciálu | Priemerná šírka | Pokrytie | Falošne pozitívne | Falošne negatívne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Bez reportu | 0 | 0 € | 6,88 | 8,35 | 29,52 | 90,0 % | 4 050 | 495 |
| Lacný základný | 6 dní | 150 € | 4,58 | 5,70 | 19,95 | 91,2 % | 3 577 | 424 |
| Lacný detailný | 12 dní | 400 € | 3,44 | 4,01 | 14,00 | 93,1 % | 3 034 | 360 |
| Lacný komplexný | 21 dní | 850 € | 2,27 | 2,86 | 10,00 | 95,7 % | 2 338 | 289 |
| Lacný komplexný po 1 pozorovaní | 21 dní | 850 € | 1,69 | 2,28 | 8,00 | 97,8 % | 1 904 | 233 |
| Kvalitný základný | 4 dni | 150 € | 2,27 | 2,28 | 8,00 | 97,8 % | 2 120 | 260 |
| Kvalitný detailný | 9 dní | 400 € | 1,69 | 1,69 | 6,00 | 100 % | 1 716 | 183 |
| Kvalitný komplexný | 16 dní | 850 € | 1,13 | 1,13 | 4,00 | 100 % | 1 405 | 123 |

Kvalitný komplexný report dosiahol v tejto vzorke rovnaké výsledky po ďalšom pozorovaní vplyvom dolnej hranice rozpätia a zaokrúhľovania. Pokrytie v tabuľke je empirická vlastnosť modelu. Použiteľnosť odporúčania obmedzuje pomer zriedkavých výnimočných hráčov a falošných poplachov.

## Párové kariéry

Tri seedy pokryli Levice, Prievidzu a Komárno. Každý seed sa odohral bez plateného skautingu, s lacným základným a s kvalitným komplexným skautingom používateľa. AI používala rovnakú politiku vo všetkých vetvách. Odlišná dĺžka úloh obmedzila počet reportov pred začiatkom prípravy. Celkovo sa odohralo **45 sezón a 14 012 zápasov** a overilo sa **495 klubových uzávierok**. Pri uzávierkach neboli mzdové nedoplatky.

| Stratégia | Skauting | Reporty | Skautské náklady | Umiestnenia | Konečná hotovosť | Priemerné získané body atribútov na aktívneho hráča | Čistý výsledok realizovaných predajov |
|---|---|---:|---:|---|---:|---:|---:|
| Rozvoj | Bez | 0 | 0 € | 10, 9, 11, 11, 11 | 274 904 € | 59,04 | 23 366 € |
| Rozvoj | Lacný | 9 | 7 951 € | 10, 9, 11, 11, 11 | 267 930 € | 59,11 | 23 375 € |
| Rozvoj | Kvalitný | 6 | 29 840 € | 10, 9, 11, 11, 11 | 274 352 € | 57,76 | 21 014 € |
| Moneyball | Bez | 0 | 0 € | 11, 11, 11, 11, 11 | 898 970 € | 42,46 | −1 785 € |
| Moneyball | Lacný | 6 | 5 400 € | 11, 11, 11, 11, 11 | 893 580 € | 42,46 | −1 775 € |
| Moneyball | Kvalitný | 6 | 29 840 € | 11, 11, 11, 11, 11 | 869 140 € | 42,46 | −1 775 € |
| Okamžitá kvalita | Bez | 0 | 0 € | 7, 9, 2, 10, 1 | 695 417 € | 35,75 | 0 € |
| Okamžitá kvalita | Lacný | 9 | 8 063 € | 7, 9, 7, 11, 11 | 266 569 € | 32,12 | 0 € |
| Okamžitá kvalita | Kvalitný | 9 | 44 496 € | 7, 3, 9, 4, 9 | 502 554 € | 34,80 | 0 € |

Náklady zahŕňajú poplatky za reporty, podpisy a splatné mzdy skautov. Prestupový výsledok odpočítava poplatky, obstaranie hráča, vzniknuté mzdy a poplatky za predĺženia. Náklady skautingu sú v samostatnom stĺpci. Všetkých 50 kontumácií pripadlo na piaty ročník vetvy okamžitej kvality s lacným skautingom. Auditný manažér klesol na troch dostupných hráčov a najslabšie minimum AI v tejto sezóne bolo desať. Porovnanie športovej návratnosti ovplyvňuje dostupnosť súpisky a malá vzorka. Vyššia presnosť reportov sa v týchto kariérach konzistentne nepremietla do vyššej hotovosti ani lepšieho umiestnenia.

Reprodukcia izolovaného auditu používa `node scripts/audit-scouting.mjs`. Párové kariéry reprodukuje `SBL_SCOUT_AUDIT=1 node scripts/audit-long-term.mjs /tmp/sbl-scout-audit`. Kompaktné sezónne výsledky sú v [scouting-careers.json](../scripts/data/scouting-careers.json).

## Overenie

Jednotkové a integračné testy pokrývajú kapacitu, mzdovú rezervu, splatnosť reportov, opakovanie, vypršanie zmluvy, validáciu poškodených dát, filtre a podpis s uložením skutočných atribútov. Scenár IndexedDB pokrýva súbeh revízií, letnú prestávku, prenos do prázdnej databázy, kópiu a obnovu. Produkčné rozhranie bolo overené v Chromium pri šírkach 1440, 320, 375 a 430 px.

Štandardný produkčný build v tomto prostredí nedokázal stiahnuť Manrope a Barlow Condensed z Google Fonts. Overovací build použil lokálne súbory WOFF2 tých istých písem a vytvoril 178 stránok. Nastavenie písem projektu sa kvôli overeniu nemenilo.
