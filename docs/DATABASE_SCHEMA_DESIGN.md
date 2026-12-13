# Návrh databázovej schémy · PostgreSQL

Nasleduje logický model pre neskoršie migrácie. `auth.users` spravuje Supabase. Prevádzkové tabuľky majú UUID, čas vytvorenia a verziu tam, kde sa menia pravidlá. Peniaze sú v `bigint` eurocentoch. Vstupy z lokálneho modelu v eurách sa prevádzajú presne bez zaokrúhľovania. Kalendár oddeľuje virtuálny deň od `timestamptz` absolútnych uzávierok.

| Doména | Tabuľky a hlavné atribúty | Invarianty |
|---|---|---|
| Účet | `profiles(user_id, display_name)`, `league_memberships(league_id, user_id, role, status)` | Profil má FK na Auth. Členstvo je unikátne v lige. E-mail a identifikačné údaje Auth sa nevracajú iným členom. |
| Kariéra a liga | `careers(id, mode, owner_id, provenance)`, `leagues(id, career_id, calendar_revision, phase, ruleset_id)`, `league_clubs(league_id, id, template_id, club_revision)` | Pilot povoľuje jeden online herný svet na kariéru. Importovaná osobná záloha má samostatný priestor a nesmie mať konkurenčný `league_id`. |
| Mandát | `club_assignments(league_id, club_id, user_id, valid_from, valid_until, source)`, `league_invites` | Jeden aktívny manažér klubu. Jeden vedúci klub na používateľa a ligu v pilote. História prevzatí zostáva pre audit. Pozvánka má obmedzenú platnosť a jednorazové použitie. |
| Katalóg | `catalog_entries(id, scope, league_id, origin_club_id, public_identity)`, `catalog_ratings(catalog_id, rating_version, attributes, potential)` | Spoločné profily sú globálne alebo ligové. Odchovanec má vlastnícky klub a ligu. Hodnoty a seed sú v privátnej schéme. Verejná identita používa nepriehľadné ID. |
| Inštancia | `player_instances(league_id, id, club_id, catalog_id, generation, xp, fitness, attributes, lifecycle, status)` | Unikátna generácia pre klub a katalóg. Najviac jedna aktívne vlastnená inštancia katalógu na klub. Odídené inštancie si zachovajú ID. Žiadne unikátne vlastníctvo naprieč klubmi. |
| Akadémia a skauting | `academy_programs`, `academy_intakes`, `academy_members`, `scout_assignments`, `scouting_reports`, `shortlists` | Jeden kohortový vstup za klub a sezónu. Postup odchovanca použije rovnakú inštanciu. Klient dostáva len projekciu skautského reportu. |
| Kontrakty a trh | `contract_terms(league_id, club_id, player_instance_id, effective_from, effective_until, wage_minor, terms_version)`, `staff_terms`, `transfer_offers` | Obdobia rovnakej inštancie sa neprekrývajú. Uzavreté podmienky sa uchovajú. Prijatie ponuky sa viaže na jej ID a stav. Splatné mzdy majú unikátny doklad. |
| Financie | `club_balances`, `ledger_entries(league_id, club_id, season_id, event_id, leg_no, currency, amount_minor)`, `wage_dues` | Účtovný zápis sa len pridáva. `(league_id, club_id, event_id, leg_no)` je unikátne. Rezervy, dlhy a projekcia hotovosti sa aktualizujú atomicky. |
| Zápasy | `seasons`, `rounds`, `fixtures`, `lineup_submissions`, `locked_lineups`, `match_results`, `match_player_lines` | Jeden výsledok na zápas. Dve uzamknuté nominácie alebo explicitný dôvod absencie. Výsledok pripína verziu enginu, pravidiel, vstupy, digest a súkromnú seed referenciu. |
| Archívy | `season_archives`, `replay_objects`, `rulesets` | Archív viaže uzavretú sezónu na súhrn, veľkosti, digest a nemenné objekty. Replay kľúč je viazaný na zápas a obsah. Oprava má vlastnú revíziu. |
| Príkazy | `command_receipts`, `scheduled_jobs`, `outbox`, `audit_events` | Jedinečné kľúče príkazov a plánovaných herných udalostí. Rozlíšiť tímové príkazy, kalendár a zmeny oprávnení. |

## Fyzické hranice

- `private` drží pravé hodnoty, príkazy, finančnú knihu a frontu. API schéma sprístupňuje iba vybrané, dopredu zúžené projekcie. Privátne tabuľky nevystavovať cez Data API. Citlivé údaje oddeliť do samostatných tabuliek. RLS vyberá riadky, takže nedokáže skryť citlivé stĺpce v povolenom riadku.
- Pri ligových FK vrátane hráča, klubu, zápasu a sezóny vynútiť zhodu `league_id` pomocou zložených kľúčov. Klubový pôvod odchovanca chrániť ďalším FK alebo transakčnou kontrolou pri vytvorení inštancie. Vytvoriť indexy pre `(league_id, status, next_run_at)`, `(league_id, club_id, season_id, day)`, termíny výplat, FK a členstvo podľa účtu.
- Aktívna súpiska číta len platné podmienky a malú projekciu rezerv. Ukončené zmluvy, históriu XP, výplaty a výsledky dotazovať samostatne cez kľúče a stránkovanie. Ponechať identitu hráča a referencie zápasov dostupné aj po odchode. Partície účtovnej knihy a zápasových tabuliek pridať podľa nameraných dotazov. Pri partíciách zachovať unikátnosť herného efektu, prípadne cez nepartíciovaný register dokladov.
- Objekt replaya nahrať súkromne pod nemenný kľúč, overiť veľkosť a digest a potom v DB potvrdiť referenciu. Commit výsledku môže najskôr uložiť trvalý podklad pre outbox. Objekt je sprístupnený až po označení `ready`. Opakované doručenie má rovnaký kľúč. Pripnutá referencia sa neodstraňuje čistením nedokončených uploadov. Zapečatenie sezóny potvrdí manifest a zostatok, až keď sú povinné výsledky a archívne odkazy kompletné.

[Politiky prístupu a transakcie](SECURITY_THREAT_MODEL.md)
