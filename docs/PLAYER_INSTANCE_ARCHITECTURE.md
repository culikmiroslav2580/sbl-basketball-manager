# Hráčske inštancie

Zdieľaný katalóg drží športové dáta, zdroje, kvalitu dôkazov a počiatočné herné hodnoty. Každý klub môže nezávisle podpísať ľubovoľného katalógového hráča. Existujúca kontrola podpisu odmieta druhý aktívny kontrakt rovnakého ID v danom klube.

Prvá inštancia hráča v klube má stabilný kľúč JSON trojice `[careerId, clubId, playerId]`. Nesie počiatočný OVR, snímku atribútov v poradí `ATTRIBUTE_KEYS` a verziu zdroja. Zmluva ďalej drží dohodnutú mzdu, termín, morálku, zranenie a kondíciu. Celé zdrojové profily a športové štatistiky sa do uloženia nekopírujú.

`currentProfile` zloží herný profil zo snímky podpisu a voliteľných prírastkov atribútov. Herný OVR je snímka OVR plus zaokrúhlený vážený priemer **realizovaných rozdielov** po obmedzení atribútov na 1 až 99. Opakované čítanie nič nepripočíta. Bonusy zázemia patria do zápasového výpočtu. Nové vydanie katalógu môže zmeniť budúce podpisy, pričom uložená snímka a individuálny progres ostanú zachované.

Herné body, minúty, asistencie, doskoky, zisky, bloky a straty sa odvodzujú z nezmenených boxscore. Doménové projekcie `instanceHistory` a `aiPlayerHistory` rozlišujú klub. V používateľských zápasoch udalosti aj boxscore nesú stranu a identifikátor inštancie. V AI dueloch je kompaktný riadok už uložený pod domácim alebo hosťujúcim klubom jednoznačného zápasu.

Migrácia vytvorí snímku pri prvom zápise z aktuálneho katalógu. Staršie zápasy sa priradia podľa pôvodného ID v zodpovedajúcom klube bez zmeny uloženého výsledku. Ak katalóg už neobsahuje pôvodné ID, kontrakt a história sa zachovajú a chýbajúce zdrojové údaje zostanú nedostupné.

Voliteľný stav tréningu v inštancii drží individuálny plán, tréningové a zápasové XP a kompaktné míľniky. Realizované body menia existujúce atribútové rozdiely a profil ich odvodzuje zo snímky pri podpise. Staršie záznamy začínajú bez nových XP. Podrobnosti sú v [individuálnom rozvoji](PLAYER_DEVELOPMENT.md).

Od fázy 5.2 môže snímka inštancie obsahovať aj [herný potenciál](PLAYER_POTENTIAL.md). Rozpätie upravuje náročnosť ďalšieho rozvoja. Katalógové hodnotenia a už realizované rozdiely zostávajú samostatné.

Pri opätovnom podpise po odchode vznikne nová generácia so štvrtou zložkou identifikátora. Staršie inštancie si ponechajú celý kontrakt a rozvoj v archíve odchodov. Súhrny kompaktných zápasových zápisov rozlišujú generácie podľa virtuálneho dňa. [Prestupový systém](TRANSFER_SYSTEM.md)
