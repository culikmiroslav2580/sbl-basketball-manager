# Bezpečnostný audit multiplayera · 8.4.5

Audit skontroloval kód Command Service, zakladanie ligy, doménové validátory, migrácie PostgreSQL, plánovač, outbox a serverové DTO. Databázové skúšky používali výhradne izolované vývojové prostredie. Autentifikácia služby bola testovacia. PostgREST overoval samostatnú schému s lokálnymi testovacími JWT.

## Zistenia a opravy

| Závažnosť | Zistenie | Výsledok |
| --- | --- | --- |
| Vysoká | Mandát mohol vypršať pri čakaní na výhradný zámok klubu a opakovaný príkaz stále získal potvrdenku. | Čas sa znovu kontroluje po získaní zámku. Regresia s potvrdeným databázovým čakaním pred opravou zlyhala a po oprave prešla. |
| Vysoká | Uzávierka mohla prejsť počas ukladania klubového príkazu. Zápis by ešte ovplyvnil vstup do kola. | Databázový čas sa overí aj po zápise, pred potvrdením. Regresia mení uzávierku pri uložení potvrdenky a overuje návrat stavu, revízie, dokladov a outboxu. |
| Stredná | Príkazová rola mala širšie čítacie oprávnenia, než potrebuje. | Zápasové čítanie sa obmedzilo na stĺpce potrebné pre súťaž. Rola stratila čítanie seedov, prehrávok, uzamknutých nominácií, interných ratingov, archívov a pozvánok. Regresia overuje zamietnutie všetkých príslušných čítaní. |

Audit v testovanom rozsahu nezistil kritickú chybu. Časová kontrola pred potvrdením určuje hranicu prijatia zápisu. PostgreSQL následne potvrdí transakciu a výsledok sa odošle až po úspešnom commite.

## Overené hranice

- Identita aktéra pochádza z dôveryhodného kontextu. Podvrhnutý aktér v JSON, nepovolený príkaz, upravená cena a pokus dodať lokálnu kariéru zlyhali. Konkurenčná liga potrebuje serverový pôvod kariéry aj podľa zloženého databázového kľúča.
- Mandát a členstvo sa kontrolujú pred čítaním potvrdenky, aj pri požiadavke s rovnakým ID. Zložené ligové kľúče, kontrola revízií a samostatné rozpočty chránia súbeh. Rovnakého katalógového hráča podpísali všetky kluby v samostatných inštanciách.
- Bežné SQL roly nemajú prístup k internému seedu, potenciálu, uzamknutým nomináciám, plánovaným úlohám ani k priamemu zápisu skóre, hotovosti či XP. Projekcie odmietli interné ID a cudzie klubové a ligové referencie. Balík offline klienta neobsahoval testované názvy a SQL interných modulov.
- Potvrdenka, účtovné doklady, zápis stavu a outbox vznikajú spolu. Hraničné prípady zahŕňali starú revíziu, odstavené spojenie, stratenú odpoveď, súbežný pokus a odobratie oprávnenia.

## Otvorené riziká

- **Vysoká, blokuje pilot.** Chýba integračný dôkaz produkčne použiteľnej identity, autentifikačnej relácie, pozvánok a mapovania nepriehľadných identít na herné príkazy. Roly pre interné databázové služby musia mať samostatné poverenia. Platný mandát kontroluje služba aj pri každom čítaní.
- **Stredná.** Schéma `sbl_api` má staré pomocné RLS projekcie so stĺpcami, ktoré používajú interné ligové alebo klubové UUID. Autoritatívne služby ich neplnia. Pred zavedením API treba tieto tabuľky vyradiť z klientskych grantov alebo jednoznačne oddeliť ich použitie. Budúce čítanie herných údajov má ísť cez DTO.
- **Stredná.** Pozorovateľ môže odhadovať kvalitu z výkonov či zo svojich zmluvných údajov. Už potvrdené oznámenia závisia od zachovania zdrojového outboxu pri obnove. Rotácia kľúča verejných referencií potrebuje plán kompatibility.
- **Stredná.** Kontumačný zápas používa bežné príjmy a náklady. Prehrávajúci klub dostane pred komerčnými položkami čistých 500 € doma alebo 2 000 € vonku a pri nedostupnosti oboch klubov určí víťaza deterministický žreb. Pravidlá dlhodobej neaktivity a ich finančných následkov treba pred pilotom schváliť.
- **Stredná.** Limity požiadaviek, ochrana pred zahltením, autorizovaná prevádzková diagnostika a obnova zo zálohy čakajú na overenie. Testy izolovanej databázy nepokrývajú sieťové hranice budúceho verejného rozhrania.
