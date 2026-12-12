# Starnutie a vývoj hráčskych inštancií

Pravidlá životného cyklu v1 sú v `src/data/player-aging.ts`. Profily používajú virtuálny deň. Pri zdrojovanom dátume narodenia sa vek mení v deň narodenín. Pri zdrojovanom roku sa zobrazuje približný vek vypočítaný ako rozdiel rokov. Ostatní dostávajú počiatočnú simulovanú fázu podľa stabilného hashu katalógového ID a virtuálneho času. Model interne začína v rozpätí 22–32 rokov. Profil pri chýbajúcich osobných údajoch zobrazuje iba označenú simulovanú fázu. Rozvoj trvá do 23 rokov, vrchol 24–30, skúsená fáza 31–34 a veteránska fáza začína od 35. Katalóg hráčov sa nemení.

| Skupina | Vrchol | Prvý ročný pokles | Rýchlejší pokles | Strop celoživotného poklesu atribútu | Tempo učenia po vrchole / od regresu / od rýchlejšieho regresu |
| --- | ---: | ---: | ---: | ---: | --- |
| Fyzické schopnosti | 26 | 30 | 35 | 19 | 80 % / 48 % / 24 % |
| Technické schopnosti | 29 | 35 | 40 | 9 | 94 % / 73 % / 43 % |
| Basketbalové IQ a spolupráca | 34 | 42 | 47 | 4 | 108 % / 95 % / 65 % |
| Obrana a doskok | 28 | 33 | 38 | 14 | 90 % / 60 % / 30 % |
| Streľba | 31 | 36 | 41 | 9 | 100 % / 77 % / 44 % |

Do 23 rokov je tempo učenia 114 %. Atribúty sú podmienené existujúcim potenciálom, rastúcimi nákladmi XP, tréningovým plánom, minutážou a výkonom. Jedno ročné hodnotenie zníži zasiahnutý atribút o jeden, v rýchlejšej fáze o dva body. Dolné hranice pre vekový pokles sú 42–50 podľa skupiny. Doložená herná pozícia PG posúva regres rýchlosti o rok skôr. Pozícia C odkladá pokles vnútornej obrany a doskoku o rok. Naďalej možno rozvíjať techniku a herné IQ aj pri súbežnom fyzickom poklese.

Posilňovňa a kondičný tréner miernia časť fyzického poklesu. Ich kombinovaná úľava má strop 45 % a prepočítava sa deterministicky medzi rokmi a fyzickými atribútmi. Regres je uložený vedľa získaných atribútov a XP. OVR sa prepočíta z realizovanej hodnoty atribútov bežným spôsobom. Nové zmluvy v rozbehnutej kariére zakladajú inštanciu s fyzickým profilom primeraným virtuálnej fáze od aktivácie pravidiel. Predchádzajúca zmluva aj jej zápasy ostávajú v histórii. Prvé ročné hodnotenie menej než 90 dní po vzniku inštancie nepridáva ďalší pokles.

## Regenerácia a zdravie

Po 32. roku model obmedzuje regeneráciu o 1,2 % ročnej úrovne a zvyšuje tréningovú únavu o 1,9 % a riziko zranenia o 2,5 % za každý ďalší virtuálny rok. Každý z týchto účinkov má strop dvanástich rokov. Rekonvalescencia sa po 36. roku predlžuje najviac o 18 %. Od 35 rokov sa pri kondícii pod 76 intenzívny tréning používateľa vykoná na strednej intenzite a AI zvolí regeneráciu. Pôvodný maximálny strop pravdepodobnosti zranenia ostáva v platnosti. Vekové účinky a zranenia sú herné simulácie.

[Životný cyklus a dôchodok](PLAYER_CAREER_LIFECYCLE.md) · [Kalibrácia](AGING_BALANCE_REPORT.md)
