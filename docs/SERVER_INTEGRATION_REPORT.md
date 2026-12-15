# Integračný audit servera · 8.4.5

Audit vychádza z commitu `c4e4863`. Reprodukcia používa izolované kontajnery PostgreSQL 17.12 a príkazy `npm run test:database`, `npm run test:database -- commands`, `-- scheduler`, `-- reads` a `-- postgrest`. Testovací kalendár používa nulový interval medzi virtuálnymi dňami. Identita aktéra je testovacia a klubové mandáty sa zakladajú databázovým fixture. Služby vykonávajú skutočnú PostgreSQL autorizáciu, príkazy, plánovanie a čítanie.

## Liga a účtovníctvo

Desať klubov v hlavnej lige podpísalo po sedem hráčov cez Command Service a odoslalo nominácie. Jeden klub ostal bez súpisky kvôli overeniu kontumácií. Po zmene tréningu test porovnal zápasové XP so samostatným výpočtom doménovej funkcie. Kolo dvoch samostatných líg sa spracovalo súbežne. Jeden ročník sa ukončil titulom a druhá liga odohrala iba prvé kolo.

| Výsledok behu | Hodnota |
| --- | ---: |
| Virtuálne dni hlavného ročníka | 235 |
| Príprava / základná časť / play-in / play-off | 110 / 165 / 3 / 37 |
| Zápasy hlavnej ligy / druhej ligy | 315 / 5 |
| Zápasové príjmové / nákladové doklady hlavnej ligy | 630 / 630 |
| Hráčske mzdové doklady hlavnej ligy | 80 |
| Rozpis, tabuľka a hráčske štatistiky | 30 ligových zápasov na klub, 3 477 hráčskych záznamov |
| Zostatky zhodné s účtovnými dokladmi | 11 z 11 |
| Obnovené verejné oznámenia hlavnej ligy | 75 vrátane jediného dokončenia sezóny |

Test porovnal uložené skóre, seed, digest a prehrávku s pôvodným enginom na rovnakom uzamknutom vstupe. Zúčtované zápasy, titul a klubové financie boli dostupné cez bezpečné projekcie. Po výmaze odvodenej tabuľky oznámení ju projektor obnovil z potvrdených záznamov outboxu s rovnakými verejnými referenciami. Pri prechode do ďalšieho ročníka zatiaľ chýba serverová transakcia a overená obnova archívu, hoci ukončený ročník má uložené zápasy, tabuľku aj prehrávky.

## Zlyhania a súbeh

- Test ponechal prenájom po uzamknutí vstupov bez dokončenia práce a posunul jeho expiráciu. Ďalší prenájom prevzal rovnaké vstupy a starý token bol odmietnutý.
- Chyba pri zápise outboxu na konci zúčtovania vrátila výsledky, účtovné doklady a klubové snímky. Nová inštancia plánovača pokračovala z databázovej fronty. Pri dvoch pokusoch o zúčtovanie jediného kola uspel jeden. Opakovanie už dokončenej úlohy nezmenilo výsledky, doklady ani XP.
- V teste klubového príkazu PostgreSQL ukončil databázové spojenie počas zápisu. Osobitný test simuloval stratenú odpoveď po commite. Opakovanie vrátilo tú istú potvrdenku bez ďalšieho účtovania. Revokácia prístupu zablokovala aj opakovanie.
- Samostatný test preveril databázové zámky pri súbežnej revokácii a rezervácii revízie. Pri dočasnom zámku klubu bežal serverový príkaz po skončení mandátu a správne odmietol potvrdenku. Čas od zachytenia čakania v `pg_stat_activity` po odpoveď bol približne 1,99 s pri zámerne držanom zámku. Test uzávierky zmenil termín počas ukladania a overil návrat stavu, revízie, potvrdenky aj outboxu.
- Obnova sa testovala proti bežiacemu PostgreSQL s pretrvávajúcimi dátami. Obnova po strate databázového zväzku a produkčné prepnutie na záložný uzol zostávajú mimo tohto merania.

## Výkon

Časy zahŕňajú Node, spracovanie domény a lokálny PostgreSQL. Tabuľka uvádza posledný vývojový beh. Prvé meranie dalo 308 zápasov a približne 94 podpisov/s. Rozdiely zahŕňajú premenlivú dĺžku play-off a zaťaženie vývojového prostredia. Percentily sú empirické z poskytnutých vzoriek a dve súbežné kolá sú iba kontrola paralelizmu.

| Operácia | Vzoriek | Medián | p95 | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Paralelné podpisy v desiatich kluboch | 70 | 59,71 ms | 216,77 ms | 239,44 ms |
| Zúčtovanie dvoch súbežných ligových kôl | 2 | 342,27 ms | 454,18 ms | 454,18 ms |
| Prevzatie a spracovanie dňa | 233 | 68,12 ms | 363,21 ms | 552,09 ms |
| Prevzatie a spracovanie kola hlavnej ligy | 74 | 374,71 ms | 859,37 ms | 938,50 ms |

Priepustnosť bola **120,56 podpisu/s** a **5,10 úlohy/s** pri sekvenčnom spracovaní kombinovaných úloh. Dve súbežné kolá skončili za 455,59 ms. Príklady nekomprimovaného JSON mali 2 146 B pre ligu a tabuľku, 8 558 B pre 30 zápasov, 4 803 B pre stránku prehrávky a 2 000 B pre stránku financií.

V rámci ligy deň a zúčtovanie držia výhradný zámok ligy. Klubové príkazy potrebujú zdieľaný ligový zámok a výhradný zámok klubu. Simulácia prebieha mimo transakcie zúčtovania, kým ukladanie kola validuje 11 klubových stavov a znovu spracúva doterajšie výsledky a finančné podklady. Dĺžku transakcie ovplyvňujú najmä postupné SQL zápisy hráčskych riadkov, rast sezónnych podkladov a čakanie na spojenie. Pred pilotom treba zmerať p95 čakania na zámky, zaplnenie poolu a vek fronty pri reálnom tempe a geografickej latencii.

## Kontroly

Prešlo 165 herných testov a 13 položiek Node runnera v databázových sadách (11 príkazy, 1 sezóna, 1 projekcie). Samostatne prešli SQL kontrola RLS a integrity, transakčné scenáre a PostgREST s testovacími JWT. Lint a TypeScript prešli. Priamy build zastavilo externé stiahnutie Google Fonts. Build s lokálnymi kópiami rovnakých fontov vygeneroval všetkých 179 stránok. Plný Supabase Auth stack ani sieťový tok produktového API sa netestovali.
