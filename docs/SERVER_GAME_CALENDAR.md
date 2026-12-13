# Autoritatívny herný kalendár · 8.4.3

`leagues.virtual_day` je spoločný herný deň 11 klubov. `season_clocks.starts_at` je databázový čas UTC, od ktorého sa odvodzujú termíny. Časová pečiatka UTC určuje dostupnosť úlohy a uzávierku. Deň simulácie určuje sezónny rozpis. V bežnej konfigurácii platí 86 400 sekúnd na deň, testy používajú nulový interval. Čas klienta neovplyvňuje ani jednu hodnotu.

Interné `LeagueScheduler.start` vytvorí hodiny, rozpis prvej dávky a prvú úlohu v jednej transakcii. Opakované spustenie vráti existujúci kalendár. Vyžaduje úplnú ligu, nepoužitý začiatok sezóny a podporovanú verziu enginu.

Denná úloha spracuje nasledujúci deň všetkých klubov v jednej transakcii. Zdieľaná doménová funkcia zachová poradie pôvodných krokov.

1. Vyplatí splatné mzdy a ukončí vypršané zmluvy personálu.
2. Sleduje ceny a dokončí skautské reporty.
3. Spracuje komerčné garancie, prestupové udalosti a hráčske kontrakty.
4. Spracuje udalosti akadémie.
5. Vykoná regeneráciu, zdravotné kontroly a tréning s príznakom vlastného zápasového dňa.

Nový virtuálny deň a doklady sa uložia spolu s klubovými a kalendárnou revíziou. Ak má deň nerozhodnuté kolo, ďalší deň sa sprístupní až po zúčtovaní. Hotovosť sa aktualizuje z účtovnej knihy. Výpočty odvodených záväzkov a klubového stavu používajú pôvodnú doménu.

Príprava používa existujúce párovanie. Každá dvojica klubov odohrá doma aj vonku. Pri 11 kluboch má každý klub dva voľné termíny a 20 zápasov. Základná časť preberá 33 kôl a prepočítanie nasadenia po 22. kole. Play-in a play-off preberajú existujúci algoritmus pavúka. Po finále transakcia uloží majstra, posledný deň, konečný stav sezóny a udalosť ukončenia. Otvorenie ďalšieho ročníka je samostatná operácia nad ukončenou sezónou.

[Úlohy, uzávierka a zúčtovanie](MATCH_SCHEDULER.md)
