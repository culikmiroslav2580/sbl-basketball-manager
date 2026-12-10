# Simulačný audit základnej časti

## Vzorka a reprodukcia

```sh
node scripts/audit-league-season.mjs 110
npm run test
```

Audit používa seedy `sbl-league-4.0:0` až `sbl-league-4.0:109`. Každý z 11 klubov je používateľským klubom v desiatich kariérach. Každá kariéra absolvuje celú prípravu a následne 33 ligových kôl. V audite má používateľ platný dvanásťčlenný tím zo zvolenej vzorovej stratégie AI a počas sezóny ho ručne nemení. Výsledky preto opisujú tento herný scenár.

## Výsledky

| Metrika | Nameraná hodnota |
| --- | ---: |
| Dokončené základné časti | 110 |
| Zápasy v lige | 18 150 |
| Zápasy prípravy | 12 100 |
| Zápasy na klub v každej lige | 30 (15 doma a 15 vonku) |
| Priemerné skóre na tím | 83,75 bodu |
| Priemerný absolútny rozdiel | 11,12 bodu |
| Medián absolútneho rozdielu | 9 bodov |
| 90. percentil absolútneho rozdielu | 23 bodov |
| Predĺženia | 2,98 % |
| Priame štvrťfinále používateľa | 54 |
| Play-in používateľa | 42 |
| Koniec sezóny na 11. mieste | 14 |
| Medián hotovosti používateľa po lige | 758 200 € |
| Priemerný čistý ligový príjem používateľa | 115 250 € |
| 90. percentil čistého ligového príjmu používateľa | 142 000 € |

| Konečné miesto používateľa | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Kariéry | 6 | 6 | 11 | 9 | 7 | 15 | 9 | 7 | 9 | 17 | 14 |

| Typ AI | Klubové sezóny | Výhry | Priemerné miesto | Prvé miesta | Čistý ligový príjem na klub |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hviezdny | 159 | 64,3 % | 2,59 | 69 | 143 626 € |
| Defenzívny | 158 | 56,0 % | 4,42 | 17 | 129 816 € |
| Moneyball | 156 | 52,7 % | 5,32 | 7 | 124 407 € |
| Vyvážený | 159 | 50,5 % | 5,88 | 4 | 120 796 € |
| Ofenzívny | 156 | 47,5 % | 6,74 | 6 | 115 946 € |
| Úsporný | 155 | 44,8 % | 7,35 | 1 | 111 484 € |
| Mládežnícky | 157 | 35,9 % | 9,29 | 0 | 96 774 € |

## Uloženie a výkon

Veľkosť je dĺžka aktívneho JSON v bajtoch pri kódovaní UTF-8. Začiatok je stav po príprave nominácie a podpisov pred prvým prípravným zápasom. Tabuľka neobsahuje samostatné zálohy prehliadača.

| Stav | Medián | 90. percentil | Maximum |
| --- | ---: | ---: | ---: |
| Začiatok | 97 451 B | 97 526 B | 97 685 B |
| Koniec prípravy | 1 312 009 B | 1 335 556 B | 1 358 161 B |
| Po 17. ligovom kole | 1 464 159 B | 1 488 955 B | 1 510 306 B |
| Koniec ligy | 1 607 217 B | 1 634 485 B | 1 656 666 B |

Celá základná časť mala v Node.js 26 na macOS arm64 medián **370 ms**, 90. percentil **407 ms**, priemer **396 ms** a maximum **1 570 ms**. Meranie zahŕňa herné dni, zápasy, nasadenie a priebežnú kontrolu uloženia po 17. kole. Nezahŕňa prípravu, renderovanie ani zápis do prehliadačového úložiska. Ide o jedno lokálne meranie so súbežnými vývojovými kontrolami.

## Overenie a otvorené riziká

Audit každej kariéry kontroluje počet a jedinečnosť zápasov, termíny, pomer doma/vonku, oboch súperov, nasadenie z tabuľky, priame postupy a play-in, účtovanie používateľa a AI, nemennosť prípravnej histórie, oddelené hráčske inštancie a súlad bodov so zápisom. Cielené regresné testy overujú minitabuľku podľa prílohy D, voľné kolo, regeneráciu, odmietnutie duplicitného výsledku, ochranu nasadenia a jednorazovú prípravnú odmenu.

Prešlo všetkých 102 testov, ESLint, samostatná kontrola TypeScriptu aj produkčný build. Skript `scripts/check-league-season-ui.mjs` overil produkčný build v Chromium pri 1440 × 1000 a 375 × 812. Pokrýva prechod zo starej kariéry, zachovanie presnej zálohy po simulovanej chybe kvóty, voľné kolo, prehratie po obnovení stránky, ligové zúčtovanie a filtre dokončenej sezóny.

- Hviezdny typ vyhral 69 zo 110 základných častí. Mládežnícky typ nezískal prvé miesto. Ide o merateľnú nerovnováhu scenára s pevnými kádrami bez tréningu a bez priebežných výplat.
- Pri existujúcich kladných čistých ligových príjmoch klubom rastie hotovosť aj pri prehrách. Výsledky nepokrývajú ekonomiku ďalších sezón ani budúcu výplatu miezd.
- Aktívne uloženie dosiahlo najviac 1,66 MB UTF-8. Záloha pred vstupom do ligy má v tejto vzorke až 1,36 MB. Kvóta prehliadača môže zahŕňať aj staršie zálohy a započítavať text inak. Pri naplnení kvóty hra odmietne zápis a ponechá poslednú čitateľnú kariéru. Viac sezón si bude vyžadovať transakčný archív.
- Kalendár tretej série používa herný kľúč domáceho a vonkajšieho nasadenia. Štatistiky sú výsledkom simulácie. Priebežná klasifikácia bez odohrania rovnakého počtu zápasov môže kolísať pre voľné kolá. [Pravidlá a zdroje](COMPETITION_RULES.md)
