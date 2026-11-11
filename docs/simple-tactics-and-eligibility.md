# Jednoduchšia taktika a oprava domácich hráčov

## Domáci hráči a legionári

Pôvodný katalóg mal pri všetkých 146 hráčoch verejne neoverenú ligovú spôsobilosť. Rezervovanie miesta pre každý unknown preto nesprávne obmedzovalo aj slovenských hráčov.

`src/data/players/game-eligibility.json` je explicitné herné zaradenie podľa používateľom potvrdeného CSV: 77 záznamov Slovensko je domestic, zvyšných 69 foreign (vrátane Slovinska, ktoré je odlišná krajina). Pôvodný CSV, mená, národnosti, ID, kapitáni a verejné zdroje sa nemenia. Pôvodné `foreignPlayerStatus` zostáva oddeleným údajom o oficiálne doloženej ligovej spôsobilosti; `gameEligibility` má označený pôvod user-confirmed-roster a nepredstiera oficiálne overenie.

`gameForeignStatus` v `roster.ts` uprednostní doložený známy status, potom explicitné herné zaradenie. Iba budúci skutočne nezaradený hráč ostáva unknown a rezervuje miesto. Dvanásť hráčov v kombinácii šesť domácich a šesť legionárov je platná nominácia; sedem legionárov zostáva zakázaných. Rovnaký resolver používa nominácia, taktika, simulácia, trh a profil. Zmluvy ani uložené kariéry sa nemigrujú a neresetujú.

## Jednoduchý režim taktiky

- Nový plán bez uloženej taktiky zobrazí odporúčanú päťku a platné minúty, keď existuje nominácia aspoň piatich hráčov. K uloženiu dôjde až tlačidlom manažéra.
- Existujúci uložený plán vrátane ručných minút zostáva presne zachovaný pri otvorení.
- „Odporučiť päťku a minúty“ zohľadňuje herné OVR, energiu a doloženú pozíciu. Pri aspoň piatich oddýchnutých hráčoch preskočí hráčov pod 35 energie. Odporúčanie nemení faktické pozície ani atribúty.
- Voľba hráča už obsadeného na inom mieste päťky hráčov vymení a prepočíta minúty.
- Predvoľby rotácie: vyvážená (cieľ základ 30 min), šetriaca (24), viac základ (36). Zvyšok sa rozdelí lavičke a podľa potreby voľnej kapacite základnej päťky. Vždy sa pokryje 40 minút na miesto, 200 celkovo a najviac 40 na hráča. Nenasadená vyčerpaná lavička zostane na 0 minútach.
- Pri piatich hráčoch je nutných 40 minút na každého. Objem oddychu obmedzuje veľkosť lavičky. Výber ručne vyčerpaného člena základu neobíde minimálnu energiu simulácie.
- Zmena päťky alebo výber predvoľby explicitne nahrádza ručné minúty. Ručné/uložené rozdelenie je označené samostatne. Podrobná matica ostáva v zatvorenej časti „Podrobné minúty (voliteľné)“.
- Pokrytie miest, duplicity, uloženie, súbežné okná, história zápasov, regenerácia a cooldown majú pôvodné kontroly.

Testy: `tests/simple-tactics.test.mjs` overuje všetkých 146 zaradení, rozlíšenie Slovenska a Slovinska, prioritu doložených výnimiek, 12-člennú nomináciu, všetky veľkosti lavičky 5–12 a tri predvoľby vrátane vyčerpaných hráčov.
