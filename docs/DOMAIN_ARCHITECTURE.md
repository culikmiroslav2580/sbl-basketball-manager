# Doménová architektúra · fáza 8.2

Doménový vstup `executeGameCommand` prijíma stav `CampaignCareer`, príkaz a dôveryhodný kontext oprávnení. Vracia kandidátsky stav s novou revíziou a doménovými udalosťami alebo typované odmietnutie. Výpočet neimportuje React, IndexedDB ani sieťový adaptér. Čas a semená preberá z kariéry. Nezapisuje do úložiska a negeneruje identitu požiadavky. [Implementácia](../src/lib/domain/game-commands.ts)

| Oblasť | Existujúci zdroj pravidiel |
| --- | --- |
| Kalendár, tréning, XP a denné platby | `daily-events`, `players/training`, `payroll` |
| Zápasy, nominácia a taktika | `simulation/campaign`, `players/campaign-actions`, `tactics` |
| Klubové financie, podpisy a prestupy | `players/economy`, `players/campaign-actions`, `players/transfers`, `commercial`, `club-economy`, `club-development` |
| Personál, skauting a akadémia | `coaching-staff`, `scouting`, `youth-academy`, `academy-graduation` |
| Súťaže a ďalšia sezóna | `competition/league-state`, `competition/postseason-actions`, `competition/season-rollover` |

## Lokálna transakcia

1. Obrazovka odovzdá pomenovaný príkaz a očakávanú identitu a revíziu kariéry do `dispatchCareerCommand`.
2. `ProductionCareerStorage` skontroluje aktívny slot, načíta revíziu a zavolá doménu. Pri neplatnom príkaze sa kandidát neukladá. Pri staršom stave sa použije existujúca kompatibilná inicializácia a pôvodná ochranná záloha.
3. `IndexedDBCareerRepository` preverí stav a revíziu pri zápise. Prechod ročníka používa pôvodnú spoločnú transakciu archívu a aktívneho stavu. Na úspešný commit nadväzuje obnovenie klientského stavu.

Formát kariéry, archívov a exportu sa nemení. Správa slotov, obnova a import zostávajú operáciami úložiska. Interný spätný callback `ProductionCareerStorage.mutate` používajú testovacie nástroje úložiska.

## Čítacie hranice

Čítacia vrstva explicitne skladá štyri DTO. Verejná liga obsahuje fázu, výsledky, poradie a majstra. Vlastná súpiska obsahuje základné údaje o hráčovi, OVR, kondíciu a stav zranenia. Vlastné financie zahŕňajú hotovosť, záväzky a posledných 50 položiek bez interných referencií. Skautská projekcia obsahuje odhad OVR, interval potenciálu a dátum reportu. Bez reportu používa model hrubého odhadu. Oprávnenie na čítanie ligy overí adaptér a klubové projekcie navyše kontrolujú zhodu identity kariéry a klubu. [Implementácia](../src/lib/domain/game-projections.ts)

Používateľské referencie dodáva dôveryhodný adaptér. Pre multiplayer musia byť nepriehľadné, pretože existujúce interné identifikátory môžu odhaľovať semeno generovania. Úplný stav, interný potenciál, parametre generovania a zdrojové identifikátory účtovných udalostí nepatria do serverovej odpovede. Lokálne obrazovky ďalej čítajú uloženú kariéru z IndexedDB. Lokálny používateľ má prístup k vlastným dátam prehliadača.

## Hranice pred zapojením servera

`CampaignCareer` dnes reprezentuje jeden spravovaný klub a zvyšok ligy riadený AI. Doménové rozhranie rozlišuje plánovač a manažéra. Prístup viacerých ľudí k rôznym klubom jednej ligy vyžaduje autoritatívny ligový agregát alebo bezpečný klubový pohľad, serverový resolver verejných referencií a členstva. Adaptér musí zároveň ukladať potvrdenky príkazov a udalosti v rovnakej transakcii ako stav. Premietanie existujúcich detekcií udalostí do auditného alebo publikačného záznamu si vyžiada samostatné rozšírenie. [Plán ďalších fáz](MULTIPLAYER_ROADMAP.md)
