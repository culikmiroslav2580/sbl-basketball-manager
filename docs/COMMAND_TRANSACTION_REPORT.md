# Overenie transakcií · fáza 8.4.1

Príkazy prešli na PostgreSQL 17.12 cez skutočné databázové spojenia. Použili sa dve izolované ligy, rovnaké UUID klubov v rôznych ligách a štyri syntetické identity. Testovací serverový adaptér mapoval dôveryhodné kontexty na identity a pracovník používal rolu `sbl_worker`.

| Scenár | Výsledok |
| --- | --- |
| Podpis, nominácia, tréning | Uložený doménový stav sa zhodoval s priamym volaním `executeGameCommand`. Nominácia a tréning nemenili hotovosť. |
| Súbeh príkazov | Rovnaké ID a kanonický obsah uložili jediný poplatok, potvrdenku a súbor udalostí. Rôzne príkazy s rovnakou revíziou mali jediný úspešný podpis. |
| Financie a revízia | Hotovosť sa zhodovala so súčtom dokladov a potvrdenka odkazovala na podpisový doklad. Zápis samotnej hotovosti alebo revízie snímky porušil odložený cudzí kľúč a zlyhal pri potvrdení. |
| Neplatný vstup | Podvrhnutý aktér, poplatok, XP a nepodporovaný príkaz boli odmietnuté. Rovnaké ID s odlišným obsahom vrátilo konflikt. |
| Izolácia a revokácia | Cudzí klub, cudzia liga a člen bez mandátu nemali prístup. Po revokácii neprešiel ani retry už potvrdeného príkazu. Dve ligy mohli nezávisle podpísať toho istého hráča. |
| Prerušenie zápisu | Vložená chyba pri druhej udalosti a ukončenie backendu pred commitom zachovali pôvodnú snímku, hotovosť, revíziu, potvrdenky aj outbox. |
| Stratená odpoveď | Po potvrdenom commite a simulovanej strate odpovede sa rovnakou požiadavkou získala pôvodná revízia bez ďalšieho zápisu. Fungovalo to aj po uzatvorení fázy pri platnom mandáte. |

- `npm run test:database -- commands` prešiel všetkými siedmimi scenármi a rodičovským testom. Základná databázová sada a samostatný PostgREST prešli tiež.
- `npm run test` prešiel všetkými 165 testami. Lint, TypeScript a regresie IndexedDB v Chromiu prešli.
- Priamy `npm run build` zastavilo sťahovanie fontov Barlow Condensed a Manrope z Google Fonts. Opakovaný produkčný build s lokálnymi súbormi rovnakých fontov vygeneroval všetkých 179 stránok.
- Integrovaný stack Supabase a GoTrue sa v tejto fáze netestovali. Testovací autentifikačný adaptér nepoužíva verejnú trasu.

Spoločný ligový agregát, autoritatívne zavádzanie nových líg a doručovanie udalostí z outboxu ostávajú otvorené. [Architektúra služby](SERVER_COMMAND_SERVICE.md)
