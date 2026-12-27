# Singleplayer: zápasový engine 0.5-tactical

## Rozsah a kompatibilita
Nové lokálne kariéry používajú `matchRules: 2` a engine `sbl-match-0.5-tactical`. Toto samostatné pole sa kopíruje na všetkých 10 AI klubov a zachováva sa pri ďalšom ročníku. Kariéry 0.3 a 0.4-position zostávajú na pôvodnom engine; staré zápasy sa neprepočítavajú. Online režim, karty, nominácia 5–12 a ekonomika sa v tomto kroku nemenia. Nové pravidlá nie sú konverziou starých kariér.

## H2 – päť hráčov na palubovke
- Rozloženie validovanej celočíselnej matice hráč × pozícia na 40 päťčlenných jednotiek (po jednej minúte). Každý hráč hrá presne plánované minúty na každom mieste, v jednej minúte nemôže hrať na dvoch pozíciách.
- Hráči, ktorým ostáva rovnaký počet pridelených minút ako čas do konca, musia byť v danej jednotke. Tým sa zachová realizovateľnosť zvyšnej matice. Prvá minúta používa zvolených štartérov, ďalšie minúty sú rozložené podľa priebežného deficitu a preferencie kontinuity. Mimo základnej päťky je najviac 39 minút, aby sa dalo dodržať úvodné rozostavenie.
- V každom držaní lopty sú strelec, asistujúci, doskakujúci, blokujúci a hráč so stratou/ziskom vybraní výhradne z práve aktívnej päťky. Skutočná pozícia určuje penalizáciu spracovania atribútov; únava rastie podľa odohraných minút, nie podľa času zápasu na lavičke.
- Predĺženie opakuje poslednú päťminútovú rotáciu. Reálne odohrané minúty sú uložené v riadkoch zápasu (nový voliteľný 17. prvok kompaktnej ligovej štatistiky), validované proti súčtu 5 × trvanie a použité aj v ligových reportoch a štatistikách. Starý formát 16 prvkov je nezmenený.
- Odporúčanie päťky rieši celú úlohu priradenia piatich pozícií, náhradníkov uprednostňuje podľa pozičnej vhodnosti a zaťaženia.

## H3 – taktika podľa matchupu
- Útok: špecializácia na trojky/pod kôš mení výber streľby a jej úspešnosť podľa rozdielu medzi streleckými schopnosťami aktívnej päťky a kvalitou vonkajšej/vnútornej obrany súpera. Nevhodný štýl môže škodiť.
- Zóna lepšie kryje kôš, horšie obvod; disciplína/tímovosť ovplyvňuje ochranu vnútra. Rýchle tempo zohľadňuje rýchlosť, dribling a výdrž oproti obrane; pomalé tempo zohľadňuje tvorbu hry oproti basketbalovému IQ obrany.
- Vysoká intenzita: cena hráčskej energie 1,65× (predtým 1,25×), základná tímová cena 38 (predtým 32), zmenšený účinok tlaku u unavených hráčov, vyššia pravdepodobnosť faulov a trestných hodov súpera. Štandardná intenzita má pôvodnú cenu 26. Čísla sú herná kalibrácia, nie real-world merania.
- AI vyhodnocuje súperovu vonkajšiu/vnútornú obranu, strelecký profil, rýchlosť, dribling, výdrž a vlastnú energiu. Uplatňuje sa v príprave, lige aj play-off.

## H4 – prvá časť faulov
Pribudli tri trestné hody pri modelovom faule na trojke, skóre 2+1 a 3+1, a dva trestné hody pri obrannom ne-streleckom faule po štyroch tímových fauloch v štvrtine. Predĺženia používajú fauly poslednej štvrtiny. Podlimitný faul pokračuje v držaní lopty. Replay kódy sú pridané na koniec existujúceho číselníka a kontrolujú sa povolené bodové výsledky.

Osobné fauly, päť faulov a vylúčenie, technické chyby, timeouty, manuálne zásahy počas zápasu, odpočinková obnova energie na lavičke a striedania podľa priebežného skóre ešte nie sú implementované. Päťminútová záverečná OT rotácia a minútový krok sú zámerné zjednodušenia; tímové fauly v tejto fáze fungujú v simulácii a telemetrii, nie ako uložená individuálna štatistika.

## Reprodukcia
- `node --test tests/tactical-engine.test.mjs tests/exclusive-market.test.mjs`: 150 náhodných matíc, kontrola všetkých aktérov replay v 200 zápasoch, presné minúty aj v predĺžení, skóre, nové faulové akcie, vplyv zvolenej päťky, porovnanie špecializovaných mužstiev, unavený vysoký tlak, AI a kompatibilita.
- `node scripts/audit-tactical-engine.mjs 100`: rovnakých desať AI súpisiek, 100 párových seedov na klub a osem nastavení proti vyváženej taktike, 0.4 proti 0.5. Hodnotí sa úspešnosť, rozdiel skóre, trestné hody, spotreba energie; nejde o dôkaz globálne optimálnej stratégie.
- `node scripts/audit-exclusive-market.mjs 3`: príprava, liga, play-off, validácia uloženia a unikátne vlastníctvo cez tri ročníky.
