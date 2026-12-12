# Individuálny rozvoj hráčov · fáza 5.0

V sekcii **Tréning** na `/hra/trening` môžeš nastaviť plán každému hráčovi alebo celej súpiske. Na karte hráča vidíš kondíciu, aktuálne OVR, tréningové a zápasové XP, získané atribúty a posledné rozvojové zmeny. Detail hráča porovnáva atribúty pri podpise a aktuálne hodnoty. História uvádza dátum, zdroj, získané body a výsledné OVR.

## Tréningové plány

| Plán | Zameranie |
| --- | --- |
| Streľba | Dvojky, trojky, trestné hody |
| Tvorba hry | Vedenie lopty a prihrávky |
| Obrana | Obvodová obrana, vnútorná obrana a blokovanie |
| Doskoky | Prednostne doskoky, doplnkovo vnútorná obrana a blokovanie |
| Kondícia | Rýchlosť a vytrvalosť |
| Basketbalové IQ | Rozhodovanie a tímová hra |
| Všestranný rozvoj | Všetkých 13 trénovateľných atribútov |
| Regenerácia | Až +7 bodov energie navyše po bežnej obnove, bez tréningových XP |

Špecializovaný plán prideľuje 60 % XP vybraným atribútom a 40 % všeobecnej príprave. Všestranný plán rozdeľuje XP rovnomerne. Plán sa dá pozastaviť výberom **Bez plánu**. Intenzity pred zázemím poskytujú 30, 45 alebo 90 XP a spotrebujú 4, 9 alebo 19 kondície.

Tréning sa spracuje po bežnej obnove pri vstupe do pondelka, utorka, štvrtka alebo piatka virtuálneho kalendára. Ak by kondícia po tréningu klesla pod 64, jednotka sa vynechá. V zápasový deň konkrétneho klubu sa atribútový tréning nevykoná. Regenerácia funguje aj v zápasový deň. Tréningové obdobie končí 220 dní po pevnom štarte sezóny, aby odklad vstupu do ligy nepridával neobmedzenú prípravu. Zápasy po jeho skončení stále poskytujú XP.

Každý stupeň trénerského centra pridáva 4 % tréningových XP. Každý stupeň posilňovne znižuje tréningovú spotrebu kondície o 5 % pred zaokrúhlením na najbližší celý bod. Účinky sa premietajú do tréningu. Predchádzajúce zápasové účinky a ceny centier sa počítajú doterajším spôsobom.

## Zápasové XP a atribúty

Zápasové XP dostáva nasadená inštancia pri uložení výsledku prípravy, ligy, play-in alebo play-off. Minutáž do 40 minút dáva 0,55 XP za minútu pre všeobecnú prax. Ďalšie obmedzené XP prideľujú body do streľby, asistencie so zohľadnením strát do tvorby hry, zisky a bloky do obrany a doskoky do prípravy pod košom. Pravidlá sa zhodujú pre používateľský klub aj AI zápasy. Výška výhry XP priamo nemení.

Zostatok sa vedie po jednotlivých atribútoch v stotinách XP. Cena ďalšieho bodu rastie kvadraticky nad atribútom 45 a o 21 XP za už získaný bod. Udalosť môže pridať najviac jeden bod do konkrétneho atribútu. Strop je 99 a pri jeho dosiahnutí sa zostatok atribútu zahodí. OVR sa odvodzuje zo skutočných rozdielov oproti snímke pri podpise pomocou existujúcich váh `currentProfile`. Od fázy 5.2 [herný potenciál](PLAYER_POTENTIAL.md) ovplyvňuje cenu ďalšieho bodu atribútu. Samotné XP prideľuje tréning alebo zápas.

## AI a uloženia

- Staviteľ hviezd nasadzuje vyššiu intenzitu kľúčovým hráčom. Strážca rozpočtu venuje strednú intenzitu hlavne základnej päťke.
- Defenzívny tréner si vyberá obranu alebo doskok. Ofenzívny tréner porovnáva streľbu s tvorbou hry. Moneyball vyberá z herne dôležitých slabín. Vyvážený manažér trénuje všeobecne.
- Youth Developer vyberá vysokú intenzitu pre hráčov do 23 rokov vrátane s doloženým dátumom narodenia k pevnému štartu sezóny. Pri chýbajúcom veku používa stredný všestranný plán. AI pri únave volí regeneráciu podľa spoločnej politiky, bez vlastného násobiteľa XP.

Voliteľný stav tréningu verzie 1 je v každej hráčskej inštancii. Ukladá priradenie, oddelené súčty XP, zostatky a najviac 16 najnovších zmien ako štvorice s virtuálnym dňom, zdrojom, OVR a bitovou maskou atribútov. Počiatočný profil a kumulatívne rozdiely zostávajú v existujúcej snímke. Rovnaký katalógový hráč v inom klube má nezávislé záznamy.

Staršie kariéry bez tohto poľa začnú s nulovými tréningovými a zápasovými XP a bez používateľského plánu. Existujúci individuálny atribútový rozdiel sa zachová. História pred aktualizáciou sa ďalej číta z uložených zápasov. Denný kontrolný bod, nemenné identifikátory odohraných zápasov a existujúci zámok zápisu s kontrolou revízie bránia opakovaniu. Ak úložisko odmietne zápis, aktívne uloženie zostane zachované.

Koeficienty sú v `src/data/player-development.ts`. Pozri [výsledky kalibrácie](TRAINING_BALANCE_REPORT.md) a [architektúru hráčskych inštancií](PLAYER_INSTANCE_ARCHITECTURE.md).

Od fázy 6.1.3 upravujú kariérne krivky cenu zlepšenia jednotlivých atribútov. [Starnutie a dlhodobý vývoj](PLAYER_AGING_SYSTEM.md).
