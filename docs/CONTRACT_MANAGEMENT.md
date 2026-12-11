# Hráčske kontrakty · 6.0.3

Prestupová kancelária zobrazuje dohodnutú mesačnú mzdu, počet zostávajúcich dní a dostupné akcie. Dohodnuté ceny, mzdové stropy a prevádzková rezerva platia naďalej. Kapitánsky príplatok je už zahrnutý v katalógovej mzdovej základni.

- **Predĺženie.** Najskôr 185 dní pred koncom môže klub ponúknuť mzdu aspoň vo výške vypočítanej požiadavky. Nový termín trvá šesť mesiacov a začína po skončení predošlého. Počet predĺžení je obmedzený na tri na inštanciu. Pri podpise sa zúčtuje 65 % novej mesačnej mzdy, zaokrúhlených na euro, a vytvorí sa rezerva celého nového termínu. Rozpočet preveruje aktuálne a dohodnuté budúce maximum mzdy.
- **Ukončenie.** Predčasný odchod stojí jednu aktuálnu mesačnú mzdu. Klub musí mať voľné prostriedky, nulový mzdový nedoplatok pred akciou a dostupnú legálnu nomináciu aj po odchode.
- **Vypršanie.** V deň virtuálneho konca kontraktu sa inštancia presunie do archívu bez odstupného. Ak klub nemá dostatok dostupných hráčov, použije sa existujúci administratívny zápasový postup.
- **Mzdy.** Pri odchode sa zmluvný harmonogram skráti na deň odchodu. Pomerná mzda sa počíta podľa doterajších pravidiel zaokrúhľovania a za vzniknutú časť sa zúčtuje v deň odchodu alebo pri najbližšom finančnom spracovaní. Staršie platby zostávajú v knihe. Mzdové dlhy sa nestratia ani pri opätovnom podpise.

Finančná kniha má samostatné kategórie pre hrubý predaj, prestupový poplatok, odstupné a podpis predĺženia. Aktívna súpiska má informačnú hodnotu vo finančnom prehľade. Hotovosť sa mení pri realizovaných transakciách.

[Účtovná kniha](FINANCIAL_LEDGER.md) · [Výplaty](PAYROLL_SYSTEM.md)

## Kontrakty medzi ročníkmi

Uzávierka nemení dohodnuté podmienky. Koniec a začiatok predĺženia sa riadia virtuálnymi dátumami. Pri odchode zostáva historická generácia v archíve aj v evidencii kontraktov. [Pravidlá prestávky](OFFSEASON_SYSTEM.md)
