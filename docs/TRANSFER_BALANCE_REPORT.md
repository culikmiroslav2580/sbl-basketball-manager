# Prestupový a kontraktový audit · 6.0.3

Audit `node scripts/audit-transfers.mjs` použil 33 seedov `sbl-commercial-6.0.2:0` až `:32`, všetkých 11 používateľských klubov po troch opakovaniach a desať AI klubov v každej sezóne. Každý beh odohral prípravu, základnú časť aj play-off. Používateľská stratégia predávala až tri vhodné inštancie, skúšala jedno predĺženie a polovici pôvodnej súpisky pridelila tréning. AI používala produkčné rozhodovanie.

| Ukazovateľ | Výsledok |
|---|---:|
| Klubové sezóny s kontrolou účtovnej rovnice | 363 / 363 |
| Predaje / vystavené ponuky | 450 / 2 027 (22,2 %) |
| Priemerná hrubá predajná cena | 13 420 € |
| Priemerný rozdiel medzi cenou a hodnotou inštancie pri vystavení | −4 606 € |
| Priemerný rozdiel medzi cenou a hodnotou zmluvných práv pri vystavení | −4 285 € |
| Priemerný výsledok na predaj po podpise, vzniknutých mzdách, poplatku a prípadnom predĺžení | −9 419 € |
| Ziskové jednotlivé predaje po započítaní týchto nákladov | 0 / 450 |
| Rast hodnoty trénovaných / netrénovaných inštancií | +2 529 € / +557 € |
| Predĺženia | 443 |
| Priemer vyplatených hráčskych miezd na klub | 140 538 € |
| Priemer poplatkov za predĺženia na klub | 1 810 € |
| Priemerná konečná hotovosť / disponibilná hotovosť | 750 911 € / 506 843 € |
| Konečná hotovosť, minimum až maximum | 544 728 € – 1 058 405 € |
| Priemer zostávajúcich hráčskych mzdových záväzkov | 113 109 € |
| Klubové sezóny s konečným nedoplatkom | 0 |

Rast hodnoty porovnáva skupiny 4 510 trénovaných inštancií vrátane AI a 198 netrénovaných u používateľa. Tento rozdiel zahŕňa výber hráčov, herný čas, výkony, formu a stav zdravia, takže nemeria izolovaný účinok tréningu. Výsledok predaja zahŕňa aj mzdu za obdobie, v ktorom klub využíval hráča. Úspora budúcich miezd pri predaji je samostatný efekt.

| Archetyp | Kluby | Predaje / ponuky | Priemerná cena | Predĺženia | Hotovosť na konci |
|---|---:|---:|---:|---:|---:|
| Balanced | 51 | 54 / 323 | 7 789 € | 43 | 772 850 € |
| Budget | 49 | 147 / 201 | 18 142 € | 151 | 723 674 € |
| Defensive | 46 | 3 / 315 | 3 049 € | 29 | 862 122 € |
| Moneyball | 44 | 132 / 181 | 19 424 € | 149 | 787 118 € |
| Offensive | 48 | 6 / 320 | 4 462 € | 21 | 724 687 € |
| Star | 48 | 0 / 318 | — | 15 | 788 118 € |
| Youth | 44 | 11 / 264 | 5 568 € | 2 | 631 217 € |
| Používateľská stratégia | 33 | 97 / 105 | 2 994 € | 33 | 697 766 € |

Otvorená kalibrácia pre 6.0.4 zahŕňa nízku realizáciu ponúk Star, Defensive a Offensive a vysokú koncentráciu predaja a predĺžení pri Budget a Moneyball. Audit porovnáva hlavne jednu sezónnu trajektóriu na seed, takže rozdiely medzi manažérmi zahŕňajú aj rozdiely súpisiek a športových výsledkov.

## Regresie a produkčné overenie

Testy pokrývajú ochrannú lehotu, expiráciu ponuky a kontraktu, odmietnutie bez nového žrebu, opätovný podpis, novú generáciu, nedotknuté ligové a prípravné dáta, mzdy na prelome zmluvných období a jednorazové odstupné. Chromium overuje migráciu starších kariér aj kontrolnú zálohu pred aktiváciou prestupov, simulovanú chybu kvóty, zastaranú revíziu po predaji, prenosný export a import, kópiu a obnovu v IndexedDB. Produkčný test otvára prestupy, potvrdzuje predaj a kontroluje profil aj financie pri šírkach 1440, 320, 375 a 430 px.

Bežný `npm run build` v cloudovom prostredí zastavilo nedostupné sťahovanie písem Manrope a Barlow Condensed z Google Fonts. Náhradné overenie použilo dočasné lokálne súbory rovnakých rodín cez `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`. Produkčný build aj prehliadačové regresie sa overili s touto konfiguráciou. Lokálne súbory a mapovanie slúžili výhradne pri overení. Firefox, WebKit a fyzické mobilné zariadenia v tomto overení neboli použité.
