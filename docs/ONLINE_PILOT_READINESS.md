# Podmienky vstupu do uzavretého pilotu · 8.5

Serverové jadro má overený jeden kompletný ročník v izolovanom PostgreSQL. Aktuálny stav je pripravený na internú integráciu. Prihlásenie používateľov a prevádzkovo uzavretý pilot majú nasledujúce podmienky.

| Oblasť | Podmienka prijatia |
| --- | --- |
| Supabase Auth a relácie | Spustiť plný vývojový stack. Overiť podpis, vydavateľa, publikum a expiráciu tokenu. Zahrnúť obnovu relácie, odhlásenie, odobratie mandátu a prístup cez starú reláciu. |
| Registrácia a prihlasovanie | Otestovať povolenú registráciu, obnovu prístupu, overenie e-mailu a správne vytvorenie profilu. Oddeliť staging od lokálnych a budúcich produkčných poverení. |
| Pozvánky a členstvo | Jednorazové pozvánky s expiráciou a revokáciou. Atomické prijatie a pridelenie klubu. Ukázať ukončenie mandátu a zamedziť samostatnému vstupu používateľa do cudzej ligy. |
| Serverové API | Zaviesť overený kontext ku každej požiadavke, ligové mapovanie verejných referencií na interné príkazy a bezpečné chybové odpovede. Zmerať únik cez ceny a dostupnosť ponúk. |
| Limity a monitoring | Zaviesť limity na účet, ligu, adresu a telo požiadavky. Merať vek fronty, dĺžku prenájmu, zámky, neúspešné príkazy, revokácie a nezrovnalosti účtovníctva. |
| Zálohy a obnova | Overiť obnovu databázy a prípadného objektového úložiska. Nacvičiť pozastavenie kalendára, dobehnutie fronty, obnovu outboxu a kontrolu zostatkov. Dohodnúť RPO, RTO, uchovanie a správu kľúčov. |
| Sezónny prechod a archívy | Implementovať atomické uzavretie a otvorenie ročníka, nemenné archívy s kontrolným súčtom, čítanie naprieč ročníkmi a obnovu. Pred označením viacsezónneho režimu za pripravený vykonať integračný prechod s financiami a hráčskou históriou. |
| Neaktivita a kontumácie | Schváliť pravidlá dočasného zastupovania AI, návratu manažéra, uzávierok a administratívnych výsledkov. Otestovať športové aj finančné dôsledky opakovanej kontumácie. |

## Chýbajúce príkazy oproti singleplayeru

Autoritatívny klubový servis vykonáva podpis hráča, nomináciu vrátane voliteľnej taktiky a tréningový plán. Kalendár, automatická oprava nominácie, simulácia a súťažné fázy sú službou plánovača.

- Kontrakty, predĺženia, uvoľnenia a akceptovanie prestupových ponúk čakajú na autoritatívne príkazy. Interný test projekcie prestupu používa syntetickú ponuku a doménový model.
- Skautské úlohy, poznámky, shortlist, potvrdenie prečítania a správa personálu vyžadujú klubové príkazy. To isté platí pre tréning a postup odchovancov.
- Klubové investície, vstupenky, sponzori a marketing zatiaľ nemajú používateľské serverové operácie. Rozhodnutia o živote ligy a prechode sezóny potrebujú samostatné ligové transakcie a oprávnenia.
- Pred pilotom treba určiť, ktoré funkcie budú hráčom dostupné. Zvyšok má byť v pilotnom režime viditeľne nedostupný. Tok offline kariéry ostáva samostatný.

[Návrh architektúry](MULTIPLAYER_ARCHITECTURE.md) · [Merania](SERVER_INTEGRATION_REPORT.md) · [Bezpečnostné zistenia](MULTIPLAYER_SECURITY_AUDIT.md)
