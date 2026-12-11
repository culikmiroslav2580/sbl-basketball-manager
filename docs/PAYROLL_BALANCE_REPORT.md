# Audit klubových výplat

`node scripts/audit-payroll.mjs` dokončil **33 sezón**, tri za každý z 11 klubov. Použil pevné seedy `sbl-payroll-6.0.1:0` až `sbl-payroll-6.0.1:32`, celý prípravný turnaj, základnú časť aj play-off. Používateľ podpísal dvoch trénerov kvality 39. AI postupovala podľa svojich existujúcich archetypov a používala rovnaké účtovné a výplatné pravidlá.

Všetkých **363 klubových bilancií** prešlo rovnicou počiatočný zostatok plus príjmy mínus výdavky a porovnaním s uloženou hotovosťou. Každá finančná položka mala v knihe unikátne ID a každá koncová kariéra prešla produkčným validátorom bez zmeny uloženého stavu. Na kontrolách po zápasoch nevznikli nedoplatky ani prípady nedostatku na splatné výplaty. V kontrolovanom teste s 20 € vznikol čiastočný dlh, ktorý klub doplatil neskôr bez záchrannej injekcie.

## Bilancie všetkých klubov

Sumy sú v celých eurách na klub a sezónu.

| Ukazovateľ | Priemer | Minimum | Maximum |
| --- | ---: | ---: | ---: |
| Príjmy | 438 785 | 262 000 | 664 000 |
| Výdavky vrátane miezd | 535 934 | 474 581 | 584 806 |
| Vyplatené mzdy hráčov | 142 194 | 128 508 | 144 509 |
| Vyplatené mzdy personálu | 6 742 | 1 736 | 10 164 |
| Konečná hotovosť | 652 851 | 497 249 | 846 090 |
| Disponibilné financie | 428 080 | 265 516 | 621 596 |
| Zostávajúce záväzky hráčov | 93 704 | 84 684 | 95 229 |
| Zostávajúce záväzky personálu | 11 068 | 1 144 | 16 656 |
| Konečné nedoplatky | 0 | 0 | 0 |

## Rozdiely medzi manažérmi

Sumy sú priemery v eurách na klub a sezónu. Používateľ je samostatný porovnávací scenár s dvoma lacnejšími podpismi personálu. Archetypy sa nerovnajú v počte výskytov a rozdiely neizolujú príčinný efekt archetypu.

| Manažér | Kluby | Mzdy hráčov | Mzdy personálu | Hotovosť | Disponibilné | Záväzky hráčov | Záväzky personálu |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| balanced | 46 | 144 370 | 6 779 | 655 703 | 428 444 | 95 139 | 12 121 |
| budget | 48 | 129 451 | 1 908 | 658 735 | 450 416 | 85 307 | 3 012 |
| defensive | 47 | 144 430 | 8 235 | 733 008 | 504 225 | 95 178 | 13 605 |
| moneyball | 49 | 144 449 | 5 609 | 699 170 | 474 710 | 95 189 | 9 271 |
| offensive | 46 | 144 399 | 8 251 | 626 511 | 397 765 | 95 157 | 13 589 |
| star | 47 | 144 450 | 10 164 | 663 084 | 431 237 | 95 192 | 16 656 |
| user | 33 | 141 782 | 1 736 | 601 840 | 387 264 | 93 432 | 1 144 |
| youth | 47 | 144 366 | 9 950 | 566 969 | 335 325 | 95 135 | 16 510 |

Typy budget a moneyball minuli na personál menej ako star a youth. Konečná hotovosť zahŕňa rozdielne príjmy z odohraných zápasov a prípravné odmeny. Zvyšné záväzky predstavujú neukončené zmluvné obdobia. Výpočet disponibilných financií ich odpočítava od hotovosti. Výsledky preto vyhodnocujú túto sadu sezón pri súčasných zápasových príjmoch.

## Overenie a otvorené hranice

- Jednotkové testy pokryli prechod mesiaca aj roka, pomernú mzdu, posledné výplatné obdobie, nedostatok hotovosti, neskoršie doplatenie a opakovaný deň. Overili aj starý nejednoznačný dátum podpisu a nespustenie spätných výplat.
- Chromium overilo migračnú zálohu v IndexedDB, chybu kvóty, bezpečné opakovanie, export/import, kopírovanie a návrat k pôvodnej snímke. Platba pri migrácii cez september a október sa v produkčnom rozhraní overila na 1440 a 375 px spolu s filtrom podľa mesiaca a kategórie.
- Prešlo **126/126 testov**, ESLint, TypeScript a prehliadačová sada úložiska. Bežný produkčný build zablokovala proxy pri sťahovaní Manrope a Barlow Condensed z Google Fonts. Náhradný build s lokálnymi súbormi Fontsource pre tie isté rodiny úspešne vytvoril **173 stránok**.
- Na túto vzorku sa nemožno spoliehať ako na odhad problémov pri hráčskych rozhodnutiach s nízkym rozpočtom. Ďalšie komerčné príjmy, vyjednávanie zmlúv po sezóne a reálne mobilné prehliadače ostávajú mimo tohto overenia. [Pravidlá výplat](PAYROLL_SYSTEM.md)
