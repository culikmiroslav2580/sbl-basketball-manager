# Kalibrácia starnutia a životného cyklu

## Izolovaný vývoj počas 5, 10 a 20 rokov

`node scripts/audit-player-aging.mjs` porovnáva 72 deterministických scenárov. Šesť hráčskych profilov pokrýva pozície PG, SG, SF, PF a C a počiatočné fázy od 18 do 31 modelových rokov. Tri profily používajú doložený dátum a tri simulovanú fázu. Každý profil prechádza dvoma modelovanými potenciálmi, tromi intenzitami a dvoma balíkmi personálu. Každý modelový rok obsahuje 243 dní produkčnej regenerácie a tréningu. Izolované trajektórie pokračujú aj po hypotetickej hranici dôchodku, aby bolo možné porovnať dlhodobé krivky. Nezahŕňajú zápasové XP. Výhody a mzdy personálu v celej ekonomike patria do samostatnej kalibrácie.

| Zmena oproti štartu | 5 rokov | 10 rokov | 20 rokov |
| --- | ---: | ---: | ---: |
| Rozsah OVR | +1 až +9 | −3 až +13 | −4 až +11 |
| Priemer pri nízkom modelovanom potenciáli | +4,14 | +3,08 | −0,44 |
| Priemer pri vysokom modelovanom potenciáli | +4,81 | +4,08 | +0,75 |
| Priemer pri základnom personáli | +4,08 | +3,22 | −0,33 |
| Priemer pri kvalitnom personáli | +4,86 | +3,94 | +0,64 |
| Priemer pri nízkej intenzite | +3,79 | +2,58 | −0,71 |
| Priemer pri strednej intenzite | +4,92 | +4,25 | +0,75 |
| Priemer pri vysokej intenzite | +4,71 | +3,92 | +0,42 |

Sedem hráčov v katalógu má doložený dátum narodenia. V konkrétnej izolovanej vzorke profily s doloženým dátumom začínali priemerne mladšie. Po desiatich rokoch mali v priemere +6,50 OVR oproti +0,67 OVR pri simulovaných fázach. Doloženie veku samo osebe rast nemení. Pri strednej intenzite a kvalitnom personáli išiel najmladší profil z OVR 50 na 59, 63 a 61 po 5, 10 a 20 rokoch. Simulovaný 31-ročný rozohrávač pri rovnakých podmienkach a vysokom potenciáli prešiel z 69 na 73, 68 a 68. Najvyššie pozorované OVR v kontrolných bodoch bolo 86. Jednotlivý atribút dosiahol strop 99. Vyššia tréningová intenzita v tejto izolovanej vzorke zvyšovala spotrebu kondície a časť plánovaných tréningov sa nemohla uskutočniť pri dostupnej regenerácii.

Priemerný kumulatívny fyzický regres na atribút bol 2,78 po 5 rokoch, 7,89 po 10 a 16,85 po 20. Pri IQ a spolupráci bol 0, 0 a 2,50. Po dvadsiatich rokoch dosiahol priemerný regres v obrane 12,59, v technike 8,17 a v streľbe 7,67. Ide o hrubý regres pred započítaním získaných atribútov.

Izolovaná skúška s 60 dňami do konca zmluvy vyhodnotila podmienky dôchodku pri 0 z 72 profilov v piatom roku, 36 v desiatom a 72 v dvadsiatom. Skutočná kariéra zohľadňuje aj odohrané zápasy, podpisy, expirácie a dostupnosť náhrad.

## Integračná vzorka

`SBL_AGING_AUDIT=1 node scripts/audit-season-rollover.mjs` používa existujúce seedy `sbl-rollover:0`, `:1` a `:2` a uzatvára ročníky 2026/27 až 2030/31. Prvá sezóna slúži ako existujúca kariéra pred aktiváciou pravidiel. Stratégie sú používateľské profily kalibrácie. V každej kariére pokračuje aj desať AI klubov.

| Stratégia | Klub | Sezóny | Zápasy | Dôchodky | Najnižší počet nominovateľných hráčov pri uzávierke |
| --- | --- | ---: | ---: | ---: | ---: |
| Intenzívny rozvoj | Levice | 5 | 1 555 | 1 | 8 |
| Úspory a ľahký tréning | Prievidza | 5 | 1 559 | 0 | 10 |
| Vyvážený postup | Komárno | 5 | 1 550 | 0 | 9 |
| Spolu | | 15 | 4 664 | 1 | 8 |

Jediný dôchodok nastal vo virtuálnej fáze zodpovedajúcej 36 modelovým rokom. Štatistika končiacej inštancie zachovala 50 zápasov v ročníku odchodu. Katalógový trh má 77 domácich a 69 zahraničných hráčov. Najmenší pozorovaný klubový trh mal po odchode 76 domácich a 69 zahraničných. Simulácia nezaznamenala odložený odchod, kontumáciu ani nedoplatok pri uzávierke. Samostatné testy overili odloženie pri nedostatku domácich hráčov a dôchodok s už existujúcim mzdovým dlhom. Integračný beh overil účtovnú rovnicu pri 165 klubových uzávierkach, stabilné generačné identity, mzdy, neklesajúce XP pri prechode, jednorazové ročné hodnotenie a úplnosť sezónnych archívov.

## Kontroly a obmedzenia

- `npm run test` prešlo so 150 testami. `npm run lint` a `npx tsc --noEmit` prešli.
- Štandardný produkčný build zastavilo sieťové sťahovanie fontov Manrope a Barlow Condensed. Next.js build s rovnakými WOFF súbormi podanými cez lokálne testovacie odpovede vytvoril 177 stránok.
- Chromium overilo migráciu, prechod, otvorenie profilu, kariérne štatistiky a historický zápas pri šírkach 1440, 320, 375 a 430 px. Firefox, WebKit a fyzické mobilné zariadenia sa v tomto behu neoverovali.
- Export päťsezónnej kariéry s jedným ukončeným hráčom a štyrmi archívmi mal 15 218 635 B. Chromium overilo import do čistej databázy, kópiu s premapovaným ID hráčskej inštancie a obnovu zálohy so zachovanou históriou. Reprodukcia používa rovnaké nastavenie integračného auditu, `SBL_AGING_ONLY=development` a rovnakú cestu v `SBL_AGING_FIXTURE` pre audit aj `npm run test:storage-browser`.
- Päť sezón je malá vzorka na posúdenie dlhodobých súpisiek a dôchodkov. Dočasný trhový limit je poistka do generačnej obmeny vo fáze 7.0. Samostatný ekonomický audit má zmerať správanie klubov pri stratových stratégiách, rôznych zloženiach hráčskeho trhu a dlhšom horizonte.
