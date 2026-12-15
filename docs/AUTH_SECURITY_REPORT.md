# Overenie online účtov · 8.5.1

Autentifikácia prijíma iba formulárové POST požiadavky s presným dôveryhodným hlavičkovým pôvodom a telom do 8 KiB. Presmerovania smerujú na pevné cesty aplikácie. Chránené stránky používajú zákaz ukladania do cache a `strict-origin`, takže prehliadač neposiela query kód obnovy v hlavičke Referer. Overovací GET z e-mailu zobrazí formulár. Až jeho POST spracuje token. Chybové správy neposielajú interné SQL alebo provider odpovede. Register a žiadosť o reset používajú neurčitú odpoveď pre e-mailovú adresu.

Počítadlá v PostgreSQL fungujú naprieč procesmi aplikácie. Interval je desať minút s limitom 240 požiadaviek na operáciu a 8 na e-mail, overovací kód alebo reláciu, ak je daný údaj k dispozícii. E-mail a kód sa ukladajú ako kľúčované odtlačky. Limity Supabase Auth ostávajú ďalšou vrstvou. Pred internetovým pilotom treba doplniť distribuované limity na dôveryhodnej bráne, ochranu pred automatizáciou a monitorovanie veku tabuliek. Retenciu má vykonávať operátor, ktorý môže bezpečne odstrániť vypršané relácie a staré okná.

## Reprodukcia

```bash
npm run test
npm run test:database
npm run test:database -- postgrest
npm run test:database -- commands
npm run test:database -- reads
npm run lint
npx tsc --noEmit
npm run build
npm run test:auth
```

`test:auth` používa lokálny produkčný build, Docker, Playwright a Chromium. Vytvorí vlastnú sieť s GoTrue, PostgreSQL, Kongom, PostgREST, Mailpitom a šablónami pošty. Kontajnery aj e-maily sú jednorazové. Hranice sú viazané na loopback. Na prostredí s oddeleným Playwrightom nastav `SBL_PLAYWRIGHT_MODULE` na jeho `index.mjs` a prípadne `SBL_CHROMIUM` na binárku. Voliteľné `SBL_AUTH_TEST_OUTPUT` uloží snímky rozhrania.

## Výsledok behu

Prešlo 167 testov v `npm run test` vrátane overenia asymetrickej JWKS, podpisu, vydavateľa, publika, expirácie a formátu identity relácie. Prešli databázové testy PostgreSQL 17.12, príkazové a čítacie regresie, PostgREST 14.3, lint a TypeScript. Kontrola statického klientského balíka nenašla testované značky databázových relácií ani kľúča šifrovania. Priamy build zastavilo sťahovanie fontov, build s lokálnymi súbormi rovnakých fontov vygeneroval 185 stránok.

Oficiálny stack Supabase CLI sa nedokončil. Docker pri rozbaľovaní obrazu `supabase/postgres:17.6.1.075` hlásil nedostatok miesta vo svojom úložisku. Samostatná izolovaná zostava s GoTrue v2.186.0, PostgreSQL, Kongom, PostgREST a Mailpitom úspešne spracovala skutočné e-maily a relácie. Chromium pri 1440 a 375 px overil registráciu, odmietnutie prihlásenia pred potvrdením adresy, otvorenie profilu, súbeh po skutočnej 35-sekundovej expirácii access tokenu, odhlásenie, odmietnutie prístupu po skončení relácie v GoTrue, jednorazovú obnovu hesla, odmietnutie starého hesla a zachovanie testovacieho lokálneho záznamu. Overil aj odmietnutie cudzieho pôvodu, nadmerného tela a priameho prístupu k starej ligovej projekcii. Nasadenie na skutočnom iPhone alebo hostovanom Supabase zostáva neoverené.

## Otvorené kroky pred pilotom

Overiť nasadenie na skutočnom HTTPS stagingu s asymetrickými kľúčmi Auth vrátane obnovy kľúčov, konfigurácie presmerovaní, SMTP reputácie a TLS pre databázové pripojenie. Prevádzkové logy na hranici musia vynechať query s kódom, heslá a cookies. Ochranu na iOS a ďalších prehliadačoch treba overiť pri samostatnej kompatibilitnej skúške. Konkurenčné ligy a sieťové herné operácie majú vlastné podmienky nasadenia. [Podmienky pilotu](ONLINE_PILOT_READINESS.md)
