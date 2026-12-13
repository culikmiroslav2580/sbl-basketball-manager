# Doménové regresie · fáza 8.2

Na deterministických vstupoch sa porovnával celý kandidátsky stav s priamym volaním pôvodnej operácie. Na prípravnom zápase sa porovnali skóre, prehrávanie, virtuálny deň, kontrakty, tréningový a zápasový progres aj finančné údaje. Opakované spracovanie z rovnakého vstupu vrátilo rovnaký výsledok aj udalosti. Test pokryl podpis, nomináciu s taktikou, tréning, posun kalendára, zápas, skauting, podpis odchovanca a prijatie prestupovej ponuky.

Odmietnutia pokrývajú neznámy zápas, cudziu klubovú identitu, nepovolenú rolu, neznámy príkaz, pokus doplniť hotovosť alebo XP, zastaranú revíziu a neplatnú taktiku po úspešnej validácii nominácie. Po odmietnutí zostáva vstup nedotknutý a výstup nemá stav na uloženie. Testy projekcií kontrolujú klubový rozsah, orientáciu verejného skóre, skautský odhad a neprítomnosť interných identifikátorov, semien a presného potenciálu.

Chromium regresia používa izolované IndexedDB databázy. Pri neplatnom typovanom príkaze kontroluje uloženú snímku. Dve pripojenia potom odošlú platný príkaz s rovnakou revíziou a presne jeden zápis uspeje. Existujúce scenáre používajú kompletný sezónny fixture s 315 zápasmi a pokrývajú aj staré uloženia, archívy, export, obnovu, prerušenia transakcií a chyby kvóty. Nový športový audit nebol potrebný.

## Overenie

- `npm run test` prešiel všetkými 165 testami vrátane štyroch nových doménových scenárov. `npm run lint` a `npx tsc --noEmit` prešli bez hlásení.
- `npm run test:storage-browser` overil v Chromiu osem migračných scenárov, deväť bodov prerušenia a produkčnú aplikáciu cez `SBL_PREVIEW_URL`.
- Natívny `npm run build` zastavilo nedostupné sťahovanie fontov Barlow Condensed a Manrope z Google Fonts. Produkčný build s lokálnymi súbormi rovnakých fontov prostredníctvom `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` vygeneroval všetkých 179 stránok. Kód fontov sa touto fázou nemenil.

Serverové členstvo, trvalé potvrdenky a zdieľaný ligový stav si vyžadujú samostatné integračné testy serverovej vrstvy. [Kontrakty príkazov](GAME_COMMAND_CONTRACTS.md)
