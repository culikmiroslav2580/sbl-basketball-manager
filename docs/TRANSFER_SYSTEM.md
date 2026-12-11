# Prestupový systém · 6.0.3

Na `/hra/prestupy` môže manažér hráča zaradiť na zoznam, stiahnuť ho, odmietnuť ponuku alebo potvrdiť predaj. Fiktívny externý trh má obmedzený dopyt. Katalógový hráč môže súčasne pôsobiť vo všetkých 11 kluboch, každý s vlastnou inštanciou.

- Minimálna doba vlastníctva je 49 virtuálnych dní. Klub môže súčasne ponúknuť tri inštancie.
- Trh posudzuje záujem raz za sedemdňové okno po zaradení. Ponuka platí najviac šesť dní a trh je otvorený do 250. dňa od začiatku kariérnej sezóny. Obnovenie stránky, stiahnutie alebo opätovné zaradenie neobnoví využité okno.
- Ponuka obsahuje cenu, poplatok, konkrétnu inštanciu a okno platnosti. Cenu ovplyvňuje hodnota zmluvných práv a deterministický rozptyl. Klubu po predaji zostane cena mínus poplatok 8 % zaokrúhlený na euro. Podmienkou je platná konkrétna ponuka, pokračujúci kontrakt a dostupná legálna nominácia.
- Predaj ukončí aktívne vlastníctvo a zostaví rotáciu z dostupných hráčov. Do archívu odchodu sa uloží pôvodný kontrakt s inštanciou, progresom, ponukou a dňom odchodu. Budúce mzdy sa uvoľnia, vzniknuté mzdy ostávajú splatné.
- Opätovný podpis je možný najskôr po 42 dňoch a podlieha bežným finančným podmienkam. Vzniká nová generácia inštancie a nový záväzok. Pôvodný identifikátor `[careerId, clubId, playerId]` zostáva stabilný, nové generácie používajú `[careerId, clubId, playerId, generation]`. Kompaktné zápisy sa priradia podľa klubu, hráča a dňa zápasu. Staré zápasy sa neprepočítavajú.

AI má rovnaké ponuky, poplatky, výber uchádzačov, ochranu nominácie a finančné podmienky. Budget zohľadňuje najmä cenu mzdy voči využitiu, Moneyball hodnotu voči mzde, Star aktuálne OVR, Youth doložený rozvojový priestor. Obranný a útočný archetyp pritom zohľadňujú príslušné zručnosti. AI preverí dostupnú a cenovo prijateľnú náhradu a po odchode môže znovu doplniť súpisku.

Pri prvej novej hernej zmene sa pred aktiváciou vytvorí kontrolná záloha v IndexedDB. Údaje z fázy 6.0.2 si zachovajú identifikátory, zmluvy, tržby, mzdy, zápasy a štatistiky. Trhová história sa plní od aktivácie. Jedna revízia zahŕňa peniaze, odchod, redukciu záväzkov a rotáciu. Export, import, kópia a obnova používajú existujúci validátor a formát `.sblsave`. Pri kopírovaní sa prepíše kariérna časť ID aktívnych aj archivovaných inštancií a historických záznamov.

Pre ponuky vytvorené podľa fázy 6.0.4 sa používa 6 % poplatok a rozvojový strop ceny. Rozpočet účtuje presný poplatok z evidovanej ponuky. Historické a otvorené ponuky z predchádzajúcej verzie používajú svoju pôvodnú sadzbu 8 %. [Kalibrácia](GLOBAL_ECONOMY_BALANCE_REPORT.md)
