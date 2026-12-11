# Migračný protokol kariéry

Od fázy 5.3.2 sa lokálne uložená kariéra presúva do IndexedDB cez obnoviteľný protokol. Produkčnú kariéru určuje jeden záznam `production/career` v schéme v3. Úplná pôvodná snímka a existujúce migračné zálohy ostávajú pod pôvodnými kľúčmi.

## Prechod

1. **Dostupnosť.** Otvor databázu a pred rozhodnutím o novej kariére prečítaj záznam produkčného toku. Pri staršom uloženom stave vyžaduj potvrdenie, že používateľ zatvoril ostatné okná a karty hry.
2. **Presný zdroj.** Prečítaj oba pôvodné kľúče vrátane prípadnej neprítomnosti. Vypočítaj SHA-256 z ich JSON dvojice. Aktívna obálka má prednosť pred starším uložením výberu klubu. Ak je prítomná a poškodená, zastav migráciu a umožni jej export.
3. **Konverzia.** Použi produkčný validátor a staršie konverzie pre pôvodný výber klubu, v2 a v3 bez kalendára. Ak v2 obsahuje nečakané polia, exportuj zdroj na obnovu, pretože pôvodný adaptér v2 zachováva len pôvodnú obálku výberu klubu. Pri migrácii nespúšťaj doménové herné akcie. Staršia kariéra bez sveta používa existujúce pravidlá inicializácie sveta pri prvom použití v hre.
4. **Pripravený zápis.** Transakčne založ záznam `copying` s odtlačkom zdroja, ID a revíziou. Potom zapíš jednu pripravenú kariéru cez repository. Pokiaľ rovnaké ID už existuje, využi iba presne rovnakú snímku. Rozdielne stavy zostanú oddelené.
5. **Overenie.** Znova načítaj kópiu produkčným validátorom, porovnaj celú doménovú snímku a over pôvodný text oboch kľúčov. Úspech ešte nezobrazuj.
6. **Príznak a aktivácia.** Zapíš jediný malý príznak `sbl-manager:indexeddb-cutover:v1` s hodnotou `1`. Slúži na odhalenie chýbajúceho IndexedDB záznamu aj po strate databázy. Aktivuj kariéru v spoločnej transakcii, ktorá znova overí `copying`, revíziu, presnú pripravenú snímku aj aktuálny lokálny zdroj. Úspech zobraz po potvrdení transakcie a kontrole zdroja. Nová kariéra používa dočasnú fázu `empty` a rovnaký ochranný príznak.
7. **Pokračovanie.** Pri návrate na kartu znova načítaj uloženie. Nové produkčné zápisy smerujú iba do IndexedDB. Zálohy pred vstupom do ligy a play-off vytvára repository, najviac jednu pre kombináciu kariéry, revízie a prechodu. Náhrada aktívnej kampane vytvorí nové ID a zachová predchádzajúcu kampaň.

## Obnova

- **Prerušenie so zhodným zdrojom.** Po načítaní sa zobrazí možnosť pokračovať. Záznam `copying` sa použije znova. Ak je kópia úplná, pokračuje sa jej overením a aktiváciou. Ak transakcia ešte neprebehla, kópia sa vytvorí pod rovnakým ID. Po aktivácii sa kariéra otvára priamo z IndexedDB.
- **Konflikt.** Web Locks koordinujú klientov, ktorí ich používajú. Kód už načítaný zo starej verzie sa nedá vzdialene vypnúť. Produkčný klient kontroluje pôvodné kľúče pri štarte, obnovení karty, udalosti uloženia a pred databázovým zápisom. Ak starý klient prepíše zdroj, pred ďalšou akciou sa musí zmenený stav preskúmať. Hra zastaví zápisy a umožní samostatný export pôvodného textu a dostupnej kópie z IndexedDB. Automatické zlúčenie ani výber vetvy sa nevykonáva.
- **Nedostupnosť, kvóta alebo blokovanie.** Po obnovení dostupnosti alebo zatvorení blokujúcej karty použite „Skúsiť znova“. Chýbajúca databáza pri existujúcom príznaku vyžaduje obnovu alebo výber dostupnej kópie mimo produkčného toku. Na starý stav sa hra automaticky neprepne. Pôvodný export má formát `sbl-manager-localstorage` v1 a zachováva presný text oboch kľúčov, aj keď je poškodený. Na aktuálnu alebo pripravenú kópiu platí export `sbl-manager-career` v1.
- **Ďalšia fáza.** Správca kariér môže sprístupniť overený import a explicitný výber medzi exportmi po konflikte. Ďalšia sezóna bude potrebovať samostatnú doménovú a transakčnú hranicu.

[Schéma a transakcie](INDEXEDDB_SCHEMA.md) · [Výsledky overenia](STORAGE_MIGRATION_REPORT.md)
