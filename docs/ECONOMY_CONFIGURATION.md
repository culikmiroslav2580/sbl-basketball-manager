# Konfigurácia ekonomiky · fáza 6.0.4

Nové ekonomické udalosti sa riadia sadou pravidiel `2` z `src/data/economy-calibration.ts`. Pred prvým novým zápisom existujúcej kariéry uloží aplikácia kontrolnú zálohu. Aktivácia označí používateľa aj všetky AI kluby v rovnakej revízii. Uloženia bez značky používajú pravidlá 6.0.3. Pri založení novej kariéry sa pravidlá zvolia pred náborom AI.

| Koeficient | Verzia 1 | Verzia 2 |
|---|---:|---:|
| Rozpätie hodnoty ku katalógu | 65–185 % | 65–240 % |
| Váha jedného získaného bodu OVR | 2,7 % | 10,5 % |
| Váha jedného získaného bodu atribútu | 0,14 % | 1,45 % |
| Dni do konca zmluvy pre plnú hodnotu práv | 250 | 155 |
| Násobiteľ ponuky z hodnoty práv | 62–91 % | 74–102 % |
| Strop ponuky ku podpisovej cene | 135 % | 98 % + získaný rozvoj, najviac 215 % |
| Poplatok z predaja | 8 % | 6 % |
| Pravdepodobnosť záujmu pri kontrole | min(62 %, 22 % + práva / 180 000) | min(58 %, 20 % + práva / 200 000) |
| Citlivosť na cenu lístka | 0,115 | 0,081–0,153 podľa dopytu |
| Domáci príplatok na podpis / mzdu / práva | 0 / 0 / 0 % | do 5 / 0 / 15 % |

Rozvojové zvýšenie stropu ponuky vychádza zo skutočne získaných atribútov a OVR oproti podpisu. Vek, potenciál, minutáž, výkony, forma a zdravie ovplyvňujú trhovú hodnotu. Spoločný kontext veku, potenciálu, formy a výkonu je obmedzený na −15 až +12 % katalógovej hodnoty. Mzdové rokovanie zahŕňa štvrtinu rozvojového koeficientu a zachováva platný mzdový strop. Dĺžka držby 49 dní, okno 7 dní, lehota opätovného podpisu 42 dní a nominácia s najviac šiestimi zahraničnými hráčmi platia v oboch verziách.

Citlivosť vstupného klesá pri vyššej fanúšikovskej základni, lepšej forme, rivalite a play-off. Návštevnosť podlieha kapacite. Aréna naďalej ovplyvňuje kapacitu podľa existujúcej konfigurácie. Marketingový poplatok 2 000 €, pravidlá predaja tovaru a podmienky existujúcich sponzorov používajú pravidlá fázy 6.0.2. Štart 750 000 €, stropy 20 000 € a 6 250 €, rezerva 120 000 € a katalógový multiplikátor 0,25 zostávajú v existujúcej konfigurácii.

Nové ponuky nesú verziu a pri vytvorení zaznamenajú ponúkanú cenu, poplatok a potrebný podklad k stropu. Existujúca ponuka si drží pôvodnú cenu a poplatok až do expirácie. Záznam návštevnosti nesie verziu iba pri novom vyúčtovaní. Staré záznamy sa počítajú pôvodnou cenovou elasticitou. Existujúce podpisy, mzdy, sponzorské dohody, historické body ocenenia a športové výsledky sa pri aktivácii nemenia. Zápis pokračuje v existujúcej IndexedDB transakcii s kontrolou revízie a formátom exportu.

[Domáce ocenenie](DOMESTIC_PLAYER_VALUATION.md) · [Výsledky auditu](GLOBAL_ECONOMY_BALANCE_REPORT.md)

Fáza 6.1.4 overila konfiguráciu 2 počas 105 ročníkov. Účtovná kontinuita prešla a výsledky zachytili koncentráciu výhod pri agresívnej používateľskej politike. [Dlhodobý audit](LONG_TERM_ECONOMY_BALANCE.md).
