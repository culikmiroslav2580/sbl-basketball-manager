# Herný potenciál · fáza 5.2

Herný potenciál je simulované rozpätie pre náročnosť rozvoja konkrétnej inštancie. Doložené športové údaje zostávajú v katalógu. Počiatočné OVR a atribúty sa snímajú pri podpise a aktuálne OVR sa ďalej odvodzuje zo získaných atribútov.

## Vstupy modelu

Model používa vek k 24. septembru 2026 až po overení odkazu na dátum narodenia. Vstupy do užšieho modelovaného rozpätia zahŕňajú aspoň šesť zápasov a 60 minút v aktuálnej doloženej sezóne, 110 vážených minút a istotu ratingu aspoň 24 %. Doložená predchádzajúca sezóna má váhu 60 %. Výpočet pracuje aj s priemernou minutážou, východiskovým OVR a dostupným percentilom vývoja. Ak trend chýba, modelované rozpätie je širšie. Pri chýbajúcom veku, zdroji alebo vzorke sa použije neutrálne rozpätie spravidla OVR +3 až +10. Výstup má hornú hranicu 96, pri už vyššom východiskovom OVR rešpektuje jeho uloženú hodnotu.

Herný potenciál je oddelený od historického výkonnostného modelu a od cien na hráčskom trhu. Herné skóre, minúty ani vývoj v kariére nemenia zdrojové športové údaje. Trhové zoradenie podľa potenciálu uprednostňuje modelované rozpätia. Neutrálne rozpätia ostávajú viditeľné.

## Účinok v kariére

Modelovaný odstup od spodnej hranice znižuje okamžitú cenu atribútového bodu najviac o 10 %. Od približovania k hornej hranici stúpa cena postupne. Ďalšie spomalenie sa začína nad OVR 88. Existujúca kvadratická cena vyšších atribútov a cena už získaných bodov sa uplatňuje ďalej. Potenciál nepridáva OVR, XP ani atribúty pri podpise. Naďalej platí limit jedného získaného bodu na atribút za udalosť a strop atribútu 99.

Rozpätie je uložené v kompaktnej snímke pri podpise. Staršie uloženie doplní modelovanú snímku pri prvej novej udalosti XP, podľa pôvodného OVR inštancie a dostupnej zdrojovej vzorky. To zachováva existujúce atribúty, XP, zdravotný stav, zmluvy a históriu. Koeficienty sú v `src/lib/players/potential.ts`.

## Star Player a Top Prospect

Klubová obrazovka rozlišuje katalógový úvodník od mužstva používateľa. Katalógová hviezda vychádza z OVR a dostatočnej športovej vzorky. Hviezda v kariére vychádza z aktuálneho OVR a posledných zápasových známok. Kandidát na Top Prospect potrebuje doložený vek do 23 rokov vrátane, modelované rozpätie a aspoň tri body priestoru nad aktuálnym OVR na jeho hornej hranici. Pri nedostatočných podkladoch karta ponechá prospekta neurčeného. Karta kariéry uvádza dôvod výberu, aktuálne OVR, rozpätie a zmenu OVR od podpisu.
