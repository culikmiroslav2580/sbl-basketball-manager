# Integračný audit postupu odchovancov

Tri päťsezónne kariéry použili seedy a investičné stratégie z fázy 7.3. Dokončili **15 sezón, 4 659 zápasov a 165 klubových finančných uzávierok**. Súčet zahŕňal 8 administratívnych zápasov v rozvojovom scenári. Všetky kontrolované nominácie s aspoň piatimi dostupnými hráčmi boli legálne.

| Používateľská stratégia | Podpisy odchovancov | Predaje | Čistý príjem z predaja | Návratnosť vrátane priamych nákladov |
|---|---:|---:|---:|---:|
| Úsporná | 3 | 0 | 0 € | −69 081 € |
| Rozvojová | 6 | 3 | 11 782 € | −356 007 € |
| Moneyball | 7 | 6 | 27 344 € | −195 189 € |

Spolu používateľ a AI podpísali **91 odchovancov**. V piatich ročníkoch troch kariér odohrali **73 664,9 minúty** a kluby uskutočnili **40 predajov**. Traja odchovanci zostali v používateľských A-mužstvách na konci auditu.
Youth Developer podpísal 28 odchovancov a tí odohrali 25 381,5 minúty, najviac spomedzi AI archetypov v tejto vzorke.

Výsledky podporujú rozvoj a dopĺňanie rotácií, pričom priame výnosy z predajov v testovaných stratégiách nepokryli náklady. Na kalibráciu fázy 7.5 zostáva odlíšiť vplyv akadémie na výkony, úspory externých podpisov a výnosy prestupov pri dlhšom horizonte. Tri kariéry poskytujú integračnú kontrolu, priemerný výnos akadémie pre všetky stratégie ostáva neistý.

Reprodukcia používa `SBL_GRADUATION_AUDIT=1 node scripts/audit-long-term.mjs /tmp/sbl-graduation`. [Sezónne výsledky](../scripts/data/graduation-careers.json)

Prešlo 161 testov, lint a kontrola TypeScriptu. Bežný produkčný build zastavilo nedostupné sťahovanie Manrope a Barlow Condensed z Google Fonts. Overovací build použil lokálne súbory rovnakých písem a vytvoril 179 stránok. Produkčné nastavenie písem ostalo zachované.

Chromium overil podpis, trvalé uloženie rovnakej inštancie, uvoľnené miesto, profil a označenie na súpiske pri šírkach 320, 375, 430 a 1440 px. Scenár IndexedDB overil prechod sezóny, export, import do čistej databázy, kópiu aktívneho stavu aj archívu, obnovu a premapovanie inštancie.
