# Online účty · 8.5.1

- `/online` poskytuje vstup k online účtu a odkaz na lokálne kariéry.
- `/online/registracia` prijíma prezývku, e-mail a heslo. E-mailový odkaz otvorí potvrdenie adresy. Profil vznikne až po overení adresy a obsahuje prezývku, iniciály a dátum vytvorenia účtu.
- `/online/prihlasenie` vyžaduje overený e-mail. Odhlásenie z profilu odstráni serverovú reláciu a jej cookie.
- `/online/obnova-hesla` pošle odkaz do e-mailu. Odkaz otvorí reláciu určenú výhradne na zmenu hesla. Po zmene sa treba prihlásiť novým heslom.
- `/kariery` otvára lokálne uložené kariéry bez online účtu.

## Zapnutie v schválenom prostredí

Predvolená konfigurácia účty vypína. Pre schválený test nastav `SBL_ONLINE_MODE=local-test` na loopbacku alebo `approved-test` na samostatnej HTTPS adrese. Explicitne pridaj `SBL_ONLINE_TEST_SIGNUP=enabled` a povoľ registráciu aj v Auth daného testovacieho projektu. Režim `private` vyžaduje HTTPS a povoľuje prihlásenie existujúcich účtov. Pri jeho použití nechaj signup vypnutý aj na strane Auth.

Použi presný pôvod aplikácie v `SBL_ONLINE_ORIGIN` a ako Supabase Auth Site URL. Nastav verifikáciu e-mailov a nahraj šablóny z `supabase/templates`. Lokálny `supabase/config.toml` ich už odkazuje. Projekt nastav na vystavenie výhradne schémy `sbl_api`. Použi publishable alebo lokálny anon kľúč, samostatné databázové pripojenie s členstvom iba v role `sbl_account` a 32-bajtový náhodný kľúč relácií. Premenné sú v `.env.example`. HTTPS prostredie potrebuje asymetrický podpisový kľúč Auth. Lokálny HS256 kľúč pre klasický izolovaný test je voliteľný.

```sql
-- Spusti ako správca iba v schválenom prostredí po aplikovaní migrácií.
create role online_app login;
grant sbl_account to online_app;
```

Heslo nastav cez správcu tajomstiev a pre vzdialené databázové pripojenie vyžaduj TLS s overením certifikátu. Pred pilotom nastav SMTP, limity na dôveryhodnej bráne a pravidelné odstraňovanie vypršaných relácií a starých počítadiel. Pri rotácii kľúča šifrovania existujúce aplikačné relácie prestanú byť čitateľné a používateľ sa znova prihlási.

[Premenné prostredia](../.env.example) · [Lokálny Supabase](SUPABASE_SETUP.md)
