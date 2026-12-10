# Kalibrácia personálu a potenciálu · fáza 5.2

```sh
node scripts/audit-coaching.mjs
```

Audit dokončil **66 sezón na 22 párových seedoch**, spolu **20 597 zápasov** a **1 736 zranení** vo všetkých kluboch. Pre každý seed majú tri varianty rovnakú počiatočnú súpisku, zmluvy, taktický plán, priebeh prípravy a základ pre náhodné udalosti. Používateľský klub kombinuje streľbu, obranu a všestranný tréning strednej intenzity. Po príprave pokračuje bez plateného personálu, so šiestimi trénermi kvality 39 alebo so šiestimi trénermi kvality 94. AI používa svoju nákupnú politiku vo všetkých variantoch. Dva plné behy poskytli zhodný JSON. Každá dokončená kariéra sa načítala cez produkčný validátor.

## Progres a dostupnosť

Výsledky sú pre používateľský klub. XP a rast OVR sú priemery za zmluvného hráča. Morálka je vzorka po každom ligovom kole vrátane voľných kôl.

| Variant | Priemerný / max. rast OVR | Tréningové XP | XP mladých hráčov | Rast OVR mladých hráčov | Zranenia / vynechané termíny | Morálka / pod 45 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bez personálu | +2,80 / +4 | 4 737 | 4 727 | +2,97 | 48 / 40 | 49,81 / 4,82 % |
| Základný personál | +2,81 / +4 | 4 793 | 4 911 | +3,03 | 47 / 38 | 49,94 / 4,87 % |
| Kvalitný personál | +2,94 / +4 | 4 992 | 5 406 | +3,48 | 39 / 27 | 50,53 / 2,75 % |

Najvyššie výsledné OVR bolo **93** vo všetkých troch variantoch. Skupina mladých hráčov obsahovala 29 inštancií troch rôznych katalógových identít v každom variante. Zakúpenie základného personálu pridalo približne **56 XP na hráča**, pri mladých **184 XP**. Kvalitný personál pridal **255 XP na hráča**, pri mladých **680 XP**. Priemerná morálka na konci sezóny dosiahla 50 vo všetkých variantoch. Rozdiely sa prejavili najmä počas ligy.

## Výsledky a návratnosť

| Variant | Poplatky | Mzdy / mesiac | Mzdová rezerva | Ligové výhry z 30 | Rozdiel čistého súťažného príjmu | Rozdiel hotovosti | Návratnosť celého záväzku |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Bez personálu | 0 € | 0 € | 0 € | 10,86 | 0 € | 0 € | — |
| Základný personál | 4 350 € | 705 € | 8 460 € | 11,00 | +2 318 € | −2 032 € | −81,9 % |
| Kvalitný personál | 26 800 € | 3 970 € | 47 640 € | 11,27 | +4 909 € | −21 891 € | −93,4 % |

Čistý súťažný príjem porovnáva rovnaké seedy po pripočítaní zaplateného podpisového poplatku späť k výslednej hotovosti. Návratnosť porovnáva dodatočný príjem s celým záväzkom vrátane rezervovaných miezd. V tejto fáze sa rezervy neodpočítavajú od hotovosti. Najlacnejšia skúšaná kompletná zostava sa zmestí aj do rozpočtu s voľnými 15 000 € nad už rezervovanými sumami. Základná zostava zlepšila počet ligových výhier v jednom z 22 párov, kvalitná v štyroch. Používateľský klub nezískal titul v žiadnom porovnávanom variante. Meranie pokrýva investíciu po príprave a jednu sezónu. Nezahŕňa trhovú hodnotu získaného rozvoja.

## AI manažéri

Referenčný variant bez plateného personálu používateľského klubu. Výsledky zahŕňajú odlišné nákupné stratégie, kvalitu súpisiek, taktiku a personál.

| Archetyp | Kluby | Priemerný počet trénerov | Priemerný záväzok vrátane poplatkov | Výhry | Miesto | Tituly |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Star Builder | 30 | 4 | 41 870 € | 17,90 | 4,03 | 8 |
| Defensive Coach | 34 | 4 | 34 040 € | 16,53 | 4,44 | 8 |
| Offensive Coach | 32 | 4 | 34 040 € | 15,94 | 5,41 | 0 |
| Moneyball | 31 | 4 | 23 080 € | 17,35 | 3,94 | 3 |
| Youth Developer | 32 | 4 | 41 260 € | 11,56 | 8,84 | 0 |
| Budget Manager | 29 | 3 | 7 570 € | 13,14 | 7,62 | 1 |
| Balanced Manager | 32 | 6 | 29 250 € | 15,41 | 6,00 | 2 |

## Veľkosť uloženia a hranice

Aktívna kariéra mala priemer **1 799 116 bajtov UTF-8**, maximum **1 842 066**. Súčet aktívnej kariéry, počiatočnej zálohy a záloh pred ligou a play-off mal priemer **5 060 775 jednotiek UTF-16**, maximum **5 148 974**, bez názvov kľúčov. Ďalšie uloženia zdieľajú kvótu prehliadača. Malý počet rôznych doložených mladých hráčov obmedzuje závery o mládežníckom rozvoji. Rozdiely vo výhrach a odmenách vychádzajú zo vzorky 22 seedov.

## Overenie zostavenia a rozhrania

Prešlo 123 testov, ESLint a kontrola TypeScriptu. Chromium pri šírkach 1440, 375 a 320 px overilo filtre, zrušenie aj potvrdenie podpisu, oddelenú rezervu, účinok trénera, oddelené klubové karty a potenciál na profile. Simulovaná chyba kvóty ponechala pôvodnú kariéru. Kompletná kariéra s kvalitným personálom a tromi zálohami sa v Chromium načítala pri 5 158 509 jednotkách UTF-16 vrátane kľúčov.

Štandardný `npm run build` zastavil cloudový proxy server s HTTP 403 pre `fonts.googleapis.com` a `fonts.gstatic.com`. Produkčný build aj prehliadačový scenár prešli s dočasným lokálnym zdrojom písem Manrope a Barlow Condensed z balíkov Fontsource cez testovací vstup Next.js. Repozitár si ponechal pôvodné nastavenie písem aj lockfile.
