# Stav projektu

SBL Basketball Manager je lokálna basketbalová kariéra so sezónou 2026/27 a výberom z 11 klubov. Nová kampaň začína s 750 000 € a prázdnou súpiskou.

- **Súpiska a trh** zahŕňajú 146 hráčov, 11 kapitánov, podpisy zmlúv, nomináciu, percentilový rating a históriu cien po kolách.
- **Taktika a zápasy** zahŕňajú päťku na palubovke, lavičku, rotácie, tímovú a hráčsku energiu, simuláciu a prehrávanie uložených zápasových udalostí.
- **Herný kalendár** zobrazuje mesačný rozpis a sedem dní na dashboarde. Kariéra začína 24. septembra 2026, príprava sa hrá v stredu a sobotu a regenerácia beží pri manuálnom posune herného dňa. [Kalendár a migrácia](GAME_CALENDAR.md).
- **Herný svet** obsahuje desať AI klubov so samostatnými tímami a manažérmi. Zápasy a tabuľka používajú herné súpisky oboch strán. [Architektúra sveta](GAME_WORLD_ARCHITECTURE.md).
- **Financie a tabuľka** zobrazujú zúčtovanie zápasov a odmenu za konečné umiestnenie po dokončení 20-zápasového herného turnaja.
- **Klub** má šesť centier s piatimi stupňami vylepšení a karty Star Player a Top Prospect.

Oficiálne zápisy SBA sú priradené k 134 aktuálnym a 51 minuloročným profilom. Pri chýbajúcich údajoch sa zobrazuje predbežné hodnotenie alebo prázdny stav. Potenciál je v dostupnej snímke neurčený. Podrobnosti sú v [hráčskom systéme](player-system.md) a [prehľade chýbajúcich dát](player-data-gaps.md).

Kariéra sa ukladá lokálne v prehliadači. Pred prvým zápisom po aktualizácii vznikne záloha pôvodného uloženia. Existujúce zmluvy zachovávajú dohodnuté mzdy. Týždenné požiadavky pri nových ponukách sa prepočítavajú na mesačné rezervy. Prevádzka hry zatiaľ používa rezervovanie miezd, lokálnu štatistickú snímku a perzistentných AI súperov.

## Zápasový engine 0.3

Nové zápasy používajú atribúty odvodené zo zdrojovaných hráčskych zápisov a odhady označené podľa dostupnosti dát. Simulátor zohľadňuje konkrétneho strelca, rotáciu, kondíciu, taktiku a pokračovanie držania po útočnom doskoku. Staré zápasy zostávajú čitateľné v pôvodnej verzii a podpísané zmluvy zachovávajú dohodnuté ceny. Výsledky párových simulácií, porovnanie so SBA a otvorené odchýlky sú v [správe o kalibrácii](MATCH_ENGINE_CALIBRATION.md).
