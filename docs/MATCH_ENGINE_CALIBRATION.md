# Kalibrácia zápasového enginu · fáza 3.4

**Nasadený model zápasov je `sbl-match-0.3`.** Pri rovnakých rotáciách vzrástla korelácia OVR s bodovým rozdielom z **0,068 na 0,646**. Pri výmene jediného hráča získala skupina s vyšším OVR priemerne **4,58 bodu** na zápas oproti **−0,03** v pôvodnom modeli. Porovnanie používa záverečné seedy.

## Reprodukcia

```sh
node scripts/calibrate-match-engine.mjs calibration > /tmp/sbl-calibration.json
node scripts/calibrate-match-engine.mjs validation > /tmp/sbl-validation.json
```

[Auditovací skript](../scripts/calibrate-match-engine.mjs) používa lokálny katalóg všetkých 146 hráčov, [fixovanú vzorku SBA](../scripts/reference/sbl-boxscores-2026-12-10.json) a [archív verzie 0.2](../scripts/reference/match-engine-0.2.ts) z commitu `55329a3`. Sieťové požiadavky ani zápisy do kariéry nie sú pri reprodukcii potrebné. Výsledný JSON obsahuje atribúty pred a po pre každé stabilné ID, súhrny rozdelení a výsledky akceptačných kontrol. Záverečný beh končí nenulovým kódom pri zlyhaní niektorej kontroly.

| Skupina behov | Kalibrácia | Záverečné overenie |
| --- | ---: | ---: |
| Päť nákupných stratégií, pôvodný engine | 500 | 3 000 |
| Päť stratégií, nový engine, fixované pôvodné zostavy | 500 | 3 000 |
| Päť stratégií, nový engine, výber podľa aktuálnych atribútov | 500 | 3 000 |
| Jedna výmena, pôvodný engine | 959 | 2 740 |
| Jedna výmena, nový engine | 959 | 2 740 |
| Citlivosť na atribúty | — | 3 360 |
| Taktika a únava | — | 1 200 |
| **Spolu** | **3 418** | **19 040** |

Záverečné overenie obsahuje **5 740 priamo párovaných zápasov na každú verziu**. V párovanom nákupnom teste sú ceny, zdrojový katalóg, klubové pravidlá, minúty, energia a vstupný seed fixované. Pri poradí podľa atribútov vykoná tretí beh aj nový nábor. V ostatných štyroch stratégiách je tretí beh totožný s kontrolou po kalibrácii. Počty sú volania enginu, pričom tretí beh zahŕňa opakovania. Kalibračné a kontrolné seedy majú odlišné menné priestory.

## Reálne zápisy SBA

- Kalibrácia vychádza zo **69 zápasov 2025/26**, z ktorých 67 skončilo v riadnom čase. Vzorka obsahuje každý tretí odkaz z predtým zostaveného zoznamu zápasov sezóny. [Príklad zápisu SBA 2025/26](https://slovakbasket.sk/sk/stats/matches/11613/tipos-slovenska-basketbalova-liga/match/128632/stats)
- Záverečné porovnanie používa **56 zápasov 2026/27** do 10. decembra 2026, z toho 55 v riadnom čase. Devätnásť zápasov s nulovými blokmi doskokov a strát na oboch stranách zostáva v skóre, streľbe, asistenciách a blokoch. Doskoky, straty, zisky, odhad držaní a individuálne porovnanie používajú 36 úplnejších zápasov v riadnom čase. Všetky zdrojové URL a dátumy sú v snímke. [Príklad zápisu SBA 2026/27](https://slovakbasket.sk/sk/stats/matches/11641/tipos-slovenska-basketbalova-liga/match/134451/stats)
- Reálne držania odhadujeme z `FGA + 0,44 × FTA − ORB + TO`. Simulácia počíta ukončené útoky. Rozdiel v definícii môže posunúť porovnanie. Streľba je priemer percent jednotlivých tímových zápisov. P10 a P90 sú kvantily zoradenej vzorky. Obe sezóny poskytujú vzorku súťaže s obmedzeným pokrytím. Hráčske profily už obsahujú zápisy 2026/27, takže ide o samostatné porovnanie na úrovni zápasov, bez chronologicky slepej predikcie.

## Atribúty a spôsob simulácie

Predtým OVR a ceny vychádzali z percentilov výkonu, zatiaľ čo engine používal zvlášť odvodené atribúty a pri úspešnosti strely spriemeroval rotáciu. Nové herné atribúty používajú dostupný boxscore a rovnaké percentilové vstupy ako [hráčsky rating](player-system.md). Samotný OVR, potenciál, cenový násobiteľ 0,25, rozpočet 750 000 €, mzdový strop a rezerva zostávajú v doterajšom modeli. Názov, klub, kapitánstvo a národnosť do atribútov nevstupujú.

- Dvojky, trojky a trestné hody používajú oddelenú úspešnosť so stabilizáciou o 18, 22 a 16 pokusov smerom k neutrálnym herným hodnotám 54 %, 34 % a 73 %. Objem pokusov na 36 minút, podiel trojok a trestných hodov ovplyvňujú, kto dostane strelu. Bodová produkcia vstupuje cez pôvodný percentil OVR a počet pokusov. Príspevok hráča tak závisí od úspešnosti aj roly.
- Asistencie, doskoky, zisky a bloky používajú produkciu na 36 minút, zjemnenú priorom 115 minút. Kontrola lopty pracuje so stratami vzhľadom na strely, trestné hody a asistencie. Obrana používa zisky, bloky a percentil doskokov ako čiastkové signály.
- Minutáž a konzistentnosť ovplyvňujú odhad výdrže. Asistencie, kontrola strát a konzistentnosť vstupujú aj do odhadov tímovosti a rozhodovania. Rýchlosť je deterministický herný odhad zo stabilného ID. Tieto zástupné metriky zostávajú v profile označené ako odhady.
- Staršia sezóna prispieva najviac 65 % jej spoľahlivosti. Váha aktuálnej sezóny rastie s počtom pokusov alebo minút. Pri nízkej istote sa použije menšia odchýlka od ligového herného prioru a deterministická variácia. Pri OVR 70 je spoločný posun nulový. Pri iných OVR je posun väčšiny atribútov `0,52 × (OVR − 70)`. Pri trestných hodoch je posun menší, tímovosť a rýchlosť majú vlastné odhady. Portfólio špecializácií preto nevzniká priamym kopírovaním OVR do každého atribútu.
- V zápase určuje úspešnosť konkrétny strelec, jeho energia, tvorba šancí rotácie, obrana a taktika. Útočný doskok môže predĺžiť držanie. Doskoky, zisky, asistencie a bloky majú oddelené udalosti a výber hráča. Zápasový zápis a prehrávanie si zachovávajú pôvodný dátový formát. Podrobná telemetria je voliteľná len pre audit.
- RNG má oddelený seed pre stretnutie, hodiny a jednotlivé držania. Spoločný seed tak obmedzuje reťazenie náhody pri výmenách v zostave. Modelový súper má deterministicky premenlivú úroveň a nepoužíva mená skutočných hráčov. Tempo, taktické nastavenia, výhody klubu a energia ďalej vstupujú do modelu.

### Relatívny vplyv

Citlivosť je priemerná zmena bodového rozdielu po zvýšení **jedného atribútu všetkým hráčom rotácie o 10** pri rovnakých 240 seedoch. Výsledky platia pre základnú taktiku a skúšané rotácie, pričom jednotlivé vplyvy nemožno priamo sčítať.

| Atribút | Úloha v zápase | Zmena bodového rozdielu |
| --- | --- | --- |
| Dvojky | Úspešnosť strelca pri zakončení za dva body | 2,98 |
| Trojky | Úspešnosť strelca pri zakončení za tri body | 3,00 |
| Trestné hody | Úspešnosť konkrétneho exekútora | 0,87 |
| Kontrola lopty | Pravdepodobnosť vlastnej straty | 3,65 |
| Prihrávky | Tvorba šancí, asistencie a výber rozohrávača | 1,20 |
| Doskok | Pokračovanie držania, obranné doskoky a výber doskakujúceho | 4,29 |
| Obvodová obrana | Straty súpera, obrana trojok a rozdelenie ziskov | 4,95 |
| Vnútorná obrana | Úspešnosť dvojok súpera | 2,32 |
| Bloky | Zápis bloku pri neúspešnej dvojke a výber blokujúceho | 0,07 |
| Rýchlosť | Malý podiel na tvorbe šancí | 0,34 |
| Výdrž | Úbytok energie počas zápasu a po ňom | 0,06 |
| Tímovosť | Tvorba šancí | 0,64 |
| Basketbalové IQ | Tvorba šancí | 0,65 |

Potenciál sa v zápase nepoužíva. Blok a zisk vedú k individuálnemu zápisu, ale zisk je podmienený už vzniknutou stratou a blok už neúspešnou strelou. Obranný vplyv preto vychádza najmä z obvodovej a vnútornej obrany v pravdepodobnosti straty a koša. Výdrž ovplyvňuje aj stav po zápase, ktorý táto citlivosť bodového rozdielu nepokrýva.

## Výsledky

| Korelácia Pearsonovým r | Pred | Po |
| --- | ---: | ---: |
| OVR a priemer 13 atribútov, 146 hráčov | 0,362 | 0,945 |
| OVR rotácie vážený minútami a bodový rozdiel, rovnaké zostavy | 0,068 | 0,646 |
| OVR a priemerný bodový prínos pri výmene jedného hráča | −0,027 | 0,908 |

Korelácia s priemerom atribútov je čiastočne daná spoločným percentilovým vstupom. Hlavná kontrola je skutočný bodový rozdiel. Pri výmenách malo 25 najvyššie hodnotených hráčov priemer OVR 79,04, spodných 25 priemer 58,80. V každom z 20 kontextov mali ostatní deviati hráči identické minúty, energiu a taktiku. Vymieňaný hráč odohral 24 minút. Rozdiel skupín po kalibrácii bol **+4,58 bodu** s približným 95 % intervalom **+3,36 až +5,80** a **+15,9 percentuálneho bodu výhier** s intervalom **+3,1 až +28,7**. Intervaly sú počítané naprieč kontextmi, nie z tisícov navzájom závislých dvojíc.

Priemerný rozdiel medzi najsilnejším a najslabším atribútom hráča sa zmenil z **28,14 na 20,45 bodu**. V exporte má všetkých 146 profilov jedinečnú kombináciu atribútov. V troch priamo odvodených príkladoch má 94 hráčov dostatočný vstup pre dvojky, 73 pre trojky a 101 pre asistencie. Pokrytie pre ostatné atribúty je v JSON.

### Päť nákupných stratégií

Priemer z 600 zápasov na stratégiu. Záväzok zahŕňa podpisy a mzdy na 12 mesiacov, bez prevádzkovej rezervy. Stĺpec „Po“ používa nový nábor iba pri stratégii atribútov a ceny. Pri fixovaní jej pôvodných nákupov má po kalibrácii 46,2 % výhier a bodový rozdiel −2,4.

| Stratégia | Výhry pred | Výhry po | Rozdiel pred | Rozdiel po | Záväzok pred (€) | Záväzok po (€) |
| --- | --- | --- | --- | --- | --- | --- |
| Hviezdny | 34,8 % | 72,0 % | −5,2 | 10,2 | 462 822 | 462 822 |
| Vyvážený | 36,3 % | 69,5 % | −4,7 | 9,0 | 467 066 | 467 066 |
| Lacný | 28,2 % | 5,3 % | −7,5 | −29,5 | 111 978 | 111 978 |
| Náhodný | 34,7 % | 53,0 % | −5,3 | 1,0 | 362 990 | 362 990 |
| Atribúty a cena | 41,5 % | 77,8 % | −3,5 | 13,1 | 293 824 | 466 064 |

### Zápasové a individuálne štatistiky

Tabuľka používa **rovnaké zostavy pred a po**. Bunky uvádzajú priemer a interval P10–P90 v riadnom hracom čase. Streľba je v percentách. Pri starom engine neboli útočné a obranné doskoky oddelene zaznamenané.

| Metrika | Pred | Po | SBA 2026/27 |
| --- | --- | --- | --- |
| Body | 65,7 (53–78) | 82,2 (62–102) | 82,1 (65–97) |
| Držania lopty | 72,0 (70–74) | 77,0 (69–85) | 77,2 (72–83) |
| Dvojky (%) | 46,4 (36–57) | 53,6 (41–66) | 53,3 (40–66) |
| Trojky (%) | 27,2 (14–41) | 34,3 (21–48) | 32,8 (22–44) |
| Trestné hody (%) | 77,5 (62–92) | 72,9 (59–88) | 69,5 (53–83) |
| Podiel trojok (%) | 31,3 (24–39) | 37,7 (27–49) | 40,2 (29–52) |
| Asistencie | 11,4 (8–15) | 15,0 (9–21) | 16,1 (9–23) |
| Doskoky | 34,9 (28–41) | 37,2 (28–47) | 38,9 (30–45) |
| Útočné doskoky | — | 11,6 (6–17) | 13,3 (8–18) |
| Obranné doskoky | — | 25,6 (19–32) | 25,7 (19–31) |
| Straty | 10,9 (7–15) | 14,6 (9–20) | 14,8 (9–20) |
| Zisky | 5,1 (3–8) | 6,7 (3–10) | 7,4 (4–11) |
| Bloky | 2,4 (1–4) | 3,0 (1–5) | 3,5 (1–6) |
| Maximum bodov v tíme | 15,9 (12–20) | 19,8 (14–26) | 20,9 (16–27) |
| Maximum doskokov v tíme | 8,2 (6–11) | 10,0 (7–14) | 9,5 (6–13) |
| Maximum asistencií v tíme | 3,3 (2–5) | 4,2 (3–6) | 5,5 (3–8) |

Priemery jednotlivých hráčov podľa minút v riadnom čase. Automatická rotácia dáva základnej päťke väčšinou 30 minút a lavičke približne 7 až 8. Porovnanie preto používa dve spoločné pásma.

| Minúty | Metrika | Pred | Po | SBA 2026/27 |
| --- | --- | --- | --- | --- |
| 5–10 | Body | 2,19 | 2,65 | 1,36 |
| 5–10 | Doskoky | 1,20 | 0,95 | 0,66 |
| 5–10 | Asistencie | 0,47 | 0,50 | 0,34 |
| 5–10 | Straty | 0,40 | 0,52 | 0,72 |
| 26–34 | Body | 10,07 | 12,73 | 13,72 |
| 26–34 | Doskoky | 5,29 | 6,11 | 5,41 |
| 26–34 | Asistencie | 1,62 | 2,31 | 2,74 |
| 26–34 | Straty | 1,62 | 2,20 | 2,08 |

Samostatný test nad 240 ďalšími dvojicami meral proti základnej taktike **+7,17 držania** pri rýchlom tempe, **+10,75 percentuálneho bodu** podielu trojok pri hre zvonka, **−15,96 bodu** v bodovom rozdiele pri energii 55 namiesto 90 a **+2,84 bodu** pri vysokej intenzite, ktorá má vyššiu spotrebu energie.

## Riziká a hranice kalibrácie

- P10–P90 bodového rozdielu po kalibrácii pri fixovaných nákupoch je **−33 až +26**. V reálnych zápisoch 2026/27 je **−25 až +23** pri oboch smeroch skóre. Model nadhodnocuje šírku výsledkov. Test zahŕňa aj zámerne lacné zostavy. Pri 5–10 minútach model nadhodnocuje bodový prínos lavičky a tímových lídrov v asistenciách podhodnocuje. Priemery skóre a tempa sú blízko SBA, ale rozdelenie nie je identické.
- V hre chýbajú skutoční AI súperi a aktívne zmeny päťky držanie po držaní. Minúty vážia účasť a únavu. Špecializácie obrany sa preto stále agregujú do úrovne rotácie. Model blokov, trestných hodov a doskokov nepopisuje všetky pravidlá FIBA.
- Lacný tím vyhral v záverečnej vzorke 5,3 %. Najúspešnejší výber podľa atribútov a ceny vyhral 77,8 %, avšak viazal približne rovnaký kapitál ako hviezdny tím. Úpravy ekonomických parametrov by si vyžadovali samostatný test.
- Pri 16 doložených pozíciách, dvanástich chýbajúcich aktuálnych profiloch a obmedzených historických dátach má presnosť jednotlivca limit. Confidence vyjadruje pokrytie vstupu, nie garanciu presného skautingu.

## Regresie a kompatibilita

Produkčný postup vytvára výsledky 0.3 len pre nový zápas. Regresný test vytvára autentický zápis 0.2, načíta ho, odohrá ďalšie kolo a porovná starý zápis aj fixné ceny zmlúv. Súpiska, nominácia, časová a energetická brána, financie a serializovaný herný formát ďalej prechádzajú existujúcimi testami. Test účtovania držaní, striel, doskokov a asistencií kontroluje obe strany. Východiskový ekonomický audit 3.3 na zmrazenom engine vrátil zhodný JSON.

Prešlo 88 doménových testov, `npm run lint`, `npx tsc --noEmit` a `npm run build`. Opakované záverečné overenie dalo zhodný JSON.
