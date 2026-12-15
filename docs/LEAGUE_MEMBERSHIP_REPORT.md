# Overenie členstva a mandátov · 8.5.2

`npm run test:lobby` používa existujúcu izolovanú zostavu so skutočným GoTrue, PostgreSQL, Kongom, PostgREST a Chromium. Umožňuje skúšať prihlásenie a zmeny klubovej príslušnosti nad jednorazovými testovacími účtami a databázou. Produkčný build musí byť pripravený pred spustením. Oddelený Playwright možno pripojiť cez `SBL_PLAYWRIGHT_MODULE` a pre systémový Chromium slúži `SBL_CHROMIUM`. [Spustenie testov](AUTH_SECURITY_REPORT.md)

Testovací scenár vytvára dve nezávislé ligy, kontroluje rozpočty a súpisky 22 klubov a odosiela súbežné prijatie dvoch pozvánok na rovnaký klub. Pokrýva odmietnutie cudzieho používateľa, neplatnú alebo odvolanú pozvánku, opakované použitie, pokus obísť pevne vybraný klub, zamietnutie druhého mandátu v jednej lige a prijatie mandátu v druhej lige. Odobratie mandátu sa overuje skutočným čítaním financií a ďalších súkromných údajov cez existujúce serverové projekcie. Podpis hráča v jednej lige slúži ako kontrola nezávislosti klubových účtov.

## Výsledok overenia

Integračný beh prešiel s tromi overenými účtami, dvoma súkromnými ligami a 22 klubmi. Test potvrdil idempotentné vytvorenie ligy, najviac jeden mandát na klub a manažéra v rámci ligy aj jednorazovosť spoločného odkazu pri súbežnom výbere dvoch rôznych klubov. Druhá liga zachovala vlastné financie. Podpis hráča v nej zmenil iba jej rozpočet. Komisár bez mandátu nemal prístup k financiám, skautingu ani nominácii.

Desktop pri 1 440 px a mobil pri 375 px prešli v Chromium. V rozhraní sa načítalo 11 klubových rámov s logami. Mobilný náhľad pozvánky aj lobby prešiel kontrolou horizontálneho pretečenia. Prešiel aj celý regresný tok účtu cez GoTrue. Prešlo tiež 167 regresných testov, PostgreSQL, PostgREST, databázové testy príkazov a čítacích projekcií, lint a TypeScript. Priamy build zastavilo externé sťahovanie fontov. Produkčný build s lokálnymi kópiami rovnakých fontov vygeneroval 190 stránok.

Pred pilotom treba preveriť správu pozvánok a relácií na schválenom HTTPS stagingu a pripraviť podmienky spustenia ligy a prevzatia voľných klubov AI. Pripravenosť používateľov a harmonogram sú podklady pre tento budúci prechod.
