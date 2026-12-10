Aktuálne vizuálne zostavy a prehrávanie udalostí: [zápasové centrum](match-center.md).

> Táto stránka opisuje staršiu implementáciu. Aktuálne termíny, regeneráciu a kompatibilitu uloženia opisuje [herný kalendár](GAME_CALENDAR.md).

# Prípravná simulácia 0.1 a energia

Aktuálne herné zaradenie domácich hráčov a jednoduchý režim taktiky: [oprava a pravidlá](simple-tactics-and-eligibility.md).

`/hra/zapasy` pridáva 20 jednorazových prípravných stretnutí (10 súperov doma a vonku). Nejde o ligový kalendár ani tabuľku. Každý zápas má stabilné ID zo sezóny, klubu a poradia. Súper používa modelové schopnosti 48–60; nemá vymyslené mená skutočných hráčov, skutočné štatistiky ani bonus za reputáciu klubu. Zobrazený klub je identita prípravného súpera, nie tvrdenie o jeho reálnej zostave.

## Predpoklady a uloženie

Vyžaduje sa vlastná súpiska, potvrdená nominácia a uložená platná taktika z fázy 2.2. Znovu sa kontrolujú minúty, vlastníctvo, zranenia a legionárske miesta. Používa sa uložený plán, nie neuložené úpravy editora.

Výsledok, história, energia všetkých kontraktov a tímu sa zapíšu jednou existujúcou operáciou `mutateCareer`: Web Lock, načítanie aktuálnej kariéry, kontrola identity/revízie, výpočet a jeden zápis localStorage. Očakávané ID zápasu bráni opakovaniu starého termínu. Chyba ukladania neposkytne výsledok ani neodpočíta energiu; dvojité kliknutie, druhé okno a reload neumožnia ďalšie odohratie toho istého zápasu. Náhodné čísla sú deterministické zo stabilného ID kariéry, zápasu a verzie enginu, bez opakovaného losovania po uložení.

Voliteľné `simulation` s verziou 1 zachováva existujúci kľúč a verziu kariéry 3. Staré v3/v2/legacy kariéry sa čítajú bez zápisu. Parser kontroluje poradie a identitu zápasov, časovú následnosť, skóre, súčty štvrtín a bodov hráčov, strelecké súčty, minúty a energiu. Uloženie simulácie nemení peniaze, zmluvné sumy, reálne štatistiky, atribúty, kapitánov ani taktiku. Prípravné zápasy zatiaľ neposkytujú príjmy, odmeny alebo výplaty.

## Energia – úvodné herné koeficienty

Konfigurácia `src/lib/simulation/energy.ts`:

- Nový tím má 90/99 energie, kontrakty používajú existujúce počiatočné fitness 90/99.
- Minimum tímu 65, každého nasadeného hráča 35. Nulová minutáž nevyžaduje minimum energie hráča; nominácia musí byť stále platná.
- Povinný interval medzi zápasmi je 30 minút **reálneho času**, aj keby manažér vymenil celú päťku.
- Regenerácia: +1 za každých celých 5 minút, najviac 99. Funguje aj pri zavretej hre a nezávisí od počtu kliknutí alebo obnovení stránky.
- Energia hráča = uložené fitness + celé regeneračné body od posledného zápasového snapshotu (pred prvým zápasom od začiatku kariéry), avšak nikdy skôr než od podpisu jeho zmluvy. Nový podpis nezíska regeneráciu spätne za čas, keď nebol v tíme.
- Spotreba hráča = ceil(minúty × 0,6 × (1,2 − stamina / 200) × intenzita × tempo). Intenzita 0,8/1/1,25; tempo 0,9/1/1,1. Pri 0 minútach je spotreba 0, fitness neklesne pod 1.
- Spotreba tímu = ceil((26 + intenzita(−5/0/+6) + tempo(−2/0/+3)) × dĺžka / 40), minimum energie 0.
- Predĺženie zvyšuje skutočné minúty aj úbytok energie. Nenastúpení hráči strácajú 0 energie a môžu medzitým regenerovať.

Energia sa pri prehliadaní iba vypočítava. Pri zápase sa aktuálne hodnoty všetkých kontraktov uložia spolu s novou spoločnou časovou kotvou, bez dvojitého započítania regenerácie. Vrátenie hodín pred posledný snapshot blokuje odohratie. Podmienky sa overujú pri zápise, nezávisle od stavu tlačidla.

Lokálna hra bez servera nedokáže spoľahlivo overiť čas zariadenia alebo zabrániť zámernému editovaniu localStorage. Tieto ochrany pokrývajú bežné opakovanie, reload a súbežné okná. Autoritatívny čas pre budúci online režim vyžaduje server; táto fáza backend nepridáva.

## Výpočet zápasu

Engine `sbl-match-0.1` simuluje držania lopty v štyroch štvrtinách. Tempo dáva základ 62/70/78 držaní, spriemerovaný s modelovým súperom 70, s malou deterministickou odchýlkou po štvrtinách. Pri remíze sa pridá 5-minútové predĺženie. Ochranný limit ôsmich remízových predĺžení rieši jeden rozhodujúci trestný hod; ide o technickú poistku prototypu, nie deklaráciu pravidiel súťaže.

Tímové schopnosti sú priemery vážené uloženou minutážou. Efektívna schopnosť = atribút × (0,65 + 0,35 × priebežná energia / 99). V priebehu zápasu sa zohľadňuje časť očakávanej spotreby energie. Herná úloha nemení faktickú pozíciu a nepridáva skryté penalizácie.

- Straty: základ 14 %, rozdiel perimetrovej obrany a vedenia lopty × 0,002; rýchle tempo +2 percentuálne body. Clamp 6–30 %.
- Podiel trojkových pokusov: 20 % pod kôš, 35 % vyvážene, 52 % trojky.
- Pravdepodobnosť zásahu: základ 46 % dvojky alebo 30 % trojky; príspevok streleckého atribútu, prihrávok, tímovej hry, IQ, obrany a rýchlosti. Clamp 28–70 % dvojky, 15–52 % trojky.
- Zónová obrana znižuje dvojkové a zvyšuje trojkové šance súpera o 2,5 percentuálneho bodu. Vysoká intenzita posilňuje obrannú zložku, ale zvyšuje riziko trestných hodov a spotrebu energie.
- Útočný doskok môže viesť k jednému ďalšiemu dvojkovému pokusu. Zisky, bloky, asistencie a doskoky sa rozdeľujú podľa minutáže a súvisiacich atribútov.

Prototyp používa agregovanú minutáž, nie presný časový rozpis striedaní. Nesimuluje ešte tímové fauly, vylúčenia za fauly, zranenia, timeouty, animované sledovanie ani celú ligu. Výsledky a boxscore sú jasne označené ako **herné simulácie**, nikdy sa nepripisujú k doloženým štatistikám športovcov.

## Overenie

`tests/simulation.test.mjs`: deterministický výsledok, strelecké a bodové súčty, zachovanie údajov, cooldown, energia tímu aj jednotlivcov, offline regenerácia, nové podpisy, spätný čas, 20 unikátnych termínov, ochrana pred opakovaním, poškodené uloženia, 150 seedov s predĺžením a porovnanie silných/slabých atribútov.

`scripts/check-simulation-ui.mjs`: izolovaná prehliadačová kontrola odohratia, energie, reloadu, druhého okna, regenerácie s kontrolovaným časom, chyby úložiska a responzívneho zobrazenia.
