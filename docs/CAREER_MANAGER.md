# Správca kariér

`/kariery` zobrazuje uložené kampane podľa posledného uloženia alebo otvorenia. Karta uvádza klub, súťaž, virtuálny deň, dostupné ligové umiestnenie, hotovosť, podpísaných hráčov, priemerné OVR, čas uloženia a približnú veľkosť snímky. Predvoleným názvom je názov klubu. Názov možno zadať pri založení, premenovaní alebo kopírovaní.

## Uloženia a prepínanie

Správca používa rovnakú databázu IndexedDB a rovnaký doménový validátor ako hra. Prepnutie kontroluje revíziu vybraného záznamu. Ukazovateľ aktívnej kariéry dostane pri výbere novú identitu výberu, ktorú transakcia hernej akcie kontroluje spolu s revíziou a ID kariéry. Potvrdené zmeny sa oznamujú ďalším kartám. Obnovenie stránky a návrat na kartu načítajú aktuálnu voľbu. Migrácia z fázy 5.3.2 prebieha rovnakým spôsobom a zostáva chránená pred zmenou pôvodného localStorage stavu.

Kópia dostane nový identifikátor kariéry a revíziu 0. Novú identitu dostanú inštancie hráčov používateľa a AI aj odkazy na ne v prípravných zápasoch a prehrávaniach. ID katalógov a súťažných zápasov zostanú stabilné. Pôvodný seed pre posledné kritérium ligového poradia zachová nasadenie a výsledky historickej súťaže. Kopírovanie nepoužíva simuláciu zápasu.

## Prenos a obnova

- Export má príponu `.sblsave`. Zachováva existujúci formát v1 s kontrolou SHA-256 a celú doménovú snímku. Súbor neprenáša lokálne zálohy ani nastavenie aktívnej kariéry.
- Import ukáže súhrn overenej snímky pred zápisom. Ak identita existuje alebo bola vymazaná, používateľ môže vytvoriť nezávislú kópiu. Import do voľnej identity zachová pôvodné ID, revíziu a údaje.
- Zálohy sa zobrazujú pri jednotlivých kariérach. Pred obnovou aktívneho stavu sa uloží jeho bezpečnostná záloha. Zlyhanie zálohy obnovu zastaví. Pri súbežnej novšej zmene sa obnovovací zápis odmietne.
- Mazanie vyžaduje potvrdenie a ponúka stiahnutie exportu. Vymazanie odstráni aktívnu snímku a indexové záznamy. Historické zálohy ostávajú v databáze. [Schéma](INDEXEDDB_SCHEMA.md)
- Veľkosť snímky je odhad UTF-8 bez databázových indexov. Využitie a kvóta pochádzajú z odhadu pre celý web. Prehliadač môže žiadosť o trvalé úložisko zamietnuť. Vymazanie údajov webu môže odstrániť miestne kariéry aj zálohy.

[Report o overení](CAREER_MANAGER_TEST_REPORT.md)
