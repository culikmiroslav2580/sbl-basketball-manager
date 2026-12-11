# Kalibrácia jednosezónnej ekonomiky · fáza 6.0.4

Vybrali sme verziu 2. V hlavnej vzorke umožnila 62 ziskových predajov po započítaní miezd zo 418 uskutočnených predajov. Medián predaja po mzdách ostal záporný a 178 z 363 klubových sezón skončilo s menšou hotovosťou než na začiatku. Druhá vzorka potvrdila ziskové predaje aj riziko celkovej klubovej straty. Koeficienty sme zvolili podľa rozdielu medzi rozvojom a rýchlym obratom, dostupnosti nominácií, likvidity a pretrvávajúcej neistoty ponúk. [Konfigurácia](ECONOMY_CONFIGURATION.md)

## Reprodukcia

```sh
node scripts/audit-economy-scenarios.mjs
node scripts/audit-global-economy.mjs
SBL_ECONOMY_PAIRS=11 SBL_ECONOMY_OFFSET=33 node scripts/audit-global-economy.mjs
```

Hlavná vzorka má 33 párov, teda **66 dokončených kariér** a **726 kontrol účtovnej rovnice** vrátane AI. Validačná vzorka má 11 ďalších párov, teda **22 kariér** a **242 kontrol**. Každý z 11 klubov má v hlavnej vzorke tri používateľské seedy a vo validačnej jeden. Použili sme existujúci rad `sbl-commercial-6.0.2`, prípravu, ligu, play-in a play-off. Varianty páru majú rovnaký seed, používateľskú stratégiu a vstupné. Nové ceny, politika AI a výmeny hráčov môžu zmeniť zloženie súpisky a športový výsledok. Šesť používateľských stratégií sa v hlavnej vzorke strieda po seedoch. Izolované stratégie používajú tie isté podmienky a rovnakého hráča okrem stratégie okamžitej kvality.

Každý výsledný stav prešiel produkčným validátorom. Účtovná kontrola pre každý klub spočítala počiatočný zostatok, všetky príjmy aj výdavky a porovnala ich s hotovosťou. Overila aj jedinečnosť ID finančných záznamov.

## Prestupové alternatívy a príčiny

V modeli 6.0.3 sa uplatnil diskont práv pri zvyšku kontraktu pod 250 dní. Kupujúci ponúkali 62–91 % takto zníženej hodnoty a predávajúci ešte platil 8 %. Malý rast hodnoty pri tréningu tieto tri účinky spravidla neprevážil. Budget a Moneyball predávali viac pri vysokej mzde voči využitiu, Youth čakal aj na ďalší rozvoj a Star chránil rotáciu. Mzdy tu predstavujú aj náklady na odohraný športový výkon. V hlavnej vzorke boli predaní hráči v starej verzii na ihrisku priemerne 418 minút a zaznamenali 178 bodov.

Izolovaná skúška použila 168 dní herného kalendára, produkčné tréningy a regeneráciu pre Ľubomíra Urbana ml. s doloženým modelom potenciálu. Podpisový poplatok 6 736 € a už vzniknuté mzdy 3 598 € boli rovnaké vo všetkých cenových variantoch. Jednotlivé varianty mali 21 rovnako rozložených cenových ponúk podmienených záujmom. Skúška simuluje cenové rozpätie a tréningový režim bez zápasovej produkcie. Trhová hodnota po intenzívnom tréningu s rastom OVR 62 → 65 stúpla v novom modeli na 12 774 € pri cene podpisu 6 736 €. Bez tréningu zostala jeho hodnota 7 504 € a strop držal každú ponuku pod obstarávacou cenou.

| Variant | Ponuka ako % práv | Dni na plné práva | Poplatok | Strop od podpisu | Medián celkovej bilancie intenzívneho rozvoja | Ziskové cenové body |
|---|---:|---:|---:|---:|---:|---:|
| Pôvodný | 62–91 % | 250 | 8 % | 135 % | −5 727 € | 0 / 21 |
| Opatrný | 68–96 % | 175 | 8 % | 190 % | −543 € | 7 / 21 |
| Vybraný | 74–102 % | 155 | 6 % | 215 % | +402 € | 13 / 21 |
| Štedrý | 81–108 % | 150 | 4 % | 245 % | +1 111 € | 19 / 21 |

Tri nové varianty používajú rast stropu podľa rozvoja. Štedrý variant priniesol kladný výsledok už pri 14 z 21 cien bežného tréningu a pri 19 z 21 cien intenzívneho tréningu. Pri vybranej konfigurácii zostal medián bežného tréningu −477 €, bez tréningu −4 129 €. Jeden kvalitný tréner posunul medián ceny intenzívne rozvíjaného hráča z 11 421 € na 11 507 €, pričom v izolácii stál podpis a šesť miezd trénera 5 590 €. Investícia preto závisí od využitia naprieč súpiskou a výsledkov.

## Hlavná párová vzorka

Hodnoty v bunkách sú **priemer · medián · P10 až P90** v eurách. P10 a P90 používajú najbližší index v zoradenej vzorke. Bilancia klubu porovnáva koncovú a štartovaciu hotovosť. Disponibilné financie zohľadňujú zostávajúce hráčske aj personálne mzdy a prevádzkovú rezervu.

| Ukazovateľ | Pôvodná | Nová |
|---|---:|---:|
| Bilancia klubu | 2 275 · −1 267 · −132 018 až 140 826 | 11 306 · 4 362 · −127 189 až 153 586 |
| Konečná hotovosť | 752 275 · 748 733 · 617 982 až 890 826 | 761 306 · 754 362 · 622 811 až 903 586 |
| Disponibilné financie | 508 132 · 498 498 · 379 603 až 652 491 | 521 538 · 512 422 · 390 443 až 668 503 |
| Zostávajúce mzdové záväzky | 124 143 · 117 599 · 107 341 až 158 333 | 119 768 · 111 871 · 107 135 až 156 614 |
| Hrubá cena predaja | 16 206 · 14 722 · 4 068 až 28 956 | 24 738 · 21 688 · 4 993 až 46 916 |
| Prestupová marža po poplatku a kúpe | −5 952 · −5 640 · −9 760 až −1 889 | 2 861 · 1 812 · −1 147 až 8 120 |
| Celkový výsledok po mzdách a predĺženiach | −11 935 · −10 634 · −20 222 až −4 706 | −2 990 · −2 440 · −6 828 až 832 |
| Uvoľnené budúce mzdy pri predaji | 16 278 · 15 210 · 5 198 až 29 299 | 15 456 · 14 325 · 3 334 až 28 836 |
| Rast hodnoty trénovaných | 2 482 · 1 438 · 115 až 6 306 | 13 592 · 11 773 · 1 637 až 30 663 |
| Rast hodnoty netrénovaných | 965 · 768 · −201 až 2 649 | 3 653 · 3 544 · −145 až 8 362 |

Prestupová marža odpočítava kúpu aj poplatok. Celkový výsledok odpočítava navyše vzniknuté mzdy a prípadné poplatky za predĺženie. Uvoľnené budúce mzdy sú znížený záväzok. Športový prínos predaných hráčov v novom variante predstavoval priemer 451 minút a 190 bodov. Rast hodnoty netrénovaných zahŕňa progres za zápasy a zmeny výkonnosti a dostupnosti.

| Počet | Pôvodná | Nová |
|---|---:|---:|
| Predaje / ponuky | 377 / 2 032 (18,6 %) | 418 / 1 952 (21,4 %) |
| Predaje s kladnou maržou po kúpe | 0 | 332 |
| Predaje s kladným výsledkom po mzdách | 0 | 62 |
| Strata hotovosti oproti začiatku | 185 | 178 |
| Koncový mzdový nedoplatok | 2 | 2 |
| Záporné disponibilné financie na konci | 0 | 0 |
| Klubové sezóny s aspoň jednou neplatnou uloženou nomináciou po zápase | 28 | 24 |
| Klubové sezóny bez možnosti zostaviť päťku pri kontrole | 0 | 0 |

Najhoršia klubová bilancia sa zmenila z −356 338 € na −307 635 €. Priemerná párová zmena hotovosti bola +9 031 €, medián +7 111 €, P10 −72 738 € a P90 +90 938 €. V izolovanom teste nízkej likvidity hotovosť 2 500 € klesla na nulu a vznikol nedoplatok 1 700 €. Mzdové stropy a prevádzková rezerva obmedzovali nevýhodné rozhodnutia pred podpisom. Hotovosť po odpočítaní rezerv neposudzuje budúce výdavky viacsezónnej hry.

### AI a používateľské stratégie

| AI archetyp | Predaje pôvodné → nové | Nové predaje so ziskom po mzdách | Konečná hotovosť pôvodná → nová |
|---|---:|---:|---:|
| Balanced | 53 → 53 | 7 | 773 758 → 780 439 € |
| Budget | 146 → 147 | 7 | 726 227 → 747 435 € |
| Defensive | 3 → 6 | 0 | 864 738 → 875 525 € |
| Moneyball | 132 → 132 | 15 | 787 582 → 822 260 € |
| Offensive | 6 → 6 | 0 | 737 658 → 732 835 € |
| Star | 0 → 0 | 0 | 800 551 → 797 969 € |
| Youth | 11 → 42 | 21 | 640 383 → 631 106 € |

Budget hodnotí mzdy ušetrené počas zostávajúceho kontraktu. Moneyball kombinuje trhovú hodnotu, mzdu, využitie a doložený potenciál pri nábore. Youth zohľadňuje realizovaný progres aj zostávajúci potenciál a využitie. Star chráni najviac využívaných a vysoko hodnotených hráčov. Budget a Moneyball stále tvoria 67 % všetkých predajov oproti 74 % v pôvodnom variante. Youth zvýšil počet ziskových predajov pri nižšej priemernej hotovosti v hlavnej vzorke. Športové výsledky, zmluvy a marketing do týchto rozdielov vstupujú spolu.

| Používateľská stratégia | Ziskové predaje pôvodné → nové | Ø bilancia predaja po mzdách v novej verzii | Ø bodov sledovaného hráča | Ø hotovosť pôvodná → nová |
|---|---:|---:|---:|---:|
| Konzervatívna bez tréningu | 0 → 0 / 6 | −5 014 € | 71 | 678 765 → 665 240 € |
| Bežný individuálny tréning | 0 → 0 / 6 | −1 864 € | 127 | 680 994 → 683 270 € |
| Intenzívny rozvoj perspektívneho hráča | 0 → 5 / 6 | +1 565 € | 210 | 592 990 → 616 550 € |
| Intenzívny rozvoj s kvalitným personálom | 0 → 5 / 5 | +2 346 € | 197 | 603 761 → 651 654 € |
| Okamžitá športová kvalita | 0 → 0 / 4 | −30 410 € | 923 | 838 489 → 868 410 € |
| Vysoké výdavky a lacné vstupné | 0 → 2 / 5 | +470 € | 629 | 531 753 → 567 185 € |

Mzdové náklady používateľských stratégií v novej verzii dosiahli v priemere približne 124–145 tisíc eur. Rozvoj s personálom minul priemerne 17 737 € na podpisy a už vyplatené mzdy personálu, ďalších 6 053 € evidoval v záväzkoch. Výsledok jednotlivého predaja túto tímovú investíciu neobsahuje. Vysoké výdavky minuli 109 000 € na zázemie a 45 790 € na personál, pričom nákup drahších hráčov opakovane blokovali existujúce limity. Táto stratégia mala priemerné disponibilné financie 355 771 € a zostatok záväzkov personálu 15 610 €. Korpus má iba tri doložené mladé identity a väčšina skúšok sa musí opierať o realizovaný progres alebo neutrálne náhradné pravidlá.

### Validačná vzorka a komercia

V 11 ďalších pároch stúpli predaje zo 125 na 137 a ziskové predaje po mzdách z 0 na 18. Priemerná bilancia predaja sa posunula z −11 587 € na −3 035 € a medián z −10 197 € na −2 670 €. Hotovosť sa v priemere zvýšila z 750 822 € na 760 203 €, jej medián klesol zo 744 831 € na 742 175 €. Klubových strát pribudlo zo 61 na 65 zo 121 a nedoplatky klesli z troch na jeden. Žiadny klub pri kontrolách nemal nedostupnú legálnu päťku.

Priemerné sezónne vstupné v hlavnej vzorke vzrástlo z 83 729 € na 86 769 €. Sponzorstvo sa zmenilo z 22 126 € na 22 012 €, čistý merchandising zo 4 555 € na 4 675 € a marketingové výdavky z 8 424 € na 8 446 €. Izolované maximum vstupného plus merchandisingu pri starom modeli bolo najčastejšie 8 €, po zmene 8 € pri slabom a priemernom dopyte, 11 € pri silnom dopyte a derby, 12 € vo finále. Zvýšenie arény pomohlo pri kapacitnom limite. Pri časti finálových cien starý dopyt dosiahol strop a kapacita zvýšila tržbu, kým pri vybratej cene v novom modeli kapacita v skúške tržbu nelimitovala.

V dvoch domácich termínoch mala kampaň pre slabý klub predpokladanú bilanciu −1 748 €. Pri piatich domácich zápasoch silného klubu išlo o +815 € po poplatku. Pri hlavnom sponzorovi tretej úrovne a podpise 63. deň dosiahol neúspešný klub 11 280 € s garantovaným kontraktom alebo 6 318 € s ambicióznym. Majster dosiahol 13 050 € s ambicióznym kontraktom. Pri neskoršom podpise na 119. deň dosiahol postupujúci klub 8 170 € s výkonnostným kontraktom oproti 7 520 € s garantovaným. Bonusy a marketingové ceny zostali na súčasných hodnotách.

## Otvorené riziká

- Hodnotenie trénovaných hráčov rastie výraznejšie. Vplyv na druhú sezónu a opakované nákupné cykly ostáva neoverený. Horný strop ceny a limit objemu dopytu chránia jednosezónnu bilanciu.
- Počet ziskových predajov a zmena hotovosti sa líšia medzi seedmi a archetypmi. Ani 44 párov neurčuje kauzálnu návratnosť jedného trénera alebo sponzora pri každom klube.
- Údaje o pozíciách a overenom potenciáli sú riedke. Preto sa v nákupe uplatňuje miernejší príplatok. [Domáce ocenenie](DOMESTIC_PLAYER_VALUATION.md)

## Overenie migrácie a zostavenia

Prešlo 139 testov, ESLint a kontrola TypeScriptu. Chromium 156 overilo produkčnú migráciu, starú ponuku s pôvodným poplatkom, dokončenie prestupu po aktivácii, ochranu pri nedostatku miesta, konflikt revízie, export, import, kópiu a obnovu. Produkčné rozhranie prestupov prešlo na šírkach 1440, 320, 375 a 430 px a komerčné rozhranie na 1440 a 375 px. Test kombinovanej kariéry porovnal staré aj nové záznamy návštevnosti a pôvodné účtovné položky.

Bežné zostavenie zastavilo nedostupné sťahovanie Manrope a Barlow Condensed z Google Fonts. Zostavenie s dočasným lokálnym zdrojom rovnakých písem vytvorilo 175 stránok a slúžilo pre produkčný prehliadačový test. Turbopack pri spracovaní lokálneho zdroja vypísal diagnostiku z jedného pracovného vlákna a zostavenie dokončil s kódom 0. Firefox, WebKit a fyzické zariadenia neboli v tejto fáze overené.
