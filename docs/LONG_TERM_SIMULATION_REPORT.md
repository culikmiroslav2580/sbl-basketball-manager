# Dlhodobá simulácia kariéry · fáza 6.1.4

## Metóda a reprodukcia

Audit používa produkčný kalendár, tréning, nomináciu, zápasy, prestupy, účtovníctvo, ukončenie sezóny a archív. Nové kariéry otvára s konfiguráciou ekonomiky 2 a starnutím 1. Používateľský agent je deterministický. Každú sezónu zvolí súpisku, tréning a komerčné nastavenia podľa stratégie. Základná časť má vždy 165 zápasov. Pre každý klub sa porovná otváracia hotovosť, príjmy, výdavky a koncový zostatok. Každý prechod overí všetkých 11 otváracích zostatkov proti predchádzajúcej uzávierke.

```sh
node scripts/audit-long-term.mjs /tmp/sbl-long-term
node scripts/audit-long-term-crisis.mjs
node scripts/summarize-long-term.mjs /tmp/sbl-compact.json /tmp/sbl-long-term/results.json
SBL_LONG_STORAGE=/tmp/sbl-long-term SBL_STORAGE_BROWSER_PATH=/usr/bin/chromium npm run test:storage-browser
```

Plán obsahuje 11 päťsezónnych kariér pre všetky kluby, tri desaťsezónne kariéry a jednu dvadsaťsezónnu kariéru. ID scenárov a seedy sú vo výsledkoch. Krátke behy striedajú konzervatívne hospodárenie, okamžitú športovú kvalitu, rozvoj, Moneyball, investície a agresívne míňanie. Desaťsezónne behy porovnávajú rezervu, rozvoj a agresívne míňanie. Dvadsaťsezónny Moneyball slúži ako záťažová skúška. Stratégie majú rôzne seedy aj kluby, preto výsledky nie sú párovým odhadom ich výhody.

`SBL_LONG_ONLY` prijíma zoznam ID oddelený čiarkami. `SBL_LONG_RESUME=5` alebo `10` obnoví záťažový scenár z validovaného prenosného súboru v adresári výstupu. Exporty sú pracovné fixtures. V repozitári zostávajú kompaktné výsledky a reprodukčné skripty. V kompaktných dátach je poradie zložiek klubového riadka v `clubColumns`; peňažné hodnoty sú v eurách. Zápasové skóre sa uvádza za tím bez kontumácií. Počty zranení sú deduplikované z pozorovaní po súťažných a prípravných zápasoch. Nie sú úplným denným registrom letnej prestávky.

## Dve zistené chyby

- **Poradie krokov v audite.** V ročníku 2031/32 pripadol prvý prípravný zápas na deň otvorenia prípravy. Produkčný kalendár správne vyžadoval spracovanie zápasu. Skript sa pokúšal opätovne posunúť deň. Audit teraz odohrá zápas v aktuálny deň. Dvadsaťsezónny scenár pokračoval z overeného exportu po piatom ročníku.
- **Validácia rekonvalescencie.** Pôvodný validátor odmietal hernú absenciu predĺženú už existujúcim modelom starnutia. Izolovaná skúška vyprodukovala šesťdňové ľahké zranenie a pôvodný limit znel päť dní. Validátor teraz použije dohodnutý horný limit modelu v1 iba pre zranenia po aktivácii životného cyklu danej inštancie. V reprodukčnom teste ostal rovnaký výsledok zranenia aj pôvodný limit pre starú inštanciu. Zápasový engine, ekonomika a koeficienty starnutia ostali rovnaké.

[Ekonomika](LONG_TERM_ECONOMY_BALANCE.md) · [Podklady pre generačnú obmenu](PLAYER_GENERATION_REQUIREMENTS.md)

## Výsledky

Dokončených bolo **105 sezón, 32 679 zápasov a 1 155 klubových uzávierok**. Každá účtovná rovnica a prenesenie hotovosti pri každom pokračovaní prešli. Dvadsaťsezónny scenár uzavrel ročník **2045/46**. Po oprave validácie zopakoval rovnaký seed od exportu ročníka 2035/36. Ročníky 11 a 12 sa zhodujú so starším behom. Pri opakovaní 13. ročníka validátor prijal aj skutočný šesťdňový ľahký úraz zo starnúcej inštancie. Všetky desaťsezónne scenáre sa po oprave poradia zápasu dokončili.

| Klub | Tituly | Klub | Tituly |
| --- | ---: | --- | ---: |
| Komárno | 17 | Nitra | 17 |
| Košice | 11 | Prievidza | 11 |
| Handlová | 9 | Svit | 9 |
| Slovan | 8 | Inter | 7 |
| Spišskí Rytieri | 6 | Levice | 5 |
| Lučenec | 5 | | |

Dva najúspešnejšie kluby získali **34 zo 105 titulov**. V siedmich AI archetypoch bolo rozdelenie titulov Moneyball 24, defenzívny 19, ofenzívny 17, Star Builder 14, vyvážený 8, rozpočtový 4 a rozvojový 3. Používateľské stratégie získali 16 titulov. Moneyball mal priemerné umiestnenie 4,43 a defenzívny archetyp 4,09. Rozvojový archetyp skončil v priemere na 7,89. Ide o uzávierky rôznych svetov a ročníkov.

Priemerné skóre tímu bolo **85,81** bodu, počítané ako priemer sezónnych priemerov bez administratívnych zápasov. Audit zaznamenal **372 kontumácií**. Z toho 255 pripadlo na desaťsezónny rozvojový scenár a 100 na päťsezónne Komárno s rovnakou politikou. V oboch scenároch agent dopĺňal hráčov pri otvorení ročníka a počas sezóny povoľoval predaje. Z minimálne jednej nominovateľnej inštancie nemožno usúdiť, že bol katalógový trh vyčerpaný. Pri dvadsaťsezónnom Moneyball behu boli tri kontumácie v poslednom ročníku.

Hra zaznamenala **840 dôchodkov klubových inštancií a 2 620 pozorovaných zranení**. Žiadny dôchodok sa v meraných scenároch neodložil. Najmenšie klubové trhy na konci dvadsaťsezónneho behu mali 27 domácich a 28 zahraničných hráčov. V tomto ročníku bolo všetkých 119 aktívnych inštancií pri uzávierke vo veteránskej fáze. [Kompaktné riadky auditu](../scripts/data/long-term-career-results.json)

## IndexedDB na skutočných uloženiach

Chromium 156 použilo produkčný adaptér a reálne odohrané dáta zo záťažového scenára. Pre meranie sa pripojil aj archív poslednej dokončenej sezóny. Export tak obsahuje všetky uvedené archívy aj aktuálnu uzávierku. Časy sú v milisekundách ako **medián / P95 / maximum**. Ukladanie a čítanie majú desať meraní po dvoch zahrievacích pokusoch, import a export po tri. Pri troch meraniach je P95 zároveň maximum.

| Sezóny | Aktívny stav MB | Archívy MB | Mzdová kniha MB | História zmlúv MB | Export MB |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1,88 | 2,18 | 0,003 | 0,04 | 4,58 |
| 5 | 3,07 | 14,08 | 0,019 | 1,17 | 19,15 |
| 10 | 4,42 | 35,31 | 0,043 | 2,49 | 44,12 |
| 20 | 7,44 | 100,63 | 0,093 | 5,63 | 119,15 |

| Sezóny | Aktívny zápis | Najstarší zápas | Export | Import |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 106,4 / 122,9 / 122,9 | 6,3 / 6,8 / 6,8 | 162,8 / 179,2 / 179,2 | 241,4 / 249,1 / 249,1 |
| 5 | 245,8 / 357,1 / 357,1 | 6,7 / 9,4 / 9,4 | 1 101,7 / 1 261,5 / 1 261,5 | 1 215,0 / 1 258,9 / 1 258,9 |
| 10 | 342,7 / 408,4 / 408,4 | 6,8 / 16,2 / 16,2 | 2 501,6 / 2 552,5 / 2 552,5 | 2 511,3 / 2 525,9 / 2 525,9 |
| 20 | 676,3 / 969,0 / 969,0 | 8,6 / 49,1 / 49,1 | 6 916,4 / 6 929,2 / 6 929,2 | 7 377,6 / 7 439,3 / 7 439,3 |

Po každom zápise a čistom importe sa porovnal najstarší historický zápas. Čistý import overil aj úplný počet archívov a presnú zhodu aktívneho stavu. Zmluvná história po 20 sezónach zaberá približne tri štvrtiny aktívnej snímky. Zahŕňa odchody s celými hráčskymi inštanciami, históriu podpisov a predĺžení a skončený personál. Mzdová kniha rastie pomalšie. Aktívna validácia prechádza rastúce zoznamy a historické archívy obsahujú tiež stav zmlúv k uzávierke. Pri samostatnej úprave úložiska má zmysel oddeliť aktívne záväzky od nemenných historických záznamov so stabilnými referenciami. Archívne čítanie ostáva rýchle, export však serializuje celú históriu a pre iOS a zariadenia s malou pamäťou zostáva neoverený. [Presné časy a veľkosti](../scripts/data/long-term-technical-results.json)

## Overenie

Prešlo 151 testov, ESLint, TypeScript, štandardná sada IndexedDB a dlhodobé merania v Chromium. Priamy produkčný build zastavilo sťahovanie rodín Manrope a Barlow Condensed z Google Fonts. Next.js build s rovnakými WOFF súbormi podanými cez lokálne testovacie odpovede vytvoril 177 stránok. Stavba hry a schéma uloženia ostali rovnaké.
