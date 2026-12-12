# Kalibrácia mládežníckej akadémie

Tri kariéry s produkčným kalendárom a deterministickými seedmi dokončili **15 sezón, 4 662 zápasov a 165 klubových finančných uzávierok**. Testované stratégie boli úsporná v Leviciach, rozvojová v Prievidzi a Moneyball v Komárne.

| Stratégia | Stupeň v 5. sezóne | Prijatí / aktívni / pripravení | Priemerný rast OVR aktívnych | Výstavba / prevádzka spolu | Konečná hotovosť |
|---|---:|---|---:|---:|---:|
| Úsporná | 1 | 9 / 3 / 0 | +4,67 | 25 000 € / 21 350 € | 856 362 € |
| Rozvojová | 4 | 16 / 8 / 2 | +6,63 | 262 500 € / 70 450 € | 267 030 € |
| Moneyball | 3 | 12 / 5 / 1 | +7,00 | 139 500 € / 51 350 € | 647 067 € |

Naprieč používateľmi a AI vstúpilo do akadémií 351 talentov, z toho 294 domácich (83,8 %). Pobyt ukončilo 202 talentov. Prievidza počas testu dosiahla štvrtý stupeň z povolených piatich. V jej kariére vzniklo osem administratívnych zápasov. Akadémia zatiaľ nedodáva hráčov do seniorskej súpisky. Vyhodnotenie športovej návratnosti preto patrí do fázy, ktorá sprístupní postup. Koeficienty sú v [pravidlách akadémie](YOUTH_ACADEMY.md).

Spustenie integrácie používa `SBL_ACADEMY_AUDIT=1 node scripts/audit-long-term.mjs /tmp/sbl-academy-audit`. Sezónne výsledky sú v [academy-careers.json](../scripts/data/academy-careers.json). Izolované testy pokrývajú deterministický príjem, rast šance kvality podľa úrovne, domácu príslušnosť, výdavky, ochranu rezervy, pozastavenie tréningu, vekový odchod, skauting, filter trhu a kontrolu poškodených údajov.

## Zostavenie a kompatibilita

Prešlo 159 testov, lint a kontrola TypeScriptu. Bežný build narazil na nedostupné sťahovanie Manrope a Barlow Condensed z Google Fonts. Pomocný produkčný build použil lokálne súbory WOFF2 tých istých písem a vytvoril 179 stránok. Nastavenie projektu ostalo bez zmeny.

Chromium overil otvorenie akadémie, nákup, príjem, zmenu plánu a intenzity aj pretrvanie po obnovení pri šírkach 320, 375, 430 a 1440 px. Scenár IndexedDB overil prechod ročníka, export a import do čistej databázy, kópiu aktívneho stavu a archívu, obnovu a premapovanie inštancií odchovancov.
