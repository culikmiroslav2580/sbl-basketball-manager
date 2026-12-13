# Bezpečnostný model multiplayera · fáza 8.1

Klient, jeho hodiny, lokálne súbory a vstupy HTTP sú nedôveryhodné. Supabase Auth určuje identitu. O povolení operácie rozhoduje aktuálne členstvo, mandát ku klubu, fáza ligy a serverové pravidlá. Tieto kontroly platia aj pri opakovaní už spracovaného príkazu.

| Hrozba | Ochrana | Overenie pred vydaním |
|---|---|---|
| Prístup do cudzej ligy alebo zmena cudzieho klubu | Zložené FK, RLS nad ligou a kontrola mandátu v transakcii. Jednotná odpoveď pre cudzí a neexistujúci zdroj. | Dva účty a dve ligy, odobratie mandátu a relácia so zastaranými claims. |
| Podvrhnuté skóre, hotovosť, XP, atribúty a poplatky | Príkazy prijímajú iba voľby hráča. Server načíta pravé vstupy, overí ponuku a vypočíta účinky. Databáza blokuje priame zápisy z klientskych rolí. | Negatívne testy kontraktu API a kontrola účtovných a športových invariantov. |
| Opakované alebo súbežné odoslanie | Jedinečné doklady a kanonický hash vstupu, revízie a databázové zámky. Herné účinky majú stabilné doménové kľúče. | Paralelné prijatia ponuky, dvojitý podpis či uzávierka, pád pracovníka a stratené potvrdenie po commite. |
| Únik pravého potenciálu cez katalóg, filtre, ceny, replay či klientsky balík | Privátne ratingy a seedy, nepriehľadné verejné ID, výber povolených atribútov v projekciách. Filtre pracujú s povoleným skautským odhadom. Ceny, mzdy, logy a zmeny stavov otestovať na odvodenie potenciálu. | Kontrola JSON, RSC, balíka, triedenia, chýb, archívov a oznámení z pohľadu súpera. |
| Prenos upravenej lokálnej kariéry | SBL súbor je nedôveryhodný aj pri platnom SHA-256. Klub v konkurenčnej lige vytvorí iba serverová inicializácia. Budúce osobné zálohy majú oddelený priestor. | Starý súbor sa načíta lokálne a súťažné rozhranie z neho neprijme stav. |
| Únos relácie, CSRF, XSS a pozvánky | HTTPS, bezpečné vlastnosti cookies podľa toku Auth, kontrola Origin alebo CSRF ochrana pri zápise, výstupný escaping, pozvánky s hashom a expiráciou, MFA pre operátorov. | Testy odhlásenia, revokácie, originu, pozvánok a nežiaduceho spustenia vloženého textu. |
| Zahltenie a uniknuté kľúče | Limity na účet, IP a ligu, stropy veľkosti vstupov, stránkovanie, obmedzené rady a časy výpočtu. Oddelené prostredia, rotácia tajomstiev a audit operátorských zásahov. | Záťažové testy termínov, odmietnutie veľkého vstupu, revokácia a bezpečný audit bez súkromných tokenov a seedov. |

## RLS a oprávnenia

| Projekcia | Podmienka čítania | Klientsky zápis |
|---|---|---|
| Verejná stránka ligy | Iba explicitne zverejnené súhrny verejnej ligy. Súkromnú ligu vidí aktívny člen. | Zakázaný. |
| Nominácie a zápasy | Člen ligy vidí schválené výsledky. Pred uzávierkou vidí nomináciu len manažér daného klubu. Po uzávierke sa zobrazí definovaná verejná projekcia. | Nomináciu odosiela typovaným príkazom. |
| Vlastná súpiska, financie a skauting | Aktívny mandát `auth.uid()` na príslušný klub a ligu. Širšie údaje iba pre auditnú rolu s konkrétnym poverením. | Zakázaný priamy zápis. |
| Skryté hodnoty a interné záznamy | Bez grantov pre `anon` a `authenticated`. | Zakázaný. |
| Replay | Oprávnenie na zápas a stav `ready`. Citlivé objekty autorizovať pri každom stiahnutí. Zdieľateľné objekty môžu použiť krátko platnú podpísanú URL. | Zakázaný. |

Predvolený prístup je zakázaný. RLS a SQL granty sa testujú samostatne. Pre pohľady použiť `security_invoker` s overenými právami k podkladom alebo oddelené projekčné tabuľky s RLS. Ak sa členstvo vyhodnocuje pomocou `SECURITY DEFINER`, oprávnenia funkcie obmedziť, nastaviť fixný `search_path`, kvalifikovať schémy a odobrať `EXECUTE` pre `PUBLIC`. Rola `service_role` obchádza RLS. Bežné operácie používajú užšie roly a kľúč privilegovanej roly sa nikdy nedostane do prehliadača. Pri priamom SQL spojení server dosadí overenú identitu alebo ju overí v rozhraní príkazu. `auth.uid()` sa pri ľubovoľnom spojení automaticky nenastaví.

## Revízie, idempotencia a súbeh

- Identita príkazu je `(league_id, actor_id, request_id)`. Uloží sa hash normalizovaného obsahu a výsledná revízia. Opakovanie s rovnakým hashom po autorizácii vráti pôvodný výsledok. Iný hash vráti konflikt. Pôvodný doklad sa hľadá pred kontrolou aktuálnej revízie, aby retry po stratenom potvrdení fungoval.
- Zámky krátkych príkazov používať v poradí liga, kluby podľa ID, inštancie a ponuky. Tam, kde sa kalendár nemení, použiť kompatibilnú kontrolu fázy ligy bez serializácie všetkých klubov. Príkaz kontroluje príslušné revízie v transakcii. Pri konflikte 409 klient načíta novú projekciu a pri zmenených podmienkach vyžiada nové potvrdenie.
- Uzávierka používa čas DB a tú istú uzamykaciu hranicu ako príkazy meniace otvorené kolo. Úloha má unikátny kľúč typu liga, sezóna, deň či zápas. Dlhý výpočet pracuje s digestom uzamknutých vstupov. Potvrdenie overí aktuálny token prenájmu a atomicky pridá výsledok spolu s finančnými dokladmi, XP, zraneniami, tabuľkou a outboxom. Opakovaná práca je možná a stav sa zapíše raz.
- Online generovanie používa súkromnú deriváciu so serverovým kľúčom a kontextom režimu, ligy, ročníka a účelu. Derivácia aj engine majú verziu. Súkromná hodnota nesmie byť odvoditeľná z verejného ID, dostupného klientského kódu ani zo zverejneného seedu prehrávania.

Otvorené riziká sú kolúzia, ekonomika kontumácií, únik potenciálu cez odvodené ponuky, obnova veľkých archívov a správa privilegovaných kľúčov. Kritické body sú súčasťou podmienok postupu v [implementačnom pláne](MULTIPLAYER_ROADMAP.md).
