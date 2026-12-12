# Kalibrácia generačnej obmeny · fáza 7.1

## Izolovaná vzorka

`node scripts/audit-player-generation.mjs` vytvoril **12 000 hráčov** z 2 000 seedov. Každá kohorta sa v tom istom behu prepočítala dvakrát. ID sa nezopakovali a OVR každého hráča zodpovedalo existujúcemu výpočtu z atribútov.

| Ukazovateľ | Počet | Podiel |
| --- | ---: | ---: |
| OVR 50–65 | 10 054 | 83,78 % |
| OVR 66–72 | 1 721 | 14,34 % |
| OVR 73–76 | 225 | 1,88 % |
| Vek 18–20 pri príprave | 8 631 | 71,93 % |
| Domáci | 8 033 | 66,94 % |
| Bežný potenciál | 7 835 | 65,29 % |
| Vysoký potenciál | 2 979 | 24,83 % |
| Výnimočný potenciál | 1 186 | 9,88 % |

Primárne pozície mali 2 381 až 2 415 hráčov. Osem archetypov malo 1 158 až 1 848 inštancií. Modelové národnosti zahŕňali Slovensko, Česko, Poľsko, Srbsko, Chorvátsko, Maďarsko, USA a Lotyšsko. Každá zahraničná krajina mala 543 až 593 hráčov. Podpisová cena po domácom ocenení bola 2 000 až 21 724 € s mediánom 5 000 €. Mesačná mzda bola 217 až 1 820 € s mediánom 563 €.

## Výber objemu

Lacný model použil 100 línií pre každú zo štyroch veľkostí. Ku klubovému minimu v spárovanom záťažovom svete z auditu 6.1.4 pripočítaval nové identity, kým nedosiahli modelový vek 36. Je to kapacitná skúška dostupného trhu. Nákup, minúty, individuálny dôchodok a konkurencieschopnosť overujú následné produkčné simulácie.

| Noví za sezónu | Medián najmenšieho domáceho trhu v 10. roku | V 20. roku | Medián najmenej pokrytej domácej pozície v 20. roku | Vygenerovaných do 20. roku |
| ---: | ---: | ---: | ---: | ---: |
| 4 | 91 | 71 | 7 | 76 |
| **6** | **105** | **94** | **11** | **114** |
| 8 | 116 | 116 | 15 | 152 |
| 12 | 140 | 161 | 23 | 228 |

Šesť identít tvorí za ročník všetkých päť primárnych pozícií. Oproti štyrom zvyšuje medián domácej pozičnej rezervy o štyroch pri najmenej pokrytej pozícii. Oproti ôsmim a dvanástim nepridáva desiatky nadbytočných identít navyše v tej istej fáze. Rezerva pred dôchodkom ostáva aktívna.

## Integračná vzorka

```sh
SBL_LONG_ONLY=stress,ten-reserve,ten-development,ten-reckless node scripts/audit-long-term.mjs /tmp/sbl-generation
node scripts/summarize-long-term.mjs /tmp/sbl-generation/compact.json /tmp/sbl-generation/results.json
```

Porovnanie používa rovnaké štyri seedy, kluby a používateľské stratégie ako audit 6.1.4. Nové pravidlá zahŕňajú dostupnosť talentov aj opatrnejšie rozhodovanie AI pri blížiacej sa strate nominácie. Párový rozdiel preto meria účinok celej fázy. Trhový prírastok a ochranu súpisiek nemožno z tohto páru odhadnúť oddelene.

Kontumácie predchádzajúcich rozvojových scenárov sa preskúmali podľa klubových uzávierok a minima dostupnej nominácie. V Komárne (100 kontumácií) aj desaťsezónnom Svite (255) bol vo všetkých zasiahnutých ročníkoch klub používateľského auditného agenta jediný, ktorý klesol pod päť dostupných hráčov. Agent dopĺňal hráčov v príprave a povoľoval predaje uprostred sezóny. Produkčné AI používa iné rozhodovanie. Výsledok ukazuje slabinu plánovania používateľskej stratégie a nevypovedá o rovnakej chybe produkčného AI.

V produkčnej vzorke sa dokončilo **50 sezón, 15 583 zápasov a 550 klubových uzávierok**. Účtovné rovnice, kontinuita hotovosti pri prechode a kontrola nominácií prešli. 20-sezónna kariéra uzavrela ročník 2045/46.

| Párový scenár | Minimum domácich na trhu v poslednom ročníku · 6.1.4 → 7.1 | Kontumácie · 6.1.4 → 7.1 | Dôchodky · 6.1.4 → 7.1 | Fiktívne inštancie v záverečných súpiskách |
| --- | ---: | ---: | ---: | ---: |
| Levice · 10 ročníkov · rezerva | 69 → 111 | 0 → 0 | 26 → 8 | 93 z 130 |
| Svit · 10 ročníkov · rozvoj | 73 → 114 | 255 → 0 | 25 → 9 | 93 zo 129 |
| Nitra · 10 ročníkov · agresívne míňanie | 70 → 114 | 0 → 2 | 28 → 14 | 72 zo 126 |
| Levice · 20 ročníkov · Moneyball | 27 → 143 | 3 → 1 | 758 → 48 | 129 zo 129 |

Minimum najmenšieho zahraničného trhu v poslednom ročníku dlhého behu stúplo z 28 na 102. Priemer OVR kádrov stúpol z 55,20 na 70,16 a priemerný modelový vek klesol zo 46,28 na 27,67. Záťažová kariéra vytvorila 114 katalógových identít. Desať klubových inštancií generovaných hráčov dobehlo do dôchodku a ostali súčasťou uloženia. Generovaní hráči získali približne 2,96 milióna minút naprieč všetkými štyrmi kariérami. Počet odložených dôchodkov bol nula v pôvodnej aj novej vzorke. Veľkosť trhov opisuje katalógové identity bez definitívneho klubového dôchodku. Rozpočet, zdravotný stav a zmluvná dostupnosť ďalej rozhodujú o skutočnej nominácii.

Medián klubových mediánov trhovej hodnoty v 550 uzávierkach sa zmenil z 22 075 € na 22 838 €. V poslednom ročníku záťažového páru stúpol z 8 580 € na 21 316 €. Ide o porovnanie rôzne starých kádrov pri rovnakých ekonomických pravidlách. Medián hotovosti stúpol z 1 026 526 € na 1 169 207 €, ale počet uzávierok s disponibilnými financiami pod 25 000 € stúpol z 9 na 17. Ani jedna z 550 uzávierok v novej vzorke neevidovala nedoplatok. Nitra v agresívnom scenári získala štyri tituly oproti deviatim pôvodne. Menšie riziko zostarnutia celej ligy nezaručuje rovnaké výsledky každej politike. [Kompaktné klubové záznamy](../scripts/data/player-generation-careers.json) · [Izolované dáta](../scripts/data/player-generation-isolated.json)

## Overenie a otvorené riziká

- Prešlo **153 testov**, ESLint, TypeScript a produkčné testy IndexedDB v Chromium. Sada overila súbežný rollover, odmietnutie zápisu pri prerušení, export, čistý import, obnovu a premapovanie podpísanej generovanej inštancie pri kópii. Filter a profil nového talentu prešli pri šírkach 1440, 320, 375 a 430 px.
- Validovaný dvadsaťsezónny export mal 107 747 115 B, 19 ukončených archívov a aktívnu sezónu. Obsahoval 114 katalógových talentov, desať ukončených generovaných inštancií a generované mená už v prvom archíve po zavedení kohort.
- Priamy produkčný build zastavilo sťahovanie fontov Manrope a Barlow Condensed z Google. Build s lokálnymi kópiami rovnakých súborov úspešne vytvoril 177 stránok.
- Dlhý beh používa jeden seed. Ochrana pred dôchodkom preto zostáva zapnutá. Veľký podiel generovaných hráčov v neskorých súpiskách a vývoj hotovosti treba znovu sledovať pri zavedení skautingu a akadémie. Meranie rozhrania prebehlo v Chromium.
