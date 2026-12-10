# Forma, morálka a zranenia hráčov · fáza 5.1

V kariérnom menu otvor **Zdravie** (`/hra/zdravie`). Prehľad ukazuje nedostupných hráčov, plánovaný deň návratu, posledné zranenia a očakávania jednotlivých rolí. Súpiska a profil ukazujú aj formu, morálku, spokojnosť s minutážou a posledných päť známok s dôvodmi. Zdravotné udalosti sú súčasťou simulovanej kariéry.

## Forma a očakávania

Forma a morálka používajú stupnicu 0–100 s neutrálnou hodnotou 50. Známka zápasu používa body, úspešnosť vzhľadom na pokusy, asistencie, doskoky, zisky, bloky a straty. Váhy a porovnávacie hodnoty závisia od pozície, na ktorej mal hráč najviac plánovaných minút. Minutáž pri malom nasadení tlmí vplyv výkyvov a známka zohľadňuje aj očakávanie roly. Aktuálna forma je priemer posledných piatich známok s dvojnásobnou váhou posledného zápasu. Po troch dňoch bez účasti sa približuje k 50 o dva body denne.

| Rola | Poradie podľa OVR pri podpise v klube | Očakávanie |
| --- | --- | ---: |
| Hviezda | 1 | 28 min |
| Základná päťka | 2–5 | 22 min |
| Rotácia | 6–9 | 12 min |
| Náhradník | 10–11 | 5 min |
| Rozvojový hráč | 12 a ďalší | 0 min |

Pri rovnakom OVR rozhoduje stabilný identifikátor. Rola opisuje očakávanie hráča. Päťku a skutočnú rotáciu určuje taktika. Spokojnosť na karte vychádza z poslednej tímovej minutáže, očakávania a série vynechaní nominácie.

Výsledok tímu, rozdiel od očakávaných minút a opakované vynechanie nominácie určujú cieľ morálky. Zápas posunie morálku len o časť rozdielu k cieľu. Každý deň ju približuje k 50 aj prirodzené vyrovnávanie. Zdravotná absencia nevyvoláva trest za nomináciu. Dôvod ukazuje poslednú výraznú zmenu alebo dlhšie vynechávanie.

Forma a morálka môžu dočasne zmeniť vybrané zápasové atribúty najviac o tri body oboma smermi. Vytrvalosť, kondícia, trvalé atribúty a OVR si ponechávajú vlastné pravidlá. Engine a jeho kalibrácia ostali vo verzii `sbl-match-0.3`. Nové zápasové zápisy označuje samostatná verzia hráčskeho kontextu `wellbeingVersion: 1`. Staršie výsledky a záznamy sa pri otvorení neprepočítajú.

## Zranenie a návrat

Po odohranej minutáži alebo uskutočnenom tréningu sa vyhodnotí riziko pre konkrétnu hráčsku inštanciu. Výsledok určuje deterministický seed inštancie, virtuálneho dňa a tréningu alebo identifikátora zápasu. Intenzita, minúty, aktuálna kondícia, nahromadená záťaž a návrat z rekonvalescencie menia pravdepodobnosť. Denná obnova a plán regenerácie znižujú záťaž. Existujúce regeneračné centrum poskytuje aj ochranu a skracuje absenciu podľa úrovne.

| Závažnosť | Základná absencia | Postupný návrat od uvoľnenia |
| --- | ---: | ---: |
| Ľahké | 2–5 dní | 2 dni |
| Stredné | 6–12 dní | 3 dni |
| Vážne | 13–25 dní | 5 dní |

Zranenie vzniknuté v zápase sa zapíše po jeho skončení. Odohrané minúty a výsledok sa zachovajú. Nedostupný hráč sa nesmie nominovať ani trénovať atribúty. Pri posune dňa obnovuje kondíciu pomalšie podľa závažnosti. Od uvedeného dňa návratu môže byť nominovaný. Prvé dni absolvuje najviac nízku tréningovú intenzitu, má obmedzený denný prírastok kondície a zvýšené riziko opätovného zranenia. AI v tomto období uprednostňuje regeneráciu a šetrnejšiu rotáciu.

## Nominácia a pokračovanie sezóny

**Nominovať spôsobilých** v zápasovom centre nahradí neplatnú nomináciu a rotáciu podľa dostupných zmluvných hráčov. Zachová nastavenia herného štýlu a rešpektuje legionárske miesta. AI si zostavu opravuje automaticky. Keď zranenia znemožnia legálnu päťku, rozhodne kontumácia 20:0. Ak nemôže nastúpiť ani jeden klub, víťaza určí deterministický žreb. Pravidlo platí v príprave, lige aj play-off. Zápis obsahuje dôvod, nulovú minutáž a žiadne individuálne štatistiky ani zápasové XP. Poradie a zúčtovanie používajú uložený výsledok a pôvodný ekonomický vzorec. Ďalší virtuálny deň je po spracovaní termínu dostupný.

## Uloženia

Stav je voliteľný a verzovaný na hráčskej inštancii. Uchováva aktuálne hodnoty, päť známok a päť posledných zranení. Katalógové profily, zmluvy a predchádzajúce výsledky ostávajú zachované. Stará inštancia bez nového stavu sa zobrazuje s formou a morálkou 50 a prázdnou históriou. Zdedené označenie nedostupnosti bez termínu zostáva viditeľné a môže sa uplatniť pri kontumácii. Zámok zápisu, kontrola revízie a ochrana pri chybe kvóty sa používajú aj naďalej.

Koeficienty sú v `src/data/player-wellbeing.ts`. Pozri [kalibráciu a výsledky](INJURY_BALANCE_REPORT.md).
