# Audit hernej ekonomiky · fáza 3.3

Audit z 10. decembra 2026 vychádza z vetvy `main` na commite `52ec19b5a558f746c1e2448d786f35be1936fc33`, katalógu `sbl-2026-27-roster-3.2` a zápasového enginu `sbl-match-0.2`.

**Odporúčanie pre ďalšiu fázu je ponechať násobiteľ 0,25 a štartovací rozpočet 750 000 € pre všetkých 11 klubov.** Pri tomto nastavení bolo legálnych 1 600 z 1 600 skúšaných nominácií po prípadnej úprave. Lacnejšia zmena násobiteľa na 0,20 zvýšila úspešnosť v izolovaných zápasoch len z 34,8 % na 35,1 %. Najväčší priestor na zlepšenie je v súlade medzi cenou, OVR a tým, čo hráči prinášajú v zápasovom engine.

## Reprodukcia a pravidlá

```sh
node scripts/audit-economy-balance.mjs > /tmp/sbl-economy-balance.json
```

[Skript](../scripts/audit-economy-balance.mjs) používa 320 pevných seedov na každú z piatich stratégií a 11 cenových alebo rozpočtových scenárov. Každý scenár má 1 600 pokusov. Všetkých 17 600 pokusov skončilo legálnou súpiskou po prípadnej úprave. Kluby sa pri pokusoch striedajú. Kontrolný podpis rovnakej lacnej súpisky vo všetkých 11 kluboch izoluje vplyv voľby klubu. Testy vytvárajú kariéry v pamäti.

- Každý klub začína s prázdnou súpiskou, rovnakými **750 000 €** a prístupom k tomu istému trhu. Klub hráča v katalógu slúži na prehľad pôvodu. Počiatočný mzdový strop je **20 000 € mesačne** podľa 32 % štartovacieho rozpočtu na rok. Každý podpis okamžite odpočíta poplatok a rezervuje 12 mesačných miezd. V hotovosti musí zostať aj **120 000 €** prevádzkovej rezervy.
- Nominácia má presne 12 rôznych hráčov a najviac šesť legionárskych miest. Hráč s neovereným statusom zaberá miesto podľa existujúceho pravidla hry. Každý podpis, nominácia, rotácia a načítanie kariéry z JSON prechádzajú príslušnými produkčnými funkciami. Ceny pri 0,25 sa musia zhodovať s katalógom vrátane kapitánskych násobiteľov 1,10 na poplatok a 1,30 na mzdu pred zaokrúhlením.
- Hviezdny výber uprednostňuje OVR. Vyvážený zohľadňuje OVR aj celkový záväzok. Lacný minimalizuje záväzok, náhodný používa poradie zo seedu a piaty uprednostňuje priemer 13 atribútov upravený o záväzok. Seed mení poradie v rámci každej stratégie. „Bez úpravy“ znamená, že prvá nominácia po uplatnení limitu legionárov prešla aj cez financie. Pri blokovaní skript prechádza poradie znovu a k drahším podpisom pripúšťa lacnejšie doplnenie.
- Každá legálna súpiska odohrá jeden izolovaný zápas s platnou automatickou rotáciou, rovnakým východiskovým stavom kondície a základnou taktikou. Pre rovnaký index pokusu používajú stratégie rovnaký seed zápasu. Súper je modelový, s atribútmi 48–60, bez bonusov arény či rozvoja klubu. Výsledky merajú päť konkrétnych výberových postupov pri tejto rotácii a súperovi.
- Zdroje a chýbajúce športové údaje zostávajú v [audite hráčskych dát](player-data-gaps.md). Katalóg má 134 aktuálnych vzoriek, 51 vzoriek predchádzajúcej sezóny a 75 predbežných herných OVR. Doloženú pozíciu má 16 hráčov. Ceny, mzdy, atribúty, tabuľka turnaja a simulované skóre sú herné hodnoty.

## Katalóg 146 hráčov

Jeden blok predstavuje jedného hráča.

```text
50–54   3  ███
55–59   9  █████████
60–64  12  ████████████
65–69  35  ███████████████████████████████████
70–74  52  ████████████████████████████████████████████████████
75–79  29  █████████████████████████████
80–84   5  █████
85–89   0
90–94   1  █
```

Percentily používajú lineárnu interpoláciu medzi zoradenými hodnotami. Prepočet mesačnej mzdy vychádza z herného pravidla 52 týždňov na 12 mesiacov a zaokrúhľuje sa pri každom kontrakte.

| Hodnota | Min. | P5 | P25 | P50 | P75 | P95 | Max. |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OVR | 50,00 | 57,00 | 67,25 | 70,50 | 74,00 | 78,75 | 91,00 |
| Podpisový poplatok (€) | 2 000,00 | 4 400,00 | 11 025,00 | 13 850,00 | 18 250,00 | 25 000,00 | 48 300,00 |
| Týždenná mzda (€) | 50,00 | 112,50 | 225,00 | 280,00 | 382,50 | 530,00 | 940,00 |
| Mesačný záväzok (€) | 217,00 | 487,75 | 974,75 | 1 213,00 | 1 657,50 | 2 296,75 | 4 073,00 |

Porovnanie zdrojových klubov a počet úspešných rozbehov kariéry pri 0,25

| Zdrojový klub | Hráči | Domáci podľa hry | Predbežný OVR | Ø OVR | Ø podpis (€) | Ø mzda/týž. (€) | Legálne kariéry / pokusy |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Patrioti Levice | 13 | 6 | 5 | 72,54 | 17 492 | 362 | 150 / 150 |
| BC Prievidza | 14 | 8 | 6 | 71,07 | 15 164 | 310 | 145 / 145 |
| BC Komárno | 14 | 7 | 9 | 67,57 | 12 329 | 254 | 145 / 145 |
| Spišskí Rytieri | 13 | 8 | 8 | 67,92 | 14 369 | 294 | 145 / 145 |
| Iskra Svit | 13 | 5 | 8 | 69,00 | 13 423 | 280 | 145 / 145 |
| MBK Baník Handlová | 11 | 6 | 6 | 71,36 | 15 627 | 321 | 145 / 145 |
| BC Slovan Bratislava | 15 | 6 | 7 | 73,60 | 17 840 | 361 | 145 / 145 |
| BKM Lučenec | 13 | 7 | 6 | 70,62 | 15 154 | 308 | 145 / 145 |
| Nitra Blue Wings | 13 | 7 | 7 | 71,08 | 16 269 | 335 | 145 / 145 |
| Košice Wolves | 13 | 7 | 7 | 68,92 | 13 492 | 285 | 145 / 145 |
| Inter Basket Bratislava | 14 | 10 | 6 | 68,29 | 12 479 | 257 | 145 / 145 |

Svit má v zdrojovom zozname päť hráčov s domácim statusom a Handlová 11 hráčov celkovo. Obe kariéry v teste dosiahli plnú nomináciu cez spoločný trh. Ak by sa niekedy zaviedol povinný nábor z vlastného zdrojového klubu, oba prípady by potrebovali samostatné riešenie. Kontrolná lacná súpiska mala vo všetkých kluboch poplatky 46 000 €, ročný mzdový záväzok 61 356 € a voľných 522 644 € po rezervovaní prevádzky.

## Výsledky pri 0,25 a 750 000 €

| Stratégia | Bez úpravy / legálne | Ø OVR 12 | Ø OVR rot. | Ø podpisy (€) | Ø mzdy na 12 mes. (€) | Ø voľné (€) | Výhry | Ø rozdiel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hviezdny | 0 / 320 | 69,15 | 77,65 | 223 385 | 239 680 | 166 935 | 37,5 % | -4,64 |
| Vyvážený | 0 / 320 | 70,95 | 77,31 | 227 518 | 239 641 | 162 841 | 35,3 % | -4,62 |
| Lacný | 320 / 320 | 55,89 | 57,51 | 48 138 | 63 813 | 518 048 | 25,6 % | -7,50 |
| Náhodný | 317 / 320 | 69,84 | 72,99 | 174 460 | 187 087 | 268 454 | 34,4 % | -4,79 |
| Atribúty a cena | 320 / 320 | 66,66 | 70,29 | 140 486 | 151 522 | 337 992 | 40,9 % | -2,79 |

Pri 0,25 je **1 505 rôznych legálnych súpisiek** z 1 600 pokusov. Mzdový strop blokoval 643 pôvodných výberov. Zmena výberu pomohla všetkým. Priemer mesačných miezd bol 14 696 € a priemer legionárskych miest 3,87. Voľné peniaze sa počítajú ako štartovací rozpočet mínus podpisy, mzdy na celé zmluvy a 120 000 € na prevádzku. Čísla sú priemery zaokrúhlené po výpočte.

Výber podľa atribútov a ceny skončil v tejto vzorke s najvyššou úspešnosťou (**40,9 %**) a najlepším priemerným bodovým rozdielom (**−2,79 bodu**). Oproti hviezdnej stratégii viazal v priemere o **171 057 €** menej v zmluvách a poplatkoch. Pri 320 párových pokusoch bol rozdiel **+1,85 bodu** na zápas, s približným 95 % intervalom od +0,88 do +2,82. Pre rozdiel výhier **+3,4 percentuálneho bodu** siahal interval od −1,6 do +8,4. Ide o rozdiely v tomto modeli pri zvolenej taktike. Lacná stratégia ponechala najviac priestoru na rozvoj klubu a zároveň dosiahla najnižšiu úspešnosť.

OVR rotácie vážené minútami malo s bodovým rozdielom Pearsonovu koreláciu **0,076** pri 1 600 zápasoch. OVR jednotlivcov malo s neváženým priemerom atribútov koreláciu **0,362**. Vyšší OVR pomáha pri automatickom výbere rotácie, kým simulátor počíta držania lopty z atribútov, herných minút, kondície a taktiky.

## Citlivosť na ceny a rozpočet

V každom riadku je 1 600 pokusov s rovnakými seedmi. Stĺpec „Blok miezd“ počíta odmietnutia pôvodného výberu. V týchto scenároch nebol pri prvom odmietnutí rozhodujúcim pravidlom limit hotovosti ani prevádzková rezerva. P5 voľnej hotovosti označuje 5. percentil. Násobiteľ ovplyvňuje nové poplatky aj mzdy súčasne.

| Násobiteľ | Bez úpravy | Blok miezd | Legálne | Ø podpisy (€) | Ø mzdy na 12 mes. (€) | Ø voľné (€) | P5 voľné (€) | Ø OVR 12 | Výhry |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0,15 | 1 600 | 0 | 1 600 | 127 860 | 137 396 | 364 745 | 195 054 | 71,12 | 36,2 % |
| 0,20 | 963 | 637 | 1 600 | 150 648 | 161 697 | 317 654 | 159 176 | 68,87 | 35,1 % |
| 0,25 | 957 | 643 | 1 600 | 162 797 | 176 349 | 290 854 | 160 888 | 66,50 | 34,8 % |
| 0,30 | 860 | 740 | 1 600 | 173 091 | 188 418 | 268 491 | 163 350 | 64,90 | 34,3 % |
| 0,35 | 723 | 877 | 1 600 | 179 838 | 197 869 | 252 293 | 165 288 | 63,50 | 34,4 % |
| 0,40 | 643 | 957 | 1 600 | 183 525 | 203 894 | 242 581 | 167 088 | 62,32 | 33,2 % |
| 0,45 | 588 | 1012 | 1 600 | 185 488 | 209 234 | 235 278 | 169 964 | 61,26 | 32,2 % |
| 0,50 | 530 | 1070 | 1 600 | 187 707 | 212 717 | 229 577 | 170 992 | 60,46 | 31,4 % |

Rozpočtové scenáre pri násobiteli 0,25. Mzdový strop rastie spolu so štartovacím rozpočtom, rezerva zostáva 120 000 €.

| Štart (€) | Strop mesačne (€) | Bez úpravy | Legálne | Ø voľné (€) | Ø OVR 12 | Výhry |
| --- | --- | --- | --- | --- | --- | --- |
| 675 000 | 18 000 | 926 | 1 600 | 235 446 | 65,60 | 34,7 % |
| 700 000 | 18 666 | 944 | 1 600 | 253 889 | 65,91 | 34,1 % |
| 750 000 | 20 000 | 957 | 1 600 | 290 854 | 66,50 | 34,8 % |
| 800 000 | 21 333 | 959 | 1 600 | 328 086 | 67,12 | 34,4 % |

**0,25 pri 750 000 €** ponecháva rozpočtové rozhodovanie. Pri 0,20 získal priemerný tím **2,37 OVR** a **26 800 €** voľnej hotovosti, ale bezo zmeny výberu prešlo iba o šesť pokusov viac. Pri 0,15 prešli všetky prvé výbery, voľná hotovosť vzrástla priemerne o **73 891 €** a úspešnosť zápasov o **1,5 percentuálneho bodu**. Zvýšenie na 0,30 si vyžiadalo úpravu v ďalších **97** prípadoch. Prísnejšiu ekonomiku preto odporúčam hľadať v konkrétnych výdavkoch a odmenách.

Zníženie rozpočtu na **700 000 €** je možný ťažší režim. Udržalo 1 600 legálnych pokusov, ale znížilo priemernú voľnú hotovosť o **36 965 €** a mesačný strop na **18 666 €**. Prvé stupne všetkých šiestich klubových vylepšení spolu stoja **146 000 €** pred započítaním energie. Pri 750 000 € je 5. percentil voľnej hotovosti 160 888 €, pri 700 000 € klesá na 143 380 €. Zníženie teda citeľne obmedzí rozbeh klubu. Zvýšenie na **800 000 €** uvoľnilo priemerne ďalších **37 232 €** a pridalo len dva pôvodné výbery bez prerábania. Tieto scenáre neposkytujú dôvod na samostatné rozpočty podľa klubov, ktoré začínajú s identickými podmienkami.

## Prevádzka a odmeny

Tri syntetické priebehy pre každý z 11 klubov prešli produkčným `settleNewMatch`. Skript porovnal pripísanú hotovosť so súčtom účtovných položiek a pri každom priebehu overil odmietnutie opakovaného zúčtovania posledného zápasu. Pri 10 výhrach nasledovalo desať domácich víťazstiev a desať prehier vonku.

| Výhry | Umiestnenie naprieč klubmi | Hrubé príjmy (€) | Prevádzka (€) | Odmena (€) | Čistý príjem (€) |
| --- | --- | --- | --- | --- | --- |
| 0 | 11 | 80 000 | 55 000 | 15 000 | 40 000 |
| 10 | 6 až 8 | 135 000 | 55 000 | 26 000 až 40 000 | 106 000 až 120 000 |
| 20 | 1 | 190 000 | 55 000 | 150 000 | 285 000 |

Za účasť je 1 500 €, za prehru 2 500 € a za výhru 8 000 €. Domáci zápas stojí 3 500 €, vonkajší 2 000 €. Aj prehra teda pridá **500 € doma** alebo **2 000 € vonku** pred odmenou za umiestnenie. Mzdy zostávajú v kariére zablokovaným záväzkom. Zúčtovanie turnaja ich priebežne nesťahuje a samotný zápasový zisk nepredstavuje celoročný výsledok klubu.

## Cenové odľahlosti a riziká

Ukážky z cenových extrémov a rozdielov medzi OVR a priemerom atribútov. Spoločný záväzok zahŕňa poplatok a celú 12-mesačnú mzdu. Priemer atribútov je diagnostika bez pozičných a taktických váh. Ide o kandidátov na kalibráciu herných cien. Zo zistenia sa nedá určiť hodnota skutočného hráča ani jeho individuálny prínos k výhre.

| Hráč | OVR | Priemer atribútov | Podpis (€) | Mzdy 12 mes. (€) | Záväzok spolu (€) |
| --- | --- | --- | --- | --- | --- |
| Matúš Zlocha | 50 | 53,5 | 2 000 | 2 604 | 4 604 |
| Matej Zuščák | 51 | 56,0 | 2 600 | 4 164 | 6 764 |
| Samuel Kalinay | 56 | 53,5 | 4 000 | 5 196 | 9 196 |
| Caleb Kenney | 91 | 56,2 | 48 300 | 48 876 | 97 176 |
| Boris Bojanovský | 84 | 54,8 | 37 300 | 45 240 | 82 540 |
| T. J. Atwood | 84 | 51,4 | 33 900 | 34 836 | 68 736 |

1. **Cena a zápasový výkon majú rozdielne vstupy.** Overiť prínos z diagnostickej tabuľky výmenou jedného hráča za porovnateľnú pozíciu pri rovnakých minútach a seedoch, potom skúsiť oceňovanie podľa prínosu v rotácii so zohľadnením istoty dát. Súčasné cenové pásma viažu oba výdavky na OVR, takže slabý súlad s enginom sa premieta do podpisu aj do miezd.
2. **Turnaj garantuje kladné saldo za zápasy.** Celá séria prehier prinesie 40 000 € vrátane posledného miesta. Je to jednorazová cesta k doplneniu hotovosti, keďže séria má len 20 zápasov a energia a čas bránia opakovaniu. Ak má byť prehra doma a vonku pri rovnakých nákladoch približne neutrálna v súčte, skúsiť prehrovú odmenu **1 250 €**. V scenári 0/10/20 výhier by to pri rovnakom umiestnení znížilo hotovosť o 25 000 / 12 500 / 0 €.
3. **Príjem neprenáša klub do vyššieho mzdového pásma.** Strop sa odvodzuje zo štartovacieho rozpočtu. Klub môže mať na poplatok po turnaji a zároveň mať zaplnený strop. Pred úpravou stropu treba oddeliť zamýšľaný rozpočet na sezónne mzdy od momentálnej hotovosti a otestovať reálne termíny úhrad a ukončenia zmlúv. Inak sa ďalší príjem prejaví prevažne v hotovosti či rozvoji klubu.
4. **Limit legionárov pôsobí až na nomináciu.** Nákup ďalšieho legionára je možný a viaže peniaze. Audit preto testoval zostavu, v ktorej sa všetci noví hráči môžu nominovať spolu. Pri posudzovaní lacnej rezervy dáva zmysel merať zvlášť nominovateľnosť, minúty a chránený rosterový limit.
5. **Lokálny stav je dôveryhodný iba v rámci hry.** Validácia historických trhových snapshotov kontroluje formát a nadväznosť kôl. Ceny sa pri načítaní neprepočítavajú z pôvodných vstupov, takže ručná úprava uložených dát môže obísť ekonomický model. Tento audit meria štandardný herný postup. Pri lokálnom deme má najvyšší význam regresný test normálneho načítania a účtovania.

## Overenie

- `npm run test` · 86 úspešných testov
- `npm run lint` · úspešné
- `npx tsc --noEmit` · úspešné
- `npm run build` · úspešný produkčný build
- Auditovací skript · dve spustenia poskytli zhodný JSON podľa `cmp`
