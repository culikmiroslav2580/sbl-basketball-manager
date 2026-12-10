# Simulačný audit play-in a play-off

Reprodukcia príkazom `node scripts/audit-postseason.mjs 110`. Seedy `sbl-playoffs-4.1:0` až `sbl-playoffs-4.1:109` pokrývajú 11 klubov po 10 kariérach. Každý beh odohrá 110 prípravných zápasov a 165 zápasov základnej časti pred play-in. Používateľ má platný vzorový tím bez výmen taktiky počas sezóny.

| Fáza | Dvojice | Zápasy | Zápasy na dvojicu | Výhra horšie umiestneného |
| --- | ---: | ---: | ---: | ---: |
| Play-in | 330 | 330 | 1,00 | 160 |
| Štvrťfinále | 440 | 1 819 | 4,13 | 171 |
| Semifinále | 220 | 1 289 | 5,86 | 89 |
| Finále | 110 | 644 | 5,85 | 47 |

V 4 082 vyraďovacích zápasoch vyhrali domáci 52,67 % stretnutí. Skóre malo priemer 84,72 bodu na tím. Čistý príjem používateľa z vyraďovacej časti bol v priemere 21 536 €, vrátane klubov bez postupu. Audit overil každý rozpočet podľa uložených zápasov a zopakoval 391 dosimulovaní po vyradení v rôznych bodoch sezón. Zahrnutých je všetkých osem kombinácií výsledkov troch zápasov play-in.

| Archetyp AI | Klubové sezóny | Finále | Tituly |
| --- | ---: | ---: | ---: |
| Hviezdny | 154 | 73 | 45 |
| Defenzívny | 159 | 43 | 19 |
| Moneyball | 156 | 38 | 17 |
| Vyvážený | 159 | 26 | 12 |
| Ofenzívny | 159 | 20 | 8 |
| Úsporný | 158 | 8 | 3 |
| Mládežnícky | 155 | 0 | 0 |

Používateľské mužstvá dosiahli 12 finále a 6 titulov. Hviezdny archetyp mal najviac titulov. Mládežnícky v tomto scenári bez vývoja hráčov do finále nepostúpil. Podiel domácich výhier opisuje celú vzorku vrátane nasadenia a nemožno ho použiť ako izolovaný odhad výhody arény.

| Aktívne uloženie | Priemer UTF-8 | Maximum UTF-8 |
| --- | ---: | ---: |
| Po základnej časti | 1 613 022 B | 1 664 875 B |
| Po play-in | 1 618 833 B | 1 673 877 B |
| Po štvrťfinále | 1 648 259 B | 1 702 755 B |
| Po semifinále | 1 667 759 B | 1 735 533 B |
| Po finále | 1 677 142 B | 1 743 472 B |

Priemerný čas vyraďovacej časti bol 519 ms v Node.js na macOS arm64, vrátane simulácie, kontroly medzi fázami a vybraných opakovaných dosimulovaní. Nezahŕňa základnú časť ani vykreslenie. Kvóta prehliadača zahŕňa zálohy, ktoré môžu byť pri migrovaných kariérach výrazné. Ak kapacita nestačí, hra zachová posledný čitateľný stav. [Návrh archívu v IndexedDB](SEASON_HISTORY.md)

Regresné testy overujú všetkých osem ciest play-in, domáce zápasy, pevné semifinálové vetvy, okamžitý koniec série, neplatný zápis, nemožnosť preskočiť termín, uloženie a obnovenie rozohranej sezóny, stabilné ocenenia a zhodu postupnej a hromadnej simulácie po vyradení.

Prešlo 104 testov, ESLint, samostatná kontrola TypeScriptu aj produkčný build. Chromium pri 1440 × 1000 a 375 × 812 overil otvorenie play-off zo staršieho uloženia s existujúcimi zálohami, ochranu pôvodného stavu pri simulovanej chybe kvóty, odohratie termínu, účtovanie, mobilný pavúk a vyhodnotenie s oceneniami.
