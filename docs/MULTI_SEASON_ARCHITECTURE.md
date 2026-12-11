# Architektúra viacsezónnej kariéry · 6.1.1

Kariéra sa ukladá v existujúcom IndexedDB repozitári. `activeState` obsahuje jedinú aktuálnu sezónu. Historické sezóny sú pripnuté referenciami v `careers`. Bežná herná zmena pracuje s aktívnou snímkou a jej indexmi. Súhrny histórie a zápasové záznamy sa čítajú pri návšteve histórie klubu.

## Identita

`seasonId` vychádza z existujúceho identifikátora používaného v súťažiach. `seasonOpening` umožňuje uložiť poradové číslo sezóny, začiatočný a koncový rok a virtuálny deň začiatku. Existujúce kariéry používajú odvodenú identitu prvého ročníka a pôvodný rozpis. Archív pridáva dátum posledného finálového zápasu, stav dokončenia a verzie ligy, play-off, zápasového enginu a ekonomických pravidiel. Ekonomická značka na manifeste opisuje stav pri uzavretí. Verzie jednotlivých udalostí sú zachované v pôvodných ponukách, pri návštevnosti a v účtovných podkladoch.

Prvé zmluvné obdobie pozná inštanciu podľa `[careerId, clubId, playerId]`. Opätovný podpis pridáva generáciu. Sezóna je samostatný rozsah archívneho kľúča, takže zostáva priechodná identita hráča aj pri budúcom prenose zmluvy medzi sezónami. Rovnaký katalógový hráč môže súčasne patriť viacerým klubom. Agregované štatistiky archivujú ID inštancie. Pri kompaktnom zápise sa aktér vyhľadá podľa uloženého dňa zápasu v zmrazených zmluvách a generáciách.

## Archivovanie a migračná hranica

V sekcii **História klubu** môže používateľ po finále zapečatiť sezónu. Repozitár zostaví manifest a porovná zrekonštruovaný stav s uloženou snímkou. Jedna transakcia znova overí revíziu, pridá dáta archívu, uloží kontrolnú zálohu pôvodnej revízie a pripne manifest k novej revízii. Pri nedostatku miesta alebo prerušení ostane pôvodná revízia dostupná. Pri opakovaní už úspešnej operácie sa overí príslušný archív a vráti pôvodný výsledok. Stará revízia po ďalších herných zmenách vyvolá konflikt.

Aktualizácia databázy pridá kolekcie bez prepisu existujúceho JSON. Pred dokončením finále sa archív nevytvára. Aktuálny dokončený ročník ostáva k dispozícii pre existujúce obrazovky. Pri budúcom prechode bude repozitár môcť v tej istej transakčnej hranici pripnúť archív a zaregistrovať pripravený aktívny stav ďalšej sezóny. Bezpečné kroky pre jej generovanie, rozpočet, pokračovanie zmlúv a súťažný kalendár patria do samostatnej fázy. Obnova z inej sezóny už vie vymeniť rozsah aktívnych indexov.

## Uloženie a prenos

Záloha ukladá aktívnu snímku a kontrolované referencie na nemenné archívy. Explicitná obnova vracia presnú množinu referencií zálohy. Zmazanie kariéry skryje jej archívy a zachová telá dostupné existujúcim zálohám, podobne ako ostatné dáta v zálohe. Preto nemusí okamžite uvoľniť miesto. Kopírovanie mení rozsah kariéry v archivovaných inštanciách a zápasových referenciách, ponecháva sezónne a súťažné ID a vytvorí nové kontrolné súčty.

Prenosný `.sblsave` obsahuje kompletný aktívny stav aj všetky pripnuté archívy. Ekonomická a súťažná história vychádzajú zo skutočne uložených zápasov a dokladov. Pri otvorení zápasu sa číta uložený boxscore alebo prehrávanie. Staré modelové náhrady prípravy bez uloženého zápasového záznamu sa nedopĺňajú.

[Schéma](SEASON_ARCHIVE_SCHEMA.md) · [Merania](SEASON_ARCHIVE_TEST_REPORT.md)
