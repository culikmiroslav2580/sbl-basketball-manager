# Singleplayer: klubové prestupy, súťaž o zmluvy a pozície

Pravidlá sa týkajú lokálnej kariéry s hadovitým draftom (generation.version 3). Predchádzajúce generácie používajú pôvodný externý model ponúk. Multiplayer a karty sa nemenia.

## Klubový prestup

- Predávajúci musí hráča zaradiť na prestupový zoznam po ochrannej lehote. Prestupové okno, platná zmluva, legálna nominácia, šesť zahraničných hráčov, 12-členný limit, finančná rezerva a mzdový strop sa kontrolujú.
- Cena je zaokrúhlená hodnota zmluvných práv; kupujúci ju uhradí ako jednorazový podpisový náklad, predávajúci dostane cenu zníženú o existujúci prestupový poplatok. Budúca mzda kupujúceho je nová zmluva; stará zmluva a odpracované mzdy ostávajú v archíve predávajúceho.
- Rozvoj, vek, kondícia a zdravotný stav sa prenášajú, klubová inštancia má nový identifikátor; predošlé zápasy sa neprepisujú. Odchovanec akadémie zatiaľ nemôže prestúpiť medzi klubmi, aby sa zachovala väzba na pôvodný klub.
- Príkaz je atómový a kontroluje očakávanú cenu aj revíziu. Obe strany majú párový doklad (rovnaký hráč, klub, dátum a cena), ktorý sa overuje pri načítaní. Zápisy blokujú opakovanie a dvojité vlastníctvo.
- AI vyhodnocuje pozíciu, kvalitu a ekonomiku kupovaného hráča; najviac jeden automatický obchod AI–AI týždenne pred voľným náborom. Používateľ môže kupovať alebo predávať cez obrazovku Prestupy a kontrakty.

## Konkurenčné zmluvy

Ponuky konkrétnych AI klubov sa počítajú deterministicky v týždňových oknách podľa kádrovej potreby, archetypu, hráča a schopnosti platiť. Pri voľnom podpise môže používateľ navýšiť základnú mesačnú mzdu o 0–30 %, musí však prekonať najvyššiu ponuku a spĺňať všetky finančné a kádrové pravidlá. Rovnosť nestačí. Ponuky nie sú záväzne rezervované: AI nábor prebieha v existujúcom dennom cykle a odmietnutý podpis nemení svet. Budúce AI aukcie s časovou lehotou a záväznou rezerváciou nie sú v tomto kroku.

## Katalóg

Katalóg 3.3 dopĺňa 40 pôvodne chýbajúcich presných pozícií na základe profilov FIBA; zdrojová URL, dátum a označenie sú v `src/data/players/imports/verified-player-fields.json`. Pokrytie je 56/146 (predtým 16/146), neoverených ostáva 90. Bez doloženia konkrétnej pozície sa fakt nedopĺňa. Nový výpočet percentilov môže zmeniť OVR a cenové ponuky; už podpísané zmluvné mzdy, nákupné ceny a základ inštancií sa neprepisujú.

## Overenie

`node --test tests/club-transfers.test.mjs`: konkurenčný podpis, odmietnutie nízkej ponuky, dvojstranná účtovná transakcia, zachovanie rozvoja, zamietnutie opakovania, poškodený doklad a načítanie.

`node scripts/audit-exclusive-market.mjs 5`: regresná kontrola unikátneho vlastníctva, limitov a rekonštrukcie uloženia počas piatich sezón.
