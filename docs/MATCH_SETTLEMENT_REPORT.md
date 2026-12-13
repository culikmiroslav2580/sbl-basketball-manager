# Overenie serverovej sezóny · 8.4.3

Integračný test `npm run test:database -- scheduler` používa PostgreSQL 17.12, samostatné databázové roly pre zakladanie ligy, klubové príkazy a plánovač a dve izolované ligy. Desiatim klubom test podpísal hráčov cez Command Service. Jeden klub ponechal bez súpisky, aby overil kontumácie. DB hodiny používali nulový interval pre zrýchlené prehratie jednej sezóny.

| Výsledok posledného behu | Hodnota |
| --- | ---: |
| Virtuálne dni | 226 |
| Prípravné zápasy | 110 |
| Zápasy základnej časti | 165 |
| Zápasy play-in | 3 |
| Zápasy play-off | 32 |
| Zápasy celkom | 310 |
| Zápisy zápasových príjmov a nákladov | 620 + 620 |
| Zápisy hráčskych miezd | 80 |
| Strany zápasov s uloženým dôvodom nedostupnosti | 50 |
| Hráčske štatistiky | 3 443 |
| Zhodné klubové zostatky so súčtom dokladov | 11 z 11 |

Test porovnal identifikátory rozpisu základnej časti a tabuľku s pôvodnými algoritmami, jeden uložený zápas s priamym volaním pôvodného enginu na rovnakých vstupoch a zápasové XP s doménovým výpočtom. Druhá liga ostala v počiatočný virtuálny deň bez zápasov.

Súbežné prevzatie dalo jediného vlastníka. Súbežná uzávierka uzamkla nominácie raz. Príkaz pred uzávierkou prešiel, po nej bol odmietnutý. Zdravotná nedostupnosť sa odlíšila od malej súpisky. Po vypršaní prenájmu nový pracovník dostal rovnaké uzamknuté vstupy a starý token zlyhal. Vložená chyba pri zúčtovaní zachovala klubový stav, doklady, výsledky aj outbox. Dva súbežné pokusy o potvrdenie vysporiadali kolo raz.

Prešlo tiež 165 herných regresných testov, transakčné a databázové regresie, samostatný PostgREST, lint a TypeScript. Priamy build zastavilo sťahovanie Google Fonts. Produkčný build s lokálnymi súbormi rovnakých fontov vygeneroval všetkých 179 stránok. Plný Supabase stack ani viacsezónna serverová prevádzka sa v tejto fáze netestovali. [Prevádzkové hranice](MATCH_SCHEDULER.md)
