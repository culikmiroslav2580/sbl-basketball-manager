# Komerčná ekonomika klubov

Komerčná sekcia je dostupná na `/hra/komercia`. Čísla fanúšikov, reputácia, kapacity a značky predstavujú herný model. Všetky kluby začínajú s 800 fanúšikmi a reputáciou 50. Forma sa postupne mení podľa víťazstiev a prehier. Na vývoj fanúšikov vplýva aj táto forma, najlepšie OVR na súpiske, ligové umiestnenie, mestské derby, aréna a marketing. Zmeny pri jednom zápase majú strop a reputácia sa mení najviac o jeden bod za zápas.

## Domáce zápasy a marketing

Keďže katalóg hál neobsahuje overené kapacity pre všetky kluby, používa sa spoločná herná kapacita 900 miest a 80 miest navyše za každý stupeň arény. Komerčné miesta nemenia existujúci strelecký bonus. Vstupné môže byť od 3 do 15 €. Vyššie vstupné znižuje dopyt. Model ďalej berie do úvahy fanúšikov, reputáciu súpera, formu, derby, fázu súťaže a aktívnu kampaň. Skutočná herná návštevnosť je vždy najviac kapacita. Kontumácia má nulovú návštevnosť a nevytvára tržby z predaja. Príjmy z lístkov aj zápasového predaja pripadnú iba domácemu klubu.

Merchandising používa počet návštevníkov, fanúšikov, formu, víťazstvo, najlepších hráčov a marketing. Má horný limit predaných kusov, jednotkové náklady a fixné náklady na predaj. Predaj sa otvára pri účasti aspoň 50 divákov. Pri slabšom odbytu môže byť stratový. Tovar sa nepredáva samostatným kliknutím ani počas voľných dní.

Kampaň za 2 000 € zvyšuje dopyt na najbližších 28 virtuálnych dní po nákupe. Ďalšia kampaň je možná najskôr po 35 dňoch. Nákup chráni prevádzkovú rezervu, budúce mzdy a nevyplatené záväzky. Ponuky a nové kampane sa uzatvárajú najneskôr 245 dní od začiatku hernej sezóny. Cena, dopyt, náklady, účinky zázemia, progres fanúšikov a preferencie AI sú v `src/data/commercial.ts`.

## Finančná kniha a migrácia

Pôvodná platba za účasť je fixný súťažný paušál. Spolu s odmenou za výhru či prehru tvorí existujúci príjem zo zúčtovania. Náklady zápasu ostávajú pôvodné. Účasť nemá vstupenky, návštevnosť ani podiel na ich predaji. Nová tržba je preto samostatná položka podľa skutočnej hernej návštevnosti.

Finančná kniha rozlišuje garantované sponzorské splátky, sponzorské bonusy, vstupenky, tržby a náklady merchandisingu a marketingové výdavky. Zachováva pôvodné položky vrátane miezd. V IndexedDB sa v tej istej revízii uložia zmluvy, vstupy domácich zápasov, kampane, výsledky a hotovosť. Kniha a finančný index sa odvodia zo zdrojových záznamov. Kontrola používa pravidlá platných zmlúv, jednoznačné domáce zápasy, limity vstupov a plnú účtovnú rovnicu.

Pri prvej produkčnej zmene sa urobí bezpečnostná záloha existujúcej kariéry. Komerčné účtovanie zápasov začne až od nasledujúceho virtuálneho dňa. Financie, výsledky, zmluvy a hráčsky progres pôvodnej kariéry zostanú zachované. Obnova z pôvodnej zálohy opäť umožní otvoriť komerčné obdobie. Export, import a kópie prenášajú podpísané podmienky aj existujúce komerčné doklady.

[Finančná kniha](FINANCIAL_LEDGER.md) · [Sponzori](SPONSORSHIP_SYSTEM.md)

Fáza 6.0.4 pridáva citlivosť vstupného podľa formy, fanúšikov, rivality a fázy. Záznam domácej návštevnosti zachytí verziu výpočtu. Existujúce sponzorské podmienky, poplatky za marketing a merchandising používajú konfiguráciu fázy 6.0.2. [Izolované scenáre a výsledky](GLOBAL_ECONOMY_BALANCE_REPORT.md)
