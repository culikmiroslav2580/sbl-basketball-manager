# Serverové čítacie modely · 8.4.4

Interné služby `LeagueReads` a `ClubReads` skladajú explicitné DTO z autoritatívnych tabuliek. `ReadScope` prijíma dôveryhodný resolver aktéra, samostatný databázový pool s rolou `sbl_reader` a stabilný súkromný kľúč s najmenej 32 bajtmi. Táto integrácia zatiaľ nemá HTTP endpoint ani registráciu. Offline hra používa svoj existujúci čítací a úložiskový tok.

| Projekcia | Obsah | Prístup |
| --- | --- | --- |
| Liga, tabuľka, kalendár | Názvy klubov, ročník, virtuálny deň, uzávierky, tabuľka a potvrdené skóre | Každý vo verejnej lige, aktívny člen v súkromnej lige |
| Historické štatistiky a prehrávanie | Povolené box skóre alebo časované udalosti jedného zúčtovaného zápasu | Podľa viditeľnosti ligy |
| Trh | Meno, pozície, označenie fiktívnej identity a verejná referencia | Podľa viditeľnosti ligy |
| Súpisky a zmluvy | Vlastná inštancia, celkové OVR, kondícia, informácia o zranení, termíny a skutočné dohodnuté sumy. Oddelená história odchodov. | Aktívny klubový mandát |
| Financie | Zostatok, rezervy, dlhy, disponibilná suma a samostatná stránka dokladov s dátumom, kategóriou a sumou v centoch | Aktívny klubový mandát |
| Skauting a porovnanie | Vlastný termín úlohy, odhad OVR a interval potenciálu dokončeného reportu. Najviac osem hráčov pri porovnaní. | Aktívny klubový mandát |
| Akadémia | Vlastní odchovanci, kondícia, informácia o zranení, dostupný skautský odhad | Aktívny klubový mandát |
| Nominácia | Vlastní nominovaní hráči, zverejniteľné taktické nastavenia, štartéri a minúty rotácie | Aktívny klubový mandát |
| Oznámenia | Typ udalosti a čas zúčtovania kola alebo dokončenia sezóny | Podľa viditeľnosti ligy |

Všetky zoznamy majú limit 1 až 30 položiek na stránku a najviac 5 000 stránok. Prehrávky a finančné doklady sa čítajú samostatne. Pri zadaní neplatnej referencie, neplatného filtra alebo nedostatočných oprávneniach služba vráti `null`. Chyba databázy alebo resolvera má jednotnú správu `Read model unavailable`.

Databáza prideľuje náhodné verejné UUID ligám, klubom aj zápasom. Hráčske referencie používané na trhu, v akadémii a na súpiske používajú HMAC-SHA-256 s oddeleným typom identity a ligovým rozsahom. Akadémia a seniorská inštancia obsahujú aj klubový rozsah. Trhová referencia sa používa pri vyhľadávaní v katalógu danej ligy a porovnaní. Referencia inštancie ostane rovnaká pri predaji, v histórii kontraktov, box skóre aj prehrávke. HMAC kľúč patrí do serverového úložiska tajomstiev a jeho strata alebo výmena bez migračného plánu zmení odvodené referencie.

Klubová autorizácia vyžaduje súčasne aktívne členstvo s vhodnou rolou a platný klubový mandát podľa databázového času. Komisár bez mandátu má prístup iba k ligovým výstupom. Roly `sbl_reader` a `sbl_projector` sú interné PostgreSQL roly bez prihlasovania. Privilegované pripojenie číta údaje potrebné na zostavenie DTO a autorizáciu uplatňuje serverová služba. Budúca sieťová vrstva potrebuje overený resolver a musí používať tieto služby ako jediný vstup k novým projekciám.
