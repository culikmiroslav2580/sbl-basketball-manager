# Overenie členstva a mandátov · 8.5.2

`npm run test:lobby` používa existujúcu izolovanú zostavu so skutočným GoTrue, PostgreSQL, Kongom, PostgREST a Chromium. Umožňuje skúšať prihlásenie a zmeny klubovej príslušnosti nad jednorazovými testovacími účtami a databázou. Produkčný build musí byť pripravený pred spustením. Oddelený Playwright možno pripojiť cez `SBL_PLAYWRIGHT_MODULE` a pre systémový Chromium slúži `SBL_CHROMIUM`. [Spustenie testov](AUTH_SECURITY_REPORT.md)

Scenár overuje voľných 11 klubov po založení ligy, komisára bez mandátu, jednorazovosť ligovej pozvánky a členstvo bez prideleného klubu. Komisár a manažér súťažia o rovnaké miesto. Test pokrýva odmietnutú zmenu na obsadený klub, úspešnú zmenu s uvoľnením pôvodného klubu, odobratie mandátu a zdieľané oprávnenia. Pre dve ligy kontroluje nezávislosť 22 klubových rozpočtov. Pri internom štarte kalendára overuje prevzatie voľných klubov správou AI a uzamknutie výberu klubov.

Test prešiel v izolovanom GoTrue a PostgreSQL so skutočným Chromium na desktope a pri šírke 375 px. Pri štarte testovanej ligy zostal jeden ľudský mandát a desať voľných klubov bolo pridelených AI. Prešlo 167 regresných testov, PostgreSQL, lint, TypeScript a produkčný build s lokálnymi kópiami fontov. Pridelenie AI sa uplatňuje pri budúcich štartoch kalendára. Automatické online rozhodovanie AI zostáva samostatnou úlohou.
