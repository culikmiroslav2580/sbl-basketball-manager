# Výplaty podľa virtuálneho kalendára

Klub používa dohodnutú mesačnú mzdu z podpísanej zmluvy. Zmluva začína v jej virtuálny deň podpisu vrátane neho a končí pripočítaním dohodnutého počtu kalendárnych mesiacov. Posledný deň je koncový dátum bez ďalšieho nároku. Ak cieľový mesiac nemá deň podpisu, použije jeho posledný deň.

Každé obdobie medzi zmluvnými mesačnými výročiami má nominál celej dohodnutej mesačnej mzdy. Pri prechode do nového kalendárneho mesiaca sa splatná časť určí podľa počtu odpracovaných dní v zmluvnom období. Vypočíta sa rozdiel dvoch kumulatívnych pomerov zaokrúhlených na celé eurá. Hodnota presne na polovici sa zaokrúhli nahor. Súčet častí kompletného zmluvného obdobia je preto presne dohodnutá suma. Prvá výplata môže pripadať na prvý deň ďalšieho mesiaca a posledná na koniec zmluvy. Pri zmluve od 20. decembra na jeden mesiac za 3 100 € pripadne 1 200 € na 1. januára a 1 900 € na 20. januára.

Výplatný krok ide v `processGameDay` pred regeneráciou, tréningom a nákupmi AI v ten deň. Posledný spracovaný deň chráni pred opakovaním a všetky mzdy, finančné zmeny i posun kalendára sa uložia pod jednou revíziou. Výplata znižuje hotovosť aj nesplatený záväzok o rovnakú sumu. Budúce povinnosti a dlh sa prepočítavajú z dohodnutých podmienok, dátumu a skutočných platieb.

Pri nedostatku hotovosti sa dostupná suma použije najprv na splatné hráčske mzdy a potom personál. Zvyšok ostáva dlhom. Každý ďalší virtuálny deň môže klub z dostupnej hotovosti zaplatiť zostatok. Zápasový príjem prichádzajúci po výplatnom kroku je dostupný na ďalší deň. Pokiaľ ostáva dlh, spoločný finančný model zablokuje nové podpisy a vylepšenia. Zápas, posun dňa a legálne zúčtovanie pokračujú. Po závere aktuálneho ročníka môže časť platných zmluvných povinností zostať otvorená.

## Prechod zo starých kariér

Pred prvým zápisom existujúcej kariéry s výplatami vznikne revízne chránená záloha pôvodnej snímky v IndexedDB. Pri zlyhaní zálohy sa akcia neuloží. Pri zlyhaní následnej transakcie sa opakuje od pôvodnej revízie s rovnakou zálohou. Otvárací zostatok sa prevezme zo skutočnej hotovosti každého klubu. Staré záväzky sa nezaúčtujú ako historicky vyplatené a mzda pred otváracím dňom sa nevyplatí.

Známy podpisový deň a dohodnutá dĺžka určia zostávajúcu časť zmluvy. Pre historické časové pečiatky bez preukázaného virtuálneho dňa, prípadne záznam s dátumom neskorším ako uložený virtuálny deň, začne mzdový rozpis od otváracieho dňa s celou dohodnutou dĺžkou. Pri overiteľných dátumoch už skončená zmluva nemá budúci nárok. Pôvodný záznam a termín podpisu sa vo všetkých prípadoch uchovajú. Starú zálohu možno obnoviť. Nasledujúca herná zmena opäť bezpečne otvorí účtovné obdobie.

[Finančná kniha](FINANCIAL_LEDGER.md)

## Výplaty na hranici sezóny

Platné pracovné a hráčske zmluvy, rozpisy splátok a nedoplatky pokračujú cez letnú prestávku. Otvárací zostatok každého klubu je jeho skutočná hotovosť v okamihu uzávierky. [Letné účtovné obdobie](OFFSEASON_SYSTEM.md)
