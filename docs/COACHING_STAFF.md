# Trénerský personál · fáza 5.2

Na `/hra/personal` môžeš obsadiť šesť pozícií. V ponuke je 72 fiktívnych herných postáv, po 12 na pozíciu. Každá má stabilný identifikátor, kvalitu 34–94, dva atribúty v rozsahu 1–99, špecializáciu a fixné podmienky ponuky. Kluby môžu podpísať tú istú postavu nezávisle. Katalóg neobsahuje profily skutočných trénerov.

| Pozícia | Herný účinok |
| --- | --- |
| Head Coach | Príprava tímu pri vstupe do zápasového dňa, tlmenie poklesu morálky po prehre a návrat nízkej morálky k neutrálu |
| Shooting Coach | Viac XP v špecializovanej časti plánu Streľba |
| Defensive Coach | Viac XP v špecializovanej časti plánov Obrana a Doskoky |
| Fitness Coach | Nižšia tréningová spotreba kondície |
| Physiotherapist | Denná obnova kondície, ochrana pred hernými zraneniami a skrátenie novej absencie |
| Youth Development Coach | Viac tréningových XP pre hráčov do 23 rokov vrátane s doloženým vekom k začiatku sezóny |

Účinky vychádzajú z dvoch atribútov trénera. Strelecký a obranný tréner pôsobia na príslušnú špecializovanú časť tréningu. Tréner rozvoja mladých pôsobí na celú jednotku oprávneného hráča vrátane všestranného plánu. Spoločný strop prírastku tréningových XP je 34 % pre danú časť. Spoločná zľava tréningovej spotreby má strop 35 %. Regeneračné zázemie a fyzioterapia majú spoločný strop ochrany 55 % a skrátenia rekonvalescencie 48 %. Kombinácia druhého zdroja využíva iba zvyšnú časť sadzby. Pri kondícii sa účinok počíta pred zaokrúhlením na celé body. Obrazovky **Personál** a **Tréning** zobrazujú účinky samotného zamestnaného personálu.

Hlavný tréner podporuje pripravenosť tímu cez existujúcu energiu a morálku. Personál nepripisuje priame body k zápasovým atribútom. Engine `sbl-match-0.3` a existujúce zápasové bonusy klubových centier používajú pôvodnú kalibráciu.

## Podpis a mzdy

Poplatok a mzda rastú kvadraticky s kvalitou nad 30. Koeficient špecializácie upravuje sumu pred zaokrúhlením. Všetky ponuky v tejto sezóne majú trvanie 12 mesiacov. Napríklad šesť trénerov kvality 39 stojí spolu 4 350 € pri podpise a 705 € mesačne. Samostatný mesačný strop personálu je desatina počiatočného rozpočtu rozpočítaná na 12 mesiacov, teda 6 250 € pri štarte so 750 000 €.

Zmluva eviduje jednorazovo zaplatený poplatok a celú mzdovú rezervu. Pri ďalšom podpise hráča, trénera alebo nákupe zázemia sa kontroluje hotovosť po odpočítaní rezerv hráčov, personálu a prevádzky. Podpis trénera nemení hráčsky mzdový strop. Rezervované mzdy ostávajú v hotovosti až do prípadnej budúcej implementácie výplat. V tejto fáze bežné plynutie dňa sumy nemení.

AI používa rovnaké ceny a kontrolu dostupnosti pozície, stropu a rezerv ako používateľ. Rozhoduje v osemdenných intervaloch od 70. do 150. dňa od začiatku sezóny. Obranný a ofenzívny manažér preferujú vlastnú špecializáciu. Youth Developer vyhľadáva doložených mladých hráčov a najprv najíma ich rozvojového trénera. Budget Manager volí lacnejšie ponuky a drží väčšiu hotovostnú rezervu. Ostatné priority sú v `src/lib/ai-coaching.ts`.

## Uloženia

Klub ukladá voliteľnú verziu personálu a najviac šesť kompaktných podpisových záznamov. Riadok je zároveň potvrdením poplatku aj nositeľom dohodnutých podmienok. Staršie kariéry bez tohto poľa začnú s voľnými pozíciami a nulovou rezervou personálu. Zápis prechádza revíziou a existujúcim zámkom kariéry. Pri chybe kvóty zostáva pôvodný záznam čitateľný.

Konfigurácia cien, kvality a účinkov je v `src/data/coaching-staff.ts`. Pozri [sezónne merania](COACHING_BALANCE_REPORT.md).
