# Kontrakty herných príkazov · verzia 1

Obálka nesie `version: 1`, `requestId`, celočíselnú `expectedRevision` a diskriminovaný `command`. Príklad lokálneho vstupu je `{"version":1,"requestId":"req-123","expectedRevision":9,"command":{"type":"signPlayer","playerId":"player-id"}}`. Pri budúcom serverovom spracovaní adaptér preloží externé referencie na interné. Doména prijíma dôveryhodný `CommandAuthority` s `actorId`, `careerId`, `clubId` a rolou. Členstvo a rolu určí adaptér.

| Príkazy | Vstup |
| --- | --- |
| `signPlayer`, `promoteAcademyPlayer` | `playerId` |
| `submitLineup`, `saveTactics`, `repairLineup` | Zoznam `playerIds` s voliteľnou taktikou, samotná taktika alebo žiadosť o opravu |
| `setTrainingPlan`, `setAcademyTraining` | Hráč alebo zoznam hráčov a plán s intenzitou. `null` pri seniorskom tréningu znamená zrušenie priradenia |
| `manageContract`, `acceptTransferOffer` | `instanceId`, akcia a hodnota podľa akcie, prípadne `offerId` |
| `startScouting`, `watchPlayer`, `markScoutingRead` | Hráč, skaut a úroveň 0–2, hráč s poznámkou a prioritou alebo potvrdenie prečítania |
| `hireScout`, `hireCoach`, `purchaseUpgrade` | ID člena personálu alebo ID vylepšenia s očakávanou úrovňou |
| `setTicketPrice`, `signSponsor`, `buyPromotion` | Cena, ID sponzora alebo žiadosť o kampaň |
| `advanceGameDay`, `playFixture` | Režim `day` alebo `event`, respektíve `fixtureId` |
| `claimTournamentPrize`, `enterLeague`, `enterPostseason`, `finishPostseason`, `rolloverSeason` | Bez doplnkových polí |

Lokálna rola smie vykonať všetky príkazy. Rola `scheduler` má výhradne kalendár, odohratie zápasu, súťažné prechody a turnajovú odmenu. Rola `manager` má klubové príkazy v rámci svojho stavu. Každý príkaz pracuje s autoritatívnym dátumom, rozpočtom, cenami a pravidlami. Nominácia s voliteľnou taktikou sa schvaľuje ako jeden celok.

Odmietnutie má kód `invalid-command`, `forbidden`, `conflict` alebo `rule-rejected` a správu. Odmietnutie nevracia kandidátsky stav. Úspešný výsledok výpočtu nesie kandidáta s revíziou zvýšenou o 1 a udalosť `commandApplied`. Podľa zmeny môže obsahovať `calendarAdvanced`, `seasonChanged`, `fixturesResolved` alebo `clubCashChanged`. Udalosti sú interné a niektoré pokrývajú aj AI kluby. Potvrdenie pre klienta smie adaptér odoslať po commite.

`requestId` koreluje požiadavku s výsledkom. Opakovaná revízia je odmietnutá a sezónny prechod používa aj existujúcu bezpečnú detekciu opakovania. Autoritatívne opakovanie odpovede po výpadku siete bude vyžadovať trvalú potvrdenku viazanú na aktéra, ligu, ID požiadavky a odtlačok obsahu. [Doménová architektúra](DOMAIN_ARCHITECTURE.md)
