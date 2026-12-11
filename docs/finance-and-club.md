# Financie, klub a tmavé herné povrchy

Nové stránky `/hra/financie` a `/hra/klub` používajú existujúci CareerScreen a aktívne položky navigácie vrátane mobilného menu. Kariérny prehľad obsahuje priame odkazy. Všetkých sedem položiek menu teraz vedie na existujúcu stránku.

## Financie

Prehľad používa výlučne existujúci `financialSummary` a uložené kontrakty/transakcie:

- skutočná hotovosť kariéry, voľná suma po rezervách, mesačné a celé zmluvné mzdy,
- rozdelenie počiatočného rozpočtu na zaplatené poplatky, rezervované mzdy, prevádzkovú rezervu a voľnú sumu,
- využitie mzdového stropu, záväzky každého hráča, zmluvná dĺžka a dátum podpisu,
- história jednorazových podpisových výdavkov a upozornenie pri nedostatočnom krytí rezerv.

Rezervované mzdy sa neodpočítavajú druhýkrát a nepredstierajú vyplatené náklady. Staršie kariéry si ponechajú svoj pôvodný rozpočet aj ceny zmlúv. Dátumy podpisov sa zobrazujú podľa Europe/Prague. Stránka neúčtuje výplaty, nevytvára príjmy ani neposúva čas. Od fázy 6.0.2 vstupné, sponzorov a predaj spravuje [komerčný manažment](COMMERCIAL_ECONOMY.md). Investície do klubu majú samostatný zoznam dokladov a rozpočtovú položku.

## Klub

Identita a logo pochádzajú z existujúcich klubových dát. Zobrazuje sa názov arény s pôvodným podkladovým odkazom, mesto a sezóna. Nedoplnená kapacita zostáva označená ako nedoplnená; obrázok arény je atmosférická herná grafika, nie fotografia konkrétnej haly.

Tímové čísla pochádzajú z aktuálnej kariéry: počet vlastných hráčov, priemer OVR dostupných profilov, regenerujúca energia tímu, potvrdená nominácia, existencia uloženého taktického plánu a pôvodné herné kapitánske označenia vlastných hráčov. Výhry/prehry a posledné skóre pochádzajú iba z odohranej prípravnej série. Ukážková tabuľka sa nepoužíva ako reálna história kariéry. Rozvoj klubu má šesť kategórií nákupov, podrobnosti sú v club-upgrades.md.

Čítanie oboch stránok nemení uloženie. Potvrdený nákup v Klube atomicky zmení hotovosť, tímovú energiu, stupeň a revíziu kariéry. Staršie uloženia zostávajú kompatibilné.

## Tmavý vzhľad

CareerScreen má explicitný `data-game-screen` a spoločnú tmavú plochu z centrálneho tokenu `--background`, zhodnú pre tabuľku, taktiku aj zápasy. Sekcie taktiky a zápasov používajú rovnaké `game-panel` ako tabuľka. Fieldset má transparentnú výplň a výberové/číselné polia vrátane option majú explicitný tmavý panel a `color-scheme: dark`. Existujúce taktické plány zostávajú zachované. Herné bonusy investícií sa zapájajú až do nových zápasov.

Kontroly: pôvodné doménové testy, lint/build, izolovaný prehliadač pre prázdnu a naplnenú kariéru, súlad finančných súm s ekonomickým modulom, nezmenené localStorage, aktívne odkazy, mobilné rozloženie a vypočítané farby tmavých sekcií a formulárov.
