# Kalibrácia komerčnej ekonomiky

`node scripts/audit-commercial.mjs` odohral **99 kompletných sezón** a overil **1 089 klubových bilancií**. Použil 33 seedov a tri varianty pre každý seed. Každý z 11 klubov mal tri seedy v každom variante. Pri všetkých sezónach sedela účtovná rovnica a obnovená snímka bola zhodná. V oboch párových porovnaniach ostali víťazi všetkých zápasov zhodní pri 33 z 33 seedov. Ide o simulácie s pripravenými súpiskami a existujúcimi archetypmi AI.

## Primárny variant

Používateľ ponúkal vstupné 6 € a prioritne podpisoval garantované zmluvy. AI používala vlastné stanovenie cien a portfólia. Tabuľka zahŕňa **všetkých 363 bilancií** z tohto variantu. Sumy sú v eurách a návštevnosť v divákoch.

| Ukazovateľ | Priemer | Minimum | Maximum |
| --- | ---: | ---: | ---: |
| Príjmy zo sponzorstva | 22 487 | 12 978 | 43 715 |
| Z toho výkonnostné bonusy | 5 599 | 0 | 29 793 |
| Príjmy zo vstupného | 83 722 | 23 064 | 158 384 |
| Čistý merchandising | 4 564 | -373 | 11 450 |
| Marketingové náklady | 8 347 | 0 | 14 000 |
| Čistý komerčný prínos | 102 426 | 42 859 | 186 802 |
| Návštevnosť na domáci zápas | 340 | 135 | 588 |
| Konečná hotovosť | 756 239 | 545 923 | 1 052 394 |
| Disponibilné financie | 530 943 | 323 775 | 823 569 |
| Celkový výsledok | 6 239 | -204 077 | 302 394 |
| Konečný nedoplatok | 0 | 0 | 0 |

**178 z 363 klubových bilancií** skončilo sezónu so stratou. Priemerný čistý komerčný prínos 102 426 € ponechal priemerný celkový výsledok blízko nuly. Najhoršia zaznamenaná strata bola 204 077 €. Pri jednotlivých kontrolách po zápasoch nevznikol splatný mzdový nedoplatok. Zachovanie prevádzkovej rezervy ani výsledok budúcej sezóny z jednej vzorky nevyplýva.

## Párové porovnanie používateľa

Každý stĺpec uvádza priemer naprieč vlastnými 33 klubovými sezónami používateľa.

| Stratégia | Diváci | Vstupné | Sponzori | Čistý merchandising | Konečná hotovosť |
| --- | ---: | ---: | ---: | ---: | ---: |
| 6 € · garantované | 298 | 45 876 | 24 087 | 1 818 | 674 653 |
| 11 € · garantované | 168 | 47 330 | 24 087 | 726 | 675 014 |
| 6 € · ambiciózne | 298 | 45 876 | 15 695 | 1 818 | 666 262 |

Pri cene 11 € prišlo priemerne **o 130 divákov menej**. Vstupné vzrástlo o **1 453 €**, ale priemerný čistý komerčný prínos iba o **361 €** po zohľadnení slabšieho predaja tovaru. Ambiciózne zmluvy priniesli v používateľských scenároch priemerne **o 8 391 € menej** ako garantované. Silné AI kluby získali vysoké výkonnostné bonusy. Variant s ambicióznymi ponukami preto zostáva rizikový. V ďalšej kalibrácii treba zmerať výnos ambicióznych ponúk aj pri používateľských taktikách s vyššou úspešnosťou a pri podpise v rôznych častiach sezóny.

## Rozdiely klubov a archetypov

Priemery z primárneho variantu kombinujú tri účasti klubu pod používateľom a tridsať účastí pod AI. Rozdiely vyplývajú zo simulovaných výsledkov, formy, cien a komerčných rozhodnutí.

| Klub (ID) | Čistá komercia | Konečná hotovosť | Disponibilné financie |
| --- | ---: | ---: | ---: |
| levice | 96 897 | 746 130 | 520 313 |
| prievidza | 97 917 | 743 580 | 519 667 |
| komarno | 99 666 | 742 230 | 515 882 |
| spisski-rytieri | 108 743 | 777 003 | 554 015 |
| svit | 105 919 | 759 659 | 532 238 |
| handlova | 102 318 | 770 204 | 545 520 |
| slovan | 100 276 | 739 461 | 513 537 |
| lucenec | 99 146 | 748 593 | 522 363 |
| nitra | 109 072 | 770 064 | 543 813 |
| kosice | 106 291 | 784 669 | 561 025 |
| inter | 100 446 | 737 037 | 512 001 |

Budget získal priemerne 24 821 € zo sponzorstva bez výkonnostných bonusov. Star získal priemerne 27 265 €, z čoho 12 997 € tvorili bonusy. Moneyball získal priemerne 21 751 €, z čoho 7 630 € tvorili bonusy. Rozdiely z hry neoddeľujú samotný efekt archetypu od športovej úspešnosti.

## Overenie migrácie a otvorené hranice

- Prešlo **129/129 testov**, lint, TypeScript a prehliadačová sada úložiska. Samostatné testy overili stabilné ponuky po obnovení, horné hranice obsadenosti, menší dopyt pri vyššej cene, jednorazové bonusy, jednorazový finančný zápis a absenciu retroaktívneho vstupného.
- Chromium overilo kariéru z fázy 6.0.1, nedotknutý otvárací zostatok, zálohu, export, import, kópiu a obnovu s komerčnými zmluvami. Produkčné rozhranie pri 1440 a 375 px overilo cenu, ponuky, podpis, marketing aj reálny herný doklad o návštevnosti.
- Bežný produkčný build zastavil Google Fonts cez proxy s HTTP 403. Náhradný build s lokálnymi súbormi rovnakých rodín vytvoril 174 stránok a slúžil aj na overenie rozhrania.
- Kapacity ostávajú simulované. Firefox, Safari a fyzické mobilné zariadenia sa v tomto kroku netestovali. Finálne vyváženie marginálnych výnosov, horných cien, fanúšikovských stropov a ďalších príjmov patrí do fázy 6.0.4. Pri zmene koeficientov treba zachovať pravidlá verzie 1 pre už zaúčtované zápasy a podpísané zmluvy. [Pravidlá ekonomiky](COMMERCIAL_ECONOMY.md)
