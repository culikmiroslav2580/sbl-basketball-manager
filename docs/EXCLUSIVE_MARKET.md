# Singleplayer: spoločný hráčsky trh a zápasový engine

## Rozsah
Reakcia na audit (H1, čiastočne H2, H5). Len nová lokálna kariéra zo stránky kampane; uložené kariéry verzie 1 a staršie, serverové kariéry a zberateľské karty ostávajú na pôvodných pravidlách. Nové pravidlá poznáme podľa `generation.version === 2`. Verzia dátového obalu kampane ostáva 3.

## Spoločný trh
- Jeden zdrojový hráč smie mať v rámci kariéry najviac jednu aktívnu zmluvu. Podpis, náborový plán, ciele skautingu, voľný trh a AI nábor používajú rovnakú dostupnosť. Ukončenie kariéry blokuje ďalšie podpisy globálne; uložená história nesmie obsahovať prekrývajúce sa zmluvy.
- Nový klub má pôvodných 750 000 € a 12 miest pod zmluvou; AI kluby majú rovnaký rozpočet, finančné obmedzenia a limit šiestich zahraničných/neoverených v nábore. Predchádzajúce pravidlá nominácie sa nemenia. Ak súpiska dosiahne strop, nemožno podpísať ďalšieho hráča ani povýšiť odchovanca bez uvoľnenia miesta.
- K pôvodným 146 hráčom sa pridá 60 označených fiktívnych talentov a každý ďalší ročník 18. Sú deterministickí pre konkrétnu kariéru; nejde o vymyslené fakty o reálnych športovcoch. Pôvodný dataset ostáva nezmenený.
- Začiatočný AI draft ide v rotujúcom poradí po jednom podpise za klub, so zachovaním finančne dosiahnuteľnej 12-člennej súpisky používateľa. Tento ochranný výber sa po drafte stáva bežnou súčasťou trhu. Pri nedokončenom drafte sa nábor zopakuje s uprednostnením dostupných zmlúv. Používateľ má prvý výber zo zvyšného trhu, nie rovnaký prístup ku všetkým hráčom pred draftom.
- AI počas kariéry podpisuje z aktuálneho spoločného trhu najviac jedného voľného hráča za klub za deň; príprava na zápas sama o sebe nesmie generovať nové zmluvy. Finančne nedostupná alebo zraneniami oslabená súpiska môže dočasne klesnúť pod 12.
- Priamy prestup medzi klubmi, predaj s následným zachovaním progresu inštancie hráča, svetová ekonomika a konverzia starých duplicít sú ďalšie samostatné kroky. Vlastníctvo je teraz unikátne, ale história rozvoja pri zmene klubu ešte nie je globálny objekt.

## Engine 0.4-position
V novej kariére sa každému hráčovi vypočíta penalizácia podľa minút na pozícii, prirodzených pozícií a herných atribútov (0–11). Pri neznámych pozíciách, ktoré nie sú doložené, sa používa len rozdiel atribútovej vhodnosti (0–6). Modelový odhad nie je tvrdením o skutočnej pozícii hráča. Domáce prostredie má základný príspevok +0,012 do pravdepodobnosti úspešnej streľby nad existujúci bonus arény. Starý engine 0.3 sa zachová pre staré kariéry.

Toto je prvé sprevádzkovanie pozícií v simulácii, nie kompletné striedanie/živá päťka. Päť osobných faulov, oddelený efekt základnej päťky, obranné interakcie, konkrétne herné matchupy, nové pravidlá nominácie a širšia kalibrácia ostávajú otvorené. Vplyv extrémne nesprávnej rotácie sa musí ešte kalibrovať.

## Reprodukcia
- `node --test tests/exclusive-market.test.mjs`: 11 zvolených klubov, unikátne zmluvy, trh, dostupný nábor, zápas, kompatibilita, neplatný podpis, ochrana pred hoardingom, AI nábor a generačné hranice. Párová simulácia 500 seedov pre extrémnu pozičnú zámenu a domáce prostredie.
- `node scripts/audit-exclusive-market.mjs 5`: úplná príprava, liga, play-off, päť ročníkov a uloženie/načítanie. Overuje jedinečné vlastníctvo a mzdový strop.
