# AI manažéri · fáza 3.6

Desať klubov vedú deterministickí manažéri. Každý svet obsahuje všetkých sedem archetypov. Priradenie vychádza z hashu ID kariéry a poradia klubov. Hash kariéry, klubu a hráča ďalej určuje toleranciu rizika, pozičné preferencie a malé odchýlky pri nákupe.

| Archetyp | Nákup a taktika |
| --- | --- |
| Staviteľ hviezd | Pri prvých piatich podpisoch uprednostňuje OVR. Pri dopĺňaní lavičky silnejšie penalizuje cenu a pri dostatku energie zvyšuje vyťaženie základnej päťky. |
| Dátový analytik | Váži obvodovú obranu, doskok, kontrolu lopty a streľbu podľa citlivosti enginu. Celkové mzdové záväzky a podpis znižujú poradie drahších hráčov. |
| Rozvoj mladých | Bonus za vek vyžaduje doložený vek aj existujúci potenciál. Bez nich rozhoduje zápasový profil a cena. Šetriaca rotácia zapája lavičku. |
| Defenzívny tréner | Váži obranu a doskok. Zvoľní tempo, pri vhodnej zostave môže nastaviť zónu alebo vyššiu intenzitu. |
| Ofenzívny tréner | Váži streľbu, tvorbu šancí a kontrolu lopty. Pri dobrej kondícii používa rýchle tempo. |
| Vyvážený manažér | Kombinuje OVR, využívané atribúty a cenu. Pri výbere základnej päťky zohľadňuje doloženú pozíciu a energiu. |
| Strážca rozpočtu | Pri zostavení 12-člennej zostavy uprednostní cenu a cieľ 210 000 € voľnej hotovosti po všetkých zákonných herných rezervách. Ide o dobrovoľnú stratégiu klubu. |

Každý podpis prechádza cez rovnakú kontrolu poplatku, mzdových záväzkov, mesačného stropu a prevádzkovej rezervy ako podpis používateľa. Algoritmus pred každým podpisom preveruje lacné dokončenie celej súpisky v rámci šiestich legionárskych miest. Každý klub vyberá zo spoločného katalógu nezávisle. Pri neznámej pozícii používa existujúci herný výber úlohy, ktorý nemení zdrojový profil.

Rozpis minút pokrýva 40 minút na pozíciu a 200 spolu. Každý nový deň AI regeneruje, overí chýbajúce miesta a prehodnotí nomináciu, základnú päťku, rotáciu a taktiku. Pri nízkej energii znižuje intenzitu. V tejto fáze aktívne míňa na podpisy a účtuje zápasy. Klubové objekty podporujú rovnakú infraštruktúru a bonusy, pričom autonómne nákupy vylepšení zatiaľ nie sú súčasťou stratégie.

Aktuálnu výkonnosť archetypov uvádza [simulačný audit](AI_WORLD_SIMULATION_REPORT.md).
